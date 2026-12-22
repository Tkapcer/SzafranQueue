<?php

namespace App\Http\Controllers;

use App\Events\QueueUpdated;
use App\Models\QueueEntry;
use App\Models\Room;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class QueueController extends Controller
{
    /*
    private function priorityForUser($user): int
    {
        return (int) $user->role_id === 3 ? 1 : 2;
    }

    private function findMatchingFreeRoom(bool $requiresPiano): ?Room
    {
        $query = Room::where('is_open', true)
            ->where('status', 'free')
            ->orderBy('id');

        if ($requiresPiano) {
            $query->where('has_piano', true);
        }

        return $query->first();
    }
    */

    private function findNextEligibleEntryForRoom(Room $room): ?QueueEntry
    {
        return QueueEntry::where('status', 'waiting')
            ->where(function ($q) use ($room) {
                if (!$room->has_piano) {
                    $q->where('requires_piano', false);
                }
            })
            ->orderBy('priority_level', 'asc')
            ->orderBy('created_at', 'asc')
            ->first();
    }

    private function isUserFirstForRoom(QueueEntry $entry, Room $room): bool
    {
        $first = QueueEntry::where('status', 'waiting')
            ->where(function ($q) use ($room) {
                if (!$room->has_piano) {
                    $q->where('requires_piano', false);
                }
            })
            ->orderBy('priority_level', 'asc')
            ->orderBy('created_at', 'asc')
            ->first();

        return $first && $first->id === $entry->id;
    }

    public function join(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'requires_piano' => 'required|boolean',
        ]);

        $user = $request->user();
        $priority = (int) $user->role_id === 3 ? 1 : 2;

        $entry = DB::transaction(function () use ($user, $validated, $priority) {
            $existing = QueueEntry::where('user_id', $user->id)->lockForUpdate()->first();

            if ($existing) {
                if ($existing->status === 'offered' && $existing->offered_room_id) {
                    Room::where('id', $existing->offered_room_id)
                        ->where('status', 'pending')
                        ->update(['status' => 'free']);
                }

                $existing->delete();
            }

            return QueueEntry::create([
                'user_id' => $user->id,
                'requires_piano' => $validated['requires_piano'],
                'priority_level' => $priority,
                'status' => 'waiting',
                'offered_room_id' => null,
            ]);
        });

        event(new QueueUpdated());

        return response()->json([
            'entry' => $entry,
        ], 201);
    }

    private function expireOfferIfNeeded(QueueEntry $entry): bool
    {
        if ($entry->status !== 'offered' || !$entry->offered_at) {
            return false;
        }

        if ($entry->offered_at->lt(now()->subSeconds(60))) {
            $roomId = $entry->offered_room_id;
            $entry->delete();

            if ($roomId) {
                $room = Room::where('id', $roomId)->lockForUpdate()->first();
                if ($room && $room->status === 'pending') {
                    $nextEntry = $this->findNextEligibleEntryForRoom($room);
                    if ($nextEntry) {
                        $room->update([
                            'status' => 'pending',
                            'pending_user_id' => $nextEntry->user_id,
                            'pending_until' => now()->addMinute(),
                        ]);
                        $nextEntry->update([
                            'status' => 'offered',
                            'offered_room_id' => $room->id,
                            'offered_at' => now(),
                        ]);
                    } else {
                        $room->update([
                            'status' => 'free',
                            'pending_user_id' => null,
                            'pending_until' => null,
                        ]);
                    }
                }
            }

            return true;
        }

        return false;
    }

    private function cleanupExpiredOffers(): void
    {
        $expiredEntries = QueueEntry::where('status', 'offered')
            ->whereNotNull('offered_at')
            ->where('offered_at', '<', now()->subMinute())
            ->lockForUpdate()
            ->get();

        foreach ($expiredEntries as $expired) {
            $roomId = $expired->offered_room_id;
            $expired->delete();

            if ($roomId) {
                $room = Room::where('id', $roomId)->lockForUpdate()->first();
                if ($room && $room->status === 'pending') {
                    $nextEntry = $this->findNextEligibleEntryForRoom($room);
                    if ($nextEntry) {
                        $room->update([
                            'status' => 'pending',
                            'pending_user_id' => $nextEntry->user_id,
                            'pending_until' => now()->addMinute(),
                        ]);
                        $nextEntry->update([
                            'status' => 'offered',
                            'offered_room_id' => $room->id,
                            'offered_at' => now(),
                        ]);
                    } else {
                        $room->update([
                            'status' => 'free',
                            'pending_user_id' => null,
                            'pending_until' => null,
                        ]);
                    }
                }
            }
        }
    }

    public function rejoinEligibility(Request $request)
    {
        $user = $request->user();
        $eligible = cache()->has("queue_rejoin_eligible:{$user->id}");

        return response()->json(['eligible' => $eligible]);
    }

    public function rejoinFirst(Request $request)
    {
        $validated = $request->validate([
            'requires_piano' => 'nullable|boolean',
        ]);

        $user = $request->user();

        // Pobierz i jednorazowo usuń uprawnienie (zapisane w cache przy kick/occupy)
        $eligibility = cache()->pull("queue_rejoin_eligible:{$user->id}");

        if (!$eligibility) {
            return response()->json([
                'message' => 'You are not eligible to return to the front of the queue.',
            ], 403);
        }

        $requiresPiano = (bool) ($validated['requires_piano'] ?? false);
        $priority = (int) $user->role_id === 3 ? '1' : '2';

        $entry = DB::transaction(function () use ($user, $requiresPiano, $priority) {
            $existing = QueueEntry::where('user_id', $user->id)->lockForUpdate()->first();
            if ($existing) {
                if ($existing->status === 'offered' && $existing->offered_room_id) {
                    Room::where('id', $existing->offered_room_id)
                        ->where('status', 'pending')
                        ->update([
                            'status' => 'free',
                            'pending_user_id' => null,
                            'pending_until' => null,
                        ]);
                }
                $existing->delete();
            }

            // Ustaw created_at starsze niż najwcześniejszy wpis z tym samym priorytetem
            $earliestCreatedAt = QueueEntry::where('priority_level', $priority)
                ->orderBy('created_at', 'asc')
                ->value('created_at');

            $firstCreatedAt = $earliestCreatedAt
                ? \Carbon\Carbon::parse($earliestCreatedAt)->subSecond()
                : now();

            return QueueEntry::create([
                'user_id' => $user->id,
                'requires_piano' => $requiresPiano,
                'priority_level' => $priority,
                'status' => 'waiting',
                'offered_room_id' => null,
                'created_at' => $firstCreatedAt,
            ]);
        });

        return response()->json(['entry' => $entry], 201);
    }

    public function status(Request $request): JsonResponse
    {
        $user = $request->user();

        $result = DB::transaction(function () use ($user) {
            $this->cleanupExpiredOffers();

            $entry = QueueEntry::where('user_id', $user->id)->lockForUpdate()->first();
            if (!$entry) {
                return ['in_queue' => false, 'offered_room' => null, 'entry' => null];
            }

            // Sprawdź, czy oferta wygasła
            if ($this->expireOfferIfNeeded($entry)) {
                return [
                    'in_queue' => false,
                    'offered_room' => null,
                    'entry' => null,
                    'expired_reason' => 'offer_expired',
                ];
            }

            // Jeśli ma już aktywną ofertę, sprawdź czy sala nadal jest pending
            if ($entry->status === 'offered' && $entry->offered_room_id) {
                $offeredRoom = Room::where('id', $entry->offered_room_id)->lockForUpdate()->first();
                if ($offeredRoom && $offeredRoom->status === 'pending') {
                    return [
                        'in_queue' => true,
                        'offered_room' => $offeredRoom,
                        'entry' => $entry,
                    ];
                }

                $entry->update(['status' => 'waiting', 'offered_room_id' => null]);
            }

            // Szukamy wolnej sali pasującej do wymogów użytkownika
            $freeRoom = Room::where('is_open', true)
                ->where('status', 'free')
                ->when($entry->requires_piano, fn ($q) => $q->where('has_piano', true))
                ->orderBy('id')
                ->lockForUpdate()
                ->first();

            if ($freeRoom && $this->isUserFirstForRoom($entry, $freeRoom)) {
                $freeRoom->update(['status' => 'pending']);
                $entry->update([
                    'status' => 'offered',
                    'offered_room_id' => $freeRoom->id,
                    'offered_at' => now(),
                ]);

                return [
                    'in_queue' => true,
                    'offered_room' => $freeRoom->fresh(),
                    'entry' => $entry->fresh(),
                ];
            }

            return [
                'in_queue' => true,
                'offered_room' => null,
                'entry' => $entry->fresh(),
            ];
        });

        return response()->json($result);
    }

    public function accept(Request $request): JsonResponse
    {
        $user = $request->user();

        $room = DB::transaction(function () use ($user) {
            $entry = QueueEntry::where('user_id', $user->id)
                ->where('status', 'offered')
                ->lockForUpdate()
                ->first();

            if (!$entry || !$entry->offered_room_id) {
                return null;
            }

            if ($this->expireOfferIfNeeded($entry)) {
                return null;
            }

            $room = Room::where('id', $entry->offered_room_id)->lockForUpdate()->first();
            if (!$room || $room->status !== 'pending') {
                return null;
            }

            $room->update([
                'status' => 'occupied',
                'user_id' => $user->id,
                'entry_time' => now(),
                'last_heartbeat_at' => now(),
            ]);

            $entry->delete();

            return $room->fresh();
        });

        if (!$room) {
            return response()->json(['message' => 'Brak aktywnej oferty sali lub oferta wygasła.'], 422);
        }

        event(new QueueUpdated());

        return response()->json([
            'message' => 'Zaakceptowano salę.',
            'room' => $room,
        ]);
    }

    public function reject(Request $request): JsonResponse
    {
        $user = $request->user();

        $changed = DB::transaction(function () use ($user): bool {
            $entry = QueueEntry::where('user_id', $user->id)->lockForUpdate()->first();
            if (!$entry) {
                return false;
            }

            $roomId = $entry->offered_room_id;
            $entry->delete();

            if ($roomId) {
                $room = Room::where('id', $roomId)->lockForUpdate()->first();
                if ($room && $room->status === 'pending') {
                    $nextEntry = $this->findNextEligibleEntryForRoom($room);
                    if ($nextEntry) {
                        $room->update(['status' => 'pending']);
                        $nextEntry->update([
                            'status' => 'offered',
                            'offered_room_id' => $room->id,
                            'offered_at' => now(),
                        ]);
                    } else {
                        $room->update(['status' => 'free']);
                    }
                }
            }

            return true;
        });

        if ($changed) {
            event(new QueueUpdated());
        }

        return response()->json(['message' => 'Odrzucono propozycję sali.']);
    }
}
