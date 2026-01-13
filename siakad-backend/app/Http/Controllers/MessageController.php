<?php

namespace App\Http\Controllers;

use App\Jobs\SendPushNotification;
use App\Models\Message;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class MessageController extends Controller
{
    public function index(Request $request)
    {
        // messages where user is recipient
        return Message::where('recipient_id', Auth::id())->orderByDesc('created_at')->get();
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'recipient_id' => 'required|integer|exists:users,id',
            'title' => 'nullable|string|max:255',
            'body' => 'required|string',
            'is_academic' => 'nullable|boolean',
        ]);

        $message = Message::create(array_merge($data, ['sender_id' => Auth::id()]));

        // push notification to recipient
        $recipient = User::find($data['recipient_id']);

        // determine notification semantic type and title
        $notifType = !empty($data['is_academic']) ? 'pesan_akademik' : 'pesan_dosen';
        $notifTitle = $notifType === 'pesan_akademik' ? 'Pesan Akademik' : 'Pesan Dosen';

        // Group recipient devices by token_type and dispatch per type to ensure tokens are sent via the correct provider
        if ($recipient instanceof User) {
            $grouped = $recipient->devices()->get()->groupBy('token_type');

            foreach ($grouped as $tokenType => $group) {
                $tokens = $group->map(fn($d) => data_get($d, 'push_token'))->filter()->values()->toArray();
                if (empty($tokens)) continue;

                // treat null token_type as 'fcm' (legacy/default)
                $sendType = $tokenType ?? 'fcm';

                SendPushNotification::dispatch($tokens, $notifTitle, $message->title ?? 'Pesan', ['message_id' => $message->id, 'type' => $notifType], $sendType);
            }
        }

        return response()->json($message, 201);
    }

    public function show(Message $message)
    {
        if ($message->recipient_id !== Auth::id() && $message->sender_id !== Auth::id()) {
            abort(403);
        }

        return $message;
    }

    // Return a conversation thread between the authenticated user and another user
    public function conversation($otherUserId)
    {
        $userId = Auth::id();

        $msgs = Message::where(function ($q) use ($userId, $otherUserId) {
            $q->where('sender_id', $userId)->where('recipient_id', $otherUserId);
        })->orWhere(function ($q) use ($userId, $otherUserId) {
            $q->where('sender_id', $otherUserId)->where('recipient_id', $userId);
        })->orderByDesc('created_at')->get();

        return $msgs;
    }

    public function update(Request $request, Message $message)
    {
        if ($message->recipient_id !== Auth::id()) {
            abort(403);
        }

        $data = $request->validate([
            'is_read' => 'nullable|boolean',
        ]);

        $message->update($data);

        return response()->json($message);
    }

    // Mark all messages from a conversation (other user) as read for the current user
    public function markConversationRead(Request $request)
    {
        $data = $request->validate([
            'other_user_id' => 'required|integer|exists:users,id',
        ]);

        $count = Message::where('sender_id', $data['other_user_id'])
            ->where('recipient_id', Auth::id())
            ->where('is_read', false)
            ->update(['is_read' => true]);

        return response()->json(['updated' => $count]);
    }

    public function destroy(Message $message)
    {
        if ($message->sender_id !== Auth::id()) {
            abort(403);
        }

        $message->delete();

        return response()->json(null, 204);
    }
}
