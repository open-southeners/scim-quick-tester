<?php

namespace App\Schemas;

use Illuminate\Database\Eloquent\Builder;
use OpenSoutheners\LaravelScim\Attributes\ScimSchemaAttribute;
use OpenSoutheners\LaravelScim\Schemas\UserScimSchema;

final readonly class FixtureUserSchema extends UserScimSchema
{
    public function __construct(
        #[ScimSchemaAttribute(modelAttribute: 'email')]
        string $userName,
        #[ScimSchemaAttribute(modelAttribute: 'display_name')]
        public ?string $displayName = null,
        #[ScimSchemaAttribute(modelAttribute: 'enabled')]
        ?bool $active = null,
        #[ScimSchemaAttribute(modelAttribute: 'email', multiValued: true)]
        ?array $emails = null,
        #[ScimSchemaAttribute(modelAttribute: 'stored_roles', multiValued: true)]
        ?array $roles = null,
    ) {
        $this->userName = $userName;
        $this->active = $active;
        $this->emails = $emails;
        $this->roles = $roles;
    }

    public static function query(Builder $query): void
    {
        $query->where('tenant', auth()->id());
    }
}
