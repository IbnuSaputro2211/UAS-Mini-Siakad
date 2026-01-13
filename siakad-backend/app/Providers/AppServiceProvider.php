<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Bind Firebase service implementation. Use a no-op NullFirebaseService in local/dev or when credentials are not present.
        $this->app->singleton(\App\Services\FirebaseServiceInterface::class, function ($app) {
            $firebaseCreds = env('FIREBASE_CREDENTIALS');
            if (app()->environment('local') || empty($firebaseCreds)) {
                \Illuminate\Support\Facades\Log::warning('Firebase credentials not configured; using NullFirebaseService for local/dev environment.');
                return new \App\Services\NullFirebaseService();
            }

            return new \App\Services\KreaitFirebaseService();
        });

        // Expo push service
        $this->app->singleton(\App\Services\ExpoPushService::class, function ($app) {
            return new \App\Services\ExpoPushService();
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}
