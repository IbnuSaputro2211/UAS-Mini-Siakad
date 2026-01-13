<?php

namespace Tests\Feature;

use App\Models\Message;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Tests\TestCase;

class TasksMessagesTest extends TestCase
{
    use RefreshDatabase;

    public function test_create_task_and_notification_dispatched()
    {
        $user = User::factory()->create(['nim' => '20260101', 'role' => 'dosen']);

        // create a device to receive the push
        \App\Models\Device::create(['user_id' => $user->id, 'token' => 'token-task', 'token_type' => 'expo']);

        Bus::fake();

        $response = $this->actingAs($user, 'sanctum')->postJson('/api/tasks', [
            'title' => 'Tugas A',
            'description' => 'Deskripsi',
        ]);

        $response->assertStatus(201)->assertJsonFragment(['title' => 'Tugas A']);

        Bus::assertDispatched(\App\Jobs\SendPushNotification::class);

        $this->assertDatabaseHas('tasks', ['title' => 'Tugas A']);
    }

    public function test_send_message_and_notification_dispatched()
    {
        $sender = User::factory()->create(['nim' => '20260102']);
        $recipient = User::factory()->create(['nim' => '20260103']);

        // create a device for recipient
        \App\Models\Device::create(['user_id' => $recipient->id, 'token' => 'token-recipient', 'token_type' => 'expo']);

        Bus::fake();

        $response = $this->actingAs($sender, 'sanctum')->postJson('/api/messages', [
            'recipient_id' => $recipient->id,
            'body' => 'Halo',
        ]);

        $response->assertStatus(201)->assertJsonFragment(['body' => 'Halo']);

        Bus::assertDispatched(\App\Jobs\SendPushNotification::class);

        $this->assertDatabaseHas('messages', ['body' => 'Halo']);
    }

    public function test_dosen_creating_task_without_recipient_broadcasts_and_increments_tasks_for_students()
    {
        Bus::fake();

        $dosen = User::factory()->create(['role' => 'dosen']);
        $student = User::factory()->create(['role' => 'mahasiswa']);

        // student device
        \App\Models\Device::create(['user_id' => $student->id, 'token' => 'token-student-1', 'token_type' => 'expo']);

        $response = $this->actingAs($dosen, 'sanctum')->postJson('/api/tasks', [
            'title' => 'Group Task',
            'description' => 'Do this',
        ]);

        $response->assertStatus(201)->assertJsonFragment(['title' => 'Group Task']);

        // Ensure a push job was dispatched and contained the student's token
        Bus::assertDispatched(\App\Jobs\SendPushNotification::class, function ($job) {
            return in_array('token-student-1', $job->tokens);
        });

        // Student should see tasks_for_me increment
        $this->actingAs($student, 'sanctum');
        $resp = $this->getJson('/api/summary');
        $resp->assertStatus(200);
        $this->assertEquals(1, $resp->json()['tasks_for_me']);

        // And the tasks table should contain a single group task (no per-student duplicates)
        $this->assertDatabaseHas('tasks', ['title' => 'Group Task', 'is_group' => 1]);
        $this->assertEquals(1, \App\Models\Task::where('title', 'Group Task')->count());
    }
}
