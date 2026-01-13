<?php

namespace App\Http\Controllers;

use App\Models\Message;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\Request;

class SummaryController extends Controller
{
    public function index(Request $request)
    {
        // Ensure Intelephense understands the type of $user
        /** @var User|null $user */
        $user = $request->user();
        $userId = $user?->id ?? null;

        // Count all undone tasks across the system so the dashboard reflects total undone tasks
        $tasksUndone = Task::where('is_done', false)->count();
        // Per-user undone tasks: include group tasks for mahasiswa (is_group=true)
        $tasksForMe = Task::where('is_done', false)
            ->when($userId, function ($q) use ($userId, $user) {
                // If user is a mahasiswa, include group tasks (is_group = true)
                if (($user->role ?? '') === 'mahasiswa') {
                    return $q->where(function ($sub) use ($userId) {
                        $sub->where('user_id', $userId)->orWhere('is_group', true);
                    });
                }

                // otherwise, only tasks explicitly assigned to the user
                return $q->where('user_id', $userId);
            })->count();
        $messagesUnread = Message::where('recipient_id', $userId)->where('is_read', false)->count();
        $messagesAcademicUnread = Message::where('recipient_id', $userId)->where('is_read', false)->where('is_academic', true)->count();

        // Presensi: count presensi items created in last 24 hours for this user
        $presensiNew = \App\Models\Presensi::where('user_id', $userId)->where('created_at', '>=', now()->subDay())->count();

        // IPK placeholder (compute if grade model exists)
        $ipk = 0;

        return response()->json([
            'tasks_undone' => $tasksUndone,
            'tasks_for_me' => $tasksForMe,
            'messages_unread' => $messagesUnread,
            'messages_academic_unread' => $messagesAcademicUnread,
            'presensi_new' => $presensiNew,
            'ipk' => $ipk,
        ]);
    }
}
