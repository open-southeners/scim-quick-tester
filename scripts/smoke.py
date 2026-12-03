import json
import os
import urllib.error
import urllib.request

base = os.environ.get("TESTER_BASE_URL", "http://127.0.0.1:8080")
key = os.environ["SCIM_TESTER_ACCESS_KEY"]
user_schema = "urn:ietf:params:scim:schemas:core:2.0:User"


def request(method, path, token=None, body=None, expected=200):
    headers = {"Accept": "application/json"}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    if body is not None:
        headers["Content-Type"] = "application/scim+json"
    req = urllib.request.Request(
        base + path,
        headers=headers,
        data=json.dumps(body).encode() if body is not None else None,
        method=method,
    )
    try:
        response = urllib.request.urlopen(req, timeout=10)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        payload = response.read()
        assert response.status == expected, (method, path, response.status, payload)
        return json.loads(payload) if payload else None


assert request("GET", "/healthz")["status"] == "ok"
request("POST", "/api/runs", expected=401)
request("GET", "/scim/v2/Users", expected=401)
first = request("POST", "/api/runs", key, expected=201)["tokens"]
second = request("POST", "/api/runs", key, expected=201)["tokens"]
assert request("GET", "/scim/v2/ResourceTypes/User", first["a"])["endpoint"] == "/Users"
page = request("GET", "/scim/v2/Users?startIndex=2&count=1", first["a"])
assert page["startIndex"] == 2 and page["itemsPerPage"] == 1
assert page["Resources"][0]["id"] == "a-bob"
assert request("GET", "/scim/v2/Users?count=0", first["a"])["Resources"] == []
request("GET", "/scim/v2/Users/b-casey", first["a"], expected=404)
assert request("GET", "/scim/v2/Users/b-casey", first["b"])["id"] == "b-casey"
request("GET", "/scim/v2/Groups/2", first["a"], expected=404)
assert request("GET", "/scim/v2/Groups/2", first["b"])["members"][0]["value"] == "b-casey"

user = request("POST", "/scim/v2/Users", first["a"], {
    "schemas": [user_schema],
    "userName": "smoke@example.test",
}, expected=201)
assert request("GET", f"/scim/v2/Users/{user['id']}", first["a"])["userName"] == "smoke@example.test"
request("GET", f"/scim/v2/Users/{user['id']}", first["b"], expected=404)
request("GET", f"/scim/v2/Users/{user['id']}", second["a"], expected=404)
request("DELETE", f"/scim/v2/Users/{user['id']}", first["a"], expected=204)

print("Tester smoke checks passed")
