# Live-Ansicht und Mock-Backend

Stand: 19.12.2026, noch nicht committet.

Diese Änderungen ergänzen den Audio Mixer um eine Bedienoberfläche für den
Live-Betrieb auf einem 11"-iPad und um ein simuliertes Backend, mit dem sich die
GUI ohne Audio-Hardware ausprobieren lässt.

## Starten

In zwei Terminals im Projektordner:

```bash
node scripts/mock-backend.js
```

```bash
REACT_APP_WS_URL=ws://<IP-des-Rechners>:8080 npm start
```

`hostname -I` zeigt die IP-Adresse an. Ohne `REACT_APP_WS_URL` gilt der Wert aus
`.env.local`. Steht dort `localhost`, erreicht das iPad das Backend nicht.

| Adresse                   | Zweck                       |
| ------------------------- | --------------------------- |
| `http://<IP>:3000/live`   | Live-Ansicht für Anwender   |
| `http://<IP>:3000/strips` | bisherige Oberfläche, Admin |

Vollbild auf dem iPad: `/live` in Safari öffnen, **Teilen → Zum
Home-Bildschirm**, dann über das Icon starten.

## Live-Ansicht (`/live`)

Jeder Strip zeigt von oben nach unten:

- Name (nicht veränderbar)
- Pegelanzeige und Fader mit dB-Skala
- aktueller Faderwert in dB
- PFL
- MUTE (ein stummer Strip ist zusätzlich rot umrandet)

Gegenüber der bisherigen Oberfläche fehlen bewusst: Seitenleiste, „Create
Strip“, „Delete all strips“, Löschen und Umbenennen, Pan, SELECT (Effekte), Slot,
Mode und Kanalwahl.

Verhalten:

- **Fader:** reagieren auf die Ziehbewegung, ein Antippen ändert den Pegel nicht.
  Mehrere Fader lassen sich gleichzeitig ziehen. Werte werden schon während des
  Ziehens gesendet (höchstens alle 50 ms).
- **Buttons:** reagieren beim Berühren, nicht erst beim Loslassen.
- **Pegelanzeige:** zeigt das Signal vor dem Fader, also auch bei MUTE. Die
  dB-Skala gehört zum Fader, nicht zur Pegelanzeige.
- **Layout:** für sechs Strips ausgelegt. Weitere Strips sind durch seitliches
  Wischen erreichbar.
- **Verbindung:** wird ohne Antippen aufgebaut. Nach einem Abbruch ist die
  Bedienung gesperrt, und etwa jede Sekunde folgt ein neuer Versuch.

## Mock-Backend (`scripts/mock-backend.js`)

Ahmt das WebSocket-Protokoll nach, das aus dem Frontend-Code abgeleitet wurde.
Port 8080, änderbar über die Umgebungsvariable `PORT`.

| Strip      | Simuliertes Signal                                  |
| ---------- | --------------------------------------------------- |
| Moderation | Sprache, im Wechsel mit Gästen und Telefon          |
| Gast 1     | Sprache im Wechsel                                  |
| Gast 2     | Sprache im Wechsel                                  |
| Telefon    | leisere Sprache im Wechsel, startet stummgeschaltet |
| Musik      | durchlaufend, Stereo, Fader auf -20 dB              |
| Jingles    | fünf Sekunden alle 30 Sekunden, Stereo              |

Dazu kommen der Mix „Program“, der PFL-Mix und die Outputs `main`, `aux` und
`pfl`.

## Geänderte Dateien

Neu:

| Datei                                          | Inhalt                          |
| ---------------------------------------------- | ------------------------------- |
| `scripts/mock-backend.js`                      | simuliertes Backend             |
| `src/pages/live/Live.tsx`                      | Seite der Live-Ansicht          |
| `src/pages/live/LiveStrip.tsx`                 | Strip, Fader, Pegel und Buttons |
| `src/components/webSocket/LiveAutoConnect.tsx` | automatisches Verbinden         |
| `LIVE-ANSICHT.md`                              | diese Dokumentation             |

Angepasst:

| Datei                                         | Änderung                                                                                     |
| --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `src/App.tsx`                                 | Route `/live`, Start in der Live-Ansicht vom Home-Bildschirm, Umleitung für unbekannte Pfade |
| `src/components/webSocket/WebSocketLogOn.tsx` | in `/live` automatisches Verbinden statt Dialog                                              |
| `src/components/sideNav/SideNav.tsx`          | in `/live` ausgeblendet                                                                      |
| `.../volumeSlider/VolumeSlider.tsx`           | zwei Umrechnungsfunktionen exportiert                                                        |
| `public/index.html`                           | Angaben für den Vollbildmodus auf dem iPad                                                   |
| `config/webpackDevServer.config.js`           | Fehlerfenster für die inhaltslose Meldung „Script error.“ unterdrückt                        |

Die offenen Änderungen an `README.md` und `CONTRIBUTING.md` gehören nicht dazu.

## Grenzen und offene Punkte

- `/strips` ist nicht geschützt. Jeder im Netz kann dort Namen ändern und Strips
  löschen. Eine echte Admin-Konsole gibt es noch nicht.
- Das Mock-Backend liefert keinen Ton. EQ, Kompressor, Pan und M/S werden
  gespeichert, wirken aber nicht auf die Pegel. Nach einem Neustart sind alle
  Änderungen verloren.
- Ein stiller Verbindungsverlust (etwa im WLAN) wird erst erkannt, wenn der
  Browser ihn meldet. Bis dahin bleiben die Pegelanzeigen stehen.
- Die Ursache von „Script error.“ auf dem iPad ist nicht geklärt.
- Getestet wurde in Chromium mit simulierter iPad-Größe und Touch-Eingabe. Auf
  einem echten iPad sind die Funktionen noch nicht systematisch geprüft.
- `npm run lint` scheitert an drei Warnungen in unveränderten Dateien. Der
  Typecheck ist fehlerfrei, automatisierte Tests hat das Projekt nicht.
