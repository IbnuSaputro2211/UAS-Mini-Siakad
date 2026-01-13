<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use App\Models\Task;

class ConsolidateGroupTasks extends Command
{
    protected $signature = 'tasks:consolidate-duplicates {--minutes=5}';
    protected $description = 'Consolidate duplicate per-student tasks (created roughly at the same time) into a single group task.';

    public function handle()
    {
        $minutes = (int) $this->option('minutes');
        $this->info("Searching for task groups with identical title/description/due_at created within {$minutes} minutes...");

        // Find potential duplicates by grouping on title, description and due_at
        $groups = Task::selectRaw("title, COALESCE(description, '') as description, COALESCE(due_at, '') as due_at, COUNT(*) as cnt")
            ->groupBy('title', DB::raw("COALESCE(description, '')"), DB::raw("COALESCE(due_at, '')"))
            ->havingRaw('COUNT(*) > 1')
            ->get();

        $consolidated = 0;
        foreach ($groups as $g) {
            $candidates = Task::where('title', $g->title)
                ->where(function($q) use ($g) {
                    $q->whereNull('description')->whereNull('due_at');
                    if ($g->description !== '') {
                        $q->orWhere('description', $g->description);
                    }
                    if ($g->due_at !== '') {
                        $q->orWhere('due_at', $g->due_at);
                    }
                })
                ->orderBy('created_at')
                ->get();

            if ($candidates->count() <= 1) continue;

            // check the spread of created_at
            $first = $candidates->first();
            $last = $candidates->last();
            $diff = $last->created_at->diffInMinutes($first->created_at);
            if ($diff > $minutes) continue; // not duplicates within the time window

            DB::transaction(function() use ($candidates, &$consolidated) {
                // pick the earliest as canonical
                $canonical = $candidates->first();
                // Convert it into a group task
                $canonical->update(['is_group' => true, 'user_id' => null]);

                // delete the rest
                $toDelete = $candidates->slice(1);
                foreach ($toDelete as $t) {
                    $t->delete();
                }

                $consolidated += ($candidates->count() - 1);
            });
        }

        $this->info("Consolidated {$consolidated} duplicate tasks.");

        return 0;
    }
}
