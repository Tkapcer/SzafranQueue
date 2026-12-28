<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

class RolesTableSeeder extends Seeder
{
    public function run(): void
    {
        DB::table('roles')->insertOrIgnore([
            ['name' => 'manager', 'alias' => 'Zarządca', 'is_selectable' => false],
            ['name' => 'student', 'alias' => 'Student', 'is_selectable' => true],
            ['name' => 'lecturer', 'alias' => 'Wykładowca', 'is_selectable' => true],
        ]);

        $managerRoleId = Role::where('name', 'manager')->value('id');

        $email = env('SEED_ADMIN_EMAIL', 'admin@example.com');
        $password = env('SEED_ADMIN_PASSWORD');

        if (!is_string($password) || $password === '') {
            throw new RuntimeException('Brak wymaganego hasła SEED_ADMIN_PASSWORD w .env.');
        }

        User::firstOrCreate(
            ['email' => $email],
            [
                'name' => env('SEED_ADMIN_NAME', 'Admin'),
                'surname' => env('SEED_ADMIN_SURNAME', 'Admin'),
                'password' => Hash::driver('argon2id')->make($password),
                'role_id' => $managerRoleId,
                'is_approved' => true,
                'must_change_password' => true,
            ]
        );
    }
}