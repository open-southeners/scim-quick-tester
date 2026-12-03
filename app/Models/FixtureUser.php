<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

final class FixtureUser extends Model
{
    public $incrementing = false;

    protected $table = 'users';

    protected $keyType = 'string';

    protected $casts = ['enabled' => 'boolean', 'stored_roles' => 'array'];
}
