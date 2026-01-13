<?php

namespace Tests\Feature;

use App\Models\Task;
use App\Models\TaskSubmission;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class TaskSubmissionTest extends TestCase
{
    use RefreshDatabase;

    public function test_student_can_submit_and_late_flag_set()
    {
        $dosen = User::factory()->create(['role' => 'dosen']);
        $student = User::factory()->create(['role' => 'mahasiswa']);

        // create a task due in the past
        $task = Task::factory()->create([
            'title' => 'Tugas',
            'user_id' => $student->id,
            'due_at' => Carbon::now()->subDay(),
        ]);

        $this->actingAs($student, 'sanctum');

        $resp = $this->postJson("/api/tasks/{$task->id}/submit", []);
        $resp->assertStatus(201);

        $this->assertDatabaseHas('task_submissions', [
            'task_id' => $task->id,
            'user_id' => $student->id,
            'is_late' => true,
        ]);

        // submit on time
        $task2 = Task::factory()->create([
            'title' => 'OnTime',
            'user_id' => $student->id,
            'due_at' => Carbon::now()->addDay(),
        ]);

        $resp2 = $this->postJson("/api/tasks/{$task2->id}/submit", []);
        $resp2->assertStatus(201);

        $this->assertDatabaseHas('task_submissions', [
            'task_id' => $task2->id,
            'user_id' => $student->id,
            'is_late' => false,
        ]);
    }

    public function test_marking_done_creates_submission()
    {
        $dosen = User::factory()->create(['role' => 'dosen']);
        $student = User::factory()->create(['role' => 'mahasiswa']);

        $task = Task::factory()->create([
            'title' => 'T',
            'user_id' => $student->id,
            'due_at' => Carbon::now()->addMinutes(10),
        ]);

        $this->actingAs($student, 'sanctum');
        $resp = $this->patchJson("/api/tasks/{$task->id}", ['is_done' => true]);
        $resp->assertStatus(200);

        $this->assertDatabaseHas('task_submissions', [
            'task_id' => $task->id,
            'user_id' => $student->id,
        ]);
    }

    public function test_file_submission_stores_file()
    {
        \Illuminate\Support\Facades\Storage::fake('public');

        $dosen = User::factory()->create(['role' => 'dosen']);
        $student = User::factory()->create(['role' => 'mahasiswa']);

        $task = Task::factory()->create([
            'title' => 'FileTask',
            'user_id' => $student->id,
            'due_at' => Carbon::now()->addDay(),
        ]);

        $this->actingAs($student, 'sanctum');

        $file = \Illuminate\Http\UploadedFile::fake()->create('homework.pdf', 100);

        $resp = $this->post("/api/tasks/{$task->id}/submit", ['file' => $file]);
        $resp->assertStatus(201);

        $this->assertDatabaseHas('task_submissions', [
            'task_id' => $task->id,
            'user_id' => $student->id,
        ]);

        $submission = TaskSubmission::where('task_id', $task->id)->where('user_id', $student->id)->first();
        $this->assertNotNull($submission->file_path);
        // Use exists and assertTrue to avoid static analysis issues with facade test helpers
        $this->assertTrue(Storage::disk('public')->exists($submission->file_path));
    }

    public function test_dosen_cannot_submit_task()
    {
        $dosen = User::factory()->create(['role' => 'dosen']);
        $student = User::factory()->create(['role' => 'mahasiswa']);

        $task = Task::factory()->create([
            'title' => 'X',
            'user_id' => $student->id,
            'due_at' => Carbon::now()->addDay(),
        ]);

        $this->actingAs($dosen, 'sanctum');
        $resp = $this->postJson("/api/tasks/{$task->id}/submit", []);
        $resp->assertStatus(403);
    }

    public function test_other_student_cannot_submit()
    {
        $dosen = User::factory()->create(['role' => 'dosen']);
        $student = User::factory()->create(['role' => 'mahasiswa']);
        $other = User::factory()->create(['role' => 'mahasiswa']);

        $task = Task::factory()->create([
            'title' => 'X',
            'user_id' => $student->id,
            'due_at' => Carbon::now()->addDay(),
        ]);

        $this->actingAs($other, 'sanctum');
        $resp = $this->postJson("/api/tasks/{$task->id}/submit", []);
        $resp->assertStatus(403);
    }
}
