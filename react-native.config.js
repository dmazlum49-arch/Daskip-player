// Native module selection per platform:
// - VLC is only needed on iPhone/Apple TV (AVPlayer cannot open MKV/AVI/TS). Android's ExoPlayer plays them.
// - Apple TV has no WebView: leave the trailer web view out of the tvOS build (Android TV keeps it).
const isTV = process.env.EXPO_TV === '1';

module.exports = {
  dependencies: {
    'react-native-vlc-media-player': { platforms: { android: null } },
    ...(isTV ? { 'react-native-webview': { platforms: { ios: null } } } : {}),
  },
};
