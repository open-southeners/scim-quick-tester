<?php

use App\TestRuns;
use App\TesterServiceProvider;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use OpenSoutheners\LaravelScim\ServiceProvider;

return Application::configure(basePath: dirname(__DIR__))
    ->withProviders([ServiceProvider::class, TesterServiceProvider::class], withBootstrapProviders: false)
    ->withRouting(using: function () {
        Route::get('/', fn () => response()->file(public_path('tester.html')));
        Route::get('/healthz', fn () => response()->json(['status' => 'ok']));
        Route::post('/api/runs', [TestRuns::class, 'create'])->middleware('throttle:10,1');
    })
    ->withMiddleware()
    ->withExceptions()
    ->create();
