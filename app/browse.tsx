import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '../src/components/ui';
import { VodTab } from '../src/screens/VodTab';
import { colors, isTV } from '../src/theme';

export default function Browse() {
  const { kind, cat } = useLocalSearchParams<{ kind: 'movie' | 'series'; cat?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <VodTab kind={kind === 'series' ? 'series' : 'movie'} initialCategory={cat} />
      {!isTV ? (
        <View style={{ position: 'absolute', top: insets.top + 8, left: 12 }}>
          <IconButton name="back" onPress={() => router.back()} style={{ backgroundColor: 'rgba(0,0,0,0.5)' }} />
        </View>
      ) : null}
    </View>
  );
}
