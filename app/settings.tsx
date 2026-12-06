import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Chip, IconButton } from '../src/components/ui';
import { LANGUAGES, useI18n } from '../src/i18n';
import { useApp } from '../src/state/AppContext';
import { colors, font, isTV, layout, radius, s } from '../src/theme';
import { DeviceCard } from './login';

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
        {value || '–'}
      </Text>
    </View>
  );
}

const fmtDate = (v?: string) => {
  const t = v ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('de-DE') : undefined;
};

export default function Settings() {
  const { playlist, playlists, catalog, settings, updateSettings, refresh, reloadCatalog, selectPlaylist, removePlaylist, loadingLabel } = useApp();
  const router = useRouter();
  const { t, lang, setLang } = useI18n();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const run = async (key: string, fn: () => Promise<void>, ok?: string) => {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const host = playlist?.server_url?.replace(/^https?:\/\//, '');
  const vodNote = playlist?.status_message?.startsWith('vod:') ? 'Filmliste wird noch geladen oder ist beim Anbieter gesperrt.' : undefined;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: isTV ? s(30) : insets.top + 8, paddingBottom: 60 }}>
      <View style={styles.header}>
        {!isTV ? <IconButton name="back" onPress={() => router.back()} /> : null}
        <Text style={styles.title}>{t('nav.settings')}</Text>
      </View>

      <Section title="Playlist">
        {playlists.length > 1 ? (
          <View style={[styles.chips, { marginBottom: 12 }]}>
            {playlists.map((p) => (
              <Chip key={p.id} label={p.name || 'Playlist'} selected={p.id === playlist?.id} onPress={() => selectPlaylist(p.id)} />
            ))}
          </View>
        ) : null}
        <Row label="Name" value={playlist?.name} />
        <Row label="Typ" value={playlist?.kind === 'xtream' ? 'Xtream Codes' : playlist ? 'M3U' : undefined} />
        {host ? <Row label="Server" value={host} /> : null}
        {playlist?.username ? <Row label="Benutzer" value={playlist.username} /> : null}
        <Row label="Status" value={playlist?.status === 'connected' ? 'Verbunden' : playlist?.status_message || playlist?.status} />
        {fmtDate(playlist?.expires_date) ? <Row label="Gültig bis" value={fmtDate(playlist?.expires_date)} /> : null}
        {playlist?.max_connections ? <Row label="Verbindungen" value={`max. ${playlist.max_connections}`} /> : null}
        <Row
          label="Inhalt"
          value={
            catalog
              ? `${catalog.live.length.toLocaleString('de-DE')} Sender · ${catalog.raw.movies.length.toLocaleString('de-DE')} Filme · ${catalog.raw.series.length.toLocaleString('de-DE')} Serien`
              : loadingLabel ?? undefined
          }
        />
        {fmtDate(playlist?.last_sync) ? <Row label="Zuletzt synchronisiert" value={fmtDate(playlist?.last_sync)} /> : null}
        {vodNote ? <Text style={styles.help}>{vodNote}</Text> : null}
        <View style={styles.buttons}>
          <Button
            label={busy === 'refresh' ? loadingLabel ?? 'Lädt …' : 'Beim Anbieter aktualisieren'}
            icon="refresh"
            onPress={() => run('refresh', refresh, 'Playlist wurde aktualisiert.')}
            loading={busy === 'refresh'}
            hasTVPreferredFocus
          />
          <Button label="Katalog neu laden" variant="secondary" onPress={() => run('reload', reloadCatalog, 'Katalog wurde neu geladen.')} loading={busy === 'reload'} />
          <Button label="Playlist hinzufügen" variant="secondary" onPress={() => router.push('/login')} />
        </View>
        {msg ? <Text style={styles.msg}>{msg}</Text> : null}
      </Section>

      <Section title="Dieses Gerät">
        <DeviceCard compact />
      </Section>

      <Section title={t('settings.language')}>
        <Text style={styles.help}>{t('settings.languageHint')}</Text>
        <View style={styles.chips}>
          {LANGUAGES.map((l) => (
            <Chip key={l.code} label={`${l.flag}  ${l.name}`} selected={lang === l.code} onPress={() => setLang(l.code)} />
          ))}
        </View>
      </Section>

      <Section title={t('settings.playerOptions')}>
        <Text style={styles.help}>{t('settings.autoNext')}</Text>
        <View style={styles.chips}>
          <Chip label={t('settings.on')} selected={settings.autoNext} onPress={() => updateSettings({ autoNext: true })} />
          <Chip label={t('settings.off')} selected={!settings.autoNext} onPress={() => updateSettings({ autoNext: false })} />
        </View>
        <Text style={[styles.help, { marginTop: 14 }]}>{t('settings.introButton')}</Text>
        <View style={styles.chips}>
          <Chip label={t('settings.on')} selected={settings.introButton} onPress={() => updateSettings({ introButton: true })} />
          <Chip label={t('settings.off')} selected={!settings.introButton} onPress={() => updateSettings({ introButton: false })} />
        </View>
      </Section>

      <Section title={t('settings.adult')}>
        <View style={styles.chips}>
          <Chip label={t('settings.adultHide')} selected={settings.hideAdult} onPress={() => updateSettings({ hideAdult: true })} />
          <Chip label={t('settings.adultShow')} selected={!settings.hideAdult} onPress={() => updateSettings({ hideAdult: false })} />
        </View>
      </Section>

      {playlist ? (
        <Section title="Playlist entfernen">
          <Text style={styles.help}>Entfernt die Playlist von diesem Gerät. Auf deinen anderen Geräten bleibt sie erhalten.</Text>
          {confirmDelete ? (
            <View style={styles.buttons}>
              <Button
                label="Ja, entfernen"
                onPress={() =>
                  run('delete', async () => {
                    await removePlaylist(playlist.id);
                    setConfirmDelete(false);
                    if (playlists.length <= 1) router.replace('/login');
                  })
                }
                loading={busy === 'delete'}
              />
              <Button label="Abbrechen" variant="secondary" onPress={() => setConfirmDelete(false)} />
            </View>
          ) : (
            <Button label="Playlist entfernen" variant="secondary" onPress={() => setConfirmDelete(true)} style={{ alignSelf: 'flex-start' }} />
          )}
        </Section>
      ) : null}

      <Text style={styles.version}>DASKIP {Constants.expoConfig?.version ?? ''}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: layout.padX - 6, marginBottom: 10 },
  title: { color: colors.text, fontSize: font.h1, fontFamily: 'Sora_700Bold' },
  section: { marginHorizontal: layout.padX, marginTop: 18, padding: 18, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { color: colors.text, fontSize: font.h2 - 2, fontFamily: 'Sora_700Bold', marginBottom: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 20, paddingVertical: 7 },
  rowLabel: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.body },
  rowValue: { color: colors.text, fontFamily: 'Manrope_400Regular', fontSize: font.body, flexShrink: 1, textAlign: 'right' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  msg: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.small, marginTop: 10 },
  help: { color: colors.textDim, fontFamily: 'Manrope_400Regular', fontSize: font.small, marginBottom: 12, lineHeight: 19 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  version: { color: colors.textFaint, fontFamily: 'Manrope_400Regular', fontSize: font.tiny, textAlign: 'center', marginTop: 30 },
});
