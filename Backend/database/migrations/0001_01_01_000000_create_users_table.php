<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('alias')->nullable();
            $table->boolean('is_selectable')->default(false);
        });

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('surname');
            $table->string('email')->unique();
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->boolean('is_approved')->default(false);
            $table->boolean('is_active')->default(true);
            $table->foreignId('role_id')->constrained('roles')->onDelete('restrict');
            $table->rememberToken();
            $table->timestamps();
            $table->boolean('must_change_password')->default(false)->after('is_approved');
        });

        Schema::create('paths', function (Blueprint $table) {
            $table->id();
            $table->string('id_card_path');
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
        });

        Schema::create('room', function (Blueprint $table) {
            $table->id();
            $table->string('number');
            $table->boolean('has_piano')->default(false);
            $table->boolean('is_open')->default(false);
            $table->dateTime('entry_time')->nullable();
            $table->foreignId('user_id')->nullable()->constrained('users')->onDelete('set null');
            $table->foreignId('pending_user_id')->nullable()->constrained('users')->onDelete('set null');
            $table->dateTime('pending_until')->nullable();
            $table->enum('status', ['free', 'pending', 'occupied'])->default('free');
            $table->timestamp('last_heartbeat_at')->nullable();
        });

        Schema::create('queue_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->boolean('requires_piano')->default(false);
            // 1 = wykładowca (role_id === 3), 2 = student (role_id === 2)
            $table->unsignedTinyInteger('priority_level')->default(2);
            $table->string('status')->default('waiting'); // 'waiting' | 'offered'
            $table->foreignId('offered_room_id')->nullable()->constrained('room')->nullOnDelete();
            $table->timestamps();

            $table->unique('user_id');
        });

        Schema::create('password_reset_tokens', function (Blueprint $table) {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('sessions', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->foreignId('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('users');
        Schema::dropIfExists('password_reset_tokens');
        Schema::dropIfExists('sessions');
        Schema::dropIfExists('room');
        Schema::dropIfExists('roles');
        Schema::dropIfExists('paths');
        Schema::dropIfExists('queue_entries');
    }
};
