<?php

namespace App\Http\Controllers;

use App\Jobs\SendPushNotification;
use App\Models\Task;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class TaskController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();

        // If the authenticated user is a mahasiswa, return only tasks that belong to them or group tasks
        if ($user && (($user->role ?? '') === 'mahasiswa')) {
            return Task::where(function($q) use ($user) {
                $q->where('user_id', $user->id)->orWhere('is_group', true);
            })->orderByDesc('created_at')->get();
        }

        // For dosen or unauthenticated requests, return all tasks
        return Task::orderByDesc('created_at')->get();
    }

    public function store(Request $request)
    {
        $user = $request->user();

        // Only 'dosen' users are allowed to create tasks
        if (! $user || ($user->role ?? '') !== 'dosen') {
            abort(403, 'Only dosen can create tasks');
        }

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'due_at' => 'nullable|date',
            'recipient_id' => 'nullable|integer|exists:users,id',
        ]);

        $userId = $data['recipient_id'] ?? Auth::id();
        $task = Task::create(array_merge($data, ['user_id' => $userId]));

        // notify the recipient's devices via queued job
        $recipient = \App\Models\User::find($userId);
        if ($recipient instanceof \App\Models\User) {
            $grouped = $recipient->devices()->get()->groupBy('token_type');
            foreach ($grouped as $tokenType => $group) {
                $tokens = $group->map(fn($d) => data_get($d, 'push_token'))->filter()->values()->toArray();
                if (empty($tokens)) continue;
                $sendType = $tokenType ?? 'fcm';
                SendPushNotification::dispatch($tokens, 'Tugas Baru', $task->title, ['task_id' => $task->id, 'type' => 'task'], $sendType);
            }
        }

        // If a dosen created this task without choosing a specific recipient, broadcast it to all mahasiswa devices
        if (($user->role ?? '') === 'dosen' && empty($data['recipient_id'])) {
            $students = \App\Models\User::where('role', 'mahasiswa')->get();
            $tokensByType = [];
            foreach ($students as $st) {
                foreach ($st->devices()->get() as $d) {
                    $token = data_get($d, 'push_token');
                    if (!$token) continue;
                    $type = $d->token_type ?? 'fcm';
                    $tokensByType[$type][$token] = $token; // dedupe
                }
            }
            foreach ($tokensByType as $type => $map) {
                $tokens = array_values($map);
                if (empty($tokens)) continue;
                SendPushNotification::dispatch($tokens, 'Tugas Baru', $task->title, ['task_id' => $task->id, 'type' => 'task'], $type);
            }

            // Convert the single task into a group task so it counts for mahasiswa via `tasks_for_me` without creating duplicates
            $task->update(['is_group' => true, 'user_id' => null]);
        }

        return response()->json($task, 201);
    }

    public function show(Task $task)
    {
        // Return task details to any authenticated user; index already returns all tasks.
        return $task;
    }

    public function update(Request $request, Task $task)
    {
        // Allow anyone to toggle 'is_done' (mark complete), but only the task owner can change other fields.
        $data = $request->validate([
            'title' => 'nullable|string|max:255',
            'description' => 'nullable|string',
            'due_at' => 'nullable|date',
            'is_done' => 'nullable|boolean',
        ]);

        // If the authenticated user is not the owner, ensure only 'is_done' is being updated.
        if (Auth::id() !== $task->user_id) {
            $allowed = ['is_done'];
            $attempted = array_keys($data);
            $diff = array_diff($attempted, $allowed);
            if (!empty($diff)) {
                abort(403);
            }
        }

        $task->update($data);

        // If recipient marked as done, create submission record if missing and mark lateness
        if (isset($data['is_done']) && $data['is_done'] && Auth::id() === $task->user_id) {
            $submittedAt = \Illuminate\Support\Carbon::now();
            $isLate = false;
            if ($task->due_at) {
                $due = \Illuminate\Support\Carbon::parse($task->due_at);
                if ($submittedAt->greaterThan($due)) $isLate = true;
            }
            \App\Models\TaskSubmission::updateOrCreate(
                ['task_id' => $task->id, 'user_id' => Auth::id()],
                ['submitted_at' => $submittedAt, 'is_late' => $isLate]
            );
        }

        return response()->json($task);
    }

    public function destroy(Task $task)
    {
        $this->authorizeAction($task);

        $task->delete();

        return response()->json(null, 204);
    }

    protected function authorizeAction(Task $task)
    {
        $user = Auth::user();
        // Allow action if the authenticated user is the task owner (recipient) or a dosen
        if ($task->user_id !== ($user->id ?? null) && (($user->role ?? '') !== 'dosen')) {
            abort(403);
        }
    }
}
