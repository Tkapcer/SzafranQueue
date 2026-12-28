<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Laravel\Sanctum\PersonalAccessToken;
use Laravel\Sanctum\TransientToken;

class ProfileController extends Controller
{
    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'email' => ['required', 'email', 'max:255', Rule::unique('users')->ignore($user->id)],
        ]);

        $user->update($data);

        return response()->json($user);
    }

    public function password(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => 'required|current_password:sanctum',
            'password' => 'required|string|min:8|max:72|confirmed|different:current_password',
        ]);

        $user = $request->user();
        $user->update(['password' => $data['password']]);
        $user->update(['must_change_password' => false]);
        /** @var PersonalAccessToken|TransientToken|null $current */
        $current = $user->currentAccessToken();
        $currentId = $current instanceof PersonalAccessToken ? $current->id : null;

        $user->tokens()
            ->when($currentId, fn ($q, $id) => $q->where('id', '!=', $id))
            ->delete();

        return response()->json(['message' => 'Password changed.']);
    }
}
