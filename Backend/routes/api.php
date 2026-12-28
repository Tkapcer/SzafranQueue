<?php

use App\Http\Controllers\ApiAuthController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\QueueController;
use App\Http\Controllers\RoomController;
use App\Http\Controllers\RoomOccupancyController;
use App\Http\Controllers\UserController;
use App\Http\Middleware\EnsurePasswordChanged;
use App\Http\Middleware\EnsureUserIsManager;
use Illuminate\Support\Facades\Route;

// Trasy publiczne (nie wymagają tokenu)
Route::post('/login', [ApiAuthController::class, 'login'])->middleware('throttle:5,1'); // rate limiting - 5 prób na minutę
Route::post('/register', [ApiAuthController::class, 'register'])->middleware('throttle:5,10'); // rate limiting - 5 prób na minutę, 10 prób na godzinę
Route::get('/roles', [ApiAuthController::class, 'roles'])->middleware('throttle:30,1'); // rate limiting - 30 prób na minutę

// Trasy chronione (wymagają tokenu w nagłówku)
Route::middleware(['auth:sanctum', 'throttle:120,1', EnsurePasswordChanged::class])->group(function () {
    Route::post('/logout', [ApiAuthController::class, 'logout']);
    Route::post('/rooms/{room}/heartbeat', [RoomOccupancyController::class, 'heartbeat']);

    // Odczyt sal (dla każdego zalogowanego)
    Route::get('/rooms', [RoomController::class, 'index']);
    Route::get('/rooms/{room}', [RoomController::class, 'show']);

    // Akcje użytkownika w sali
    Route::post('/rooms/{room}/occupy', [RoomOccupancyController::class, 'occupy']);
    Route::post('/rooms/{room}/leave', [RoomOccupancyController::class, 'leave']);

    // Kolejka
    Route::post('/queue/join', [QueueController::class, 'join']);
    Route::get('/queue/status', [QueueController::class, 'status']);
    Route::post('/queue/accept', [QueueController::class, 'accept']);
    Route::post('/queue/reject', [QueueController::class, 'reject']);
    Route::get('/queue/rejoin-eligibility', [QueueController::class, 'rejoinEligibility']);
    Route::post('/queue/rejoin-first', [QueueController::class, 'rejoinFirst']);

    // Profil użytkownika
    Route::put('/profile', [ProfileController::class, 'update']);
    Route::put('/profile/password', [ProfileController::class, 'password'])->middleware('throttle:5,1,password'); // rate limiting - 5 prób na minutę

    // Tylko dla Portiera / Managera (role_id === 1)
    Route::middleware(EnsureUserIsManager::class)->group(function () {
        Route::post('/rooms', [RoomController::class, 'store']);
        Route::put('/rooms/{room}', [RoomController::class, 'update']);
        Route::delete('/rooms/{room}', [RoomController::class, 'destroy']);

        Route::get('/users/pending', [UserController::class, 'pending']);
        Route::post('/users/{user}/approve', [UserController::class, 'approve']);
        Route::post('/users/{user}/reject', [UserController::class, 'reject']);
        // Pełny CRUD użytkowników (index, store, show, update, destroy) wewnątrz managera
        Route::apiResource('users', UserController::class);

        // Zarządzanie salami - wyrzucenie użytkownika, wpisanie ręcznie nowego
        Route::post('/rooms/{room}/kick', [RoomController::class, 'kick']);
        Route::post('/rooms/{room}/assign', [RoomController::class, 'assign']);
    });
});

Route::get('/id-cards/{path}', [UserController::class, 'idCard'])
    ->middleware('signed')
    ->name('id-card.show');

Route::get('/health', function () {
    return response()->json([
        'status' => 'ok',
        'message' => 'Backend Laravel działa poprawnie!'
    ]);
});