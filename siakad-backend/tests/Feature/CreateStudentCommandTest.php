<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

class CreateStudentCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_create_student_with_default_password_is_nim()
    {
        Artisan::call('student:create', ['nim' => '2024001', 'email' => 'std1@example.com', '--name' => 'Std One']);

        $this->assertDatabaseHas('users', ['nim' => '2024001', 'email' => 'std1@example.com', 'role' => 'mahasiswa']);

        $user = User::where('nim', '2024001')->first();
        $this->assertTrue(Hash::check('2024001', $user->password));
        $this->assertTrue($user->must_change_password);
    }

    public function test_create_student_with_generated_password()
    {
        Artisan::call('student:create', ['nim' => '2024002', 'email' => 'std2@example.com', '--generate' => true]);

        $this->assertDatabaseHas('users', ['nim' => '2024002', 'email' => 'std2@example.com', 'role' => 'mahasiswa']);

        $user = User::where('nim', '2024002')->first();
        $this->assertNotNull($user);
    }
}
