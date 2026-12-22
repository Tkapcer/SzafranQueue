<?php

namespace App\Http\Controllers;

use App\Events\QueueUpdated;
use App\Models\Room;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RoomController extends Controller
{
    /**
     * @return Collection<int, Room>
     */
    public function index(Request $request): Collection
    {
        $this->releaseExpiredRooms();

        $user = $request->user();

        // Tylko id i role_id, żeby nie wysyłać reszty danych użytkownika
        $query = Room::with('currentUser:id,role_id');

        // Portier widzi wszystkie sale
        if ($user && $user->role_id == 1) {
            return $query->get();
        }

        // Pozostali widzą tylko otwarte sale
        return $query->where('is_open', true)->get();
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()?->role_id === 1, 403, 'Forbidden');

        $validated = $request->validate([
            'number' => 'required|string|unique:room,number',
            'has_piano' => 'boolean',
            'is_open' => 'boolean',
        ]);

        $room = Room::create($validated);

        event(new QueueUpdated());

        return response()->json($room, 201);
    }

    public function show(Room $room): Room
    {
        $this->releaseExpiredRooms();

        return $room->refresh()->load('currentUser:id,role_id');
    }

    public function update(Request $request, Room $room): JsonResponse
    {
        $validated = $request->validate([
            'number' => 'required|string|unique:room,number,' . $room->id,
            'has_piano' => 'boolean',
            'is_open' => 'boolean',
        ]);

        event(new QueueUpdated());

        $room->update($validated);

        return response()->json($room);
    }

    public function destroy(Room $room): JsonResponse
    {
        $room->delete();

        event(new QueueUpdated());

        return response()->json(['message' => 'Room deleted successfully']);
    }

    // metody kick i assign do zarządzania użytkownikami w salach
    public function kick(Request $request, Room $room): JsonResponse
    {
        abort_unless($request->user()?->role_id === 1, 403, 'Forbidden');

        if ($room->user_id && $room->currentUser?->role_id === 2 && $room->entry_time) {
            $minutesOccupied = now()->diffInMinutes($room->entry_time);
            if ($minutesOccupied < 15) {
                cache()->put("queue_rejoin_eligible:{$room->user_id}", [
                    'room_id' => $room->id,
                    'expires_at' => now()->addMinutes(15)->timestamp,
                ], now()->addMinutes(15));
            }
        }

        $room->update([
            'status' => 'free',
            'user_id' => null,
            'entry_time' => null,
            'last_heartbeat_at' => null,
            'pending_user_id' => null,
            'pending_until' => null,
        ]);

        event(new QueueUpdated());

        return response()->json(['message' => 'User kicked from room successfully']);
    }

    public function assign(Request $request, Room $room): JsonResponse
    {
        abort_unless($request->user()?->role_id === 1, 403, 'Forbidden');

        $validated = $request->validate([
            'user_id' => 'required|exists:users,id',
        ]);

        $room->update([
            'status' => 'occupied',
            'user_id' => $validated['user_id'],
            'entry_time' => now(),
            'last_heartbeat_at' => now(),
            'pending_user_id' => null,
            'pending_until' => null,
        ]);

        event(new QueueUpdated());

        return response()->json(['message' => 'User assigned to room successfully']);
    }

    private function releaseExpiredRooms(): void
    {
        $releasedCount = Room::where('status', 'occupied')
            ->where(function ($query) {
                $query->where('last_heartbeat_at', '<', now()->subSeconds(90))
                    ->orWhere(function ($sub) {
                        $sub->whereHas('currentUser', fn($u) => $u->where('role_id', 2))
                            ->where('entry_time', '<', now()->subHours(2));
                    });
            })
            ->update([
                'status' => 'free',
                'user_id' => null,
                'entry_time' => null,
                'last_heartbeat_at' => null,
            ]);

        if ($releasedCount > 0) {
            event(new QueueUpdated());
        }
    }
}
