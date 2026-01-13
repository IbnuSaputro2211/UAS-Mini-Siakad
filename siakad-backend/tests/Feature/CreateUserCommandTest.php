<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

class CreateUserCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_creates_user_with_provided_password()
    {
        Artisan::call('user:create', ['nim' => '2021001', 'email' => 'test@example.com', '--name' => 'Test User', '--password' => 'secret123', '--role' => 'mahasiswa']);

        $this->assertDatabaseHas('users', ['nim' => '2021001', 'email' => 'test@example.com', 'name' => 'Test User', 'role' => 'mahasiswa']);

        $user = User::where('email', 'test@example.com')->first();
        $this->assertNotNull($user);
        $this->assertTrue(Hash::check('secret123', $user->password));
    }

    public function test_generate_password_option_creates_user()
    {
        Artisan::call('user:create', ['nim' => '2021002', 'email' => 'gen@example.com', '--name' => 'Gen User', '--generate' => true]);

        $this->assertDatabaseHas('users', ['nim' => '2021002', 'email' => 'gen@example.com']);
    }
}
