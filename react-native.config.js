// Apple TV has no WebView: leave the trailer web view out of the tvOS build (Android TV keeps it).
const isTV = process.env.EXPO_TV === '1';

module.exports = {
  dependencies: isTV ? { 'react-native-webview': { platforms: { ios: null } } } : {},
};
