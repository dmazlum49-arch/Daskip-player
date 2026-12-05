import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Chip, Logo } from '../src/components/ui';
import type { Source } from '../src/lib/types';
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

export default function Login() {
  const { login, loadingLabel, source } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'xtream' | 'm3u'>(source?.type ?? 'xtream');
  const [name, setName] = useState(source?.name ?? '');
  const [server, setServer] = useState(source?.type === 'xtream' ? source.server : '');
  const [username, setUsername] = useState(source?.type === 'xtream' ? source.username : '');
  const [password, setPassword] = useState(source?.type === 'xtream' ? source.password : '');
  const [url, setUrl] = useState(source?.type === 'm3u' ? source.url : '');
  const [epgUrl, setEpgUrl] = useState(source?.type === 'm3u' ? source.epgUrl ?? '' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pasting a full Xtream link (get.php?username=…&password=…) fills all fields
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
    let src: Source;
    if (mode === 'xtream') {
      if (!server.trim() || !username.trim() || !password.trim()) return setError('Bitte Server, Benutzername und Passwort eingeben.');
      src = { type: 'xtream', name: name.trim() || 'Meine Playlist', server: server.trim(), username: username.trim(), password: password.trim() };
    } else {
      if (!/^https?:\/\//i.test(url.trim())) return setError('Bitte eine gültige M3U-Adresse (http…) eingeben.');
      // A pasted Xtream get.php link works better via the Xtream API (covers, series info, EPG)
      const asXtream = xtreamFromUrl(url);
      src = asXtream
        ? { type: 'xtream', name: name.trim() || 'Meine Playlist', ...asXtream }
        : { type: 'm3u', name: name.trim() || 'Meine Playlist', url: url.trim(), epgUrl: epgUrl.trim() || undefined };
    }
    setBusy(true);
    try {
      await login(src);
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.container, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Logo size={s(42)} />
          <Text style={styles.subtitle}>Melde dich mit den Zugangsdaten deines IPTV-Anbieters an.</Text>

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 24 }}>
            <Chip label="Xtream Codes" selected={mode === 'xtream'} onPress={() => setMode('xtream')} />
            <Chip label="M3U-Playlist" selected={mode === 'm3u'} onPress={() => setMode('m3u')} />
          </View>

          <Field label="Name (optional)" value={name} onChangeText={setName} placeholder="z. B. Wohnzimmer" />
          {mode === 'xtream' ? (
            <>
              <Field label="Server-Adresse" value={server} onChangeText={onServerChange} placeholder="http://server.tv:8080" keyboardType="url" />
              <Field label="Benutzername" value={username} onChangeText={setUsername} />
              <Field label="Passwort" value={password} onChangeText={setPassword} secureTextEntry onSubmitEditing={submit} />
            </>
          ) : (
            <>
              <Field label="M3U-Adresse" value={url} onChangeText={setUrl} placeholder="https://…/playlist.m3u" keyboardType="url" />
              <Field label="EPG-Adresse (optional)" value={epgUrl} onChangeText={setEpgUrl} placeholder="https://…/epg.xml" keyboardType="url" />
            </>
          )}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button label={busy ? loadingLabel ?? 'Verbinde …' : 'Verbinden'} onPress={submit} loading={busy} style={{ marginTop: 24 }} hasTVPreferredFocus={!isTV} />
          <Text style={styles.note}>
            DASKIP ist ein reiner Player und enthält keine Sender oder Inhalte. Du brauchst eine eigene Playlist von deinem Anbieter.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  card: { width: '100%', maxWidth: isTV ? s(640) : 480 },
  subtitle: { color: colors.textDim, fontSize: font.body, marginTop: 10 },
  label: { color: colors.textDim, fontSize: font.small, marginBottom: 6 },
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
  error: { color: colors.error, fontSize: font.body, marginTop: 16 },
  note: { color: colors.textFaint, fontSize: font.tiny + 1, marginTop: 20, lineHeight: 18 },
});
