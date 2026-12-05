# DASKIP Player

IPTV-Player für **iPhone/iPad, Android, Android TV/Fire TV und Apple TV** aus einer einzigen Codebasis (React Native + Expo, TV-Unterstützung über `react-native-tvos`).

DASKIP ist ein reiner Player und enthält keine Sender oder Inhalte. Nutzer verbinden ihre eigene Playlist.

## Funktionen

- Anmeldung per **Xtream Codes** (Server, Benutzer, Passwort) oder **M3U-Link** inkl. EPG-Adresse. Ein eingefügter `get.php?username=…&password=…`-Link wird automatisch erkannt.
- **Home** mit Highlight, „Weiter ansehen“, eigenen Sendern, neuen Filmen und Serien
- **Live-TV**: Kategorien mit Anzahl, Suche, A–Z-Sortierung, Favoriten, Zuletzt gesehen, EPG (jetzt/danach mit Fortschritt)
- **Filme/Serien**: Kategorien, Raster, Sortierung (Neueste/A–Z/Bewertung), Detailseite mit Infos, Staffeln, Folgen, Versionen
- **Player**: Fortsetzen an der letzten Stelle, nächste Folge automatisch, Sender-Zapping (Pfeiltasten auf der Fernbedienung, Buttons am Handy), Bild-in-Bild, Hintergrund-Audio
- **Titel-Bereinigung**: entfernt `|DE|`, `DE -`, `PPV|`, `✪`, `ᵁᴴᴰ` usw. und zeigt das Jahr separat
- **Duplikate** (z. B. derselbe Film in mehreren Kategorien) werden zusammengefasst und als „Versionen“ angeboten
- **Robuste Verbindung**: Wiederholungen bei Server-Fehlern (HTTP 520/522/429 …), Player-User-Agent, verständliche Fehlermeldungen
- Jugendschutz-Filter für Erwachsenen-Kategorien, Playlist-Cache für schnellen Start

## Projektstruktur

```
app/                Bildschirme (expo-router)
  index.tsx         Hauptansicht mit Tabs (Handy: unten, TV: oben)
  login.tsx         Anmeldung
  movie/[id].tsx    Film-Details
  series/[id].tsx   Serien-Details mit Staffeln/Folgen
  player.tsx        Video-Player
  search.tsx, settings.tsx, browse.tsx
src/lib/            Xtream-API, M3U-/XMLTV-Parser, Titel-Bereinigung, Cache
src/screens/        Tabs: Home, Live-TV, Filme/Serien, Favoriten
src/components/     UI-Bausteine mit TV-Fokussteuerung
tests/              Tests für Parser und Bereinigung
```

## Apps bauen

### Android, Android TV, Fire TV (automatisch)

Bei jedem Push auf `main` baut GitHub Actions eine APK, die auf Handy, Tablet und TV läuft. Sie erscheint unter **Releases**.

- **Handy:** Release-Seite öffnen, APK herunterladen und installieren („Unbekannte Quellen“ erlauben).
- **Android TV / Fire TV:** App „Downloader“ installieren und den APK-Link aus dem Release eingeben.

### iPhone und Apple TV (über die Expo-Cloud, kein Mac nötig)

Einmalig einrichten:

1. Kostenlosen Account auf [expo.dev](https://expo.dev) anlegen.
2. Auf einem beliebigen Computer mit Node.js im Projektordner ausführen:
   ```
   npm install
   npx eas-cli login
   npx eas-cli init
   npx eas-cli build -p ios --profile production
   ```
   Beim ersten Build fragt Expo nach deinem Apple-Developer-Login und legt Zertifikate und Profile automatisch an.
3. Auf expo.dev unter *Account Settings → Access Tokens* einen Token erstellen und auf GitHub unter *Settings → Secrets and variables → Actions* als `EXPO_TOKEN` speichern.

Danach: **GitHub → Actions → „iPhone + Apple TV (TestFlight)“ → Run workflow**. Die Builds landen automatisch in TestFlight.

> In `app.config.js` die `bundleIdentifier` auf die ID deiner bestehenden App ändern, falls du deren TestFlight-Eintrag weiterverwenden willst. iPhone- und Apple-TV-App nutzen dieselbe ID (Universal Purchase).

## Lokal entwickeln

```
npm install
npm test            # Parser-Tests
npm run typecheck
npx expo run:android            # Handy/TV-Emulator
EXPO_TV=1 npx expo run:ios      # Apple-TV-Simulator (Mac)
```

## Bekannte Grenzen

- Apple-Geräte (AVPlayer) spielen **MKV/AVI** nicht ab. Viele Anbieter liefern Filme auch als MP4. Der Player zeigt dann einen Hinweis, und unter „Versionen“ lässt sich eine andere Quelle wählen. Abhilfe wäre ein VLC-basierter Player (VLCKit) als Erweiterung.
- Live-TV auf Apple nutzt HLS (`.m3u8`). Das unterstützen fast alle Xtream-Anbieter. Umstellbar in den Einstellungen.
- Sehr große XMLTV-Dateien (M3U-Modus) können auf schwachen TV-Boxen lange laden.
