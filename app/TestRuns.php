<?php

namespace App;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PDO;
use Throwable;

final class TestRuns
{
    public function create(Request $request): JsonResponse
    {
        $accessKey = config('tester.access_key');
        abort_unless(is_string($accessKey) && strlen($accessKey) >= 24, 503, 'Tester access is not configured.');
        abort_unless(hash_equals($accessKey, $request->bearerToken() ?? ''), 401, 'Enter a valid tester access code.');

        $directory = $this->directory();
        if (! is_dir($directory) && ! mkdir($directory, 0700, true) && ! is_dir($directory)) {
            abort(503);
        }

        $lock = fopen($directory.'/.run-lock', 'c');
        abort_unless($lock && flock($lock, LOCK_EX), 503);
        try {
            $active = 0;
            foreach (glob($directory.'/*.json') ?: [] as $file) {
                $run = $this->readRun($file);
                if (($run['expiresAt'] ?? 0) <= time()) {
                    @unlink(substr($file, 0, -5).'.sqlite');
                    @unlink($file);
                } else {
                    $active++;
                }
            }
            abort_if($active >= config('tester.max_active_runs'), 429, 'All test slots are in use. Try again after a run expires.');

            $id = bin2hex(random_bytes(16));
            $expiresAt = time() + 60 * config('tester.run_lifetime_minutes');
            $tokens = [
                'a' => $id.'.'.bin2hex(random_bytes(32)),
                'b' => $id.'.'.bin2hex(random_bytes(32)),
            ];
            $path = $directory.'/'.$id;
            try {
                $database = new PDO('sqlite:'.$path.'.sqlite');
                $database->exec(file_get_contents(database_path('fixtures.sql')));
                $database = null;

                $manifest = json_encode([
                    'expiresAt' => $expiresAt,
                    'hashes' => array_map(fn ($token) => hash('sha256', $token), $tokens),
                ], JSON_THROW_ON_ERROR);
                abort_unless(file_put_contents($path.'.json', $manifest) !== false, 503);
            } catch (Throwable $exception) {
                @unlink($path.'.sqlite');
                @unlink($path.'.json');
                throw $exception;
            }
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }

        return response()->json(['expiresAt' => $expiresAt, 'tokens' => $tokens], 201, ['Cache-Control' => 'no-store']);
    }

    public function tenant(?string $token): ?int
    {
        if (! $token || ! preg_match('/^([a-f0-9]{32})\.[a-f0-9]{64}$/D', $token, $parts)) {
            return null;
        }

        $path = $this->directory().'/'.$parts[1];
        $run = $this->readRun($path.'.json');
        if (($run['expiresAt'] ?? 0) <= time() || ! is_file($path.'.sqlite')) {
            return null;
        }

        $hash = hash('sha256', $token);
        $tenant = match (true) {
            hash_equals($run['hashes']['a'] ?? '', $hash) => 1,
            hash_equals($run['hashes']['b'] ?? '', $hash) => 2,
            default => null,
        };

        if ($tenant !== null) {
            config(['database.connections.sqlite.database' => $path.'.sqlite']);
            DB::purge('sqlite');
        }

        return $tenant;
    }

    private function directory(): string
    {
        return storage_path('app/scim-runs');
    }

    private function readRun(string $path): array
    {
        $raw = @file_get_contents($path);

        return $raw === false ? [] : (json_decode($raw, true) ?? []);
    }
}
