<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;

Route::post('auth/login', [AuthController::class, 'login']);
Route::post('auth/register', [AuthController::class, 'register']);

Route::middleware(['auth:sanctum', \App\Http\Middleware\ForceChangePassword::class])->group(function () {
    Route::post('auth/logout', [AuthController::class, 'logout']);
    Route::get('me', [AuthController::class, 'me']);
    Route::post('auth/change-password', [AuthController::class, 'changePassword']);

    // Profile
    Route::get('profile', [\App\Http\Controllers\ProfileController::class, 'me']);
    Route::post('profile', [\App\Http\Controllers\ProfileController::class, 'update']);

    // Device registration
    Route::post('devices/register', [\App\Http\Controllers\DeviceController::class, 'register']);
    Route::post('devices/unregister', [\App\Http\Controllers\DeviceController::class, 'unregister']);

    // Notifications (queued sending)
    Route::post('notifications/send', [\App\Http\Controllers\NotificationController::class, 'send']);

    // Scheduled classes / calendar
    Route::get('schedules', [\App\Http\Controllers\ScheduleController::class, 'index']);
    Route::get('schedules/today', [\App\Http\Controllers\ScheduleController::class, 'today']);
    Route::get('schedules/{schedule}', [\App\Http\Controllers\ScheduleController::class, 'show']);

    // Presensi
    Route::get('presensi', [\App\Http\Controllers\PresensiController::class, 'index']);
    Route::post('presensi', [\App\Http\Controllers\PresensiController::class, 'store']);

    // Notification settings
    Route::get('notification-settings', [\App\Http\Controllers\NotificationSettingController::class, 'index']);
    Route::post('notification-settings', [\App\Http\Controllers\NotificationSettingController::class, 'update']);

    // Users - list for selecting message recipient
    Route::get('users', function () {
        return \App\Models\User::select('id', 'name', 'nim', 'role')->get();
    });

    // Tasks & Messages
    Route::apiResource('tasks', \App\Http\Controllers\TaskController::class);
    Route::post('tasks/{task}/submit', [\App\Http\Controllers\TaskSubmissionController::class, 'store']);
    Route::get('tasks/{task}/submission', [\App\Http\Controllers\TaskSubmissionController::class, 'show']);
    Route::get('tasks/{task}/submissions', [\App\Http\Controllers\TaskSubmissionController::class, 'index']);
    Route::post('messages/mark-read-conversation', [\App\Http\Controllers\MessageController::class, 'markConversationRead']);
    Route::get('messages/conversation/{other}', [\App\Http\Controllers\MessageController::class, 'conversation']);
    Route::apiResource('messages', \App\Http\Controllers\MessageController::class);

    // Dashboard summary
    Route::get('summary', [\App\Http\Controllers\SummaryController::class, 'index']);
});

Route::get('/test', function () {
    return response()->json(['status' => 'ok']);
});

// Debug route to quickly inspect schedules without auth (DEV only)
Route::get('/debug/schedules', function () {
    return \App\Models\Schedule::orderBy('day_of_week')->orderBy('start_time')->get();
});

Route::get('/', function (Request $request) {
    return response()->json(['message' => 'API is up']);
});
