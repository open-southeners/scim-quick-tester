<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

final class FixtureGroup extends Model
{
    protected $table = 'groups';

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(FixtureUser::class, 'group_user', 'group_id', 'user_id');
    }
}
