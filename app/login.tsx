import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Chip, Logo } from '../src/components/ui';
import { xtreamFromUrl } from '../src/lib/xtream';
import { useApp } from '../src/state/AppContext';
import { colors, font, isTV, radius, s } from '../src/theme';

function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) {
  const [focused, setFocused] = useState(false);
  const { label, ...rest } = props;
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={[styles.input, focused && styles.inputFocused]}
      />
    </View>
  );
}

export function DeviceCard({ compact }: { compact?: boolean }) {
  const { device } = useApp();
  if (!device) return null;
  return (
    <View style={[styles.deviceCard, compact && { marginTop: 0 }]}>
      <Text style={styles.deviceTitle}>Gerätekennung</Text>
      <Text style={styles.deviceHelp}>
        Mit dieser Kennung kannst du in der DASKIP-App auf dem iPhone oder im Browser eine Playlist für dieses Gerät hinterlegen.
      </Text>
      <View style={styles.deviceRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.deviceLabel}>MAC-Adresse</Text>
          <Text style={styles.deviceValue} selectable>
            {device.mac}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.deviceLabel}>Geräteschlüssel</Text>
          <Text style={styles.deviceValue} selectable>
            {device.key}
          </Text>
        </View>
      </View>
    </View>
  );
}

export default function Login() {
  const { connect, loadingLabel, playlist, checkForPlaylists } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'xtream' | 'm3u'>('xtream');
  const [name, setName] = useState('');
  const [server, setServer] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Waiting for a playlist assigned from another device (phone/web) — check every 10 s.
  useEffect(() => {
    if (playlist) return;
    const t = setInterval(async () => {
      if (await checkForPlaylists()) router.replace('/');
    }, 10000);
    return () => clearInterval(t);
  }, [playlist, checkForPlaylists, router]);

  const onServerChange = (v: string) => {
    const parsed = xtreamFromUrl(v);
    if (parsed) {
      setServer(parsed.server);
      setUsername(parsed.username);
      setPassword(parsed.password);
    } else setServer(v);
  };

  const submit = async () => {
    setError(null);
    if (mode === 'xtream') {
      if (!server.trim() || !username.trim() || !password) return setError('Bitte Server, Benutzername und Passwort eingeben.');
    } else if (!/^https?:\/\//i.test(url.trim())) return setError('Bitte eine gültige M3U-Adresse (http…) eingeben.');
    setBusy(true);
    try {
      const asXtream = mode === 'm3u' ? xtreamFromUrl(url) : null;
      if (mode === 'xtream') await connect({ kind: 'xtream', name: name.trim() || undefined, server, username, password });
      else if (asXtream) await connect({ kind: 'xtream', name: name.trim() || undefined, ...asXtream });
      else await connect({ kind: 'm3u', name: name.trim() || undefined, url });
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const form = (
    <View style={styles.card}>
      <Logo size={s(42)} />
      <Text style={styles.subtitle}>Verbinde deine Playlist. Sie ist danach auch in der DASKIP-Web-App und auf deinen anderen Geräten verfügbar.</Text>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 24 }}>
        <Chip label="Xtream Codes" selected={mode === 'xtream'} onPress={() => setMode('xtream')} />
        <Chip label="M3U-Link" selected={mode === 'm3u'} onPress={() => setMode('m3u')} />
      </View>

      <Field label="Name (optional)" value={name} onChangeText={setName} placeholder="z. B. Wohnzimmer" />
      {mode === 'xtream' ? (
        <>
          <Field label="Server-Adresse" value={server} onChangeText={onServerChange} placeholder="http://server.tv:8080" keyboardType="url" />
          <Field label="Benutzername" value={username} onChangeText={setUsername} />
          <Field label="Passwort" value={password} onChangeText={setPassword} secureTextEntry onSubmitEditing={submit} />
        </>
      ) : (
        <Field label="M3U-Adresse" value={url} onChangeText={setUrl} placeholder="https://…/playlist.m3u" keyboardType="url" />
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Button label={busy ? loadingLabel ?? 'Verbinde …' : 'Verbinden'} onPress={submit} loading={busy} style={{ marginTop: 24 }} />
      <Text style={styles.note}>DASKIP ist ein reiner Player und enthält keine Sender oder Inhalte. Du brauchst eine eigene Playlist von deinem Anbieter.</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.container, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled">
        {isTV ? (
          <View style={{ flexDirection: 'row', gap: s(48), alignItems: 'flex-start', width: '100%', maxWidth: s(1300) }}>
            <View style={{ flex: 1 }}>{form}</View>
            <View style={{ flex: 1, paddingTop: s(60) }}>
              <DeviceCard />
              <Text style={[styles.deviceHelp, { marginTop: 16 }]}>Sobald eine Playlist zugewiesen ist, startet DASKIP automatisch.</Text>
            </View>
          </View>
        ) : (
          <>
            {form}
            <View style={{ width: '100%', maxWidth: 480, marginTop: 28 }}>
              <DeviceCard />
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  card: { width: '100%', maxWidth: isTV ? s(640) : 480 },
  subtitle: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.body, marginTop: 10, lineHeight: font.body * 1.4 },
  label: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.small, marginBottom: 6 },
  input: {
    height: s(52),
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    color: colors.text,
    fontSize: font.body,
    paddingHorizontal: 14,
  },
  inputFocused: { borderColor: colors.accent },
  error: { color: colors.error, fontFamily: 'Manrope_400Regular', fontSize: font.body, marginTop: 16 },
  note: { color: colors.textFaint, fontFamily: 'Manrope_400Regular', fontSize: font.tiny + 1, marginTop: 20, lineHeight: 18 },
  deviceCard: { marginTop: 8, padding: 18, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  deviceTitle: { color: colors.text, fontSize: font.h2 - 2, fontFamily: 'Sora_700Bold' },
  deviceHelp: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.small, marginTop: 6, lineHeight: font.small * 1.45 },
  deviceRow: { flexDirection: 'row', gap: 16, marginTop: 14 },
  deviceLabel: { color: colors.textFaint, fontFamily: 'Manrope_400Regular', fontSize: font.tiny + 1 },
  deviceValue: { color: colors.accent, fontSize: font.h2, fontFamily: 'Sora_700Bold', letterSpacing: 1, marginTop: 4, fontVariant: ['tabular-nums'] },
});
