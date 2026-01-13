<?php

namespace App\Http\Controllers;

use App\Jobs\SendPushNotification;
use App\Models\Device;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function send(Request $request)
    {
        $data = $request->validate([
            'title' => 'required|string',
            'body' => 'nullable|string',
            'data' => 'nullable|array',
            'target_user_id' => 'nullable|integer',
        ]);

        // Group tokens by token_type so we can route to the correct sender
        $query = Device::query();

        if (! empty($data['target_user_id'])) {
            $query->where('user_id', $data['target_user_id']);
        }

        $devices = $query->get();

        if ($devices->isEmpty()) {
            return response()->json(['success' => 0, 'failure' => 0]);
        }

        $grouped = $devices->groupBy('token_type');

        foreach ($grouped as $type => $group) {
            $tokens = $group->map(fn($d) => data_get($d, 'push_token'))->filter()->values()->toArray();

            if (! empty($tokens)) {
                // Job will route based on token_type
                SendPushNotification::dispatch($tokens, $data['title'], $data['body'] ?? null, $data['data'] ?? [], $type);
            }
        }

        return response()->json(['message' => 'Notification queued']);
    }
}
