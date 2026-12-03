<?php

namespace App;

use App\Models\FixtureGroup;
use App\Models\FixtureUser;
use App\Schemas\FixtureGroupSchema;
use App\Schemas\FixtureUserSchema;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use OpenSoutheners\LaravelScim\Enums\ScimAuthenticationScheme;
use OpenSoutheners\LaravelScim\Repository;
use OpenSoutheners\LaravelScim\Support\SCIM;

final class TesterServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        config([
            'app.debug' => false,
            'cache.default' => 'file',
            'database.default' => 'sqlite',
            'database.connections.sqlite.database' => ':memory:',
            'database.connections.sqlite.foreign_key_constraints' => true,
            'scim.middleware' => [MockBearer::class],
            'scim.external_id_column' => 'external_id',
        ]);
    }

    public function boot(): void
    {
        if ($origin = env('APP_URL', env('RENDER_EXTERNAL_URL'))) {
            URL::useOrigin($origin);
            URL::forceScheme(parse_url($origin, PHP_URL_SCHEME));
        }

        SCIM::authenticationSchemes(ScimAuthenticationScheme::OAuthBearerToken);

        $repository = app(Repository::class);
        $repository->add(FixtureUser::class, FixtureUserSchema::class, SCIM::schemaUri('User'));
        $repository->add(FixtureGroup::class, FixtureGroupSchema::class, SCIM::schemaUri('Group'));

        Gate::before(fn ($user) => in_array($user->getAuthIdentifier(), [1, 2], true));
        Event::listen('scim.model.creating: '.FixtureUser::class, function (FixtureUser $model) {
            $model->id = 'test-'.bin2hex(random_bytes(6));
            $model->tenant = auth()->id();
        });
        Event::listen('scim.model.creating: '.FixtureGroup::class, function (FixtureGroup $model) {
            $model->tenant = auth()->id();
        });
    }
}
