let tokens;
const errorUrn = 'urn:ietf:params:scim:api:messages:2.0:Error';
const userUrn = 'urn:ietf:params:scim:schemas:core:2.0:User';
const groupUrn = 'urn:ietf:params:scim:schemas:core:2.0:Group';
const patchUrn = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';

async function scim(method, path, body, tenant = 'a') {
  const headers = { Accept: 'application/scim+json' };
  if (tenant !== null) headers.Authorization = 'Bearer ' + tokens[tenant];
  if (body !== undefined) headers['Content-Type'] = 'application/scim+json';
  const response = await fetch('/scim/v2' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw.slice(0, 120); }
  return { status: response.status, mediaType: response.headers.get('content-type'), data };
}

function requireThat(condition, detail) {
  if (!condition) throw new Error(detail);
}

function expectStatus(response, expected) {
  const detail = response.data && (response.data.detail || response.data.message);
  requireThat(response.status === expected, 'Expected HTTP ' + expected + ', received ' + response.status + (detail ? '. ' + detail : ''));
  return response.data;
}

const patch = (path, operations, tenant = 'a') => scim('PATCH', path, {schemas: [patchUrn], Operations: operations}, tenant);
const read = (path, tenant = 'a') => scim('GET', path, undefined, tenant);
const memberIds = data => (data.members || []).map(member => member.value);

async function run() {
  const button = document.querySelector('#run');
  const results = document.querySelector('#results');
  const summary = document.querySelector('#summary');
  button.disabled = true;
  results.replaceChildren();
  summary.textContent = 'Running…';
  const accessCode = document.querySelector('#access-code').value;
  try {
    const response = await fetch('/api/runs', {
      method: 'POST',
      headers: {Accept: 'application/json', Authorization: 'Bearer ' + accessCode},
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Could not start a test run.');
    tokens = data.tokens;
  } catch (error) {
    summary.textContent = error.message;
    button.disabled = false;
    return;
  }

  let passed = 0, failed = 0, userId, groupId;
  const nonce = Date.now().toString(36);
  const email = 'browser-' + nonce + '@example.test';

  async function check(name, fn) {
    const row = document.createElement('li');
    try {
      await fn();
      passed++;
      row.className = 'pass';
      row.textContent = 'PASS · ' + name;
    } catch (error) {
      failed++;
      row.className = 'fail';
      row.textContent = 'FAIL · ' + name + ' · ' + error.message;
    }
    results.append(row);
    summary.textContent = passed + ' passed, ' + failed + ' failed';
  }

  await check('Unauthenticated request returns a SCIM 401', async () => {
    const data = expectStatus(await read('/Users', null), 401);
    requireThat(data.schemas?.includes(errorUrn) && data.status === '401', 'Missing SCIM error envelope');
  });
  await check('ServiceProviderConfig advertises bearer auth, PATCH and filtering', async () => {
    const response = await read('/ServiceProviderConfig');
    const data = expectStatus(response, 200);
    requireThat(response.mediaType?.startsWith('application/scim+json'), 'Unexpected content type ' + response.mediaType);
    requireThat(data.patch.supported && data.filter.supported && data.authenticationSchemes.some(x => x.type === 'oauthbearertoken'), 'Capabilities mismatch');
  });
  await check('Discovery lists User and Group schemas and resource types', async () => {
    const schemas = expectStatus(await read('/Schemas'), 200);
    const types = expectStatus(await read('/ResourceTypes'), 200);
    requireThat(schemas.Resources.some(x => x.id === userUrn) && schemas.Resources.some(x => x.id === groupUrn), 'Schema listing is incomplete');
    requireThat(types.Resources.some(x => new URL(x.endpoint, location.origin).pathname.endsWith('/Users')) && types.Resources.some(x => new URL(x.endpoint, location.origin).pathname.endsWith('/Groups')), 'Resource type listing is incomplete');
  });
  await check('Each bearer token lists only its own tenant users', async () => {
    const a = expectStatus(await read('/Users'), 200);
    const b = expectStatus(await read('/Users', 'b'), 200);
    requireThat(a.Resources.some(x => x.id === 'a-alice') && a.Resources.every(x => !x.id.startsWith('b-')), 'Tenant A list leaked or lost data');
    requireThat(b.Resources.some(x => x.id === 'b-casey') && b.Resources.every(x => !x.id.startsWith('a-')), 'Tenant B list leaked or lost data');
  });
  await check('Case-insensitive userName filter stays in tenant scope', async () => {
    const filter = 'USERNAME eq "alice@example.test" or userName eq "casey@example.test"';
    const data = expectStatus(await read('/Users?filter=' + encodeURIComponent(filter)), 200);
    requireThat(data.Resources.length === 1 && data.Resources[0].id === 'a-alice', 'Unexpected filtered IDs');
  });
  await check('Cross-tenant user GET, PUT, PATCH and DELETE return 404', async () => {
    const path = '/Users/b-casey';
    expectStatus(await read(path), 404);
    expectStatus(await scim('PUT', path, {schemas:[userUrn], userName:'casey@example.test', displayName:'Changed'}), 404);
    expectStatus(await patch(path, [{op:'replace', path:'active', value:false}]), 404);
    expectStatus(await scim('DELETE', path), 404);
    const data = expectStatus(await read(path, 'b'), 200);
    requireThat(data.active && data.displayName === 'Casey', 'Tenant B user changed');
  });
  await check('Cross-tenant group GET and PATCH return 404', async () => {
    expectStatus(await read('/Groups/2'), 404);
    expectStatus(await patch('/Groups/2', [{op:'Remove', path:'members'}]), 404);
    const data = expectStatus(await read('/Groups/2', 'b'), 200);
    requireThat(memberIds(data).includes('b-casey'), 'Tenant B membership changed');
  });
  await check('Create a user with string booleans and Entra role fields', async () => {
    const data = expectStatus(await scim('POST', '/Users', {
      schemas:[userUrn], userName:email, displayName:'Browser User', active:'True',
      emails:[{value:'ignored@example.test'}],
      roles:[{value:'operator', primary:'True', display:'Operator'}, {value:'viewer', display:'Viewer'}],
    }), 201);
    userId = data.id;
    requireThat(data.active === true && data.userName === email && data.roles[1].primary === false, 'Unexpected user attributes or role defaults');
  });
  await check('Pathless Entra PATCH persists false and displayName', async () => {
    const path = '/Users/' + userId;
    expectStatus(await patch(path, [{op:'Replace', value:{ACTIVE:'False', DisplayName:'Patched User'}}]), 200);
    const data = expectStatus(await read(path), 200);
    requireThat(data.active === false && data.displayName === 'Patched User' && data.userName === email, 'PATCH did not preserve the expected attributes');
  });
  await check('Filtered PATCH matches primary eq "True" and mixed-case paths', async () => {
    const path = '/Users/' + userId;
    const updated = expectStatus(await patch(path, [{op:'replace', path:'RoLeS[PrImArY EQ "True"].VaLuE', value:'admin'}]), 200);
    requireThat(updated.roles[0].value === 'admin' && updated.roles[1].value === 'viewer', 'The wrong role changed');
  });
  await check('Unsupported PATCH filter returns SCIM invalidFilter', async () => {
    const data = expectStatus(await patch('/Users/' + userId, [{op:'replace', path:'roles[value co "view"].value', value:'wrong'}]), 400);
    requireThat(data.schemas?.includes(errorUrn) && data.scimType === 'invalidFilter', 'Incorrect SCIM error type');
  });
  await check('PUT preserves omitted active and roles', async () => {
    const data = expectStatus(await scim('PUT', '/Users/' + userId, {schemas:[userUrn], userName:email, displayName:'Replaced User'}), 200);
    requireThat(data.active === false && data.roles.length === 2 && data.displayName === 'Replaced User', 'An omitted field changed');
  });
  await check('Create group with two members', async () => {
    const data = expectStatus(await scim('POST', '/Groups', {
      schemas:[groupUrn], displayName:'Browser group ' + nonce, members:[{value:'a-alice'},{value:'a-bob'}],
    }), 201);
    groupId = data.id;
    requireThat(memberIds(data).length === 2, 'Expected two members');
  });
  await check('Entra Remove value keeps the unlisted member', async () => {
    const data = expectStatus(await patch('/Groups/' + groupId, [{op:'Remove', path:'Members', value:[{Value:'a-alice'}]}]), 200);
    requireThat(memberIds(data).join(',') === 'a-bob', 'Membership after targeted removal was ' + memberIds(data));
  });
  await check('Filtered member removal and subsequent remove-all work', async () => {
    const path = '/Groups/' + groupId;
    const removed = expectStatus(await patch(path, [
      {op:'add', path:'members', value:[{value:'a-alice'}]},
      {op:'remove', path:'MEMBERS[VALUE eq "a-bob"]'},
    ]), 200);
    requireThat(memberIds(removed).join(',') === 'a-alice', 'Filtered removal changed the wrong member');
    const cleared = expectStatus(await patch(path, [{op:'remove', path:'members'}]), 200);
    requireThat(memberIds(cleared).length === 0, 'Remove without a value left members');
  });
  await check('Delete the created group and user, then verify both return 404', async () => {
    for (const path of ['/Groups/' + groupId, '/Users/' + userId]) {
      expectStatus(await scim('DELETE', path), 204);
      expectStatus(await read(path), 404);
    }
  });
  await check('User pagination honours count=1 and startIndex=2', async () => {
    const data = expectStatus(await read('/Users?count=1&startIndex=2'), 200);
    requireThat(data.Resources.length === 1 && data.startIndex === 2,
      'Received ' + data.Resources.length + ' resources with startIndex=' + data.startIndex);
  });
  await check('User count=0 returns totalResults and an empty Resources list', async () => {
    const data = expectStatus(await read('/Users?count=0'), 200);
    requireThat(data.totalResults >= 2 && data.Resources.length === 0,
      'Received ' + data.Resources.length + ' resources, totalResults=' + data.totalResults);
  });
  await check('Individual ResourceType is available at /ResourceTypes/User', async () => {
    const data = expectStatus(await read('/ResourceTypes/User'), 200);
    requireThat(data.id === 'User', 'User ResourceType ID did not match');
  });
  tokens = null;
  button.disabled = false;
  summary.textContent = 'Complete · ' + passed + ' passed, ' + failed + ' failed';
}

document.querySelector('#setup').addEventListener('submit', event => {
  event.preventDefault();
  void run();
});
