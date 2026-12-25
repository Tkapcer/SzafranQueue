<?php

namespace App\Http\Controllers;

use App\Models\Path;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection as SupportCollection;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class UserController extends Controller
{
    // Pobieranie listy użytkowników
    /**
     * @return Collection<int, User>
     */
    public function index(): Collection
    {
        return User::with('role')->get();
    }

    // Dodawanie nowego użytkownika
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'surname' => 'required|string|max:255',
            'email' => 'required|email|max:255|unique:users,email',
            'password' => 'required|string|min:8|max:72|confirmed',
            'role_id' => 'required|exists:roles,id',
            'is_approved' => 'required|boolean',
            'is_active' => 'required|boolean',
        ]);

        $user = User::create($validated);

        return response()->json($user->load('role'), 201);
    }

    // Pobieranie jednego użytkownika
    public function show(User $user): User
    {
        return $user->load('role');
    }

    // Edycja użytkownika
    public function update(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'surname' => 'required|string|max:255',
            'email' => [
                'required',
                'email',
                'max:255',
                Rule::unique('users', 'email')->ignore($user->id),
            ],
            'password' => 'nullable|string|min:8|max:72|confirmed',
            'role_id' => 'required|exists:roles,id',
            'is_approved' => 'required|boolean',
            'is_active' => 'required|boolean',
        ]);

        // Jeśli hasło nie zostało podane, nie zmieniamy go
        if (empty($validated['password'])) {
            unset($validated['password']);
        }

        $user->update($validated);

        // Wylogowanie użytkownika, jeśli zmienił hasło lub został dezaktywowany
        if (! empty($validated['password']) || ! $user->is_active) {
            $user->tokens()->delete();
        }

        return response()->json($user->fresh()->load('role'));
    }

    // Usuwanie użytkownika
    public function destroy(User $user): JsonResponse
    {
        if ($user->role_id == 1) {
            return response()->json([
                'message' => 'Manager account cannot be deleted.'
            ], 403);
        }

        $user->delete();

        return response()->json([
            'message' => 'User deleted successfully.'
        ]);
    }

    // Pobieranie listy użytkowników oczekujących na zatwierdzenie
    /**
     * @return SupportCollection<int, array{
     *     id: int,
     *     name: string,
     *     surname: string,
     *     email: string,
     *     documents: SupportCollection<int, array{id: int, is_pdf: bool, url: string}>
     * }>
     */
    public function pending(): SupportCollection
    {
        return User::where('is_approved', false)
            ->where('role_id', '!=', 1)
            ->with('paths')
            ->get()
            ->map(fn ($u) => [
                'id' => $u->id,
                'name' => $u->name,
                'surname' => $u->surname,
                'email' => $u->email,
                'documents' => $u->paths->map(fn ($p) => [
                    'id' => $p->id,
                    'url' => URL::temporarySignedRoute(
                        'id-card.show', now()->addMinutes(10), ['path' => $p->id]
                    ),
                ])->values(),
            ]);
    }

    // Pobieranie zdjęcia legitymacji
    public function idCard(Path $path): StreamedResponse
    {
        abort_unless(Storage::exists($path->id_card_path), 404);
        return Storage::response($path->id_card_path);
    }

    // Zatwierdzanie użytkownika
    public function approve(User $user): JsonResponse
    {
        foreach ($user->paths as $p) {
            Storage::delete($p->id_card_path); //usuniecie zdjęcia legitymacji po zatwierdzeniu
        }
        $user->paths()->delete();
        $user->update(['is_approved' => true]);

        return response()->json(['message' => 'ok']);
    }

    // Odrzucanie użytkownika
    public function reject(User $user): JsonResponse
    {
        foreach ($user->paths as $p) {
            Storage::delete($p->id_card_path);
        }
        $user->paths()->delete();
        $user->delete();

        return response()->json(['message' => 'ok']);
    }
}
