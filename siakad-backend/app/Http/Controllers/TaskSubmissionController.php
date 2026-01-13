<?php

namespace App\Http\Controllers;

use App\Models\Task;
use App\Models\TaskSubmission;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Carbon;

class TaskSubmissionController extends Controller
{
    public function store(Request $request, Task $task)
    {
        $user = $request->user();

        // Only mahasiswa (task recipient) is allowed to submit for this task
        if (! $user || ($user->role ?? '') !== 'mahasiswa') {
            abort(403, 'Only mahasiswa can submit tasks');
        }

        if ($task->user_id !== $user->id) {
            abort(403, 'You are not the recipient of this task');
        }

        $data = $request->validate([
            'file' => 'nullable|file|max:10240', // 10MB limit
        ]);

        $fileUrl = null;
        $filePath = null;

        if (isset($data['file'])) {
            $path = $data['file']->storePublicly("tasks/{$task->id}/submissions/{$user->id}", 'public');
            $filePath = $path;
            $fileUrl = url(\Illuminate\Support\Facades\Storage::url($path));
        }

        $submittedAt = Carbon::now();
        $isLate = false;
        if ($task->due_at) {
            $due = Carbon::parse($task->due_at);
            if ($submittedAt->greaterThan($due)) $isLate = true;
        }

        // upsert submission (one per user per task)
        $submission = TaskSubmission::updateOrCreate(
            ['task_id' => $task->id, 'user_id' => $user->id],
            ['submitted_at' => $submittedAt, 'file_path' => $filePath, 'file_url' => $fileUrl, 'is_late' => $isLate]
        );

        return response()->json($submission, 201);
    }

    public function index(Request $request, Task $task)
    {
        $user = $request->user();
        // Only dosen or the owner of the task can list all submissions
        if (! $user || (($user->role ?? '') !== 'dosen' && $user->id !== $task->user_id)) {
            abort(403, 'Only dosen or task owner can view submissions');
        }

        $subs = TaskSubmission::where('task_id', $task->id)->with('user:id,name,role')->get()->map(function ($s) {
            return [
                'id' => $s->id,
                'user_id' => $s->user_id,
                'user_name' => $s->user?->name ?? null,
                'user_role' => $s->user?->role ?? null,
                'submitted_at' => $s->submitted_at,
                'is_late' => (bool) $s->is_late,
                'file_url' => $s->file_url,
            ];
        });

        return response()->json($subs);
    }

    public function show(Request $request, Task $task)
    {
        $user = $request->user();
        $submission = TaskSubmission::where('task_id', $task->id)->where('user_id', $user->id)->first();
        if (! $submission) return response()->json(null, 204);
        return response()->json($submission);
    }
}