<?php

namespace Tests\Feature;

use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use App\Jobs\SendPushNotification;
use App\Models\User;
use App\Models\Device;
use Illuminate\Support\Str;

class PushRoutingTest extends TestCase
{
    use RefreshDatabase;

    public function test_message_store_dispatches_jobs_per_token_type()
    {
        Bus::fake();

        // create sender and recipient
        $sender = User::create([
            'nim' => 's-' . Str::random(6),
            'name' => 'Sender',
            'email' => 'sender@example.test',
            'password' => bcrypt('password')
        ]);

        $recipient = User::create([
            'nim' => 'r-' . Str::random(6),
            'name' => 'Recipient',
            'email' => 'recipient@example.test',
            'password' => bcrypt('password')
        ]);

        // create devices with different token_type
        Device::create(['user_id' => $recipient->id, 'token' => 'expo-token-1', 'token_type' => 'expo', 'platform' => 'android']);
        Device::create(['user_id' => $recipient->id, 'token' => 'fcm-token-1', 'token_type' => 'fcm', 'platform' => 'android']);

        $this->actingAs($sender, 'sanctum')
             ->postJson('/api/messages', ['recipient_id' => $recipient->id, 'body' => 'Hello'])
             ->assertStatus(201);

        // Two jobs should be dispatched: one per token_type
        Bus::assertDispatchedTimes(SendPushNotification::class, 2);

        Bus::assertDispatched(function (SendPushNotification $job) {
            return in_array($job->type, ['expo', 'fcm']) && is_array($job->tokens) && count($job->tokens) === 1;
        });
    }
}
