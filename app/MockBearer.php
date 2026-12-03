<?php

namespace App;

use Closure;
use Illuminate\Auth\GenericUser;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

final class MockBearer
{
    public function __construct(private readonly TestRuns $runs)
    {
    }

    public function handle(Request $request, Closure $next)
    {
        $tenant = $this->runs->tenant($request->bearerToken());
        abort_if($tenant === null, 401, 'A current test token is required.', ['WWW-Authenticate' => 'Bearer']);

        $user = new GenericUser(['id' => $tenant]);
        Auth::setUser($user);
        $request->setUserResolver(fn () => $user);

        return $next($request);
    }
}
