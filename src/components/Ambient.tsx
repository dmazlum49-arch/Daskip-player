import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '../theme';

/** Fixed background glow behind all tabs (very low opacity: it should read black, not blue). */
export function Ambient() {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="a" cx="50%" cy="0%" rx="70%" ry="55%" fx="50%" fy="0%">
            <Stop offset="0" stopColor="#61C9FA" stopOpacity={0.13} />
            <Stop offset="1" stopColor="#61C9FA" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="b" cx="100%" cy="30%" rx="55%" ry="45%" fx="100%" fy="30%">
            <Stop offset="0" stopColor="#3B6EF6" stopOpacity={0.1} />
            <Stop offset="1" stopColor="#3B6EF6" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="c" cx="0%" cy="100%" rx="55%" ry="45%" fx="0%" fy="100%">
            <Stop offset="0" stopColor="#A855F7" stopOpacity={0.07} />
            <Stop offset="1" stopColor="#A855F7" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#a)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#b)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#c)" />
      </Svg>
    </View>
  );
}
