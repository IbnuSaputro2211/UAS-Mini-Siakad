<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExpoDeviceTest extends TestCase
{
    use RefreshDatabase;

    public function test_register_expo_token()
    {
        $user = User::factory()->create(['nim' => '20269997']);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/devices/register', [
            'token' => 'ExponentPushToken[abc123]',
            'token_type' => 'expo',
            'platform' => 'expo',
        ]);

        $response->assertStatus(201)->assertJsonStructure(['device']);

        $this->assertDatabaseHas('devices', ['token' => 'ExponentPushToken[abc123]', 'token_type' => 'expo']);
    }
}
