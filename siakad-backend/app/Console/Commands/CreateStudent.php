<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\User;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Hash;

class CreateStudent extends Command
{
    protected $signature = 'student:create {nim} {email} {--name=} {--password=} {--generate}';

    protected $description = 'Create a mahasiswa (student) user';

    public function handle(): int
    {
        $nim = $this->argument('nim');
        $email = $this->argument('email');
        $name = $this->option('name') ?? "Student {$nim}";
        $generate = $this->option('generate');

        if (User::where('nim', $nim)->exists()) {
            $this->error("User with NIM {$nim} already exists.");
            return 1;
        }

        if (User::where('email', $email)->exists()) {
            $this->error("User with email {$email} already exists.");
            return 1;
        }

        if ($generate) {
            $password = Str::random(12);
            $mustChange = false;
        } elseif ($this->option('password')) {
            $password = $this->option('password');
            $mustChange = ($password === $nim);
        } else {
            $password = $nim;
            $mustChange = true;
        }

        $user = User::create([
            'nim' => $nim,
            'email' => $email,
            'name' => $name,
            'password' => Hash::make($password),
            'role' => 'mahasiswa',
            'must_change_password' => $mustChange,
        ]);

        if (!$user) {
            $this->error('Failed to create student.');
            return 1;
        }

        $this->info("Created mahasiswa {$user->name} (NIM: {$user->nim}, email: {$user->email}).");
        $this->line("Password: {$password}");
        if ($mustChange) {
            $this->line("Note: password equals NIM; `must_change_password` set to true.");
        }

        return 0;
    }
}
