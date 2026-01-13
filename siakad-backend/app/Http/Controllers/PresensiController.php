<?php

namespace App\Http\Controllers;

use App\Jobs\SendPushNotification;
use App\Models\Presensi;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class PresensiController extends Controller
{
    public function index(Request $request)
    {
        $user = Auth::user();
        // If the user is a lecturer (dosen), return aggregated totals (for mahasiswa presensi)
        if ($user && ($user->role ?? '') === 'dosen') {
            $date = $request->get('date', now()->toDateString());
            $mahasiswaIds = User::where('role', 'mahasiswa')->pluck('id')->toArray();

            $totalToday = Presensi::whereDate('presensi.created_at', $date)->whereIn('user_id', $mahasiswaIds)->count();
            $uniqueStudentsToday = Presensi::whereDate('presensi.created_at', $date)->whereIn('user_id', $mahasiswaIds)->distinct('user_id')->count('user_id');
            $totalAll = Presensi::whereIn('user_id', $mahasiswaIds)->count();
            $perDay = Presensi::selectRaw('DATE(created_at) as date, count(*) as count')
                ->whereIn('user_id', $mahasiswaIds)
                ->groupBy('date')
                ->orderByDesc('date')
                ->limit(30)
                ->get();

            // Include list of students who presensi on the requested date (with name and last presensi time)
            $studentsToday = Presensi::whereDate('presensi.created_at', $date)
                ->whereIn('user_id', $mahasiswaIds)
                ->join('users', 'users.id', '=', 'presensi.user_id')
                ->selectRaw('presensi.user_id, users.name as name, count(*) as count, max(presensi.created_at) as last_at')
                ->groupBy('presensi.user_id', 'users.name')
                ->get()
                ->map(function ($row) {
                    return [
                        'user_id' => $row->user_id,
                        'name' => $row->name ?? null,
                        'count' => (int) $row->count,
                        'last_at' => $row->last_at,
                    ];
                });

            return response()->json([
                'total_today' => $totalToday,
                'unique_students_today' => $uniqueStudentsToday,
                'total_all' => $totalAll,
                'per_day' => $perDay,
                'students_today' => $studentsToday,
            ]);
        }

        // Default: return presensi records for the authenticated user
        return Presensi::where('user_id', Auth::id())->orderByDesc('created_at')->get();
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'user_id' => 'required|integer|exists:users,id',
            'type' => 'nullable|string',
            'note' => 'nullable|string',
        ]);

        // If the requester is not a dosen, force the user_id to the authenticated user
        $user = Auth::user();
        if (! $user || (($user->role ?? '') !== 'dosen')) {
            $data['user_id'] = Auth::id();
        }

        $presensi = Presensi::create($data);

        // notify the target user via push
        $recipient = User::find($data['user_id']);
        if ($recipient instanceof User) {
            $grouped = $recipient->devices()->get()->groupBy('token_type');
            foreach ($grouped as $tokenType => $group) {
                $tokens = $group->map(fn($d) => data_get($d, 'push_token'))->filter()->values()->toArray();
                if (empty($tokens)) continue;
                $sendType = $tokenType ?? 'fcm';
                SendPushNotification::dispatch($tokens, 'Presensi Baru', $presensi->type ? "Presensi: {$presensi->type}" : 'Presensi baru', ['presensi_id' => $presensi->id, 'type' => 'presensi'], $sendType);
            }
        }

        return response()->json($presensi, 201);
    }
}
