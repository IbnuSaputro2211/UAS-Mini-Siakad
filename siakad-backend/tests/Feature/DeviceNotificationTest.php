<?php

namespace Tests\Feature;

use App\Jobs\SendPushNotification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Tests\TestCase;

class DeviceNotificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_device_registration()
    {
        $user = User::factory()->create(['nim' => '20269999']);

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/devices/register', [
            'token' => 'token-abc',
            'token_type' => 'fcm',
            'platform' => 'android',
        ]);

        $response->assertStatus(201)->assertJsonStructure(['device']);
        $this->assertDatabaseHas('devices', ['token' => 'token-abc', 'token_type' => 'fcm']);
    }

    public function test_send_notification_dispatches_job()
    {
        $user = User::factory()->create(['nim' => '20269998']);

        // Create a device to target
        \App\Models\Device::create([
            'user_id' => $user->id,
            'fcm_token' => 'token-dispatch',
            'platform' => 'android',
        ]);

        Bus::fake();

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/notifications/send', [
            'title' => 'Hello',
            'body' => 'Test',
        ]);

        $response->assertStatus(200);

        Bus::assertDispatched(SendPushNotification::class);
    }
}
