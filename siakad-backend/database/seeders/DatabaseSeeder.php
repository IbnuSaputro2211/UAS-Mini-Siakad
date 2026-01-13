<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // Create a sample mahasiswa with default password = NIM (idempotent)
        User::firstOrCreate(
            ['nim' => '20260001'],
            ['name' => 'Test Mahasiswa', 'email' => 'test@example.com', 'role' => 'mahasiswa', 'password' => bcrypt('20260001'), 'must_change_password' => true]
        );

        // Create a demo mahasiswa used by mobile demo login (nim: 676767)
        User::firstOrCreate(
            ['nim' => '676767'],
            ['name' => 'Demo Mahasiswa', 'email' => 'demo676767@example.com', 'role' => 'mahasiswa', 'password' => bcrypt('67676789'), 'must_change_password' => false]
        );

        // Create a sample dosen (idempotent)
        User::firstOrCreate(
            ['nim' => '20260002'],
            ['name' => 'Dosen Contoh', 'email' => 'dosen@example.com', 'role' => 'dosen', 'password' => bcrypt('20260002')]
        );

        // Seed schedules, devices and notification settings for demo
        $this->call(\Database\Seeders\UsersSchedulesSeeder::class);
    }
}
