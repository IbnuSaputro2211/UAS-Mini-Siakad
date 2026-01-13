<?php

namespace App\Http\Controllers;

use App\Models\Schedule;
use Illuminate\Http\Request;

use Carbon\Carbon;

class ScheduleController extends Controller
{
    public function index(Request $request)
    {
        // Determine current semester when none provided (e.g., 2026.1 for Jan-Jun)
        $now = Carbon::now();
        $month = (int) $now->format('n');
        $half = $month <= 6 ? '1' : '2';
        $currentSemester = $now->format('Y') . '.' . $half;

        $query = Schedule::query();

        // Batch lookup by ids (e.g., /schedules?ids[]=1&ids[]=2)
        // When ids are provided, apply the same role/kelas filtering rules to avoid leaking schedules
        if ($request->has('ids')) {
            $ids = $request->get('ids');
            if (is_string($ids)) {
                // allow comma separated as well
                $ids = array_filter(array_map('trim', explode(',', $ids)));
            }
            if (!is_array($ids)) {
                $ids = [$ids];
            }
            // cast to ints
            $ids = array_map(fn($i) => intval($i), array_values($ids));

            $query = Schedule::whereIn('id', $ids);

            // If kelas param explicitly provided, use it
            if ($request->has('kelas')) {
                $query->where('kelas', $request->get('kelas'));
            }

            // Role-based filtering when authenticated
            $user = $request->user();
            if ($user && $user->role === 'mahasiswa') {
                $query->where(function ($q) use ($user) {
                    $q->whereNull('kelas')->orWhere('kelas', $user->kelas);
                });
            } elseif ($user && $user->role === 'dosen') {
                $query->where(function ($q) use ($user) {
                    $q->where('dosen', 'like', '%'.$user->name.'%')->orWhereNull('dosen');
                });
            }

            return $query->orderBy('day_of_week')->orderBy('start_time')->get();
        }

        // Default to current semester unless explicitly requested
        if ($request->has('semester')) {
            $query->where('semester', $request->get('semester'));
        } else {
            $query->where(function ($q) use ($currentSemester) {
                $q->where('semester', $currentSemester)->orWhereNull('semester');
            });
        }

        // If kelas param explicitly provided, use it (still supported)
        if ($request->has('kelas')) {
            $query->where('kelas', $request->get('kelas'));
        }

        // By default, do not restrict schedules by authenticated user's role or kelas here.
        // This endpoint is intended to show the full schedule (R & NR) for site-wide calendar views.
        // If per-user filtering is required, the client may pass `kelas` or other params explicitly.

        return $query->orderBy('day_of_week')->orderBy('start_time')->get();
    }

    /**
     * Return schedules for today (by server date)
     */
    public function today(Request $request)
    {
        $now = Carbon::now();
        $dow = (int) $now->dayOfWeek;

        // Determine current semester as in scheduling job
        $month = (int) $now->format('n');
        $half = $month <= 6 ? '1' : '2';
        $currentSemester = $now->format('Y') . '.' . $half;

        $query = Schedule::where('day_of_week', $dow)
            ->where(function ($q) use ($currentSemester) {
                $q->where('semester', $currentSemester)->orWhereNull('semester');
            });

        if ($request->has('kelas')) {
            $query->where('kelas', $request->get('kelas'));
        }


        return $query->orderBy('start_time')->get();
    }

    public function show(Schedule $schedule)
    {
        return $schedule;
    }
}
