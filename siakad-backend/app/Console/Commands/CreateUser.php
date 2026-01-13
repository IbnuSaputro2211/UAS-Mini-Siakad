<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\User;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Hash;

class CreateUser extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'user:create {nim} {email} {--name=} {--password=} {--role=mahasiswa} {--generate}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Create a user for development or testing';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $nim = $this->argument('nim');
        $email = $this->argument('email');
        $name = $this->option('name') ?? "User {$nim}";
        $role = $this->option('role') ?? 'mahasiswa';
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
            // default password is NIM per project conventions
            $password = $nim;
            $mustChange = true;
        }

        $user = User::create([
            'nim' => $nim,
            'email' => $email,
            'name' => $name,
            'password' => Hash::make($password),
            'role' => $role,
            'must_change_password' => $mustChange,
        ]);

        if (!$user) {
            $this->error('Failed to create user.');
            return 1;
        }

        $this->info("Created user {$user->name} (NIM: {$user->nim}, email: {$user->email}, role: {$user->role}).");
        $this->line("Password: {$password}");
        if ($mustChange) {
            $this->line("Note: the password equals the NIM; set `must_change_password` on first login.");
        }

        return 0;
    }
}
