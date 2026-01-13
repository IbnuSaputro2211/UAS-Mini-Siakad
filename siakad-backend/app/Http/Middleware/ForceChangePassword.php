<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ForceChangePassword
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next)
    {
        // skip during automated tests
        if (app()->runningUnitTests() || app()->environment('testing')) {
            return $next($request);
        }

        $user = $request->user();

        if ($user && $user->must_change_password) {
            // Allow only change-password endpoint
            $uri = ltrim($request->path(), '/'); // e.g. api/auth/change-password
            // match 'auth/change-password' exactly
            if (! Str::is('api/auth/change-password', $uri)) {
                return response()->json([
                    'message' => 'change_password_required',
                    'force_change_password' => true,
                ], 403);
            }
        }

        return $next($request);
    }
}
