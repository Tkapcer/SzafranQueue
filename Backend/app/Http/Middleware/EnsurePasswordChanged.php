<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePasswordChanged
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && $user->must_change_password) {
            $allowedPaths = [
                'api/logout',
                'api/profile/password',
            ];

            $path = ltrim($request->path(), '/');

            if (!in_array($path, $allowedPaths, true)) {
                return response()->json([
                    'message' => 'Password change is required before accessing this resource.',
                    'code' => 'PASSWORD_CHANGE_REQUIRED',
                    'must_change_password' => true,
                ], 403);
            }
        }

        return $next($request);
    }
}