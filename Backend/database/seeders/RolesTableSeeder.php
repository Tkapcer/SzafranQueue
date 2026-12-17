<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use App\Models\Role;
use App\Models\User;

class RolesTableSeeder extends Seeder
{
    public function run(): void
    {
        DB::table('roles')->insert([
            ['name' => 'manager', 'alias' => 'Zarządca', 'is_selectable' => false],
            ['name' => 'student', 'alias' => 'Student', 'is_selectable' => true],
            ['name' => 'lecturer', 'alias' => 'Wykładowca', 'is_selectable' => true],
        ]);

        $managerRoleId = Role::where('name', 'manager')->value('id');

        User::create([
            'name' => 'Admin',
            'surname' => 'Admin',
            'email' => 'account@example.com',
            'password' => Hash::driver('argon2id')->make('Haslo1'),
            'role_id' => $managerRoleId,
            'is_approved' => true,
        ]);
    }
}