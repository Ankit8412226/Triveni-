import type { ExpoConfig } from 'expo/config';

const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
const config: ExpoConfig = {
  name: 'Apna Mart Delivery', slug: 'apna-mart-delivery', scheme: 'apnamartdelivery', version: '1.0.0', orientation: 'portrait', userInterfaceStyle: 'light',
  icon: './assets/icon.png', backgroundColor: '#F8FAFC',
  ios: { bundleIdentifier: 'com.trivenienterprises.apnamart.delivery', supportsTablet: false, infoPlist: { ITSAppUsesNonExemptEncryption: false } },
  android: {
    package: 'com.trivenienterprises.apnamart.delivery', adaptiveIcon: { foregroundImage: './assets/adaptive-foreground.png', backgroundColor: '#14532D' },
    // The app never tracks anyone, so location cannot even be asked for by a library.
    blockedPermissions: ['android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_BACKGROUND_LOCATION'],
    ...(process.env.GOOGLE_SERVICES_JSON && { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }),
  },
  web: { bundler: 'metro', output: 'single', favicon: './assets/icon.png' },
  plugins: ['expo-router', 'expo-secure-store', ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }], ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 220, backgroundColor: '#14532D' }], ['expo-notifications', { icon: './assets/notification-icon.png', color: '#15803D', defaultChannel: 'deliveries' }]],
  experiments: { typedRoutes: false },
  extra: { ...(projectId && { eas: { projectId } }) },
};
export default config;
