<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;
use App\Models\User;
use App\Models\Message;
use App\Models\Task;
use App\Models\Presensi;
use Laravel\Sanctum\Sanctum;

class SummaryTest extends TestCase
{
    use RefreshDatabase;

    public function test_summary_counts_include_tasks_messages_and_presensi()
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user, ['*']);

        // create 2 undone tasks for this user and 1 undone task assigned by another user
        Task::create(['user_id' => $user->id, 'title' => 't1', 'is_done' => false]);
        Task::create(['user_id' => $user->id, 'title' => 't2', 'is_done' => false]);
        $other = User::factory()->create();
        Task::create(['user_id' => $other->id, 'title' => 't3', 'is_done' => false]);

        // create regular message and academic message
        Message::create(['sender_id' => $user->id, 'recipient_id' => $user->id, 'title' => 'm1', 'body' => 'b', 'is_read' => false, 'is_academic' => false]);
        Message::create(['sender_id' => $user->id, 'recipient_id' => $user->id, 'title' => 'm2', 'body' => 'b', 'is_read' => false, 'is_academic' => true]);

        // create presensi for today
        Presensi::create(['user_id' => $user->id, 'type' => 'kuliah', 'note' => 'test']);

        $resp = $this->getJson('/api/summary');
        $resp->assertStatus(200);
        $data = $resp->json();

        $this->assertEquals(3, $data['tasks_undone']);
        $this->assertEquals(2, $data['messages_unread']);
        $this->assertEquals(1, $data['messages_academic_unread']);
        $this->assertEquals(1, $data['presensi_new']);
    }

    public function test_creating_academic_message_reflects_in_summary()
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user, ['*']);

        $payload = ['recipient_id' => $user->id, 'title' => 'X', 'body' => 'Y', 'is_academic' => true];
        $this->postJson('/api/messages', $payload)->assertStatus(201);

        $resp = $this->getJson('/api/summary');
        $resp->assertStatus(200);
        $this->assertEquals(1, $resp->json()['messages_academic_unread']);
    }
}

