<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeviceRegistrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_device_registers_and_upserts()
    {
        $user = User::factory()->create();

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/devices/register', [
                'token' => 'expo-token-abc',
                'platform' => 'android',
                'token_type' => 'expo',
            ])
            ->assertStatus(201)
            ->assertJsonStructure(['device' => ['id', 'user_id', 'token', 'platform', 'token_type']]);

        $this->assertDatabaseHas('devices', ['token' => 'expo-token-abc', 'user_id' => $user->id]);

        // Re-register same token should not create duplicates
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/devices/register', [
                'token' => 'expo-token-abc',
                'platform' => 'android',
                'token_type' => 'expo',
            ])
            ->assertStatus(201);

        $this->assertDatabaseCount('devices', 1);
    }
}
