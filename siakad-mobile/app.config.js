require('dotenv').config();

module.exports = ({ config }) => {
  return {
    expo: {
      name: process.env.EXPO_APP_NAME || 'siakad-mobile',
      slug: process.env.EXPO_APP_SLUG || 'siakad-mobile',
      version: process.env.EXPO_APP_VERSION || '1.0.0',
      orientation: 'portrait',
      icon: './assets/images/icon.png',
      scheme: process.env.EXPO_SCHEME || 'siakadmobile',
      userInterfaceStyle: 'automatic',
      newArchEnabled: true,
      ios: {
        supportsTablet: true
      },
      android: {
        adaptiveIcon: {
          backgroundColor: '#E6F4FE',
          foregroundImage: './assets/images/android-icon-foreground.png',
          backgroundImage: './assets/images/android-icon-background.png',
          monochromeImage: './assets/images/android-icon-monochrome.png'
        },
        edgeToEdgeEnabled: true,
        predictiveBackGestureEnabled: false
      },
      web: {
        output: 'static',
        favicon: './assets/images/favicon.png'
      },
      plugins: [
        'expo-router',
        [
          'expo-splash-screen',
          {
            image: './assets/images/splash-icon.png',
            imageWidth: 200,
            resizeMode: 'contain',
            backgroundColor: '#ffffff',
            dark: {
              backgroundColor: '#000000'
            }
          }
        ]
      ],
      experiments: {
        typedRoutes: true,
        reactCompiler: true
      },
      extra: {
        firebase: {
          apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || null,
          authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || null,
          projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || null,
          storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || null,
          messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || null,
          appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || null
        },
        apiUrl: process.env.EXPO_API_URL || process.env.API_URL || null
      }
    }
  };
};