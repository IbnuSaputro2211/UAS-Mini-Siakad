<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_login_with_nim_and_password()
    {
        $user = User::factory()->create([
            'nim' => '20260010',
            'password' => Hash::make('20260010'),
            'must_change_password' => true,
        ]);

        $response = $this->postJson('/api/auth/login', [
            'nim' => '20260010',
            'password' => '20260010',
        ]);

        $response->assertStatus(200)->assertJsonStructure(['success','token', 'user','force_change_password']);
    }

    public function test_user_can_change_password_and_flag_cleared()
    {
        $user = User::factory()->create([
            'nim' => '20260011',
            'password' => Hash::make('20260011'),
            'must_change_password' => true,
        ]);

        $token = $user->createToken('test')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
        ])->postJson('/api/auth/change-password', [
            'old_password' => '20260011',
            'password' => 'newpassword',
            'password_confirmation' => 'newpassword',
        ]);

        $response->assertStatus(200);

        $this->assertFalse(User::find($user->id)->must_change_password);
    }
}
