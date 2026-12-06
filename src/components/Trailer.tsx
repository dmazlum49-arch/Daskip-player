// Muted, looping trailer inside the detail hero (like the web app). Not available on Apple TV (no WebView).
import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import type { TrailerSource } from '../b44/extras';
import { isTV } from '../theme';

export type TrailerHandle = { setMuted: (muted: boolean) => void };

export const trailersSupported = !(isTV && Platform.OS === 'ios');

function html(id: string) {
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#p{position:absolute;left:50%;top:50%;width:177.78vh;min-width:100%;height:56.25vw;min-height:100%;transform:translate(-50%,-50%)}</style></head>
<body><div id="p"></div><script src="https://www.youtube.com/iframe_api"></script><script>
var player;function send(m){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(m)}
function onYouTubeIframeAPIReady(){player=new YT.Player('p',{videoId:'${id}',playerVars:{autoplay:1,mute:1,controls:0,loop:1,playlist:'${id}',playsinline:1,modestbranding:1,rel:0,iv_load_policy:3,disablekb:1,fs:0},
events:{onReady:function(e){e.target.mute();e.target.playVideo()},onStateChange:function(e){if(e.data===1)send('playing');if(e.data===0){e.target.seekTo(0);e.target.playVideo()}},onError:function(){send('error')}}})}
window.setMuted=function(m){if(!player)return;if(m){player.mute()}else{player.unMute();player.setVolume(100)}}
</script></body></html>`;
}

export const Trailer = forwardRef<TrailerHandle, { source: TrailerSource; onError?: () => void }>(function Trailer({ source, onError }, ref) {
  const web = useRef<any>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const [failed, setFailed] = useState(false);

  useImperativeHandle(ref, () => ({
    setMuted: (m: boolean) => web.current?.injectJavaScript(`window.setMuted(${m ? 'true' : 'false'});true;`),
  }));

  if (!trailersSupported || failed || source.kind !== 'youtube') return null;
  const { WebView } = require('react-native-webview');
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} pointerEvents="none">
      <View style={StyleSheet.absoluteFill}>
        <WebView
          ref={web}
          source={{ html: html(source.id), baseUrl: 'https://daskip-stream-hub.base44.app' }}
          style={{ flex: 1, backgroundColor: 'transparent' }}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          javaScriptEnabled
          scrollEnabled={false}
          originWhitelist={['*']}
          onMessage={(e: any) => {
            if (e.nativeEvent.data === 'playing') Animated.timing(opacity, { toValue: 1, duration: 900, useNativeDriver: true }).start();
            if (e.nativeEvent.data === 'error') {
              setFailed(true);
              onError?.();
            }
          }}
        />
      </View>
    </Animated.View>
  );
});
