<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('room', function (Blueprint $table) {
            if (!Schema::hasColumn('room', 'last_heartbeat_at')) {
                $table->timestamp('last_heartbeat_at')->nullable();
            }

            if (!Schema::hasColumn('room', 'entry_time')) {
                $table->timestamp('entry_time')->nullable();
            }
        });

        Schema::table('queue_entries', function (Blueprint $table) {
            if (!Schema::hasColumn('queue_entries','created_at')) {
                $table->timestamp('created_at')->nullable();
            }

            if (!Schema::hasColumn('queue_entries','offered_room_id')) {
                $table->foreignId('offered_room_id')->nullable()->constrained('room')->onDelete('set null');
            }
        });
    }

    public function down(): void
    {
        Schema::table('room', function (Blueprint $table) {
            if (Schema::hasColumn('room', 'last_heartbeat_at')) {
                $table->dropColumn('last_heartbeat_at');
            }

            if (Schema::hasColumn('room', 'entry_time')) {
                $table->dropColumn('entry_time');
            }
        });

        Schema::table('queue_entries', function (Blueprint $table) {
            if (Schema::hasColumn('queue_entries','created_at')) {
                $table->dropColumn('created_at');
            }

            if (Schema::hasColumn('queue_entries','offered_room_id')) {
                $table->dropForeign(['offered_room_id']);
                $table->dropColumn('offered_room_id');
            }
        });
    }
};