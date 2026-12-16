<?php

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

// Rejestracja z poprawnymi danymi
test('register creates user with correct data', function () {
    $response = $this->postJson('/api/register', registrationPayload([
        'album_number' => '123456',
    ]));

    $response->assertStatus(201)->assertJson(['message' => 'Registration successful']);
    $this->assertDatabaseHas('users', [
        'email' => 'jan@example.com',
        'album_number' => '123456',
    ]);
});

// Nowe konto czeka na zatwierdzenie
test('registered user is not approved by default', function () {
    $this->postJson('/api/register', registrationPayload());

    $user = User::where('email', 'jan@example.com')->first();

    expect($user->is_approved)->toBeFalse();
});

// Błędny e-mail
test('register fails with invalid email', function () {
    $response = $this->postJson('/api/register', registrationPayload([
        'email' => 'not-an-email',
    ]));

    $response->assertStatus(422)->assertJsonValidationErrors(['email']);
    $this->assertDatabaseCount('users', 0);
});

// Zajęty e-mail
test('register fails with already used email', function () {
    $this->postJson('/api/register', registrationPayload([
        'email' => 'jan@example.com',
        'album_number' => '123456',
    ]))->assertStatus(201);

    $response = $this->postJson('/api/register', registrationPayload([
        'email' => 'jan@example.com',
        'album_number' => '654321',
    ]));

    $response->assertStatus(422)->assertJsonValidationErrors(['email']);
    $this->assertDatabaseCount('users', 1);
});

// Student musi podać numer albumu
test('register requires album number for student', function () {
    if (DB::table('roles')->where('id', 2)->doesntExist()) {
        DB::table('roles')->insert([
            'id' => 2,
            'name' => 'Student',
            'alias' => 'student',
            'is_selectable' => true,
        ]);
    }

    $response = $this->postJson('/api/register', registrationPayload([
        'role_id' => 2,
        'album_number' => '',
    ]));

    $response->assertStatus(422)->assertJsonValidationErrors(['album_number']);
    $this->assertDatabaseCount('users', 0);
});

// Zajęty numer albumu
test('register fails with already used album number', function () {
    $this->postJson('/api/register', registrationPayload([
        'email' => 'jan1@example.com',
        'album_number' => '123456',
    ]))->assertStatus(201);

    $response = $this->postJson('/api/register', registrationPayload([
        'email' => 'jan2@example.com',
        'album_number' => '123456',
    ]));

    $response->assertStatus(422)->assertJsonValidationErrors(['album_number']);
    $this->assertDatabaseCount('users', 1);
});

// Spacje wokół numeru albumu nie obchodzą ograniczenia unikalności
test('register trims album number and rejects duplicate with spaces', function () {
    $this->postJson('/api/register', registrationPayload([
        'email' => 'jan1@example.com',
        'album_number' => '123456',
    ]))->assertStatus(201);

    $response = $this->postJson('/api/register', registrationPayload([
        'email' => 'jan2@example.com',
        'album_number' => ' 123456 ',
    ]));

    $response->assertStatus(422)->assertJsonValidationErrors(['album_number']);
    $this->assertDatabaseCount('users', 1);
});

// Wykładowca nie musi podawać numeru albumu (i wielu wykładowców może mieć NULL)
test('register allows lecturer without album number', function () {
    if (DB::table('roles')->where('id', 3)->doesntExist()) {
        DB::table('roles')->insert([
            'id' => 3,
            'name' => 'Wykładowca',
            'alias' => 'lecturer',
            'is_selectable' => true,
        ]);
    }

    $firstResponse = $this->postJson('/api/register', registrationPayload([
        'email' => 'wykladowca1@example.com',
        'role_id' => 3,
        'album_number' => null,
    ]));

    $secondResponse = $this->postJson('/api/register', registrationPayload([
        'email' => 'wykladowca2@example.com',
        'role_id' => 3,
        'album_number' => '',
    ]));

    $firstResponse->assertStatus(201);
    $secondResponse->assertStatus(201);

    $this->assertDatabaseHas('users', [
        'email' => 'wykladowca1@example.com',
        'album_number' => null,
    ]);
    $this->assertDatabaseHas('users', [
        'email' => 'wykladowca2@example.com',
        'album_number' => null,
    ]);
});

// Przód zdjęciem bez tyłu jest odrzucany
test('register requires back photo when front is an image', function () {
    Storage::fake('local');

    $response = $this->withHeader('Accept', 'application/json')
        ->post('/api/register', registrationPayload([
            'id_card_photo_front' => UploadedFile::fake()->create('front.jpg', 100, 'image/jpeg'),
        ]));

    $response->assertStatus(422)->assertJsonValidationErrors(['id_card_photo_back']);
    $this->assertDatabaseCount('users', 0);
});
