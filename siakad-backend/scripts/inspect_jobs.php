<?php
require __DIR__ . '/../vendor/autoload.php';
$app = require_once __DIR__ . '/../bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

use Illuminate\Support\Facades\DB;
$jobs = DB::table('jobs')->get();
echo "jobs: " . $jobs->count() . "\n";
foreach ($jobs as $j) {
    echo "id={$j->id} queue={$j->queue} attempt={$j->attempts} payload=" . substr($j->payload, 0, 200) . "\n";
}
