<?php

namespace Tests\Feature;

use Tests\TestCase;
use Illuminate\Foundation\Testing\RefreshDatabase;
use App\Models\User;
use App\Models\Task;

class TasksIndexTest extends TestCase
{
    use RefreshDatabase;

    public function test_tasks_index_returns_all_tasks()
    {
        // make user1 a dosen so they can see all tasks
        $user1 = User::factory()->create(['nim' => 'u1', 'role' => 'dosen']);
        $user2 = User::factory()->create(['nim' => 'u2', 'role' => 'mahasiswa']);

        Task::create(['title' => 'Task User1', 'description' => 'desc1', 'user_id' => $user1->id]);
        Task::create(['title' => 'Task User2', 'description' => 'desc2', 'user_id' => $user2->id]);

        $this->actingAs($user1, 'sanctum')
             ->getJson('/api/tasks')
             ->assertStatus(200)
             ->assertJsonFragment(['title' => 'Task User1'])
             ->assertJsonFragment(['title' => 'Task User2']);
    }

    public function test_mahasiswa_sees_only_their_and_group_tasks()
    {
        $studentA = User::factory()->create(['role' => 'mahasiswa']);
        $studentB = User::factory()->create(['role' => 'mahasiswa']);

        // group task
        Task::create(['title' => 'Group Task', 'description' => 'Group', 'is_group' => true, 'user_id' => null]);

        // personal tasks
        Task::create(['title' => 'A Task', 'description' => 'For A', 'user_id' => $studentA->id]);
        Task::create(['title' => 'B Task', 'description' => 'For B', 'user_id' => $studentB->id]);

        $resp = $this->actingAs($studentA, 'sanctum')->getJson('/api/tasks');
        $resp->assertStatus(200);
        $data = $resp->json();

        // student A should see Group Task and A Task only
        $this->assertCount(2, $data, 'Expected only group + personal tasks for mahasiswa');

        $titles = array_column($data, 'title');
        $this->assertContains('Group Task', $titles);
        $this->assertContains('A Task', $titles);
        $this->assertNotContains('B Task', $titles);
    }
}
