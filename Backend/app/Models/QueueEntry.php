<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QueueEntry extends Model
{
    protected $table = 'queue_entries';

    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'requires_piano',
        'priority_level',
        'status',
        'offered_at',
        'created_at',
        'offered_room_id',
    ];

    protected $casts = [
        'requires_piano' => 'boolean',
        'offered_at' => 'datetime',
        'created_at' => 'datetime',
    ];

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * @return BelongsTo<Room, $this>
     */
    public function offeredRoom(): BelongsTo
    {
        return $this->belongsTo(Room::class, 'offered_room_id');
    }
}
