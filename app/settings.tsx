import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Chip, IconButton } from '../src/components/ui';
import { useApp } from '../src/state/AppContext';
import { colors, font, isTV, layout, radius, s } from '../src/theme';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={1}>
        {value ?? '–'}
      </Text>
    </View>
  );
}

export default function Settings() {
  const { source, account, catalog, settings, updateSettings, refresh, logout, loadingLabel } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const doRefresh = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await refresh();
      setMsg('Playlist wurde aktualisiert.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const host = source?.type === 'xtream' ? source.server.replace(/^https?:\/\//, '') : source?.url.replace(/^https?:\/\//, '').split('/')[0];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: isTV ? s(30) : insets.top + 8, paddingBottom: 60 }}>
      <View style={styles.header}>
        {!isTV ? <IconButton name="back" onPress={() => router.back()} /> : null}
        <Text style={styles.title}>Einstellungen</Text>
      </View>

      <Section title="Playlist">
        <Row label="Name" value={source?.name} />
        <Row label="Typ" value={source?.type === 'xtream' ? 'Xtream Codes' : 'M3U'} />
        <Row label="Server" value={host} />
        {source?.type === 'xtream' ? <Row label="Benutzer" value={source.username} /> : null}
        {account?.expires ? <Row label="Gültig bis" value={new Date(account.expires).toLocaleDateString('de-DE')} /> : null}
        {account?.maxConnections ? <Row label="Verbindungen" value={`${account.activeConnections ?? 0} von ${account.maxConnections} aktiv`} /> : null}
        {catalog ? (
          <Row label="Inhalt" value={`${catalog.live.length} Sender · ${catalog.movies.length} Filme · ${catalog.series.length} Serien`} />
        ) : null}
        {catalog ? <Row label="Zuletzt geladen" value={new Date(catalog.raw.loadedAt).toLocaleString('de-DE')} /> : null}
        <View style={styles.buttons}>
          <Button label={busy ? loadingLabel ?? 'Lädt …' : 'Playlist aktualisieren'} icon="refresh" onPress={doRefresh} loading={busy} hasTVPreferredFocus />
          <Button label="Zugangsdaten ändern" variant="secondary" onPress={() => router.push('/login')} />
        </View>
        {msg ? <Text style={styles.msg}>{msg}</Text> : null}
      </Section>

      <Section title="Live-TV Format">
        <Text style={styles.help}>
          „Automatisch“ nutzt HLS auf iPhone/Apple TV und TS auf Android. Wenn Sender ruckeln oder nicht starten, probier die andere Variante.
        </Text>
        <View style={styles.chips}>
          {(['auto', 'm3u8', 'ts'] as const).map((f) => (
            <Chip key={f} label={f === 'auto' ? 'Automatisch' : f === 'm3u8' ? 'HLS (m3u8)' : 'MPEG-TS'} selected={settings.liveFormat === f} onPress={() => updateSettings({ liveFormat: f })} />
          ))}
        </View>
      </Section>

      <Section title="Automatisch aktualisieren">
        <View style={styles.chips}>
          {[6, 24, 72].map((h) => (
            <Chip key={h} label={h === 6 ? 'Alle 6 Std.' : h === 24 ? 'Täglich' : 'Alle 3 Tage'} selected={settings.autoRefreshHours === h} onPress={() => updateSettings({ autoRefreshHours: h })} />
          ))}
        </View>
      </Section>

      <Section title="Jugendschutz">
        <View style={styles.chips}>
          <Chip label="Erwachsenen-Kategorien ausblenden" selected={settings.hideAdult} onPress={() => updateSettings({ hideAdult: true })} />
          <Chip label="Anzeigen" selected={!settings.hideAdult} onPress={() => updateSettings({ hideAdult: false })} />
        </View>
      </Section>

      <Section title="Konto">
        <Button
          label="Abmelden"
          variant="secondary"
          onPress={async () => {
            await logout();
            router.replace('/login');
          }}
        />
      </Section>

      <Text style={styles.version}>DASKIP {Constants.expoConfig?.version ?? ''}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: layout.padX - 6, marginBottom: 10 },
  title: { color: colors.text, fontSize: font.h1, fontWeight: '800' },
  section: { marginHorizontal: layout.padX, marginTop: 18, padding: 18, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { color: colors.text, fontSize: font.h2 - 2, fontWeight: '800', marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 20, paddingVertical: 7 },
  rowLabel: { color: colors.textDim, fontSize: font.body },
  rowValue: { color: colors.text, fontSize: font.body, flexShrink: 1, textAlign: 'right' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  msg: { color: colors.textDim, fontSize: font.small, marginTop: 10 },
  help: { color: colors.textDim, fontSize: font.small, marginBottom: 12, lineHeight: 19 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  version: { color: colors.textFaint, fontSize: font.tiny, textAlign: 'center', marginTop: 30 },
});
