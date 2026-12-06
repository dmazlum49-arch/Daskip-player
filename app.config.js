// One codebase, four targets:
//   EXPO_TV=1  -> Android TV + Apple TV build
//   otherwise  -> iPhone/iPad + Android phone/tablet build
const isTV = process.env.EXPO_TV === '1';

module.exports = {
  expo: {
    name: 'DASKIP',
    slug: 'daskip',
    owner: 'dmazlum49',
    version: '1.1.0',
    scheme: 'daskip',
    orientation: 'default',
    userInterfaceStyle: 'dark',
    backgroundColor: '#050608',
    icon: './assets/icon.png',
    splash: {
      image: './assets/splash.png',
      resizeMode: 'contain',
      backgroundColor: '#050608',
    },
    ios: {
      bundleIdentifier: 'app.daskip.Daskip',
      supportsTablet: true,
      infoPlist: {
        // Viele IPTV-Server laufen über http://
        NSAppTransportSecurity: { NSAllowsArbitraryLoads: true },
        UIBackgroundModes: ['audio'],
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      package: 'com.daskip.player',
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#050608',
      },
    },
    plugins: [
      './plugins/withStripVlcBitcode',
      'expo-router',
      [
        'expo-video',
        {
          supportsBackgroundPlayback: true,
          supportsPictureInPicture: true,
        },
      ],
      [
        'expo-build-properties',
        {
          android: { usesCleartextTraffic: true },
        },
      ],
      [
        '@react-native-tvos/config-tv',
        {
          isTV,
          androidTVBanner: './assets/tv-banner.png',
          appleTVImages: {
            icon: './assets/tv/icon-1280x768.png',
            iconSmall: './assets/tv/icon-400x240.png',
            iconSmall2x: './assets/tv/icon-800x480.png',
            topShelf: './assets/tv/topshelf-1920x720.png',
            topShelf2x: './assets/tv/topshelf-3840x1440.png',
            topShelfWide: './assets/tv/topshelf-wide-2320x720.png',
            topShelfWide2x: './assets/tv/topshelf-wide-4640x1440.png',
          },
        },
      ],
    ],
    experiments: { typedRoutes: false },
    runtimeVersion: { policy: 'appVersion' },
    extra: {
      eas: {
        projectId: '11e864ab-0aa3-4d77-9d1d-600e85b1c78a',
      },
    },
  },
};
