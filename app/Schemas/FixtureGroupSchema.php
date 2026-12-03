<?php

namespace App\Schemas;

use Illuminate\Database\Eloquent\Builder;
use OpenSoutheners\LaravelScim\Attributes\ScimSchemaAttribute;
use OpenSoutheners\LaravelScim\GroupMember;
use OpenSoutheners\LaravelScim\Schemas\GroupScimSchema;

final readonly class FixtureGroupSchema extends GroupScimSchema
{
    public function __construct(
        #[ScimSchemaAttribute(modelAttribute: 'name')]
        string $displayName,
        /** @var null|array<GroupMember> */
        #[ScimSchemaAttribute(modelRelationship: 'members', multiValued: true)]
        ?array $members = null,
    ) {
        $this->displayName = $displayName;
        $this->members = $members;
    }

    public static function query(Builder $query): void
    {
        $query->where('tenant', auth()->id());
    }
}
