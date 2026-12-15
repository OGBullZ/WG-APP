# Versionsverlauf WG-APP (ausgelagert aus CLAUDE.md am 2026-10-29)

> Wortgleich verschoben. **Nicht ganz lesen** — nach `wg-vNNN` oder Stichwort greppen. Neue Abschnitte unten anhängen.

## Backups, Code-Wechsel, Fehlerprotokoll (seit wg-v57)

- **Server-Bereich `sv/<BACKUP_KEY>`** (Vercel-Env `BACKUP_KEY`, 43 Zeichen, nur auf Vercel): `cfg/code` = aktueller WG-Code (folgt einem Code-Wechsel; sonst gilt Env `WG_CODE`), `bk/<YYYY-MM-DD>` = täglicher Snapshot vom Cron, `bk/<…T HH-M0>` = „Jetzt sichern". **Regeln: Snapshots nur anlegen, löschen erst wenn `t` älter als 14 Tage — auch mit Schlüssel nicht vorher.** Wer den WG-Code hat, kommt nicht an die Backups. Inhalt ohne `push`/`ls`/`err`. Warum Geheim-Pfad statt Admin: die Functions haben keine Firebase-Admin-Rechte; Regeln schützen nur über Pfad-Wissen (256 Bit statt ~37 beim WG-Code).
- **Endpunkte:** `/api/backup` (GET Liste/Snapshot, POST `snapshot` — Berechtigung = aktueller WG-Code), `/api/rotate` (POST `{old,new}` → `cfg/code`). Ohne `BACKUP_KEY` antworten beide 503 (laut). Cron meldet `backup: ok|exists|leer|no-key|error:…` und räumt Alte weg. `writeSnapshot` unterscheidet „gibt es schon" von „abgelehnt" per Nachsehen — eine 401 allein sagt beides.
- **Wiederherstellen:** Mehr → Backup → „Automatische Backups" → Tag wählen → läuft über denselben Weg wie der JSON-Import (`replaceData`).
- **WG-Code wechseln** (Mehr): vorher Snapshot, dann Kopie unter neuen Code (nur EIGENE Push-Registrierung, keine `ls`), `/api/rotate`, erst dann alter Pfad := `{_moved:true,_mt}`. Scheitert der Server, wird die Kopie entfernt und nichts geändert. **Regel: `wg/$code` ist nach `_moved` für immer schreibgesperrt** (auch kein Löschen) — sonst setzte ein Gerät mit altem Code die WG dort neu auf, genau für den, der raus sollte. Andere Geräte sehen „Code geändert", schreiben nichts mehr und treten mit dem neuen Code bei (Zusammenführen). Der neue Code geht bewusst NICHT über den alten Pfad oder Push raus. Eigene Push-Registrierung heilt sich nach dem Beitritt selbst (`healPush`). WG-Codes jetzt per `crypto.getRandomValues`.
- **Fehlerprotokoll:** Früh-Skript im `<head>` fängt `error`/`unhandledrejection` (gefiltert: Erweiterungen, fremde Skripte, „Script error.", Wiederholung < 1 Min.) in `wg_err_q`; nach dem Sync in den Listen-Key `err` (max. 30, mit Gerät + Build). Anzeige: Mehr → Fehlerprotokoll, roter Punkt am Tab. `ErrorBoundary` um `AppInner`: Absturz beim Rendern → Notfall-Ansicht mit „Neu laden" statt weißer Seite.
- **Regeln echt prüfen** (kein Emulator, Java fehlt): Skript gegen die echte DB auf Test-Pfaden `sv/TESTKEY-…` und `wg/TEST-MOVE-…`; Snapshots mit `t = jetzt − 14 Tage + 80 s` sind erst geschützt und nach 90 s löschbar (kein Rest). Der Umzugs-Marker einer Test-WG bleibt absichtlich dauerhaft (~50 Byte).

## Härtung (seit wg-v58, 2026-09-15)

- **Repo liegt unter `%WGAPP%` = `~\projects\WG-APP`** — NICHT mehr im Proton-synchronisierten Desktop (Proton legte bei schnellen Schreibvorgängen „Name clash"-Kopien an und drehte Edits still zurück).
- **CSP ohne `'unsafe-inline'` bei Skripten:** `script-src` enthält SHA-256-Hashes der 3 Inline-Skripte + des Kompilats, das der JSX-Cache einspielt. `scripts/csp-hashes.mjs --write` berechnet sie (Node übersetzt mit derselben `vendor/`-Babel-Datei byte-gleich wie der Browser — nur mit auf LF normalisierten Zeilenenden, der HTML-Parser macht aus CRLF ein LF). **Jede Änderung an `wgapp.html` braucht neue Hashes** — `ship.mjs` macht das vor dem Gate; `test/csp_hash.mjs` + CI prüfen es. **Nie `firebase deploy` ohne vorheriges `--write`**, sonst ist die App im Browser komplett blockiert. Babel-Optionen/Anhang liest das Skript aus dem Loader (keine zweite Kopie). `style-src` behält `'unsafe-inline'` (React-Inline-Styles).
- **„Neue Version"-Erkennung:** Skript am Seitenende prüft beim Zurückkehren in die App (max. alle 15 Min.) per `reg.update()`; übernimmt ein neuer SW → Hinweis „Neue Version" (`.upd-banner`) und beim nächsten Zurückkehren automatisches Neuladen, **außer ein `.overlay` ist offen** (keine halbe Eingabe verlieren). Grund: iOS lädt eine PWA aus dem Hintergrund nicht neu.
- **Backup-Wächter** (AppInner): max. alle 6 Std. `/api/backup`-Liste; neueste Sicherung > 2 Tage alt (oder 2 Tage nach dem ersten Blick keine) → roter Punkt am Tab „Mehr" + Warnung im Backup-Bereich. **Off-site:** `.github/workflows/offsite-backup.yml` holt montags per `/api/export` (Token `EXPORT_TOKEN`, Vercel-Env + GitHub-Secret) den neuesten Snapshot → Artefakt (90 Tage). Fehlschlag = GitHub-Mail an den Repo-Besitzer. Wiederherstellen: JSON in „Backup importieren" (Import nimmt jetzt beide Formate, `normalizeRemote`).
- **Push-Endpunkt:** nur relative eigene Links (`./…`, `/…`, nicht `//…`), Tag max. 40 Zeichen, Bremse 30 Pushes/10 Min je WG (Zähler `sv/<key>/rl/<hash>`, ohne WG-Code), `board` als Push-Typ (Ruhezeit greift). `sw.js` öffnet aus Pushes nur eigene Seiten (doppelt). Code-Wechsel schickt allen Geräten des alten Codes einen Hinweis — ohne den neuen Code.
- **DB-Regel:** neue WGs nur im `genCode`-Format (`WORT-WORT-XXXXXX`, Suffix ohne 0/O/1/I/L) — bestehende unberührt. Kein echter Schutz vor Kontingent-Missbrauch (Projekt vermutlich Spark: kostet dann kein Geld, kann aber sperren); echter Schutz nur mit App Check/Anmeldung.
- **VAPID-Schlüssel getauscht** (stand im Klartext in einer Notiz): `healPush` registriert Geräte mit altem Schlüssel beim nächsten Start still neu (Vergleich `options.applicationServerKey`, sonst Marker `wg_push_key`). „Mehr → Push" zeigt, auf welchen Geräten Push ankommt.
- **Tippflächen:** unsichtbare Vergrößerung per `::after` (`.cell > button`, `.del-btn`, `.chk-btn`, `.hit`, `.hit-v`, Chips, Segmente, Stepper) — `_audit.mjs` rechnet sie mit, Stand 0 Befunde. Privatbereich erinnert nach 30 Tagen ohne „⬇︎ Sichern" (`wg_priv_exported`).
- **Firebase-SDK 12.19.0** (compat, aus npm, byte-gleich mit gstatic). React bleibt 18.3.1 (React 19 hat keine UMD-Dateien mehr → ginge nur mit Build-Schritt), Babel bleibt 7.25.6 (erzeugt die gehashten Kompilate; Tausch = neue Hashes + neuer Dateiname in wgapp.html/sw.js).

## Putzplan-Fairness (seit wg-v59) + Spielelemente (seit wg-v60, 2026-09-16)

- **Anlass:** torbe brachte den Müll „zu oft" raus. **Ursache war ein Fehler, keine Gefühlssache:** `done()` schrieb den Eintrag dem *Eingeteilten* gut (`userId: t.assignee`) und wechselte danach stur ab. Wer fremden Müll rausbrachte, bekam nichts dafür, und der andere war gleich wieder raus. Alte `pl`-Einträge bleiben so falsch zugeordnet, wie sie sind; das Zeitfenster lässt sie nach 90 Tagen auslaufen.
- **Regel (eine Herleitung, `choreNext`/`choreTally`/`choreMine`/`choreScore` über `Putzplan`):** gutgeschrieben wird, **wer den Haken setzt** (`wg_me`; ohne gewähltes Gerät wie früher der Eingeteilte). Als Nächstes dran ist, **wer diese Aufgabe in 90 Tagen seltener gemacht hat**. Bei Gleichstand ist es, wer sie länger nicht gemacht hat, und haben beide sie nie gemacht, bleibt die Einteilung. Wer im Rückstand ist, macht die Aufgabe so lange, bis er aufgeholt hat. Verworfen wurde „nach jedem Haken wechseln": Das belohnt Weglassen. **⚠️ Seit wg-v114 überholt** (torbe 20.10. will strikt abwechselnd, siehe Abschnitt wg-v114) — das „belohnt Weglassen" galt nur, solange der Eingeteilte gutgeschrieben bekam; seit der Haken dem Tippenden gehört und danach der ANDERE dran ist, landet eine gerettete Aufgabe wieder bei dem, der sie liegen ließ.
- **Punkte** `pts` je Aufgabe (1 kurz · 2 mittel · 3 groß) zählen nur für „Einsatz · 30 Tage" und die Übersicht, nicht für die Reihenfolge einer Aufgabe. Alte Einträge ohne `pts` nehmen die Punkte ihrer Aufgabe.
- **Einfach bedienen:**
  - **Haushalt-Tab:** Die Karte „🧹 Du bist dran" (`ChoreQuick`) zeigt nur MEINE fälligen Aufgaben, ein Tipp hakt ab.
  - **Tab:** Ein gelber Punkt am Tab Putzplan zeigt, dass für mich etwas fällig ist.
  - **Neue Aufgabe:** 12 Vorlagen zum Antippen, danach „⚡ Sofort speichern · ich fange an".
  - **Nach dem Abhaken:** 5 Sekunden lang Rückgängig (stellt `lastDone`/`assignee` wieder her und entfernt den Eintrag).
  - **Push:** nennt den Stand („Tom, du bist dran! (Torben 6× · Tom 2×)").
  - **Tägliche Erinnerung:** nur noch für eigene Aufgaben.
- **Spielelemente (seit wg-v60, Schalter unter Mehr → „Spielelemente“, je Gerät, **Standard AN** (wg-v61 kurz aus, seit wg-v65 wieder an — torbe 17.09.): `mods.game !== false`):**
  - **👑 Wochen-Duell:**
    - Punkte: Einsatz-Punkte Mo–So (`choreWeek`).
    - Krone: für den Sieger der Vorwoche (`choreCrown`), bei Gleichstand keine.
    - Anzeige: Block im Putzplan-Hero (`ChoreDuel`).
    - Push: **Montags** schickt `api/cron.js` das Ergebnis (`weekDuel`, spiegelt `choreWeek`, beide zusammen ändern) mit Push-Typ `game`.
    - Die Push-Einstellung `game` (`PUSH_PREFS_DEF`, DB-Regel) zieht mit dem Schalter mit. Der Cron nutzt `sendToSubs(…, { type: 'game' })`: Fehlt das Feld (alte Registrierung), gilt es als an, genau wie der Standard in der App. Nur `game: false` bekommt keine Duell-Push.
  - **🔥 Pünktlich-Serie** (`choreStreak`):
    - Jeder `pl`-Eintrag bekommt `late` (Tage über Fälligkeit, nur für den Eingeteilten).
    - Wer eine fremde überfällige Aufgabe rettet, schreibt `miss: <Eingeteilter>` dazu.
    - Die Serie bricht bei eigener Verspätung, bei `miss`, bei einer gerade überfälligen eigenen Aufgabe und bei alten Einträgen ohne `late`.
    - Anzeige in Haushalt-Karte, Duell, Rückmeldung (ab 2) und Push (ab 3).
  - Schalter aus heißt nur ausblenden: `late`/`miss` werden trotzdem geschrieben, deshalb stimmt die Serie nach dem Einschalten sofort.
  - **Reihenfolge beim Deploy:** Die DB-Regeln (Feld `game` im Push-Eintrag) MÜSSEN vor der App live sein. Sonst lehnen die alten Regeln die ganze Push-Registrierung ab, weil `push/<gerät>` die Regel `$other: false` hat.
  - **Sackgasse beim Bauen:** Inline-`node -e "…"` mit Backticks in Bash hat zweimal Text als Befehle ausgeführt (sogar `api/cron.js` als Shell-Skript). Folge waren leere Stellen in `cron.js`/Doku, sonst keine Schäden. Mehrzeilige Änderungen nur noch als Skriptdatei oder mit dem Editor.
  - Verworfen (torbe gefragt): Abzeichen, Tausch-Anfrage, Retter-Bonuspunkt.
- Der Haken läuft für beide Stellen (Putzplan und Haushalt-Karte) über `useChoreDone()`. Nie eine zweite Kopie bauen.

## Alltag (seit wg-v62, 2026-09-16 — torbe: „alle umsetzen“)

Neue Listen-Keys (INIT + LIST_KEYS + DB-Regel, **Regeln vor der App ausrollen**): `vr` Vorrat, `mk` Müllabfuhr, `aw` Abwesend, `wt` Waschtimer, `pr` Zahlung bestätigen, `qm` Schnell-Nachrichten, `rp` Reparaturen. Items dürfen nur einfache Felder haben (DB-Regel `$f`: Text ≤ 500, Zahl, Bool). Deshalb stehen die Vorrat-Meldungen als Text `outs: "iso,iso,…"` im Eintrag und nicht als Liste. Die Komponenten stehen gesammelt vor `function Haushalt` (Block „ALLTAG“).

- **Vorrat** (`StockCard`, Einkaufsliste): 8 Vorlagen ohne Einrichtung. Ein Tipp setzt „fast leer“ auf die Einkaufsliste und schickt eine Push (Typ `shop`), steht es schon offen drauf, passiert nichts. Aus den letzten 6 Meldungen berechnet die App den Ø-Abstand, daraus „Bald leer“ (≤ 2 Tage). „Bearbeiten“ blendet Einträge aus (Vorlagen kämen nach einem Löschen sonst sofort wieder) und legt eigene an.
- **Kassenzettel-Summe:** Abgehakte Einträge merkt sich die App 3 Std. je Gerät (`wg_bought`). Der Knopf „Betrag vom Kassenzettel eintragen“ öffnet das Ausgaben-Formular vorbelegt (Name, Lebensmittel, ich). Nach dem Speichern verschwinden die gekauften Einträge aus der Liste.
- **Müllabfuhr** (`PickupCard` im Putzplan):
  - Rhythmus je Tonne: `{kind, start, every}` in Wochen.
  - Aufgaben mit `pk` (Formular „Wie oft?“ → „… oder am Vorabend der Abholung“, Vorlagen Müll/Papier/Glas koppeln automatisch) werden am **Vorabend** fällig: `pickupDueIn`, erste Abholung P mit P−1 > lastDone.
  - `choreDueIn` liest dafür das Modul-Global `PICKUPS`, das `DataProvider` bei jedem Render setzt.
  - **Server spiegelt das in `api/_wg.js`**. `test/alltag.mjs` A1 und `test/cron_alltag.mjs` 1–7 rechnen dieselben Fälle.
- **Abwesenheit** (`AwayCard`, Banner im Haushalt): `isAway` über das Global `ABSENCES`.
  - `choreNext` überspringt Abwesende (Hülle um `choreNextRaw`).
  - `choreTally` zählt Einträge von Tagen nicht, an denen der andere weg war. So muss niemand nach dem Urlaub „aufholen“.
  - Eine Wirkung in AppInner gibt Aufgaben Abwesender an den ab, der da ist. Beide Geräte schreiben dabei dasselbe Ergebnis, doppeltes Schreiben schadet also nicht.
  - Der Server nennt über `taskWho` ebenfalls den Anwesenden.
- **Waschtimer** (`WashCard`): beide Geräte sehen den Countdown.
  - **Grenze:** Der kostenlose Tarif kann nicht in 90 Min. einen Push auslösen: Vercel Hobby hat nur tägliche Crons, Firebase Spark keine Functions, und für QStash o. ä. wäre ein Konto nötig.
  - Stattdessen meldet jedes Gerät das Ende einmal lokal (Marker `wg_wt_noted_<id>`). Das startende Gerät schickt, wenn es offen ist, zusätzlich eine Push.
  - Läufe fallen nach 12 Std. aus der Anzeige.
- **Zahlung bestätigen** (`Bal`, Props `mod`/`onSettle`):
  - Der Schuldner meldet „Ich habe €X bezahlt“, `pr` wird `open`, dazu eine Push `settle`.
  - Der Gläubiger antwortet „Angekommen ✓“ (ruft `settleAll` auf) oder „Nicht angekommen“ (`no` plus Push; der Schuldner sieht das 24 Std.).
  - Jedes `settleAll` (hs/gi) schließt offene `pr` seines Bereichs.
- **Schnell-Nachrichten** (`QuickMsgs`): 6 Vorlagen plus eigener Text, jeweils als Push `board`. Im Haushalt 12 Std. sichtbar, gespeichert werden max. 20 aus den letzten 24 Std.
- **Reparaturen** (`RepairCard`): Status `offen` → `gemeldet` (`md`) → `erledigt` (`dd`). Ab 14 Tagen „gemeldet“ wird der Eintrag rot, der Morgen-Cron erinnert an Tag 14, 21, 28 usw.
- **Jahresrückblick** (`YearReview` in der Übersicht): Umschalter Vorjahr/dieses Jahr, Ausgaben inkl. Archiv, teuerster Monat, Top-Kategorie, Putz-Punkte, häufigste Aufgabe. Am **1.1.** schickt der Morgen-Cron `yearReview()` fürs Vorjahr.
- **App-Kürzel:** `manifest.json` → `shortcuts` (`?a=ausgabe|muell|liste|waesche`, nur Android/Chrome, iOS kennt das nicht).
  - AppInner liest den Parameter **einmal**, entfernt ihn per `replaceState` und legt ihn ins Modul-Global `SHORTCUT`.
  - Die Karten verbrauchen ihn und setzen ihn danach auf `null`.
  - „Müll“ (`ShortcutRunner`) wartet auf den Sync und hakt die Aufgabe mit `pk:'rest'` bzw. mit dem Namen „Müll“ ab.
- **Server:**
  - `api/_wg.js` enthält die reine Logik.
  - `api/evening.js` ist ein **zweiter Cron um 17:00 UTC**: morgen Abholung → Push `putz`, sonntags Wochenüberblick `remind`.
  - `cron.js` (morgens) nutzt `taskDueIn`/`taskWho`, dazu Reparaturen und den Jahresrückblick.
- **Test-Falle:** Mit den neuen Eingabefeldern im Haushalt traf `locator('input.field').first()` in 5 älteren Suiten das Nachrichtenfeld statt des Formulars. Die Suiten suchen jetzt mit `.sheet input.field`. Außerdem liefert `innerText` Überschriften mit CSS-`uppercase` in Großbuchstaben, also Texte mit `/i` vergleichen. **`getByRole({name:'Fertig'})` findet auch Teiltreffer** (die Vorlage „Deine Wäsche ist fertig“). CI war deshalb rot (`visual.mjs`), und `logins.mjs` im Gate sowie die Live-Prüfung (`Senden`) sind daran gestolpert. Knopfnamen deshalb immer mit `exact: true` suchen oder auf `.sheet` eingrenzen.
- **Fehlersuche 16.09. (wg-v63), 6 Funde, jeweils mit Test und Gegenprobe:**
  1. **Waschtimer:** Meldete „fertig“ auch Stunden später beim Öffnen. Jetzt nur, wenn das Ende höchstens 2 Std. her ist. Der Merker liegt in einem einzigen Schlüssel `wg_wt_noted` statt je Lauf.
  2. **„Angekommen“:** Rechnete auch Posten ab, die nach der Meldung dazukamen. Jetzt zeigt die App einen Hinweis, fragt nach, und die Rollen kommen aus `pr.from/to` statt aus dem aktuellen Saldo.
  3. **Kassenzettel:** Leerte die Liste mit veraltetem Stand. Jetzt `setFn`.
  4. **Abwesenheit:** Eine neue Abwesenheit löschte die vergangenen, und alte Einträge zählten wieder. Jetzt bleiben 90 Tage.
  5. **Reparaturen:** Offene Einträge waren nicht löschbar.
  6. **Abend-Push:** Kam, obwohl die Tonne schon draußen war.
  - Dazu Tippflächen: `.section-hdr .hit` und die Chips sind jetzt 40 px hoch.
- **Sackgasse:** Die Vorrat-Karte war geschrieben, aber nicht eingesetzt. Aufgefallen ist das erst im Test (0 Knöpfe), nicht beim Bauen.

## Extra (seit wg-v64, 2026-09-16 — torbe: alle 10 Ideen)

Die Komponenten stehen gesammelt vor dem ALLTAG-Block (Block „EXTRA“). Neuer Listen-Key `zs` (Zählerstände), Gesamtbudget als `bud` mit id `total`.
- **Schnell-Eingabe** (`QuickExpense`, `parseQuick`): „12,50 Pizza“ oder „Döner 8 Euro allein“. Die **erste Zahl** ist der Betrag, „allein/nur ich/für mich“ setzt `owedBy`. Die Kategorie kommt vom letzten Posten gleichen Namens, sonst über Supermarkt-Wörter → `food`. Diktat funktioniert über das Mikrofon der Tastatur.
- **Preis-Gedächtnis** (`PriceHint` im Betrag-Schritt, nur Haushalt): „↺ Wie zuletzt“ + ▲/▼ ab 15 % Abweichung (Haushalt inkl. Archiv).
- **Gesamtbudget** (`TotalBudget`): Balken im Haushalt. Der Cron warnt bei 80/100 % wie bei den Kategorien (`b.id === 'total'` zählt alle Posten).
- **Einkaufs-Reihenfolge** (`ShopTurn`): Lebensmittel-Posten aus 30 Tagen. Dran ist, wer seltener eingekauft hat, bei Gleichstand der, der nicht zuletzt war.
- **Pflanzen/Tier:** 4 zusätzliche Putzplan-Vorlagen.
- **Heute** (`Heute`, Modul `heute`, Standard aus, Mehr → Module): zeigt Aufgaben, Abholung, Maschinen, Zahlungen, Ankündigungen, Nachrichten, Einkauf, Saldo und die Schnell-Eingabe.
- **Zählerstände** (`MeterCard` in der Übersicht):
  - Ablesungen `{kind,date,value}`; der Tarif steht als `{id:'cfg-<kind>', cfg:true, price, abschlag}`.
  - Hochrechnung: Ø/Tag zwischen erster und letzter Ablesung × 365 × Preis − 12 × Abschlag.
  - Am 1. erinnert der Cron (`meterReminder`, nur wenn schon abgelesen wurde).
  - Außerdem steht dort, wie viele Besuche je Person diesen Monat angekündigt wurden (Idee 5).
- **Kalender-Abo** (`api/ics.js`, `_wg.buildIcs`):
  - Die App holt per POST `{code}` einen **abgeleiteten Schlüssel**: sha256(BACKUP_KEY|ics|code). Der WG-Code landet so nie bei Google/Apple, und nach einem Code-Wechsel ist der Link tot.
  - Inhalt: Abholungen 12 Wochen voraus (Erinnerung um 19 Uhr am Vorabend, `TRIGGER:-PT300M`), Abwesenheiten, Ankündigungen, nächste Fälligkeit je Aufgabe.
  - Format: RFC 5545 (CRLF, Maskierung, Faltung nach 75 Oktetts, ohne Mehrbyte-Zeichen zu trennen). Bremse 60 Abrufe / 10 Min.
- **Darstellung** (`LookCard`, je Gerät `wg_theme` dark/light/auto, `wg_zoom` n/g/xg):
  - Das Früh-Skript im `<head>` setzt `data-theme` und `zoom` vor dem ersten Bild.
  - Hellmodus = Variablen-Block `[data-theme="light"]` mit dunkleren Akzenten. `--ink` ist die Schrift auf Akzentfarbe (dunkel bzw. weiß); dafür wurden alle `#0a120c` ersetzt außer Personen-/Kategorie-Hintergründe.
  - **Feste Personen-/Kategorie-Farben** als Schrift dunkelt ein Attributselektor ab (`[style^="color: rgb(…)"]`, `[style*=" color: rgb(…)"]`). So bleiben die gespeicherten Farben unverändert.
  - Prüfen mit `WG_THEME=light node test/_audit.mjs`, Stand 0 Befunde.
- **Sackgassen:**
  - Zweimal Escaping-Pannen: Regex-Backslashes in einem per Node-Template eingesetzten Code-Stück; `
` im Heredoc wurde zur echten Zeile. Lösung: Code-Stücke als eigene Datei schreiben und per Skript einsetzen.
  - Der erste Test auf die Schriftfarbe im Tab „Mehr“ fand nichts, weil dort keine Personenfarbe als Schrift vorkommt.

## Alltagstauglich (seit wg-v66, 2026-09-17 — torbe: „alle umsetzen“ nach der Nutzungs-Analyse)

Anlass war eine Messung mit realistischen Daten: 16,5 s Erststart nach Updates, Haushalt 3,9 Bildschirme mit 53 Bedienelementen (Ausgaben erst ab 1.792 px), Mehr 4,6 Bildschirme, Tab-Beschriftung 10 px, 6 verschiedene Dinge unter einem Push-Schalter.
1. **Vorab übersetzen** → siehe „Ausgeliefert wird dist/“ oben.
2. **„Heute“ ist Standard-Startseite** (`MOD_DEF.heute:true`, erster Tab; ein gespeicherter Tab gewinnt weiter). Ankündigungen (`BoardCard`, aus dem Haushalt herausgelöst), Nachrichten, Timer, Reparaturen, Logins und „Du bist dran“ stehen auf Heute. **Heute aus → alles wieder im Haushalt** (`heuteOn`). Der Haushalt zeigt nur noch Geld; „Mitbringen lassen“ ist in die Einkaufsliste umgezogen.
3. **Ein Weg je Sache:**
   - Die Schnell-Zeile ist der einzige Eingabeknopf: leer bzw. ohne Betrag → volles Formular mit vorbelegtem Namen. Ohne gewählte Person bleibt „+ Ausgabe hinzufügen“ trotzdem da.
   - Einkaufsliste: Die Vorschlags-Chips sind entfernt, gelernte Käufe (`slh` ≥ 2) erscheinen als Kacheln („+ auf die Liste“, Push „braucht“).
   - **„Alles abrechnen“ nur für den, der Geld bekommt** (oder wenn nichts offen ist); der Schuldner sieht den Hinweis auf „Ich habe bezahlt“ (Haushalt + Growbox).
4. **Push je Art:** `msg` (Kurz Bescheid), `wash`, `away`, `repair` + Schalter für `game`; notify.js-Liste und DB-Regel ergänzt. Morgens **eine Sammel-Push** `putzDigest` (max. 5 Aufgaben, Abwesende berücksichtigt) statt je Aufgabe eine.
5. **„Wer bist du?“** (`WhoAmI`): nicht blockierend oben auf Heute, Haushalt und Putzplan. Die Gruppe „Personen“ öffnet sich ohne Person von selbst.
6. **Mehr in 5 Gruppen** (`Fold`, Zustand `wg_fold_<id>`, Standard zu):
   - Die Gruppe öffnet sich von selbst bei Backup-Warnung oder Fehlerprotokoll (roter Punkt) und bei „Code geändert“, damit das Eingabefeld sichtbar ist (per Test gefunden).
   - Stolperfalle: `display:flex` im Stil überstimmt das `hidden`-Attribut, deshalb steuert `display` die Sichtbarkeit.
   - Tests klappen nach dem Wechsel auf Mehr alle Gruppen auf (`.fold-hdr[aria-expanded="false"]`).
7. **Lesbarkeit:** Tab-Beschriftung 11 px, `.cell-sub` 12,5 px, `--label3` dunkel .62.
8. **Kleinigkeiten:**
   - Waschtimer merkt sich die Dauer je Maschine (`wg_wt_last`).
   - **„Morgen“** in „Du bist dran“: `pt.snooze` → bis dahin nicht fällig, ohne Strafe für die Serie; beim Abhaken gelöscht. `_wg.taskDueIn` spiegelt das.
   - Einkaufsliste **nach Laden-Bereichen** sortiert (`SHOP_AREAS` per Stichwort, Bereich steht an der Zeile).
- **Test-Folgen:**
  - Tests ohne gespeicherten Tab starten jetzt auf Heute und wurden auf `wg_tab:'haus'` gestellt.
  - „Wer bist du?“ hat Personen-Knöpfe, deshalb Formular-Knöpfe per `.sheet .pick-btn` suchen.
  - `visual.mjs` sucht „Du schuldest“ nur im Fenster.
  - `paypal.mjs`/`torben.mjs` (nicht im Gate) erwarteten noch das vierstufige Formular und sind nachgezogen.
- **Fehlersuche 17.09. (wg-v67), jeweils mit Test:**
  - **Alte Modul-Stände:** Geräte, die unter v64/65 irgendeinen Schalter umgelegt hatten, speicherten `heute:false`, weil das damals Standard war. Bei ihnen fehlte die neue Startseite, deshalb gibt es jetzt eine einmalige Umstellung (`wg_heute_v1`).
  - **Laden-Bereiche:** `\b` kennt keine Umlaute („Weißwein“ → Kühlregal), deshalb gilt eine feste Prüf-Reihenfolge, spezifisch vor allgemein. Kurze Wörter werden nur als ganzes Wort erkannt (`wordRe`). Vorher landeten Reis bei Tiefkühl und Butterkekse im Kühlregal.
  - **Gelernte Kacheln** wurden beim Antippen zu Vorrat-Einträgen und hießen dann „fast leer?“.
  - **Sammel-Push** ohne zugeordnete Person zeigte „Bad (, 2 T. …)“.
  - **Gruppe mit Warnpunkt** ließ sich nicht zuklappen.
  - **„Heute“** meldete „nichts fällig“ auch bei ausgeschaltetem Putzplan.
  - **Update-Pfad v65 → v66** mit echtem Service Worker durchgespielt (`upgrade_dist.mjs`), ohne Befund.
- **Funde beim Umbau:**
  - Ohne Person gab es keinen Ausgaben-Knopf mehr.
  - Das Kürzel „Maschine läuft“ öffnete den Haushalt statt Heute.
  - „Neuen Code eingeben“ landete in einer zugeklappten Gruppe.

## Plus (seit wg-v68, 2026-09-17 — torbe: alle 10 Ideen)

Bausteine im Block `PLUS` in wgapp.html. Neue Listen-Keys: `sg ep kf inv rg ci`, jeweils in INIT, LIST_KEYS und `database.rules.json`. Die Regeln müssen **vor** der App live sein.
- **Warum ohne neues Rechenmodell:** Sparziel, Nebenkosten und gemischter Einkauf erzeugen nur normale `hs`-Posten mit `paidBy`/`owedBy`. Bilanz, Abrechnen und Export bleiben dadurch unverändert.
  - Verworfen wurden eigene Salden je Ziel: Die Bilanz hätte dann an drei Stellen addiert werden müssen, ein Fall von „doppelter Herleitung“.
  - Items dürfen nur einfache Felder haben (DB-Regel `$f`), deshalb stehen die Beträge je Person als `c_<userId>` im Item und nicht als Objekt.
- **Sparziel** (Haushalt, `sg`):
  - Einzahlungen gehen an den Verwalter.
  - „Gekauft“ erzeugt die Ausgabe (Verwalter zahlt, 50/50) und je Einzahlung der anderen einen Posten `paidBy: andere, owedBy: Verwalter`. Haben beide gleich viel eingezahlt, schuldet niemand etwas.
- **Nebenkosten** (Übersicht, `hs` mit `nk:true`):
  - Nachzahlung: je Person ein Posten `paidBy: Zahler, owedBy: Person`.
  - Guthaben: `paidBy: andere, owedBy: Empfänger`.
  - Der Anteil wird per Schieber auf die erste Person gesetzt.
- **Gemischter Einkauf:**
  - Der Kassenzettel-Schritt zeigt die abgehakten Artikel als Chips (`ReceiptMine`).
  - `addFromWiz` teilt auf: der gemeinsame Rest wird 50/50 geteilt, der Posten „Einkauf nur X“ bekommt `owedBy = Zahler`.
- **Essensplan** (`ep`, Heute):
  - Vorgeschlagener Koch ist, wer in 30 Tagen seltener gekocht hat.
  - „🛒 Zutaten“ setzt nur Fehlendes auf die Liste (Groß-/Kleinschreibung egal).
- **Kühlschrank** (`kf`): Cron schickt morgens **eine** Push für „heute/morgen“. Abgelaufenes erinnert nicht mehr (`fridgeReminders`).
- **Inventar** (`inv`, Mehr → „Inventar & Auszug“): Garantie-Hinweis ab 30 Tagen vorher.
- **Auszug:**
  - Portal `.print-sheet` (immer hell) mit Zählern, offenen Mängeln, Inventar und Bilanz.
  - `@media print` blendet alles andere aus.
- **WG-Regeln** (`rg`):
  - Eine Regel gilt erst, wenn **alle** `ok_<id>` gesetzt haben.
  - Wer sie vorschlägt, stimmt automatisch zu.
  - Ablehnen löscht die Regel (mit Rückgängig).
- **Monats-Check-in** (`ci`, id `<YYYY-MM>-<userId>`) — ⛔ **in wg-v100 entfernt** (Daten bleiben), Beschreibung nur noch Historie:
  - Fremde Antworten sind erst sichtbar, wenn alle geantwortet haben.
  - Sichtbar ist die Karte vom 1. bis 10. Danach nur, solange eine begonnene Runde unvollständig ist oder höchstens 3 Tage fertig.
  - Die erste Fassung hätte eine halbe Runde ab dem 11. versteckt.
  - Cron ruft am 1. auf.
- **Sprach-Kurzbefehl:**
  - `?a=ausgabe&t=<Text>` belegt die Schnell-Zeile im Haushalt vor und öffnet kein Formular. Die Vorlage steht in Mehr → Kalender & Kurzbefehl.
  - **Falle:** Die Schnell-Zeile (Kind) verbraucht `SHORTCUT_TEXT` schon beim Rendern, **vor** dem `useEffect` im Haushalt. Deshalb merkt sich der Haushalt den Wert per `useState`-Initialisierer (`voiceStart`). Vorher ging trotz Text das Formular auf.
- **Fund beim Testen (alter Fehler seit wg-v62):**
  - Zwei Artikel kurz hintereinander abhaken ließ den ersten wieder offen. Das Abhaken läuft per `setTimeout` (Animation), der zweite Timer schrieb die Liste aus seinem alten Render zurück (`set('sl', list.map…)`).
  - Jetzt liest `toggleL` die Liste über eine Ref und ändert per `setFn` nur den einen Eintrag.
- **Weitere Fallen dabei:**
  - Ein `// Kommentar` mitten in eine einzeilige JSX-Zeile gesetzt, kommentierte den Rest aus. Babel meldete den Fehler weit entfernt (bei `growCalc`).
  - `.sheet` gibt es auch geschlossen im DOM, Tests prüfen deshalb `.sheet:visible`.
  - `.btn-sec` ist auf der hellen Druckseite im Dunkelmodus unsichtbar, dort gelten feste Farben.
- **Fehlersuche 17.09. (wg-v69):** per Agenten-Workflow (3 Sonnet-Linsen: Geld, State, Randfälle), jeder Fund im Hauptloop am Code geprüft.
  - **Gemischter Einkauf:** Hatte Tom bezahlt, wurden „nur für dich“-Artikel Tom angelastet. Jetzt gilt `owedBy = me`, also das Gerät.
  - **Gemischter Einkauf:** „X zahlt alles“ wurde mit einer 50/50-Teilung überschrieben. Die Teilung greift jetzt nur bei 50/50, die Auswahl nur mit `me`.
  - **Sparziel:** Der Kauf las den Stand beim Öffnen des Sheets. Er liest jetzt `D.sg` neu (`cur_`).
  - **Sparziel:** Ein Ziel ließ sich nicht auflösen. „Doch nicht kaufen“ bucht jetzt die Einzahlungen der anderen als Schuld des Verwalters.
  - **Nebenkosten:** Ab 3 Personen ging die dritte leer aus. Jetzt wird gleich verteilt und der Schieber nur bei 2 Personen gezeigt. Den Cent-Rest bekommt die letzte Person, die Summe entspricht damit dem Betrag.
  - **Sprach-Kurzbefehl:** Der Text wurde bei jedem `a=` übernommen, jetzt nur bei `ausgabe`. Ohne gewählte Person ging er verloren, jetzt öffnet sich das Formular mit Name und Betrag (`parseQuick`).
  - **Inventar:** Besitzer, die nicht mehr in der WG sind, waren unsichtbar. Dafür gibt es jetzt die Gruppe „Ehemalige“.
  - **Push-Texte:** Nach der letzten Check-in-Antwort kam „du auch?“, jetzt „Alle haben geantwortet“. Wer eine eigene, gültige Regel aufhebt, informiert jetzt den anderen.
  - **Doppelte Artikelnamen** im Kassenzettel sind jetzt eindeutig (React-Key).
  - **Widerlegt:** „`toggleL` schreibt `!it.done` aus dem Ref statt `!i.done`“. Das ist gewollt: Man setzt den Stand, den man sieht. Umzukehren, was schon im Speicher steht, würde einen gleichzeitigen Haken des anderen wieder aufheben.
  - **Nicht per Test abgedeckt:** der veraltete Stand im Sheet (braucht zwei Geräte).
  - **Zweimal dieselbe Falle:** ein `//`-Kommentar in einer JSX-Einzeile. **Kommentare in Einzeilern immer als `/* */`.**
  - **Workflow-Falle:** Der gespeicherte Workflow `bug-hunt` wurde wegen CRLF als „control characters“ abgelehnt, deshalb lief das Skript inline mit LF.
  - Test plus 70/70, 8 neue Gegenproben rot.
  - **Wackler im Gate: `sync.mjs` A2** war auch auf v68 in 2 von 3 Läufen rot. Der Playwright-Klick auf „Fertig“ dauerte unter Last länger als die 400-ms-Schreibfrist, dadurch stimmte die Vorbedingung „Antwort vor dem Flush“ nicht mehr.
    - Jetzt laufen Klick und `fire()` im selben `evaluate` (`fireOnFinish`). Danach 5 von 5 Läufen grün.
- **Gegenproben:** 11 Stück, alle rot:
  - Abhaken, Sprache, Warten, Koch, Zutaten, Zustimmung
  - Einzahlung, nur-ich, Anteil, Druck, abgelaufen (Server)

## Mehr (seit wg-v70, 2026-09-18 — torbe: alle 10 Ideen)

Bausteine im Block `MEHR` in wgapp.html (vor `PLUS`). Neue Listen-Keys: `st vo lh wa kt wk ga`, jeweils in INIT, LIST_KEYS und `database.rules.json`. Die Regeln müssen **vor** der App live sein. Neuer Vercel-Endpunkt `api/guest.js`.
- **Status** (`st`, id = userId):
  - Einträge `{text, back, until}`. Ohne „zurück um“ gilt der Status bis Mitternacht, sonst bis zur Uhrzeit plus 1 Std.
  - Er wird nie gelöscht, sondern ausgeblendet, sobald `until` vorbei ist. Ein Minuten-Timer sorgt dafür, dass er ohne Neuladen verschwindet.
- **Umfragen** (`vo`):
  - Die Möglichkeiten stehen als `"A|B"` in einem String, weil Items nur einfache Felder haben dürfen. `|` im Text wird zu `/`.
  - Das Ergebnis ist erst nach der eigenen Stimme sichtbar. Entschieden ist die Umfrage, wenn alle gestimmt haben oder die Frist vorbei ist; dann geht eine Push „Entschieden“ raus.
  - „Ohne Namen“ blendet nur die Namen aus, gespeichert wird weiter `v_<uid>`. Die Beschriftung sagt deshalb nicht „geheim“.
- **Wartung** (`wa`, Abstände in Monaten, `addMonthsISO` kappt am Monatsende) und **Ausleihe** (`lh`):
  - Heute zeigt nur Fälliges und Überfälliges (`HomeDueCard`).
  - Server (`maintReminders`/`loanReminders`): Push am Fälligkeitstag. Überfälliges und nie Erledigtes nur montags, damit es nicht täglich nervt.
- **Verbrauch je Monat:**
  - `monthlyUse` interpoliert linear zwischen den Ablesungen. Gezählt werden nur Monate, die ganz zwischen zwei Ablesungen liegen.
  - **Fund beim Testen:** Eine Ablesung am 1. ließ den ersten Monat fallen.
  - Hinweis bei mehr als 1,3 × dem Schnitt der letzten 6 Monate; Vorjahresvergleich ab einem Jahr Ablesungen.
- **Monatsbericht:** Druckseite wie der Auszug (`hsAll` des Monats, Anteile wie `hsNetOf`), dazu „Als Text“ über `navigator.share` oder Kopieren.
- **Kaution** (`kt`, ein Eintrag `k`):
  - Die Rückzahlung auf das Konto von X wird anteilig nach Einzahlung verteilt. Je andere Person entsteht ein Posten `paidBy: sie, owedBy: X`, also schuldet X ihr den Anteil.
  - Steht auch auf der Übergabe-Seite.
- **Wochen-Korb** (`wk`): setzt nur Fehlendes auf die Liste; „aus häufigen Käufen“ nimmt `slh` mit n ≥ 3.
- **Mitbewohner-Wechsel:**
  - Gesperrt bei offener Bilanz (inklusive Growbox) oder offenem Sparziel.
  - Die neue Person bekommt eine neue ID. Putz-Aufgaben und Kautions-Anteil gehen über, Status und Abwesenheiten der alten Person werden gelöscht.
  - Das Inventar der alten Person landet unter „Ehemalige“. WG-Regeln brauchen die Zustimmung der neuen Person, weil `ok_<neu>` fehlt – so ist es gewollt.
  - **Alle** bekommen `joined = heute`. `choreTally` zählt erst ab dem jüngsten `joined`, sonst müsste die neue Person 90 Tage „aufholen“.
  - Verworfen wurde, die alte ID weiterzuverwenden: Dann gälten Toms Putzpunkte, Stimmen und Regel-Zustimmungen für Kim.
- **Gast-Link** (`ga`, Eintrag `info` mit `wifi`, `pw`, `note`, `v`):
  - `/api/guest` erzeugt per POST mit dem Code einen Schlüssel aus BACKUP_KEY, Code und `v`. Per GET liefert der Endpunkt reines HTML ohne Skripte.
  - Header: eigene CSP `default-src 'none'`, `no-store`, `noindex`.
  - Inhalt: WLAN, Hinweis, nur **gültige** Regeln, nächste Müll-Termine. Nichts vom Geld.
  - Nutzertext wird escaped, siehe Test 45.
  - Der Server kennt `v` erst nach dem Lesen der WG, deshalb kommt zuerst die Bremse, dann das Lesen, dann der Vergleich.
  - „Alle Gast-Links ungültig machen“ zählt `v` hoch, ein Code-Wechsel wirkt genauso.
- **Tests:** mehr 44/44, cron_alltag 64/64.
- **Gegenproben:** 13 Stück, alle rot:
  - Browser: Ablauf, verdeckt, Pipe, fällig, Kaution-Anteil, Korb, Sperre, Einzug, erster Monat
  - Server: Monatsende, Montag, Escape, Version

## Feinschliff 19.09. (wg-v71)

- **„Du schuldest" war uneinheitlich** (torbe: Heute 58,25 €, Pop-up 66,25 €).
  - „Heute" rechnete nur den Haushalt, Start-Pop-up und Haushalt-Ring Haushalt + Growbox.
  - Jetzt nutzen Heute und Übersicht `myBalance(D, id, mods)`, dieselbe Funktion wie das Pop-up. Heute zeigt die Aufschlüsselung „(Haushalt € + Growbox €)".
  - Die Übersicht rechnete schon vorher richtig; ihre Gegenprobe blieb grün, sie wurde aber trotzdem auf die gemeinsame Funktion umgestellt, damit der Growbox-Schalter überall gleich wirkt.
- **Push-Hinweis auf „Heute"** (`PushNudge`):
  - Eigenes Gerät aus, blockiert oder iPhone nicht installiert → passende Karte. „Einschalten" springt zu Mehr → Benachrichtigungen (`PUSH_JUMP`, `wg_fold_push`).
  - Andere Person ohne Push-Gerät → Karte mit WhatsApp-Text (`wa.me`) und „Später" (7 Tage).
  - Push-Einträge speichern jetzt `uid` (DB-Regel `push/$dev/uid`). Alte Einträge werden über den Namen zugeordnet und beim nächsten Öffnen nachgetragen.
  - Ohne Service Worker behauptet die Karte nichts (Status „na").
  - **Testfalle:** Headless meldet `Notification.permission` immer „denied", im Test wird es per `addInitScript` auf „default" gesetzt.
- **Bankverbindung je Person** (`users[].holder/iban/bic`, einfache Felder):
  - Unter Mehr → Personen eintragen. Die IBAN wird per Mod 97 geprüft und in 4er-Blöcken angezeigt.
  - Kontoinhaber ist frei wählbar, etwa „Torben-Bastian Steen" statt des Anzeigenamens.
  - `BankBox` in der Bilanz: Wer zahlt, bekommt 📋 IBAN, Betrag und alles (Empfänger, IBAN, BIC, Betrag, Zweck); wer Geld bekommt, „Bankdaten … schicken".
  - Der Gast-Link zeigt sie nie (Test 44b).
- **Test-Wackler `ux` H1:** Vergleichszeit über einen Minutenwechsel, jetzt mit 1 Minute Toleranz.

## Ersteinrichtung, Verrechnen, Profil-Sperre (wg-v72, 19.09.)

- **Einrichtungs-Assistent** (`Onboarding`, Block „EINRICHTUNG"): Vollbild-Karte, Schritte gleiten herein (`onbIn`/`onbBack`), Fortschrittsbalken, Konfetti; `prefers-reduced-motion` schaltet die Animationen ab.
  - **Neue WG:** Willkommen → Personen (eigener Name + Mitbewohner, Farben ohne Doppelte) → WG-Name/Emoji (`cf`, Eintrag `wg`, steht auf „Heute") → Bereiche (Module je Gerät) → Putzplan-Vorlagen + Müllabfuhr (Termin und Rhythmus) → Geld (PayPal, Kontoinhaber, IBAN geprüft) → Push → Einladen (Code + `wa.me`-Link `?join=CODE`) → Fertig.
  - **Beitreten:** `?join=` oder Code eingeben → `onbCodeExists` liest `wg/<code>/users` (8 s Zeitlimit) → `wg_join_mode=remote` + `setWgCode` → nach dem Sync „Wer bist du?" (oder „Ich bin neu hier": neue Person mit freier Farbe).
  - **„Mein Profil einrichten"** (Mehr → Personen) öffnet den persönlichen Teil: Name, Farbe, Bereiche, Geld, Push.
  - **Wann er erscheint:**
    - Nur, wenn der Code auf diesem Gerät erzeugt wurde (`wg_fresh`, gesetzt im DataProvider) und `wg_setup_v1` fehlt, oder bei einem Einladungslink auf so einem Gerät.
    - Auf eingerichteten Geräten wird ein Einladungslink mit fremdem Code **ignoriert**, sonst würde ein Klick die WG wechseln.
    - Tests setzen immer `wg_code` und sehen ihn deshalb nie.
  - Jeder Schritt speichert sofort. Am Einrichtungstag unterdrückt `tryStart` das Wochen-Startfenster, sonst fragt es direkt nach dem Assistenten dasselbe.
  - **Fallen:**
    - `s="… „Heute"."` – das gerade Schlusszeichen beendet das JSX-Attribut („Unexpected token"). Im Block ist jetzt überall `„…“` gesetzt.
    - Personen sind in der RTDB eine **Liste**. Testdaten als Objekt `{a:…}` führten zum Absturz `users.find is not a function`, der Fehler lag in den Testdaten.
    - Ein Umlaut-Code (`KÜHL-…`) steht im WhatsApp-Link doppelt kodiert, der Test dekodiert zweimal.
- **Verrechnen Haushalt + Growbox** (torbe: „ich habe 8 € plus aus der Growbox"):
  - Ist in der Growbox etwas offen (`giOpen`, nur bei 2 Personen), nutzt der Haushalt-Ausgleich `payBals` = Haushalt + `growCalc.net`. Banner, PayPal, IBAN-Betrag und Zahlungsmeldung zeigen denselben Betrag wie „Heute" und das Pop-up (58,25 statt 66,25), dazu die Zeile `bal-parts`.
  - „Alles abrechnen" schließt Haushalt **und** Growbox. Es entstehen zwei `stl`-Einträge: `hs` mit dem verrechneten Betrag und `withGi`, dazu `gi` mit Betrag 0 und `viaHs`. Rückgängig öffnet beide wieder.
- **Fremde Profile gesperrt** (torbe: „als Torben nicht Toms PayPal ändern"):
  - Ist `me` gesetzt, sind Name, PayPal, Kontoinhaber, IBAN und BIC anderer Personen `readOnly`, mit dem Hinweis „🔒 Nur X kann das …".
  - „Das bin ich" für eine andere Person fragt nach. Ohne gewählte Person bleibt alles offen (Ersteinrichtung).
- **Tests:** onboarding 33/33, mehr 76/76.

## Miete (wg-v73, 20.09.)

- **Key `mi`:** ein Eintrag `cfg` (`total`, `day`, `mode` `extern`|`holder`, `holder`, Anteile `s_<uid>`) und je Monat und Person ein Zahlungs-Beleg mit der ID `<YYYY-MM>-<uid>` (`amount`, `ts`, `by`).
- **Bewusst kein `hs`-Posten:** Miete läuft am WG-Topf vorbei (jede Person an den Vermieter bzw. an die sammelnde Person). Als Ausgabe gebucht stünde sie doppelt in Bilanz und Abrechnung.
- **Anteile** (`rentShares`): eigener Betrag je Person, der Rest gleich verteilt; der Rest-Cent landet bei der letzten automatisch berechneten Person, damit die Summe exakt stimmt.
- **Fälligkeit** (`rentDue` / `rentDueIso`): Tag 1–28 in der Eingabe, beim Rechnen zusätzlich auf die Monatslänge gekappt.
- **Abhaken** darf die eigene Zeile jede Person; alle Zeilen nur, wer einsammelt (`mode: 'holder'`). Nochmal tippen nimmt den Beleg zurück (mit Rückgängig).
- **Heute** zeigt die eigene Miete ab 3 Tagen vor Fälligkeit und danach, bis sie bezahlt ist.
- **Server** (`rentReminders`): 2 Tage vorher, am Stichtag, danach montags; im Text stehen die noch offenen Namen, weil Pushes nicht pro Person zugestellt werden können.
- **Falle beim Bauen:** Die Heute-Zeile stand im Code **vor** der Hilfsfunktion `row` → „row is not a function“, die ganze App zeigte die Fehlerseite. Bei Einfügungen in bestehende Funktionen auf die Reihenfolge der `const`-Definitionen achten.
- **Tests:** miete 21/21 (bewusst mit **drei** Personen), cron_alltag 71/71, 4 Gegenproben rot.

## Größere WGs (wg-v74, 20.09.)

Die App war auf genau zwei Personen zugeschnitten: ein Schuldner, ein Gläubiger, ein Betrag. Ab drei Personen gilt jetzt ein **Verrechnungsplan**.
- **`settlePlan(bals)`:** greedy — größter Schuldner an größten Gläubiger, bis beide bei null sind. Ergibt höchstens n−1 Überweisungen und ist bei zwei Personen genau das bisherige Paar (Anzeige unverändert).
- **`BalPlan`** ersetzt ab 3 Personen das Banner: eine Zeile je Überweisung, eigene Zeilen zuerst. PayPal-Knopf und IBAN-Box stehen nur an der Zeile, die man selbst zahlt.
- **„Heute"** zeigt je offener Überweisung mit eigener Beteiligung eine Zeile.
- **Abrechnen** darf, wer Geld bekommt; Schuldner sehen den Hinweis. Der Beleg (`stl`) hat ab 3 Personen `fromId`/`toId` `null`, `amount` = Summe des Plans und `plan` als Text (Items dürfen nur einfache Felder haben).
- **Übersicht** und **Übergabe-Seite** listen den Plan statt eines Paares.
- **Weiterhin auf zwei Personen ausgelegt:** die Growbox-Verrechnung im Haushalt (`giOpen`), der Nebenkosten-Schieber (ab 3 wird gleich verteilt) und der Mitbewohner-Wechsel. Wenn die App mal für größere WGs ausgerollt wird, sind das die nächsten Stellen.
- **Tests:** gross 24/24 (3 und 4 Personen, plus die Gegenprobe, dass zwei Personen unverändert aussehen).

## Fair (wg-v75, 20.09. — torbe: alle 12 Ideen, Teil 1)

Neue Listen-Keys: `tb` (Aufgaben-Abgaben), `bk` (Belegungen); `cf` bekommt den Eintrag `limit`.
- **Auslage-Rotation** (`advanceNext`): vergleicht die offenen Posten der letzten 30 Tage je Person und schlägt vor, wer diesmal vorstreckt. Erst ab 3 Posten und mehr als 20 € Unterschied — sonst ist der Hinweis nur Lärm.
- **Abrechnungs-Wächter** (`debtWatch`): meldet sich, wenn die höchste offene Summe über der Grenze liegt (Standard 50 €) **oder** der älteste offene Posten älter ist als die Grenze (Standard 30 Tage). Beides in der Karte änderbar, gespeichert als `cf`-Eintrag `limit`.
- **Budget-Hochrechnung:** bisherige Ausgaben durch den Tag des Monats mal Monatslänge; erst ab dem 5. sichtbar, vorher ist die Hochrechnung Unsinn.
- **Aufgabe abgeben** (`tb`): „Kann nicht" legt ein Angebot an, die Aufgabe bleibt so lange zugeteilt. Wer übernimmt, wird zuständig; Punkte bekommt weiterhin, wer abhakt. Eigene Abgabe per „Doch selbst" zurückziehen.
- **Belegung & Ruhezeiten** (`bk`): Bad, Waschmaschine, Küche als Zeitfenster, dazu „Ruhe bitte" und „Party/Besuch". Überschneidungen im selben Bereich werden vor dem Speichern abgelehnt, ebenso ein Ende vor dem Start. Einträge älter als 7 Tage räumen sich beim nächsten Speichern weg.
- **Tests:** fair 23/23, 5 Gegenproben rot.
- **Falle (wieder):** Ein per `node -e` eingefügter Gegenprobe-Block zerriss an den Anführungszeichen. Solche Einfügungen gehören ins Write/Edit-Werkzeug.

## Laden, Essen, Vermieter (wg-v76, 20.09. — torbe: alle 12 Ideen, Teil 2)

Keine neuen Listen-Keys: `hs`- und `sl`-Einträge bekommen `shop` (und `sl` zusätzlich `tour`), `cf` die Einträge `vermieter` und `notfall`.
- **Preise je Laden:** Im Ausgaben-Formular lässt sich der Laden wählen (`ShopPick`, bekannte Läden aus den bisherigen Posten + Vorschläge). `priceByShop` liefert je Laden den günstigsten Kauf; der Preis-Hinweis zeigt „zuletzt … · Laden" und „💰 Günstigster: X".
- **Reste-Rezepte** (`recipeIdeas`): feste Liste einfacher Gerichte, abgeglichen mit Kühlschrank und Vorrat. Sortiert nach: nutzt Ablaufendes → wenig fehlt → viel da; höchstens 3 Vorschläge, erst ab 2 vorhandenen Zutaten. „🛒" setzt Fehlendes auf die Liste, „Einplanen" legt das Gericht für heute in den Essensplan.
- **Einkaufs-Touren:** Jeder Listeneintrag kann einen Laden bekommen (Chip in der Zeile). Die Leiste über der Liste zeigt je Laden die Anzahl; ein Tipp übernimmt die Tour (`tour` = me, Push an die anderen). „Nur meine Tour" blendet den Rest aus.
- **Mängelanzeige an den Vermieter** (`cf`-Eintrag `vermieter`): erzeugt ein fertiges Schreiben mit allen offenen Mängeln und 14 Tagen Frist – drucken, als E-Mail öffnen oder Text kopieren. „Abgeschickt – Frist merken" setzt alle Mängel auf „gemeldet" und trägt `due` ein; die Reparatur-Zeile zeigt die Frist und färbt sie rot, wenn sie abläuft. **Vorlage, kein Rechtsrat.**
- **Notfall-Infos** (`cf`-Eintrag `notfall`): Sicherungskasten, Absperrhahn, Therme, Hausmeister. Erscheinen auch auf der Gast-Seite (`guestView.emergency`) – Vermieter-Daten bleiben dort draußen.
- **Tests:** laden 26/26, cron_alltag 73/73, 6 Gegenproben rot.
- **Test-Falle:** Die Rezept-Gegenprobe blieb zuerst grün, weil im Testdatensatz nur **ein** Rezept in Frage kam – die Reihenfolge war gar nicht prüfbar. Seeds so wählen, dass die geprüfte Eigenschaft überhaupt sichtbar wird.

## Englisch (wg-v77, 20.09. — torbe: „englisch als letzten punkt noch umsetzen")

Deutsch bleibt die Quellsprache: im Code steht der deutsche Text, Englisch kommt aus einem Wörterbuch. Fehlt ein Eintrag, steht Deutsch da — nie ein leerer Platz oder ein Schlüsselname.

- **Laufzeit:** `LANG` aus `wg_lang` (nur dieses Gerät), `TT(de, …args)` ersetzt `{0}`-Platzhalter, `LOC()` gibt `en-GB`/`de-DE` für Datum und Zahlen. **`setLang` lädt die Seite neu** — `TT` wird auch außerhalb von Komponenten ausgewertet (Konstanten wie `TABS`, `CATS`), ein Wechsel im laufenden Betrieb erwischte die nicht.
- **Wörterbuch:** Quelle ist `lang/en.json`, in `wgapp.html` steht sie als `<script id="wg-en">` **vor** dem JSX-Block (Einzeldatei + Hash-CSP erlauben kein `fetch`). Ablauf: `node scripts/i18n-dict.mjs --merge <neu.json>` → `--write`. **Danach immer `csp-hashes.mjs --write`** — es sind jetzt 5 gehashte Skripte.
- **Werkzeuge** (alle mit Probelauf, `--write` schreibt erst):
  - `i18n-scan.mjs` — zählt sichtbare Texte (nur lesen).
  - `i18n-codemod.mjs` — JSX-Text, Attribute nach Whitelist, Vorlagen in `notifyOthers/undo/askConfirm/flashPush/setMsg`.
  - `i18n-codemod2.mjs` — Texte in Bedingungen (`{x ? 'a' : 'b'}`) und in Anzeige-Helfern (`row`, `line`).
  - `i18n-listen.mjs` — feste Listen (`TABS`, `CATS`, Vorlagen …) und die `OnbTitle`-Attribute `t`/`s`.
  - `i18n-entpacken.mjs` — nimmt `TT(…)` wieder ab, wo kein Anzeigetext drinsteht.
  - `i18n-dict.mjs --luecken` — alle `TT("…")`-Schlüssel aus dem Quelltext ohne Übersetzung.
- **Test:** `node test/english.mjs` (13 Checks): Umschalter, Kern-Texte, Datums-/Zahlenformat, **Leck-Test** (auf Heute/Haushalt/Putzplan/Übersicht/Mehr darf kein deutsches Wort stehen) und „Deutsch bleibt unverändert". Gegenprobe: `node scratchpad/gegenprobe-english.mjs` sabotiert fünf Stellen einzeln, jede muss den Test rot machen.
- **Teuer gelernt — ein Codemod, der Text erkennen will, verpackt irgendwann Schlüssel.** Der Filter „enthält typisch deutsche Wörter" ließ „Einkaufsliste" durch; der Gegenfilter „alles außer Technik" verpackte dafür `'shop'`, `'putz'`, `'wg-exp'` und den Modulschlüssel `'heute'`. Beides fällt in Tests nicht auf, solange das Wörterbuch den Schlüssel nicht kennt — **erst die Übersetzung bricht dann Push-Filter und Modul-Schalter**. Deshalb `i18n-entpacken.mjs` mit fester Ausnahmeliste und die Regel: nach jedem Codemod die kurzen kleingeschriebenen `TT`-Argumente durchsehen.
- **Was bewusst deutsch bleibt:** Server-Texte (Cron-Pushes, Gast-Seite, `api/`) und der CSV-Export (Semikolon + deutsche Kommazahl für Excel).

## Push-Diät (wg-v79, 21.09. — torbe: „nicht alles sollte per push benachrichtigung kommen … nur die allerwichtigsten sachen")

Vorher ging fast alles als Push raus: jede neue Ausgabe, jeder Listeneintrag, jede erledigte Aufgabe an alle — und morgens schickte der Server **jede Erinnerung einzeln** (an einem Monatsersten bis zu ~10 Pushes).

- **Regel:** Push nur, wenn es **dich betrifft oder eine Handlung braucht**. Alles andere steht ohnehin auf „Heute" und in den Listen.
  - **Wichtig (Standard an):** `settle` (Zahlung bestätigen, Abrechnung, Miete gezahlt, Sparziel-Einzahlung annehmen, Nebenkosten, Kaution), `putz` (Müll am Vorabend, Aufgabe abgegeben/übernommen), `remind` (**eine** Morgen-Push), `msg` (Kurz Bescheid), `wash` (Maschine fertig).
  - **Leise (Standard aus, unter Mehr → Benachrichtigungen einzeln einschaltbar):** `exp`, `shop`, `done` (neu: „X hat erledigt"), `board` (inkl. „Maschine läuft"), `away`, `repair`, `game`, `digest` (neu: Monats-/Jahresrückblick, Check-in-Aufruf, Wochenüberblick).
  - Ohne Typ (Login-Code-Übergabe) geht immer raus — bewusst.
- **Bündelung** in `api/_wg.js` (reine Funktionen): `morningPlan` fasst alle Handlungs-Meldungen zu **einer** Push zusammen („☀️ Heute: 5 Dinge", Reihenfolge Miete → Putzplan → Abrechnung → Kühlschrank …, höchstens 3 Texte + „+N weitere in der App", ≤ 240 Zeichen, Tag `morning-<datum>`). `eveningPlan` macht aus mehreren Tonnen **eine** Müll-Push; der Sonntags-Überblick ist `digest`.
- **Alte Geräte:** Ihre gespeicherten Einstellungen haben „alles an" — das war nur die alte Voreinstellung, nie eine Wahl. Deshalb:
  - Server (`subWants` in `api/_push.js`): Gerät mit `pv < 2` bekommt leise Arten nicht, auch wenn dort `true` steht. Ein bewusstes `false` bei einer wichtigen Art bleibt.
  - App (`pushPrefsNow`, **eine** Stelle statt vorher drei getrennter Lesestellen): stellt beim ersten Laden einmalig um und setzt `pv: 2`. Danach wird die eigene Wahl nie wieder überschrieben.
- **Drei Fallen, alle mit Test abgesichert** (`test/push_diaet.mjs`, 27 Checks; Gegenprobe `scratchpad/gegenprobe-push.mjs`, 7 Sabotagen rot):
  - **Unbekannter Typ = geht immer raus:** `notify.js` macht aus einem Typ, der nicht in seiner Liste steht, `undefined` — und ohne Typ filtert der Server nichts. Neuer Typ ⇒ dort eintragen. Test C1 prüft jeden `notifyOthers`-Typ der App.
  - **DB-Regeln lehnen unbekannte Felder ab** (`push/$dev/$other: false`): ohne Regeln für `done`, `digest`, `pv` wäre „Push aktivieren" komplett gescheitert. **Regeln vor der App deployen** (`ship --rules`). Test C3.
  - **Leise-Liste steht zweimal** (`PUSH_LEISE` in der App, `LEISE` im Server) — Test C2 hält beide gleich.
- Nebenbei: Push-Aktivieren aus dem Start-Hinweis schrieb keine `uid` — jetzt wie unter „Mehr".

## Seit du zuletzt da warst (wg-v80, 22.09. — torbe: „weiter ausbauen" nach der Push-Diät)

Seit vieles nur noch leise kommt, braucht es eine Stelle zum Nachlesen.
- **Verlauf `ak`** `{id, ts, by, t, b, k}` — geschrieben in **`notifyOthers`**, also bei allen ~44 Ereignissen auf einmal, auch leise Arten und offline (Daten syncen später, die Push entfällt). Warum dort: die meisten Einträge haben nur ein Tagesdatum, keine Uhrzeit; jede Liste einzeln nachzurüsten wären 40 Stellen. Grenze: `AK_MAX` 80 Einträge, `AK_TAGE` 14 Tage, beim Schreiben per Funktions-Updater gekappt.
- **🔒 Nie die Login-Freigabe** (`tag 'wg-login'`, ohne Typ): deren Push-Text enthält den Einmal-Code = Schlüssel zum Chiffretext in `ls`. Test: `logins.mjs` A9b prüft **nach** dem Push-Versand Verlauf, Server und Writes.
- **Karte „🕘 Seit du zuletzt da warst"** auf Heute (`NewsCard`): Ereignisse der anderen seit dem letzten Besuch dieses Geräts, neueste zuerst, 5 + „weitere anzeigen", „✓ Gelesen". `SEEN_AT` = Stand beim Start und bleibt die Sitzung über gleich (sonst verschwände die Karte sofort); gespeichert wird `wg_seen` erst bei `visibilitychange→hidden`/`pagehide` oder per „Gelesen". Erster Start ohne Stand: letzte 24 Stunden.
- **Zähler am App-Symbol** (`AppBadge`, Badging API): Anzahl ungelesener Ereignisse; der Service Worker setzt bei einer echten Push einen Punkt. Ohne Unterstützung passiert nichts.
- **Bekannte Grenze:** Titel stehen in der Sprache des Absenders (werden beim Senden übersetzt) — auf Englisch erscheinen Toms deutsche Einträge deutsch.
- **Tests:** `neu.mjs` 18 Checks (echter Weg: Tom trägt eine Ausgabe ein → Verlauf → Torbens Heute), `logins.mjs` A9b; Gegenprobe `scratchpad/gegenprobe-neu.mjs`, 7 Sabotagen rot.

## Optik, Release 1 von 3 (wg-v81, 22.09. — torbe: „optische verbesserungen planen", alle 7 Pakete gewählt)

Plan: v81 Fundament (Messung, Bausteine, Tab-Leiste) · v82 Heute aufräumen + Leer-/Ladezustände · v83 Desktop-Breite + Rückmeldung/Animation.
- **Messung zuerst — `test/a11y.mjs`:** Kontrast (WCAG AA, hell + dunkel, alle Hauptseiten), Tap-Ziele ≥ 40 px, Fokus-Ring, Tab-Beschriftung einzeilig bei 390 und 360 px. Ergebnis: **Kontrast und Fokus waren schon in Ordnung**, Tap-Ziele bis auf einen neuen Knopf auch.
  - **Zwei Mess-Fallen, beide selbst gefunden:** (1) Texte auf Farbverlauf wurden übersprungen — 389 von 668 ungeprüft, K1 trotzdem grün. Jetzt zählt jede Farbstufe (schlechtester Wert), und **K0 bricht laut ab, wenn weniger als 80 % gemessen werden**. (2) Die App vergrößert kleine Knöpfe unsichtbar per `::after` (CSS „Größere Tippflächen ohne sichtbare Änderung"); die erste Messung sah nur den Kasten und meldete 88 Stellen. Mein daraufhin geschriebenes CSS hätte An/Aus-Schalter sichtbar vergrößert — zurückgenommen, stattdessen misst der Test die echte Trefferfläche.
  - Gegenproben eingebaut: `A11Y_SABOTAGE=kontrast` → K1 rot (62), `A11Y_SABOTAGE=tap` → T1 rot (88).
- **Tab-Leiste:** einzeilig bei 11 px (Lesbarkeits-Entscheidung, `ux.mjs` J4), Tabs teilen sich die Breite **nach Textlänge** (`flex:1 1 auto`) statt gleich breit; „Übersicht" passte vorher nur, weil der Text unbemerkt über den Rand ragte. Erster Versuch war Schrift per `clamp` verkleinern — verworfen, weil er die 11-px-Entscheidung unterlief (J4 wurde rot). Englisch kurz über **`TTk('tab', …)`** (Wörterbuch-Schlüssel `tab|Putzplan` → „Chores", `tab|Growbox` → „Grow", `tab|Haushalt` → „Home"). `english.mjs` meldet einen nicht gefundenen Tab jetzt laut (vorher sprang die Schleife still weiter).
- **Bausteine:** `MonthNav` für Übersicht und Privat (vorher zwei Bauarten, eine ohne Screenreader-Beschriftung; Tipp auf den Monat = zurück zum aktuellen). Aktionen im Abschnittskopf überall gleiche Schrift/Größe/Schreibweise (vorher u. a. „BEENDEN" gesperrt in Großbuchstaben), Farbe bleibt vom Modul.

## Optik, Release 2 von 3 (wg-v82): Heute aufräumen, Leer- und Ladezustände

- **Heute in fünf Zonen:** Jetzt dran (Wer bist du, Push-Hinweis, deine Aufgabe, Müll/Zahlung/Miete, fällige Wartung, Übergaben, Check-in) → Neu (Verlauf) → Eingeben (Schnellzeile) → Werkzeuge mit Inhalt → **Schnellzugriff-Chips**.
- **Leere Werkzeuge = Chips** (`heuteWerkzeuge`, 11 Stück: Status, Maschine, Kühlschrank, Essensplan, Ankündigung, Kurz Bescheid, Belegung, WG-Regeln, Umfrage, Kaputt, Login teilen). `has` spiegelt die Filter der jeweiligen Karte (gleiche Zeitfenster) — ändert sich dort etwas, dort mitziehen. Ein per Chip geöffnetes Werkzeug bleibt **unter** den Chips (sonst springt es beim ersten Eintrag nach oben). Leere WG: Heute 706 px statt mehrerer Bildschirme.
- **🪤 Falle beim Umbau:** Leere Karten erst ganz weggelassen → zwei Funktionen fielen still aus, weil die Karten nebenbei arbeiten: **LoginShare räumt abgelaufene Freigaben beim Server weg** (logins C6), **WashCard öffnet den Kurzlink `?a=waesche`** (alltag K4). Deshalb bleiben leere Werkzeuge **unsichtbar eingehängt** (`hidden`, `data-tool-leer`); Sheets kommen per Portal trotzdem. Wächter: heute.mjs A4. Test-Helfer für ältere Suiten: `test/_heute.mjs` → `openTool(page, k)`.
- **„Du bist dran":** „Morgen"/„Kann nicht" rutschen bei Enge in eine eigene Zeile (vorher brach „Bad / putzen" um).
- **Leerzustände:** `.empty` blendete den ganzen Block mit `opacity:.45` ab → Text nur **2,2–2,7 : 1**. Gefunden erst, nachdem `a11y.mjs` die Deckkraft der Vorfahren mitrechnet (dritte Messlücke). Jetzt Text voll, nur Symbol gedämpft. Keine zusätzlichen Knöpfe — jeder Leerzustand steht schon direkt unter seinem Hauptknopf.
- **Ladezustand gemessen statt gebaut:** heute.mjs C0 misst die Layout-Verschiebung (CLS) beim Start; Gegenprobe `HEUTE_SABOTAGE=1`. Die erste Gegenprobe (zeitgesteuert per Init-Skript) traf nie und hätte die Messung für blind erklärt, obwohl sie funktioniert. **Korrektur in v83:** Das „CLS 0,000" aus v82 galt für den falschen Fall — alle Daten kamen erst vom Server (frisch verbundenes Gerät), und ob der Browser das Rutschen zählte, hing an der Seitenstruktur. Jetzt misst C0 den normalen Start (Daten schon lokal, `lokal:true`) — und fand dabei einen echten Sprung, siehe Release 3.

## Optik, Release 3 von 3 (wg-v83): Breite + Rückmeldung

- **Ab 1024 px:** Tab-Leiste als Seitenleiste links (`--rail` 96 px), Kopfzeile daneben. **Heute zweispaltig mit festen Zonen** (`heute-grid`: links Jetzt dran/Neu/Eingeben, rechts Werkzeuge + Schnellzugriff) — bewusst kein `column-count`, fließende Spalten schieben Karten beim Aufklappen zwischen den Spalten hin und her. Übrige Seiten einspaltig 760 px (vorher 640). `NBar wide` richtet den Titel über der 1120-px-Heute-Spalte aus. Tablet (834) und Handy bleiben wie sie waren.
- **Rückmeldung:** Schnell-Eintragen leuchtet kurz auf (`.ok-flash`) + Tick; Einkaufsliste-Haken tickt; Verlauf-Einträge blenden gestaffelt ein. `haptik()` = `navigator.vibrate` nur ohne „Weniger Bewegung" (iPhone ignoriert es still). Putzplan-Haken hatte Häkchen, Partikel und Vibration schon.
- **Sprung beim Start behoben:** Der Push-Hinweis „Benachrichtigungen sind blockiert" (104 px) erschien erst nach dem ersten Bild, weil auch die synchron bestimmbaren Fälle (blockiert, nicht unterstützt, iPhone ohne Home-Bildschirm) im Effekt liefen → **bei jedem Start** eines Handys mit blockierten Benachrichtigungen rutschte Heute nach unten (CLS 0,051). Jetzt `pushStatusSofort()` als Startwert, nur das Abo wird noch asynchron geprüft → CLS 0,000. C0-Grenze auf 0,02 verschärft (0,051 lag unter Googles 0,1 und wäre nie aufgefallen).
- **„Weniger Bewegung"-Lücke gefunden:** `.rise` — die überall genutzte Einblend-Animation — stand nicht in der Reduced-Motion-Liste. Jetzt drin.
- **CI-Nachtrag (v84):** Die CI von v81 war **rot** (T1: 2 Tap-Ziele < 40 px) — lokal grün, weil die Kopf-Aktionen mit ihrer unsichtbaren Fläche auf ~41 px kamen und die Linux-Schriften der CI etwas kleiner sind. v82/v83 waren nur **zufällig** grün: Die betroffenen Karten standen im Testdatensatz leer → Chips. Behoben mit mehr Reserve (`.section-hdr .hit::after` −15 px), `a11y.mjs` bekommt Karten mit Kopf-Aktionen in den Datensatz, `A11Y_MIN=44` prüft die Reserve. **Nach jedem Ship die CI abwarten** — bei v81 übersprungen.
- **Tests:** `breite.mjs` 21 Checks (Seitenleiste, Spalten, kein seitliches Herausragen, Tablet/Handy unverändert, Rückmeldung, Reduced Motion); Gegenprobe `scratchpad/gegenprobe-breite.mjs`, 5 Sabotagen rot.

## Komfort + Suche (wg-v85, 22.09. — torbe: „weitere ideen", alle 12 gewählt; das hier ist Teil 1 von 3)

- **Suche über alles** (`SearchSheet`, 🔍 in jeder Kopfzeile, Kurzbefehl `?a=suche`): Ausgaben Haushalt + Growbox **inkl. Archiv**, Einkaufsliste, Aufgaben, Regeln, Reparaturen, Kühlschrank, Ankündigungen, Essensplan, Inventar, Ausleihe, Wartung. Ohne Umlaut-/Groß-Klein-Fehler (`suchNorm`), „12,50" findet auch den Betrag. Bereich „Ausgaben" = Filter Person/Zeitraum/Kategorie + Summe. Treffer springt in den Tab (Ereignis `wg-tab`, AppInner hört zu; Modul aus → Haushalt/Mehr). Die Ideen „Globale Suche" und „Ausgaben suchen & filtern" bewusst als **eine** Suche. Filterzeilen wischbar (`.tool-chips.chips-x` — doppelte Klasse nötig, sonst gewinnt das spätere `flex-wrap:wrap`).
- **Kurzbefehle am App-Symbol gab es schon** (Ausgabe, Müll, Liste, Timer) — mein Vorschlag war das nicht geprüft. Ergänzt: Putzplan (`?a=putz`), Suchen (`?a=suche`).
- **Teilen aus anderen Apps** (`share_target` im Manifest, GET `?title&text&url`) → „Wohin damit?": Einkaufsliste (eine Zeile/Komma = ein Artikel, Aufzählungszeichen und Links raus, Doppelte nicht) oder Ausgabe (erste Zeile **unverändert** in die Schnellzeile — die Listen-Zerlegung trennte an Kommas und machte aus „12,50 Pizza" nur „Pizza"; Hinweis nennt die Quelle „Teilen" statt „Sprache").
- **Offline-Warteschlange sichtbar:** Pille „OFFLINE · 3" = Einträge, die vom letzten vom Server **bestätigten** Stand (`wg_confirmed`) abweichen — nicht `lastPushed`, sonst zählten offline gesendete, unbestätigte Änderungen als erledigt. „✓ Alles angekommen" nur, wenn wirklich offline etwas gewartet hat.
- **Tests:** `komfort.mjs` 23 Checks (echte Oberfläche; offline über `holdWrites` + `setOffline`), Gegenprobe `scratchpad/gegenprobe-komfort.mjs` 7 Sabotagen rot.

## Geld (wg-v86, 22.09. — Teil 2 von 3 der 12 Ideen)

- **Rückfrage zu einer Ausgabe** (`FrageBtn`): ❓ am fremden, offenen Posten → Frage landet **am Posten** (Felder `q`/`qBy`/`a`), nicht in einem Chat — so steht die Antwort dort, wo die Frage entstand. Nur wer *nicht* bezahlt hat, darf fragen; nur der Zahler darf antworten; abgerechnete Posten sind raus. Beides geht als Push-Art **`msg`** raus (wichtig, richtet sich an genau eine Person — siehe Push-Diät), nicht leise.
- **Abo-Erkennung** (`aboKandidaten` + `AboVorschlag`, über dem Knopf „Wiederkehrenden Posten einrichten"): gleicher Name (`suchNorm`), **≥ 3 verschiedene Monate** in den letzten 250 Tagen, Preise **± 15 %** um den Schnitt. Raus: schon wiederkehrend (`rec`), schon Abo (`ab`), einmal abgelehnt. **Ablehnung liegt in `cf` (`{id:'aboNo', namen:'a|b'}`)**, nicht in `localStorage` — sonst fragt das zweite Handy dieselbe Sache nochmal. „Automatisch eintragen" legt eine `rec`-Vorlage an; **Start erst im Folgemonat, wenn der laufende Monat schon einen Posten hat** — sonst stünde er doppelt da.
- **Jahresübersicht zum Drucken** (`JahresBlatt`, Knopf in `YearReview`): Portal über die ganze Seite, `@media print` blendet alles außer `.print-sheet` aus. Tabellen: Monate (Haushalt · Growbox · zusammen), Kategorien, je Person bezahlt/getragen/Differenz/Miete. **Archivierte Posten sind enthalten** (`arcExpenses` fließt in `all`), laufende Abrechnungen werden nicht verrechnet — steht als Fußnote auf dem Blatt.
- **Keine neuen DB-Regeln nötig:** `hs`, `cf` und `rec` erlauben pro Eintrag beliebige Feldnamen (`$f`, String ≤ 500) — anders als `push/$dev`, wo `$other:false` steht. Trotzdem live gegengeprüft.
- **Tests:** `geld.mjs` 40 Checks über die echte Oberfläche, Gegenprobe `scratchpad/gegenprobe-geld.mjs` 24 Sabotagen rot. 🪤 Lokal liegen die Listen als **Array**, die Map-Form (`{id: {...}}`) ist die Firebase-Seite — im Test immer über die `id` suchen, sonst prüft man `undefined === undefined`.
- **🪤 HTML-Entities in `TT("…")`:** `&nbsp;` wirkt in JSX-**Text**, in einem JS-String escaped React ihn → der Nutzer liest buchstäblich `&nbsp;`. Drei Stellen standen so live (`Mehr&nbsp;→&nbsp;Personen`, Unterschriftenzeile, `Wochen-Duell &amp; Serie`), **keine Prüfung schlug an** — die erste fand ich auf einem Screenshot, der für etwas anderes gemacht war. Jetzt `english.mjs` **E4**: kein TT-Schlüssel und kein Wörterbucheintrag enthält eine Entity (Gegenprobe rot). Wer einen Schlüssel ändert, muss den EN-Eintrag mitziehen, sonst fällt der Text still aufs Deutsche zurück.
- **🪤 Zwei Sabotagen blieben grün** und zeigten Prüflücken, nicht Codefehler: (1) die Druck-CSS-Prüfung sah den ganzen `@media print`-Block statt der einen Regel — ein fremdes `display:none` hielt sie grün; (2) der `item.settled`-Riegel in `FrageBtn` ist unerreichbar (die Liste zeigt nur offene Posten), er bleibt als zweite Sicherung, geprüft wird stattdessen „abgerechnet = raus aus den Einzelposten".

## Organisation (wg-v88, 22.09. — Teil 3 von 3 der 12 Ideen)

- **Monatskalender** (`MonatsKalender` + `kalenderTermine`, oben in der Übersicht): Raster Mo–So mit Emoji-Punkten, Tag antippen zeigt die Termine im Klartext. Er ist eine **Ansicht, keine Datenquelle** — geändert wird dort, wo der Eintrag entstand, sonst gäbe es zwei Pflegewege und irgendwann zwei Wahrheiten. Quellen: Geburtstage, Müllabfuhr (`mk`, Start + n × `every` Wochen **vorwärts gezählt**, nicht per Modulo), Abwesenheit (jeder Tag des Zeitraums), Ankündigungen, Essensplan, Belegungen, Ausleih-Rückgabe, fällige Putzaufgaben.
- **Geburtstage** (Key `gb`): `{id, name, tag 'MM-TT', jahr?}`. Bewusst **ohne Pflicht-Jahrgang** — die meisten kennen den Tag, nicht das Jahr; ein Pflichtfeld hätte Einträge verhindert. Steht ein Jahr da, zeigt die Karte das kommende Alter. Eigene Liste statt Feld an `users`, damit auch Eltern/Freunde reinpassen. Der 29.02. rutscht in Nicht-Schaltjahren auf den 01.03.
- **WG-Infos-Pinnwand** (Key `pw`): `{id, t, b, by, ts, oben}` — WLAN, Hausmeister, Sicherungskasten, Zählernummer. Angeheftetes zuerst, Kopierknopf je Eintrag. **`oben` liegt in den geteilten Daten**, nicht lokal — sonst hätte jedes Handy eine andere Reihenfolge. ⚠️ Die Karte sagt ausdrücklich, dass der Inhalt **unverschlüsselt** in der WG-Datenbank steht und echte Zugangsdaten in die Login-Freigabe (`ls`) gehören.
- **Einkauf nach Rhythmus** (`rhythmusFaellig`): `slh` merkt sich jetzt zusätzlich `ds` = die letzten 8 Kaufdaten, kommagetrennt als **String** (wie `vr.outs`) — so bleibt die DB-Regel „jedes Feld ist String/Zahl" gültig und es braucht keine neue Regel. Gewertet wird der **Median** der Abstände, nicht der Mittelwert: ein Urlaub oder Hamsterkauf verschöbe den Schnitt sonst dauerhaft. Fällig ab 85 % des Rhythmus, erst ab 3 Käufen, nur zwischen 2 und 120 Tagen, und nie, was schon offen auf der Liste steht.
- **Neue Regeln zuerst:** `gb` und `pw` mussten vor der App in `database.rules.json` live sein (`$other: false` auf WG-Ebene lehnt unbekannte Keys ab). `slh.ds` brauchte keine Regel.
- **Tests:** `organisation.mjs` 39 Checks, Gegenprobe `scratchpad/gegenprobe-organisation.mjs` 27 Sabotagen rot.

## Verzahnung + Fehlersuche (wg-v89, 23.09. — torbe: „weiter ausbauen … und fehlersuche … lieber bestehende sachen verbessern")

Kein neues Feature, sondern: das Neue aus v85–v88 in den Bestand einhängen und Fehler finden. Der Workflow `bug-hunt` ließ sich nicht starten (siehe unten), die Suche lief deshalb zentral — 11 echte Funde:

- **Versprochen, nicht gehalten:** die Geburtstags-Karte sagte „die App erinnert dann rechtzeitig" — es erinnerte nichts. Jetzt `birthdayReminders` in `api/_wg.js` (am Tag + 3 Tage vorher, in der Morgen-Nachricht ganz oben, über den Jahreswechsel) **und** eine Zeile auf Heute für alle, die Push aus haben. Der Leerzustand nennt jetzt genau das.
- **29.02. verschwand im Kalender** (Nicht-Schaltjahr): Liste und Kalender rechneten das Datum getrennt — die Liste nahm den 28.02., der Kalender baute „2027-02-29" (liegt hinter dem Monatsende). Jetzt **eine** Regel `gebDatum` in App und Server.
- **Datumsfeld erzwang einen Jahrgang:** wer ihn nicht kennt, musste einen erfinden und sah ein falsches „wird 57". Häkchen „Jahrgang unbekannt".
- **Suche fand keine einzige Ankündigung:** sie las `bo` mit `note || from` — das sind die Felder der **Belegungen** (`bk`). Text war immer leer → herausgefiltert. Seit v85 so.
- **Kalender rechnete Putz-Fälligkeiten selbst** (`lastDone + interval`) und lag bei Schlummern, Müll-Kopplung (`pk`) und nie erledigten Aufgaben daneben. Jetzt `choreDueIn` wie der Putzplan.
- **Pinnwand doppelte Vorhandenes:** WLAN (Gast-Link `ga`), Notfall-Infos (`cf` `notfall`) und Vermieter (`cf` `vermieter`) werden längst strukturiert gepflegt — die leere Pinnwand schlug vor, genau das nochmal einzutippen. Jetzt zeigt sie diese **automatisch** oben (`pinnwandFest`, nur lesen + kopieren, „dort bearbeiten"); beim WLAN kopiert der Knopf das **Passwort**, angezeigt wird es maskiert. Dieselbe Quelle speist die Suche — **ohne** Passwort in der Trefferliste. Notfall-Felder stehen jetzt einmal in `notfallFelder()`.
- **Abo-Vorschlag schrieb mit dem Stand vom letzten Zeichnen** (`set('rec', [tp, ...D.rec])`) → Funktions-Updater. Als einzige Stelle dieser Art im Code seit v84 per `git diff` nachgeprüft. *Ohne eigenen Test* — die Lücke zwischen Zeichnen und Tippen lässt sich in der Oberfläche nicht gezielt herstellen.
- **Übersetzungslücken** (deutsch in der englischen App): „Miete … bis", „heute" in der Müll-Zeile, „bald leer" (alle auf **Heute**), Umfrage-Ergebnis („Keine Stimmen", „Gleichstand", „x von n"), Kühlschrank („bis …", „Tag/Tagen"), Garantie, Kaution („Alles ausgeglichen", „schuldet"), die lokale Tages-Erinnerung, dazu zwei Notfall-Beschriftungen ohne `TT()`. Der Browser-Leck-Test sah sie nicht, weil seine Testdaten nie dorthin führten → **`english.mjs` E5 durchsucht jetzt den Quelltext** nach deutschen Template-Strings ohne `TT()` (Ausnahmen mit Begründung: Vermieter-Brief, gespeicherte Buchungstexte, Teilen-Text, Push). Gegenprobe rot.
- **Tests:** `verzahnung.mjs` 27 Checks, `cron_alltag.mjs` +11 (G1–G11), `english.mjs` +E5. Gegenprobe `scratchpad/gegenprobe-verzahnung.mjs`.
- 🪤 **Workflow `bug-hunt` startete nicht** („script contains control characters that would be hidden in the approval dialog"). Das Skript hatte CRLF und im Kommentar einen alten Windows-Pfad mit Backslash-t; beides entfernt, die Datei ist nachweislich sauber — **der Start scheitert trotzdem**. Ursache liegt im Freigabe-Mechanismus, nicht im Skript. Nicht weiter verfolgt.

## Fehlerprüfung (wg-v90, 26.09. — torbe: „fehlerprüfung")

- v89 selbst gegengelesen: Datumsrechnung (UTC, Monatsende, Jahreswechsel), Push-Art der Morgen-Nachricht, neue Suchquellen — hält. Kleinigkeit: die Cron-Antwort zählte Geburtstage nicht mit (`geb` ergänzt, fürs Vercel-Log).
- **🔴 Morgen-Nachricht im Winter still verworfen.** Der Morgen-Job läuft `0 6 * * *` UTC = Sommer 8 Uhr, **Winter 7 Uhr** Berlin. Mit der Standard-Ruhezeit 22–8 lag er ab der Zeitumstellung (25.10.) jeden Tag in der Ruhezeit — und Ruhezeit hieß im Code **verwerfen**: keine Miete, kein Putzplan, keine Geburtstage, ohne jede Meldung. Verschieben geht nicht (Vercel-Cron einmal täglich). Jetzt `LAUTLOS_NACHHOLEN = {'remind'}` in `api/_push.js`: die Morgen-Nachricht kommt in der Ruhezeit **lautlos** (`silent: true`, `sw.js` reicht es an `showNotification` weiter); alles andere bleibt in der Ruhezeit aus. Die App erklärt das jetzt unter den Ruhezeiten.
- **`sendToSubs` war nie getestet:** `notify_api.mjs` ersetzt das ganze Modul durch eine Attrappe. `test/push_versand.mjs` fährt den echten Filter (nur `web-push` nachgebildet, Stunde über `opts.hour` steuerbar).
- **Push-Bereich nie gemessen:** er erscheint nur mit erlaubten Benachrichtigungen + Push-Abo, im Testbrowser immer blockiert. Nachbildung per `Notification.permission`-Getter + `navigator.serviceWorker.ready` → `pushManager.getSubscription` (siehe `test/ruhezeit.mjs`). Befund: Uhrzeit-Auswahlen **29 px** hoch (jetzt 40). Der An/Aus-Knopf war nur *sichtbar* klein — Tippfläche über `.cell > button::after` schon 42 px; ich hatte ihn erst fälschlich vergrößert und das zurückgenommen.
- **35 Knöpfe ohne verständlichen Namen** für Bildschirmleser: 13 Push-Schalter, 8 Modul-Schalter, Ruhezeit, Push-Hauptschalter, lokale Erinnerungen, Spielelemente (je nur „An"/„Aus"), 4 Pflanzen-/Gieß-Stepper („−"/„+"), 6 „+"-Knöpfe zum Hinzufügen. Alle mit `aria-label`, Schalter zusätzlich `aria-pressed`. Neuer Test `test/namen.mjs` über alle Hauptseiten und alle Gruppen unter „Mehr".
- 🪤 **Die Namens-Messung war zuerst blind:** sie öffnete die Gruppen unter „Mehr" nicht und meldete „0" — die Gegenprobe (Label entfernt) blieb grün. Dann traf `hasText: 'Benachrichtigungen'` einen Knopf *in einer anderen Gruppe*. Jetzt exakte Gruppentitel mit Symbol und **N0**: ohne erreichten Push-Bereich schlägt der Test laut fehl.
- **Tests:** `push_versand.mjs` 12, `ruhezeit.mjs` 9, `namen.mjs` 3. Gegenproben: Versand 4/4, Namen 4/4 rot, R7 ohne Fix rot.

## Funktionen finden (wg-v91, 27.09. — torbe: „weiter ausbauen, es muss intuitiver werden")

**Gemessen statt geraten.** Zwei Messungen vorab: (1) Seitendichte mit einer realistisch befüllten WG — unauffällig, nichts erschlägt (Übersicht am vollsten mit 2,7 Bildschirmen). (2) Frische WG, 18 Funktionsnamen in die Suche getippt („müll", „kaution", „abrechnen", „wlan", „zähler", …): **18 von 18 gaben NULL Treffer.** Die App kann rund 40 Dinge — wer nicht wusste, wo sie liegen, fand sie nicht. Das war der Hebel.

- **Die Suche kennt jetzt die App selbst** (`ORTE()`, 48 Einträge: `[anker, tab, fold, Titel, Stichwörter]`). Stichwörter sind Alltagswörter, nicht die App-Namen — „waschmaschine" statt „Waschtimer", „geliehen" statt „Ausleihe". Ergebnis: **0 von 18** ins Leere.
- **Der Weg steht beim Treffer** („Heute", „Mehr → Wohnung") — damit man ihn sich merken kann, statt jedes Mal zu suchen.
- **Tippen springt wirklich hin:** Tab wechseln, Gruppe aufklappen, zur Karte scrollen, 2,2 s grün umranden (`.ziel`). Die Gruppe wird **vor** dem Tab-Wechsel in den Speicher geschrieben — ein Ereignis liefe ins Leere, weil die `Fold`-Komponente noch gar nicht existiert. Der Rahmen bleibt auch bei „Weniger Bewegung" stehen; nur das Pulsieren entfällt.
- **Bereich „Funktionen" ohne Suchtext = Inhaltsverzeichnis** zum Stöbern. Einstieg dorthin ganz oben unter „Mehr" („🧭 Was kann die App?") — dort landet man, wenn man etwas nicht findet.
- **🪤 Wortanfang statt „irgendwo enthalten"** bei Funktionen: „bin" fand sonst „Ver**bin**dung" statt der Mülltonne. Bei echten Einträgen bleibt Teiltreffer richtig (man sucht Wortteile).
- **🪤 `useState(startBereich)` kam nie an:** die Suche ist immer gerendert, nur `open` schaltet sie sichtbar — der Startwert wird also einmal ganz am Anfang ausgewertet. Jetzt `useEffect` auf `open`.
- **🪤 Übersetzungslücke, die `--luecken` nicht sieht:** Texte in Listen (`[['ort', "Funktionen"]]`) laufen über `TT(variable)`; der Extraktor sucht nur `TT("…")`. „Funktionen" stand unübersetzt in der englischen App, während die Prüfung 0 Lücken meldete. Neu: `english.mjs` **E6** prüft diese Listen-Texte gegen das Wörterbuch.
- **Tests:** `orte.mjs` 21 Checks (Alltagswörter, Weg, Sprung inkl. Aufklappen + Hervorhebung, Inhaltsverzeichnis, Englisch), Gegenprobe `scratchpad/gegenprobe-orte.mjs` **14 von 14 rot** — eine blieb zuerst grün: der Test prüfte nur, DASS „bin" etwas findet, nicht WAS (jetzt A4/A5/E1 auf das Ziel).

## Optik (wg-v92, 27.09. — torbe: „optisch eleganter soll es auch werden es soll beeindrucken")

Zwei Eingriffe, bewusst wenige: Material und ein Blickfang. Beides ändert **keine** Schrift, keine Textfarbe, keine Größen — das Kontrast-Netz (`a11y.mjs`) blieb unangetastet grün.

- **Lichtkante an allen Karten** (`--kante`, `box-shadow: var(--shadow), var(--kante)`): Die Karten waren 5,5 % Weiß auf Schwarz — sehr flach. Eine 1-px-Innenkante oben macht aus dem „grauen Kasten" eine Fläche mit Tiefe. Der Hellmodus braucht einen **eigenen, kräftigen** Wert (90 % statt 8 %), sonst erbt er den dunklen und die Kante ist auf Weiß unsichtbar.
- **Kopfkarte auf „Heute"** (`.hero-tag`): Die Startseite begann mit nacktem Text zwischen gleich grauen Kästen. Jetzt große Tageszahl als Anker, Begrüßung, Datum, WG-Name — und ein **Schimmer nach Tageszeit** (morgens Amber, tagsüber Mint, abends Indigo). Zahl und Schimmer teilen sich die Farbe, damit die Karte wie aus einem Guss wirkt. Der Ton liegt als `::before` **hinter** dem Inhalt (`pointer-events:none`), die Schrift behält ihre normale Farbe.
- **Tests:** `optik.mjs` 12 Checks mit **gestellter Uhr** (`Date` überschrieben) — sonst prüfte jeder Lauf nur die gerade aktuelle Tageszeit. Gegenprobe `scratchpad/gegenprobe-optik.mjs` 10 von 10 rot.
- 🪤 **Zwei eigene Fehler in der Prüfung, beide von der Gegenprobe gefunden:** (1) `D2` gab immer `true` zurück (`return !!c && (!l.trim() || true)`) — ein wertloser Haken; jetzt echter Farbvergleich, und die Begrüßung wird über ihren Text gegriffen statt über `querySelectorAll('div')[1]` (das war der Flex-Container). (2) `C2` prüfte nur „`inset` kommt vor" — weil CSS-Variablen vererben, blieb das auch ohne Hellmodus-Wert grün; jetzt wird die Deckkraft geprüft.

## Für jemand anderen abhaken (wg-v93, 28.09. — torbe: „putzplan zb jetzt müll bearbeitbar zb ich habs zwar rausgebracht aber für ihn abghaken wollen")

**Ein echter Alltagsfehler, kein Schönheitsfehler.** Die Gutschrift ging beim Abhaken **immer** an den, der tippt (`me`). Wer für den Mitbewohner mit abhakte, verfälschte damit die Fairness-Rechnung, den Punktestand und die Serie — geradebiegen ging nur über Rückgängig und das andere Gerät.

- **Die Korrektur steht dort, wo der Fehler passiert:** im Rückgängig-Balken, direkt nach dem Abhaken. Er nennt jetzt **den Namen** der gutgeschriebenen Person („🗑️ „Müll rausbringen" erledigt · Torben") und bietet einen zweiten Knopf. Bei zwei Bewohnern heißt der **„War Tom"** und bucht mit einem Tipp um; bei mehr heißt er „War jemand anderes" und öffnet die Auswahl (`askWer`, `[data-testid="wer-sheet"]`).
- **`machen(t, btnEl, wer)`** — `wer` ist optional, ohne Angabe bleibt alles wie vorher (`const by = wer || (users.some(u=>u.id===me) ? me : t.assignee)`). Kein Umbau der Abhaken-Logik, nur ein dritter Parameter.
- **Umbuchen = zurücknehmen + neu eintragen** (`zurueck()`, dann `setTimeout(… 60)`). Der Umweg über den nächsten Durchgang ist nötig, weil `zurueck` über dieselben Listen schreibt — sonst überschreibt der zweite Update den ersten ([[feedback-react-zustand-fallen]]).
- **Der Rückgängig-Balken hält 8 statt 5 Sekunden**, wenn ein Zusatzknopf drin steht — zwei Knöpfe zu lesen und zu treffen dauert länger.
- 🪤 **Der falsche Verlaufseintrag muss mit weg.** `notifyOthers` gibt jetzt die id des `ak`-Eintrags zurück, `akRef` hält sie, `zurueck()` löscht sie mit. Ohne das stünden in „Seit du zuletzt da warst" nach der Korrektur **zwei widersprüchliche Zeilen** („Torben hat …" und „Tom hat …").
- 🪤 **`werReq is not defined`:** der Dialog gehört zu `GlobalUI` (Portal an `document.body`), nicht in die Komponente, die ihn auslöst. Werte laufen über den Kontext.
- 🪤 **Weiß auf Gelb.** Die Namensknöpfe tragen die Nutzerfarbe als Hintergrund. `var(--ink)` ist im **Hellmodus weiß** — „Tom" war unlesbar. Jetzt fest `#0a120c` wie bei `.pick-btn`. **Im Bild aufgefallen, nicht im Test** → siehe nächster Punkt.
- 🪤 **`a11y.mjs` sieht keine Dialoge.** Sein Baumdurchlauf beginnt bei `.screen`; Rückgängig-Balken und Auswahl-Blatt hängen als **Portal an `document.body`** und wurden nie gemessen. Deshalb misst `fuer_andere.mjs` **F1/F2** den Kontrast dieser beiden Teile selbst, hell und dunkel. Wer künftig ein Sheet baut: es ist ungemessen, bis es jemand misst.
- 🪤 **Der Balken schnitt den Namen ab** (`white-space:nowrap`). `.undo-toast.zwei` bricht jetzt um, der Text bekommt eine eigene Zeile.
- **Tests:** `fuer_andere.mjs` **22 Checks** (Gutschrift, Umbuchen ohne Doppeleintrag, Push-Text, Verlauf, Auswahl bei 3 Personen, Abbrechen, Rückgängig, Kontrast hell+dunkel), Gegenprobe `scratchpad/gegenprobe-fuer-andere.mjs` **11 von 11 rot**.
- 🪤 **„Abbrechen" blieb in der Gegenprobe grün,** weil der Test nur die Person prüfte: ohne den Riegel `if (!ziel) return;` wird der Eintrag gelöscht und neu angelegt — **dieselbe Person, anderer Eintrag**. `D1` vergleicht jetzt die `id`.

## Optik, zweite Runde (wg-v94, 28.09. — torbe: „was geht schöner, überlegen und umsetzen")

**Erst hinsehen, dann messen, dann bauen.** Rundgang über alle Hauptseiten in voller Höhe, hell und dunkel, mit einer realistisch befüllten WG (`scratchpad/shot-rundgang.mjs`, `--w 834`/`--w 1440` für Tablet und Desktop). Daraus fünf Verdachte, jeder einzeln nachgerechnet (`scratchpad/optik-messen-v94.mjs`) — **vier belegt, einer nicht reproduzierbar** (ungleiche Monatspfeile; ohne Beleg nicht angefasst).

- **Der Tageszeit-Ton war im Hellmodus wirkungslos.** `--zeit-ton` stand in beiden Themen auf derselben **hellen** Farbe (`rgba(94,234,212,.26)`) — auf weißem Grund färbt das nichts. Der Kommentar daneben behauptete sogar, die Farben kämen aus den Themenvariablen: das stimmte für die **Zahl**, nicht für den **Ton**. Halbe Arbeit an derselben Karte, dieselbe Falle wie `--kante` in v92 → [[feedback-fix-wandert-nicht-mit]].
- **Die Tageszahl hat jetzt eine eigene Fläche.** Im Dunkeln trug sie die Karte allein (14,2 : 1 gegen die Karte), im Hellmodus kam sie auf 3,84 und die Kopfkarte war die blasseste Fläche der Seite. Das getönte Feld verankert sie in beiden Themen — und nimmt dieselbe Form auf wie die Gruppenfelder unter „Mehr".
- **Warnkarten setzen sich ab** (`.group.warn`). Die Push-Warnung hatte **exakt** dieselbe Fläche und denselben Rand wie eine Infokarte — erkennbar nur am Glocken-Emoji. Jetzt Amber-Ton und Amber-Rand; bewusst nicht Rot, es ist ein Hinweis, kein Fehler.
- **„Mehr" ist nicht mehr eine Reihe gleicher Kästen.** Gemessen: 31 Gruppenkarten, **eine** Flächenvariante. Jetzt steht das führende Emoji in einem farbig getönten Feld (`.fold-icon`), Ton je Gruppe über `--akz` am `data-fold`. Das Emoji wird in `Fold` per `EMOJI_VORN` vom Titel abgetrennt — fehlt eins, bleibt der Titel unverändert.
- **Kein abgeschnittener Platzhalter mehr.** Auf „Haushalt" heißt der Knopf „+ Ausgabe hinzufügen" und drückte das Schnell-Feld auf 128 px, während der Platzhalter 179 px braucht. Mit `flex:'1 1 190px'` rutscht der Knopf selbst in die nächste Zeile; auf „Heute" bleibt alles wie bisher.
- **Tests:** `optik.mjs` jetzt **21 Checks** (E1–E7 sind die vier neuen Eingriffe, jeder hell **und** dunkel). Gegenprobe `scratchpad/gegenprobe-optik.mjs` **18 von 18 rot**.
- 🪤 **Eine Sabotage blieb grün — und die Antwort war, den Code zurückzunehmen, nicht den Test zu verschärfen.** Ich hatte der Warnkarte reflexhaft einen eigenen dunklen Hellmodus-Ton gegeben (`rgba(154,74,6,…)`), nach derselben Regel wie oben. Die Gegenprobe „Override weg" blieb grün. Der Vergleich beider Fassungen im Bild (`scratchpad/warn-hell-vergleich.mjs`) zeigte warum: **ohne** Override ist die Karte ein warmes Creme, **mit** ein stumpfes Braun. Die Regel „Hellmodus braucht eigene dunkle Werte" gilt für Schrift und für feine Verläufe, die sich weglöschen — **eine flächige Tönung darf hell sein**. Merksatz: Bleibt eine Sabotage grün, ist die erste Frage nicht „wie prüfe ich schärfer", sondern „richtet sie überhaupt Schaden an".

## Abgang mit Ansage (wg-v95, 28.09. — torbe: „sinnvolle animationen etc ausdenken")

**Nicht mehr Bewegung, sondern die fehlende Hälfte.** Die App hatte schon 30 Keyframes. Gemessen wurde deshalb zuerst, *wo* ein Zustand ohne jede Bewegung umspringt: `scratchpad/bewegung-messen.mjs` löst echte Alltagsaktionen aus, schreibt per MutationObserver mit, was sich ändert, und sieht für jede Änderung nach, ob das Element überhaupt eine Übergangsregel hat. Ergebnis: **fast jede bewegungslose Änderung war ein entferntes Element.** Alles kommt sanft (`rise`, `tab-in`, `popIn`) — nichts geht sanft, weil React den Eintrag sofort aus dem DOM nimmt.

- **`useAbgang(dauer)`** liefert `[geht, weg]`. `weg(id, fn)` setzt `geht`, die Liste hängt daran `.geht`, und nach der Animation läuft `fn()`. Vorbild ist `.sl-leaving` der Einkaufsliste — daraus jetzt ein wiederverwendbarer Baustein statt dreimal dasselbe Muster.
- **Nur wo der Nutzer selbst etwas wegtippt:** Kühlschrank („Weg ✓"), Reparatur löschen, Ausgabenposten löschen. Dort bestätigt die Bewegung seinen Tipp. Bei Tab- oder Monatswechsel wäre sie bloß Verzögerung — deshalb dort **nicht**.
- **`CountUp` respektiert jetzt „Weniger Bewegung".** Die reduce-Regel schaltete nur den Roll-Effekt der Ziffern ab (`.odo-d`); der Wert lief trotzdem 650 ms hoch. Ein hochzählender Betrag **ist** Bewegung → springt jetzt sofort auf den Zielwert.
- **Tests:** `abgang.mjs` **14 Checks** — und zwar auf das, was zählt: läuft die Animation wirklich (`animationName`, nicht nur die Klasse), steht der Eintrag währenddessen noch in den Daten, ist er danach wirklich weg, wirkt der Tipp bei „Weniger Bewegung" sofort. Gegenprobe `scratchpad/gegenprobe-abgang.mjs` **8 von 8 rot**.
- 🪤 **Ein Selektor, der die falsche Zeile traf.** `.del-btn:visible` griff irgendwo auf der Seite — und erwischte die **Reparatur**-Zeile, die seit v95 ebenfalls weggleitet. „Gleitet weg" war grün, „ist gelöscht" rot, und das völlig zu Recht. Jetzt über die Einzelposten-Liste eingegrenzt. Nebenbei: der Tab-Schlüssel für Geld heißt `haus`, nicht `hh` — `hh` landete stumm auf einer ganz anderen Seite.
- 🪤 **Ein Haken, der nichts prüfen konnte.** Der erste `CountUp`-Test las die Zahl im Ruhezustand. Dort ist `from === to`, der Effekt läuft gar nicht — die Sabotage blieb grün. Es **muss** eine echte Wertänderung ausgelöst werden.
- 🪤 **Zweiter Fall von „grüne Sabotage klagt nicht die Prüfung an"** (nach der Warnkarte in v94): „Doppeltipp-Schutz weg" blieb grün. Nachgemessen (`scratchpad/diag-doppeltipp.mjs`): Der Klick-Handler läuft **mit und ohne** Riegel zweimal, das Ergebnis ist beide Male gleich — Löschen ist idempotent, und `undo()` hält ohnehin nur eine Rückgängig-Funktion. Also keine prüfbare Zusicherung. Der Riegel bleibt trotzdem (zweiter Zeitgeber, und der nächste Aufrufer ist vielleicht nicht idempotent — die Einkaufsliste hat ihn genau deshalb), aber die Sabotage wurde **entfernt statt den Test künstlich passend zu machen**.

## „Weiter" sagt, was fehlt (wg-v96, 28.09. — torbe: „weiter ausbauen")

**Gefunden durch Aufwand-Messung, nicht durch Suchen nach Fehlern.** `scratchpad/aufwand-messen.mjs` spielt die häufigsten Handgriffe durch und zählt Tipps und Tastenanschläge. Beim Anlegen einer Putzaufgabe meldete es **10 „Weiter"-Schritte** — was nicht stimmte: Das Skript prüft mit, ob sich der Blattinhalt je Schritt ÄNDERT, und der blieb ab Schritt 2 gleich. Das Formular hing.

- **Ursache in der zentralen `Wiz`-Komponente:** `const next=()=>{ if(!ok)return; … }` — ein stiller Ausstieg. Nachgemessen war der Knopf `disabled:false`, ohne `aria-disabled`, Deckkraft 1, `pointer-events:auto`: er **sah klickbar aus, war es auch, und tat nichts**. Weder Auge noch Bildschirmleser erfuhren, warum es nicht weitergeht.
- **Jetzt beantwortet der Tipp sich selbst:** `.wiz-hint` erscheint auf den Klick hin und nennt den offenen Schritt („Dafür fehlt noch: Wie oft?"). Der Schritt-Titel ist die Frage — damit wird der Hinweis präzise, ohne dass jeder Schritt einen eigenen Text braucht.
- **Erst auf den Tipp, nicht vorsorglich.** Ein dauerhaft sichtbarer Hinweis stünde da, bevor der Nutzer angefangen hat. `useEffect` setzt ihn bei jedem Schrittwechsel zurück.
- 🪤 **Bewusst KEIN `aria-disabled`.** Erster Entwurf hatte es — und Playwright hielt den Knopf danach für nicht klickbar („element is not enabled"), wartete 30 s und lief in einen Timeout. Manche Hilfstechnik verhält sich genauso. Der Tipp wäre nie angekommen, und damit auch die Erklärung nicht. Inhaltlich wäre es ohnehin falsch: Der Knopf **ist** nicht deaktiviert, er antwortet nur anders. Stattdessen `aria-describedby` auf den Hinweis, sobald er da ist, plus `role="status"` — der Bildschirmleser liest die Erklärung vor, ohne den Fokus zu verlieren.
- **Der Fix sitzt in `Wiz` und gilt damit für jedes Formular der App** — der Test belegt das am Putz- **und** am Ausgabe-Formular.
- **Tests:** `formular.mjs` **16 Checks** (inkl. Kontrast hell+dunkel, weil Blätter als Portal außerhalb von `.screen` liegen und `a11y.mjs` sie nicht sieht). Gegenprobe `scratchpad/gegenprobe-formular.mjs` **9 von 9 rot**.
- 🪤 **Halb übersetzt, vom eigenen Test gefangen:** „Dafür fehlt noch: How often?" — `lang/en.json` ist nur die Quelle, die App liest das Wörterbuch aus dem `<script id="wg-en">`-Block. **Nach jedem neuen Text `node scripts/i18n-dict.mjs --write`**, sonst bleibt der Rahmen deutsch.
- 🪤 **Ein blinder Haken, den die Gegenprobe fand:** „Hinweis verschwindet beim Schrittwechsel" prüfte den Wechsel auf „Wie aufwendig?" — der ist **vorbelegt**, ein stehengebliebener Hinweis wäre dort ohnehin unsichtbar. Gemessen (`scratchpad/diag-wiz-schritte.mjs`): In beiden Formularen sind **Schritt 1 und 2 offen**, genau dort zeigt es sich. B3 prüft jetzt diesen Wechsel.

## Feinschliff unter dem ersten Bildschirm (wg-v97, 30.09. — torbe: „optische verbesserungen")

🔴 **Die Optik-Runden v92 und v94 hatten nur den obersten Bildschirm jeder Seite gesehen.** `page.screenshot({ fullPage: true })` lieferte immer ein Bild in Fenstergröße — die App scrollt in einem inneren Container, das Dokument selbst ist nie höher als das Fenster. Alles darunter (auf „Übersicht" vier weitere Bildschirme) war optisch ungeprüft. `scratchpad/shot-rundgang.mjs --lang` sucht jetzt den Container, der wirklich scrollt, und fährt die Seite Bildschirm für Bildschirm ab. **Für jeden künftigen Bild-Rundgang `--lang` nehmen.**

Beim ersten Durchgang in voller Länge sechs Funde, fünf davon nachgemessen (`scratchpad/optik-messen-v97.mjs`, alle Seiten × 390/360 px):

- 🪤 **Eigener Schaden aus v94:** „+ Ausgabe hinzufügen" stand seit dem Umbruch als halber Knopf links (188 von 358 px) — der wichtigste Knopf der Seite. Blieb unbemerkt, weil er unter dem Bildrand lag. Jetzt `flex:'1 0 auto'` am Knopf und `flex:'999 1 190px'` am Feld: allein in der Zeile füllt der Knopf sie, neben dem Feld bleibt „Eintragen" so schmal wie bisher (98 px, per K2 geprüft).
- **Beträge standen in zwei Fluchten** (rechte Kanten 318 / 265 px): das Fragezeichen erscheint nur bei fremden Posten und schob den Betrag dort 53 px nach links. Jetzt steht `FrageBtn` **vor** dem Betrag; der grenzt in jeder Zeile an das ×.
- **Platzhalter abgeschnitten, zum zweiten Mal.** v94 hatte „Schnell: 12,50 Pizza" auf „Haushalt" behoben und mit einer Prüfung **nur für „Haushalt"** abgesichert — „Was ist kaputt? z. B. Heizung Ba" stand auf „Heute" einfach weiter. Texte gekürzt, dazu ein Fallschirm: `.field::placeholder { text-overflow:ellipsis }`.
- **Kalender-Symbole in 8 px** — Pünktchen, die niemand zuordnen konnte. Jetzt 11 px.
- **⚫ Restmüll lag im Dunkelmodus auf Schwarz.** `.em-saum` gibt Symbolen per `drop-shadow` einen hellen Rand (folgt der Form des Zeichens, anders als `box-shadow`). Im Hellmodus `filter:none`.
- **„Alle 3 / Tage"** brach mitten im Rhythmus um → `white-space:nowrap` um den Rhythmus.
- **„Größte Posten" zeigte viermal dasselbe Haus** (Symbol des Bereichs). Jetzt das Symbol der Kategorie; die Kachelfarbe zeigt weiter den Bereich.
- **Tests:** `feinschliff.mjs` **15 Checks** über alle Seiten und zwei Breiten. Gegenprobe `scratchpad/gegenprobe-feinschliff.mjs`.
- 🪤 **Derselbe Fehler eine Ebene tiefer:** Der erste Entwurf des Tests maß nur, was nach dem Tab-Wechsel offen dalag — **6 Felder**. Mit Einkaufsliste (Unter-Reiter) und allen aufgeklappten Gruppen unter „Mehr" sind es **30**, und sofort fiel ein weiterer zu langer Platzhalter auf („Anderen Code eingeben …", 2 px zu breit bei 360 px). `P0` hält die Zahl der gemessenen Felder laut fest.
- 🪤 **Geänderter Platzhalter bricht fremden Test:** `rotate.mjs` greift das Feld über `input[placeholder="…"]`. Vor dem Ausliefern mit `grep -rn "<alter Text>" test/` gefunden, nicht erst im Gate.
- 🔴 **Fehlersuche im selben Zug: v95 hatte einen Datenverlust-Fehler, seit dem Deploy live.** `del` im Haushalt schrieb nach den 420 ms des Abgangs `set('hs', items.filter(…))` — die ganze Liste aus dem Stand **vor** dem Tipp. Reproduziert (`scratchpad/diag-doppelt-loeschen.mjs`): zwei Posten kurz nacheinander gelöscht → der erste war wieder da; während des Weggleitens „Neu" eingetragen → „Neu" war weg. Dasselbe hätte Posten getroffen, die im Moment von Toms Handy kamen. **Vor v95 lief das Löschen sofort — der Abgang hat das Fenster erst geöffnet.** Genau das steht als Regel in der globalen CLAUDE.md („Verzögertes Schreiben … Test: dieselbe Aktion zweimal schnell hintereinander"); ich hatte sie nur für den Doppeltipp auf **dieselbe** Zeile geprüft, nicht für zwei Zeilen.
  - Zwei weitere Fehler in `useAbgang` selbst: **eine** id und **ein** Zeitgeber für alle Zeilen (die erste sprang zurück ins Bild, das Aufräumen kannte nur die letzte), und das Aufräumen beim Verlassen **verwarf** die Aktion (× tippen, sofort den Reiter wechseln → nichts gelöscht, ohne Meldung). „Zeitgeber aufräumen" stand im Kommentar sogar als Tugend.
  - **Jetzt:** `geht` ist eine Menge, je id ein Zeitgeber, beim Verlassen laufen alle offenen Aktionen **zu Ende**; `del` nutzt `setFn` mit Funktions-Updater und hält den gelöschten Posten beim Tipp fest. `abgang.mjs` F1–F3 (19 Checks), Gegenprobe **11/11 rot**, davon drei genau für diese Fehler.
  - 🪤 **Die Falle dahinter:** ein Test „ein Posten, ein Tipp, danach weg" ist bei jedem Abgang grün. Was in den 420 ms **passiert**, prüft nur ein Test, der in dem Fenster etwas anderes tut. Bei jeder verzögerten Aktion gehören dazu: zwei Einträge nacheinander, ein Eintrag von außen dazu, Seite verlassen.
- 🪤 **Gegenprobe-Fund am Fallschirm:** die erste Fassung hatte `text-overflow` auch an `::placeholder` — die Sabotage „Regel weg" blieb grün, weil Browser die Eigenschaft vom Feld erben. Die überflüssige Regel wurde entfernt, nicht der Test verschärft; P2 misst am **Feld**.
- 🔴 **Das Ship-Gate blieb am 30.09. an `backup_api.mjs` hängen: „VAPID env vars fehlen"** — sah nach kaputter Umgebung aus (frische Sitzung, Windows-Update), war aber ein **datumsabhängiger Test**. Die Test-WG hat einen offenen Posten; am **Monatsletzten** (Abrechnungs-Erinnerung) und **Monatsersten** (Digest) ruft der Cron `sendToSubs` auf. **24 Tage im Jahr rot, auch in der CI.** Kopfkommentar: *„Pushes werden nie verschickt: die Test-WG hat nichts Fälliges"* — eine Annahme über den Kalender, nie eine Prüfung.
  - **Belegt, nicht vermutet:** `scratchpad/fake-date.mjs` stellt die Uhr eines Node-Testlaufs (`FAKE_TODAY=2026-09-30 node --import ./scratchpad/fake-date.mjs test/backup_api.mjs`). Ergebnis: rot am 30.09., 01.10., 31.12., 28.02.2027, 29.02.2028 — grün am 15.10. und am 28.02.2028 (Schaltjahr, dort kein Monatsletzter).
  - **Der naheliegende Fix hätte es schlimmer gemacht:** Attrappen-Schlüssel setzen → die Test-WG enthält ein Fake-Gerät, und `web-push` sendet über `https` (nicht über das überschriebene `fetch`) → **echter Verbindungsversuch** nach push.example. Stattdessen ersetzt der Test jetzt `web-push` selbst durch einen **Aufzeichner** (`setVapidDetails` leer, `sendNotification` protokolliert). Der Monatsende-Zweig läuft dadurch echt mit, gesendet wird nie etwas.
  - **Neue datumsbewusste Prüfung 1b2:** normaler Tag → nichts aufgezeichnet; Monatsletzter → die Erinnerung ist da **und nennt „Monatsende"**; Monatserster → nichts behauptet (der Digest hängt an den Geräte-Einstellungen). 1b3: jede Sendung ging an das Fake-Gerät.
  - **Sweep über den Kalender:** `scratchpad/kalender-sweep.sh` fährt alle 6 reinen Node-Tests an 15 Tagen (Monatsgrenzen, Jahreswechsel, Schaltjahr, beide Zeitumstellungen, Montag/Sonntag) — **90 Läufe, nichts rot**. Damit ist belegt, dass das Problem allein in `backup_api.mjs` saß.
  - ⚠️ **Nicht abgedeckt:** die **Browser**-Tests. Dort läuft die Browser-Uhr, nicht die von Node; ein Sweep über sie (`page.clock`) steht aus. `organisation.mjs` und `verzahnung.mjs` waren am 26.09. schon einmal betroffen.
  - → [[feedback-datumsabhaengige-tests]]: zweiter Vorfall binnen einer Woche, deshalb projektübergreifend festgehalten.
- **Nicht angefasst, bewusst:** die Reihenfolge der Blöcke auf „Haushalt" (Budget → Sparen → Miete → Abrechnen → Einzelposten wirkt zufällig) und die leeren Erklärkarten auf „Übersicht". Beides ist mehr als Optik — es ändert, wo Dinge stehen — und gehört torbe zur Entscheidung.

## Jeder Treffer landet — oder sagt, warum nicht (wg-v98, 30.09. — torbe: „weiter ausbauen")

**Anlass war eine offene Frage aus der Fehlersuche:** v91 hat die Suche um 48 Funktionen erweitert, `orte.mjs` prüft den Sprung aber nur an zweien. `scratchpad/orte-sweep.mjs` tippte alle an, in einer **frischen** WG (wer eine Funktion sucht, benutzt sie meist noch nicht): **nur 19 von 37 Sprüngen landeten sichtbar.** Der Sprung stieg still aus, wenn er nichts fand (`if (!el) … return`). Fünf Ursachen:

1. **Versteckte Karten (9).** Leere Werkzeuge auf „Heute" sind seit v82 Chips; die Karte hängt unsichtbar im DOM (`data-tool-leer`). Der Sprung nahm das **erste** Element mit dem Anker — genau das versteckte —, „markierte" es und scrollte hin. Zu sehen war nichts. Jetzt sucht er das sichtbare und tippt sonst den Chip an; die Karte öffnet sich wie von Hand.
2. **Falscher Reiter (2).** Müllabfuhr und Abwesend standen in meiner v91-Liste auf `heute`; die Karten liegen im Putzplan.
3. **Unter-Reiter (4).** Vorrat, Wochen-Korb, Rhythmus und die Einkaufsliste selbst liegen hinter „🛒 Einkaufsliste"; der Sprung wechselte nur den Haupt-Reiter. In der Liste steht dafür jetzt `fold:'liste'`, der Haushalt hört auf das Ereignis `wg-seg` (beide Richtungen: auch zurück zu den Ausgaben).
4. **Karten nur mit Anlass (4–5).** Reste-Rezepte, Check-in, „Seit du zuletzt da warst", Rhythmus, Jahresübersicht. Neues sechstes Feld `wann` in `ORTE`; fehlt die Karte, steht unten: „„Reste-Rezepte" erscheint hier, sobald im Kühlschrank etwas liegt, aus dem sich kochen lässt."
5. **Ausgeschaltetes Modul (1).** „Abos" ist ab Werk aus — der Treffer landete kommentarlos im Haushalt. Jetzt führt er zu „Mehr → Ansicht & Kalender", markiert den Modul-Block (`module-card`) und sagt, dass es aus ist.

- **Ergebnis über alle 48:** 42 landen sichtbar, 5 erklären sich, 1 führt zum Modul-Schalter, **0 Fehler**.
- 🔴 **Nebenfund, seit v77 live: in der englischen App zeigte „Expenses" die Einkaufsliste.** Der Schlüssel des Unter-Reiters stand in `TT()` — `[TT("aus"), TT("💶 Ausgaben")]` —, verglichen wird gegen `seg==='aus'`, und das Wörterbuch macht aus „aus" „off". Folge: beim Start kein Reiter markiert, nach einmal hin und zurück zeigte „Expenses" die Liste, die Ausgaben waren bis zum Reiterwechsel weg. Reproduziert mit `scratchpad/diag-seg-english.mjs`. Dasselbe Muster wie in [[feedback-codemod-verpackt-schluessel]]; eine Suche nach weiteren verpackten Schlüsseln fand keine.
- **Doppelte Listen-Schlüssel:** Treffer ohne Anker auf demselben Reiter trugen dieselbe `id` (`ort-haus` dreimal). Jetzt aus der Position.
- **Tests:** `sprung.mjs` **24 Checks**, liest `ORTE` und `MOD_DEF` **aus dem Quelltext** (ein neuer Eintrag ist automatisch im Test) und tippt jeden Eintrag durch die **echte Suche**. Gegenprobe `scratchpad/gegenprobe-sprung.mjs` **15 von 15 rot** (`--nur <Textteil>` fährt einzelne Sabotagen).
- 🪤 **Die Kehrseite von „Liste aus dem Quelltext":** Der Test liest auch die **Erwartung** (Reiter, Unter-Reiter) aus `ORTE`. Bei Einträgen mit Anker unschädlich — steht dort Unsinn, fehlt die Karte im Bild. Bei Einträgen **ohne** Anker prüft er die Liste gegen sich selbst: die Sabotage „Einkaufsliste ohne Unter-Reiter" blieb grün, obwohl der Treffer wieder die Ausgaben zeigte. Dafür gibt es jetzt **U3, fest verdrahtet** (das Eingabefeld der Liste muss zu sehen sein). **Wer einen ankerlosen Eintrag mit besonderem Ziel anlegt, braucht dort eine Zeile dazu.**
- 🪤 **Die Messung umging erst den Weg, den sie prüfen sollte.** Der Sweep feuerte das Ereignis `wg-tab` selbst — ohne Titel und Grund, die nur `springe()` in der Suche mitgibt. Die Hinweise kamen leer an („„" ist hier gerade nicht zu sehen"), und ein Fehler in genau dieser Übergabe wäre nie aufgefallen. → [[feedback-ui-pfad-nie-geprueft]]
- 🪤 **`orte.mjs` hatte meinen Fehler als richtige Antwort festgeschrieben:** A2 erwartete für „müll" den Weg „Heute". Der Haken prüfte, **dass** ein Weg dasteht — nicht, ob man dort ankommt.
- 🪤 **Der Hinweis sah erst schlecht aus:** mit dem Stil der einzeiligen „Live"-Pille wurde er bei vier Zeilen zur schmalen Blase über der Kopfkarte, deren Text durchschien. Im Bild gefunden; jetzt derselbe Balken wie „Rückgängig" (unten, deckend). H4/H5 prüfen Kontrast, Deckkraft und Breite — er hängt außerhalb von `.screen`.
- 🪤 **Eigener Timing-Fehler im Test:** Beim ausgeschalteten Modul steht der Hinweis sofort da, die Markierung folgt später; „fertig, sobald Hinweis **oder** Markierung" maß dazwischen. Und „irgendetwas ist markiert" hätte die Markierung des **vorigen** Eintrags erwischt (sie hält 2,2 s) — gewartet wird jetzt auf genau das erwartete Ziel.
- 🪤 **`english.mjs` E5 schlug auf einen Kommentar an:** `data-tool-leer` in Backticks, in der Folgezeile eines Block-Kommentars. Der Prüfer überspringt nur Zeilen, die mit `//`, `/*` oder `*` beginnen. Kommentar umformuliert, die Grenze steht jetzt im Test — Block-Kommentare per Regex herauszuschneiden könnte echten Code verschlucken und den Prüfer still blind machen.
- 🪤 **`ship.mjs` nimmt mit `git add -A` alles mit, was herumliegt.** Beim v98-Release landeten so die 785-KB-Sicherungskopie der App und zwölf Lauf-Protokolle im Repo (kein Geheimnis, nichts davon wird ausgeliefert — aber Müll). Nachträglich entfernt; `.gitignore` schließt jetzt die **Ausgaben** von Prüfläufen in `scratchpad/` aus (`*.sicherung.html`, `lauf-*.txt`, `sweep-rot-*.txt`, `gegenprobe-*.log`), die Skripte bleiben versioniert. **Vor jedem `npm run ship` einmal `git status --short` ansehen.**
- **Werkzeug für lange Gegenproben:** `scratchpad/sicherung-aus-sabotage.mjs` leitet während eines laufenden Durchgangs das Original aus der gerade aktiven Sabotage ab. Die Gegenprobe hält das Original nur im Arbeitsspeicher; bricht sie ab, bliebe `wgapp.html` sabotiert — mit uncommitteter Arbeit darin.

## Der gewählte Zustand ist hörbar, nicht nur sichtbar (wg-v99, 30.09.)

**Anlass war der erste rote CI-Lauf ohne Code-Änderung.** Der Aufräum-Commit nach v98 (nur `.gitignore`) wurde rot, derselbe Stand war eine Minute vorher grün. Rot: `orte.mjs` F4, „der Bereich Funktionen ist aktiv". Der Haken las die **Hintergrundfarbe** des Knopfs; die hat einen Übergang von 0,2 s, und der Lauf war ungewöhnlich langsam (72 statt 33 Minuten) — er erwischte die Anfangsfarbe.

- **Dahinter lag ein Mangel der App, kein Testproblem:** Der gewählte Such-Bereich war **nur farblich** ausgezeichnet. Der Test *musste* eine Farbe lesen, weil es sonst nichts zu lesen gab.
- **Gezählt statt nur die eine Stelle geflickt:** 25 Knöpfe setzen ihren gewählten Zustand über die Klasse ` on`; zwei waren ausgezeichnet (Haupt-Reiter, Phasen-Chip), **23 nicht** — jede Auswahl in den Formularen („Wer hat bezahlt?", „Wie oft?", „Wie aufwendig?", Symbol, Farbe) und jeder Umschalter. Ein Bildschirmleser las gleich klingende Knöpfe vor, ohne zu sagen, welcher gilt. Das Gegenstück zu den 35 Knöpfen ohne Namen aus v90: damals fehlte der Name, hier der Zustand.
- **Jetzt `aria-pressed` an allen 23 + am Such-Chip**, mit wörtlich derselben Bedingung wie die Klasse.
- **Umbau per Skript, mit strenger Abnahme** (`scratchpad/codemod-aria-pressed.mjs`, Trockenlauf als Standard): 23 Stellen nach einem Muster. Weil ein früherer Codemod hier Schlüssel in `TT()` verpackt hat, prüft `scratchpad/codemod-abnahme.mjs` jedes Zeilenpaar — nimmt man das Attribut aus der neuen Zeile heraus, muss **zeichengleich** die alte entstehen, und die Bedingung in Klasse und Attribut muss dieselbe sein.
- **Tests:** `namen.mjs` N2–N5 — N3 liest den **Quelltext** (deckt auch Formulare ab, die der Lauf nicht öffnet), N4/N5 prüfen zur Laufzeit, dass die Ansage mit der Anzeige übereinstimmt **und beim Tippen mitwandert** (ein Attribut, das da ist, aber stehen bleibt, wäre schlimmer als keins). `orte.mjs` F4 wartet jetzt auf den Zustand statt eine Farbe zu lesen. Gegenprobe `scratchpad/gegenprobe-zustand.mjs` **4 von 4 rot**.
- 🪤 **Lehre:** Wackelt ein Test an einer Farbe, einer Position oder einer Wartezeit, zuerst fragen, **warum er das überhaupt lesen muss**. Oft fehlt der App ein sauberer Zustand — und der fehlt dann nicht nur dem Test.
- 🔴 **Die CI von v99 war ebenfalls rot — diesmal ein eigener Test von heute:** `abgang.mjs` F1a („zwei Zeilen gleiten gleichzeitig") sah nur eine. Zwischen den Playwright-Befehlen „tippen / 150 ms / tippen / 100 ms / zählen" lag auf dem CI-Rechner mehr als das ganze 420-ms-Fenster. Lokal nie rot.
  - **Lokal nachgestellt:** `DROSSEL=8 node test/abgang.mjs` bremst die CPU des Browsers per `Emulation.setCPUThrottlingRate` (erst nach dem Laden). Bei 1× und 4× grün, bei 8× genau der CI-Fehler.
  - **Schlimmer als das rote F1a:** F2 („Posten kommt während des Abgangs dazu") und F3 („Reiter wechseln während des Abgangs") hingen am selben Fenster. Verfehlten sie es, blieben sie **grün**, weil das Endergebnis trotzdem stimmt — und prüften dann gar nicht mehr, was sie versprechen.
  - **Jetzt:** jede zeitkritische Folge läuft in **einem** `page.evaluate` im Browser; gewartet wird per Abfrage auf den Zustand (`window.__bis`), nicht mit fester Zeit; und jeder Abschnitt meldet **laut**, ob er das Fenster getroffen hat (B0, F1v, F2v, F3v). **23 von 23 bei 1×, 4×, 8× und 12× Drosselung.** Dieselbe Umstellung für die zwei Abgangs-Haken, die ich in v95 in `alltag.mjs` (F2a) und `plus.mjs` (K3b) eingebaut hatte.
  - Die Regel stand längst im Gedächtnis („Timing als Vorbedingung wackelt unter Last — in EIN evaluate legen"). **Einen Test mit Zeitfenster vor dem Einchecken einmal mit `DROSSEL=8` fahren.**

## Was nur am Monatsersten zu sehen ist (wg-v100, 01.10. — torbe: „fehlersuche")

**Kalender-Sweep über alle 53 Gate-Tests** an vier Tagen (heute = 01.10., 31.12., 01.01., 29.02.2028). Dafür neu: `scratchpad/fake-date-browser.mjs` stellt die Uhr in Node **und** im Browser (die Tests rechnen „heute" in beiden), `scratchpad/kalender-sweep-alle.sh` liest die Testliste aus `ship.mjs`. Ergebnis: 31.12. und 29.02. grün, **beide Monatsersten rot** (`english`, `a11y`) — also heute live.

- 🔴 **„Absenden" der Check-in-Karte ohne Note unlesbar** (Kontrast 1,2): Der Knopf bekam `--bg3` als Hintergrund, behielt aber die Schriftfarbe von `.btn` — weiß auf hellgrau bzw. fast schwarz auf dunkelgrau. Und ein Tipp darauf tat **nichts**. Jetzt: grau mit `--label`-Schrift, Tipp ohne Note zeigt „Erst oben eine Note antippen." (`.wiz-hint`, `role="status"`, `aria-describedby`) — dasselbe Muster wie „Weiter" im Formular (v96).
- 🔴 **Miet-Zeile „offen" ohne `TT()`** — in Englisch stand „offen". Sichtbar nur **vor** dem Fälligkeitstag; mit Fälligkeit am 3. also nur am 1. und 2. eines Monats.
- **Warum das nie auffiel:** Die Check-in-Karte erscheint nur am 1.–10. (oder solange eine Runde offen ist). `a11y` und `english` sahen sie also an zwei Dritteln der Tage gar nicht — eine Prüfung, deren Reichweite vom Datum abhängt. **Jetzt datenunabhängig:** beide Tests legen eine offene Runde an (Tom hat geantwortet), `english` E8 blättert die Miet-Karte in den Folgemonat (dort ist die Miete nie fällig). Gegenprobe läuft am **15.** des Monats.
- **Push „für jemand anderen abgehakt" (aus v93):** Tom bekam von Torbens Handy „✅ Tom hat „Müll" erledigt" — las sich wie ein Fehler. Jetzt „✅ Torben hat „Müll" für Tom abgehakt".
- **15 deutsche Push-Texte an 7 Stellen** (Einkauf, Nebenkosten, Check-in, Miete, Sparziel, Putzplan, Abgabe): englischer Titel, deutscher Text. Der Template-Prüfer E5 nahm **jeden** `notifyOthers`-Aufruf aus und stellte „holt noch auf" ausdrücklich frei („Push in der Sprache des Absenders") — aber der Titel daneben lief durch `TT`, war also schon in der Sprache des Absenders. **Neu E7:** prüft Push-Aufrufe **strukturell** mit einem kleinen Scanner (Template-Strings schachteln, Literale in `${…}` und Ersatzwerte in `TT("…", x || 'die Aufgabe')` zählen mit), statt per Wortliste — die hätte „Einzahlungen stehen in der Abrechnung" ohnehin nicht erkannt. Ausnahme mit Grund: `d.name || 'Einkauf'` ist der gespeicherte Buchungsname.
- **Werkzeugfehler unterwegs:** Die erste Fassung von `fake-date-browser.mjs` setzte **jede neue Seite** wieder auf 12:00:00, während Node schon Minuten weiter war → `logins` C5/C6 („abgelaufene Freigabe") am 31.12. falsch rot. Jetzt nimmt der Browser denselben Versatz wie Node.
- **Gegenprobe** `scratchpad/gegenprobe-v100.mjs` (am 15.10.): eine Sabotage blieb grün — „Hinweis bleibt nach Notenwahl stehen". **Sie richtete keinen Schaden an:** die Anzeige hängt ohnehin an `fehlt && !score`, und eine Note lässt sich nicht abwählen. Das zusätzliche `setFehlt(false)` war doppelt (dritter Fall „grüne Sabotage = überflüssiger Code").
- **Nicht nachprüfbar:** ob der echte Cron heute früh sauber lief — Vercel-Hobby hält Laufzeit-Logs nur **1 Stunde**.

### Monats-Check-in entfernt (wg-v100, gleiche Auslieferung — torbe: „Monats Check in Entfernung")

Noch vor dem Ausliefern von v100 entschieden; der reparierte Knopf ging deshalb nie live. Ausgeliefert wurden v100-Fixes und Ausbau **zusammen** (der laufende Ship wurde vor dem Commit abgebrochen).
- **Raus:** `CheckinCard` und beide Einbindungen (Heute, Haushalt-Ersatzansicht), Sucheintrag „Monats-Check-in", Cron-Push am 1. (`checkinReminder` in `api/_wg.js`/`cron.js`, Feld `checkin` in der Cron-Antwort), `Monats-Check-in` aus `DIGEST_TITLES`.
- **Bleibt bewusst:** Listen-Key `ci` (`LIST_KEYS`) und seine DB-Regel — alte Antworten werden nicht gelöscht, nur nicht angezeigt. Zurückholen bliebe verlustfrei. Die englischen Wörterbuch-Einträge bleiben (kein Prüfer auf verwaiste Schlüssel, schaden nicht).
- **Tests:** `plus.mjs` C1–C3 (Seed MIT offener Runde → Karte darf trotzdem nicht erscheinen, alte Antwort bleibt in den Daten), `cron_alltag` 30, `push_diaet` B4 nutzt jetzt den Wochenüberblick als zweite Digest-Meldung. `formular` K und die `ci`-Seeds in `english`/`a11y` sind wieder raus.
- **Gegenprobe** `scratchpad/gegenprobe-v100-ausbau.mjs`: die neuen Tests gegen die **alte** Fassung (`git show HEAD:…`) — beide rot. Bei einem Ausbau ist das die passende Sabotage: nicht etwas abschalten, sondern das Entfernte zurückholen.

## Weniger Text (wg-v101, 01.10. — torbe: „generell anschauen was ist wirklich sinnvoll, putzplan ist zu viel Text")

**Gemessen statt geschätzt** (`scratchpad/textmenge.mjs`, sichtbare Wörter je Reiter, Faltbereiche zu): Übersicht 240 · Putzplan 169 · Haushalt 123 · Heute 85 · Mehr 75. Bilder vorher/nachher mit `scratchpad/bild-putzplan.mjs` (`W=`, `THEME=`) und `bild-tab.mjs` (`TAB=`). Putzplan in einer realistischen WG (6 Aufgaben, Verlauf): **242 → 161 Wörter, 1681 → 1419 px**.

- **Putzplan:** Der 4-Zeilen-Absatz „Wer den Haken setzt …" stand **immer** da → nur noch ohne Verlauf offen, danach hinter „ⓘ So funktioniert's". Abschnitt „Aufgaben" statt „Aufgaben · Haken = ich hab's gemacht". Jede Aufgabe **eine** Unterzeile „Du · wöchentlich" statt „Du bist dran · 1:0 · wöchentlich" — den Stand „1:0" verstand ohne Erklärung niemand, die Fairness zeigt der Balken oben; er steht jetzt im `title` der Zeile („Letzte 30 Tage: Torben 5×, Tom 2×"). „Zuletzt erledigt" 4 statt 6 Zeilen, „gestern"/„vor 3 Tagen" statt „30.9.2026". Leertexte Müllabfuhr/Abwesend je eine kurze Zeile.
- **Übersicht:** Verlauf-Diagramm nur, wenn in den sechs Monaten überhaupt etwas ausgegeben wurde (sonst ein leerer Kasten mit sechs Strichen). Leertexte Zähler/Nebenkosten gekürzt.
- **Haushalt:** feste Fußnote unter der Bilanz („Haushalt + Growbox · abgerechnet wird pro Bereich · …") entfernt, Miete-Leertext gekürzt.
- 🪤 **Falle beim Ausblenden:** `useInView` beobachtet nur, was beim **ersten** Rendern da ist. Als bedingter Block in `Statistik` wären die Balken nach einem Monatswechsel auf Höhe 0 geblieben. Deshalb eigene Komponente `Verlauf6` mit eigenem `useInView`. `feinschliff.mjs` V1–V5 fährt genau diesen Weg (6 Monate zurück → weg, wieder vor → Balken > 20 px).
- 🔴 **Nebenfund Sommerzeit:** `daysSince` rechnete `Math.floor((heute 0 Uhr − Tag 0 Uhr) / 24 h)`. Über den Beginn der Sommerzeit hat ein Tag 23 h → **jede Spanne über den letzten Märzsonntag war einen Tag zu kurz** (20.03.→05.04.2027: 15 statt 16) — Überfälligkeit, „vor N Tagen", Putz-Fälligkeit. Jetzt `Math.round`; dieselbe Kopie in `api/cron.js` mit korrigiert (doppelte Herleitung; auf Vercel/UTC wirkungslos, lokal nicht). Neuer reiner Node-Test **`test/datum.mjs`**: zieht beide Fassungen aus dem Quelltext, stellt Berliner Zeit und prüft Spannen über beide Umstellungen — gegen die alte Fassung 3 von 7 rot. Der Kalender-Sweep hatte es nicht gesehen: **kein Test prüfte eine Spanne ÜBER die Umstellung**, nur Tage AN ihr.
- Nebenbei: `„{0}" gelöscht` hatte `'Aufgabe'` ohne `TT` als Ersatzwert.
- **Gegenprobe** `scratchpad/gegenprobe-v101.mjs`: 9 Sabotagen.
- **Bewusst NICHT angefasst — torbes Entscheidung** (Funktionen, nicht Text; Duell + Kalender in v102, Jahresrückblick + Haushalt-Chips in v103 erledigt): siehe Liste in der Antwort vom 01.10.: Wochen-Duell (zweite Punktzahl direkt über dem Fairness-Balken), Monatskalender + doppelte Monatsauswahl in der Übersicht, Jahresrückblick, leere Werkzeuge auf Haushalt (Budget, Sparen, Miete, Wiederkehrend) als Chips wie auf Heute.

## Putzplan clean, Duell raus, Terminliste (wg-v102, 01.10. — torbe: „putzplan viel eleganter! so clean wie möglich, kalender … sinnvoll, nicht klobig und dumm" · „den duell kram überdenken finds unnötig")

Putzplan in einer realistischen WG: **242 (v100) → 161 (v101) → 92 Wörter, 1681 → 975 px.**
- **Kopfkarte = nur Fairness-Balken** („Einsatz · letzte 30 Tage"), ⓘ klein im Kopf (aufklappbar, `aria-expanded`). Ohne Aufgaben keine Kopfkarte, sondern eine Leer-Karte mit Erklärung + beiden Knöpfen.
- **Weg:** „Heute dran" (wiederholte die ersten Listenzeilen; die Chips HEUTE/ÜBERFÄLLIG sagen es schon), großer Knopf „+ Aufgabe anlegen" (jetzt „+ Neu" im Abschnittskopf, zugänglicher Name bleibt „+ Aufgabe anlegen"), das × an jeder Zeile (Löschen jetzt im Bearbeiten-Fenster: `Wiz` hat `onDelete`/`deleteLabel`, mit Rückgängig).
- **Müllabfuhr/Abwesend** leer = zwei Chips ganz unten (Muster von „Heute", `data-chip`/`data-tool-leer`, damit der Such-Sprung weiter seine Anker findet). Der Chip heißt „✈️ Abwesend", nicht „Ich bin weg" — so heißt der Knopf IN der Karte; zwei gleich benannte Knöpfe nacheinander (fiel über `alltag.mjs` auf).
- **Wochen-Duell entfernt:** Karte, `choreWeek`/`choreCrown`, 👑, Montags-Push `weekDuel` (api/cron.js), Eintrag „Wochen-Duell (montags)" in den Push-Einstellungen. Der Schalter „Spielelemente" regelt nur noch die 🔥 Pünktlich-Serie (Rückmeldung beim Abhaken, Haushalt-Karte). Push-Art `game` bleibt als Schlüssel (Standard leise), es gibt nur keine solche Push mehr. `test/cron_duel.mjs` wacht jetzt darüber, dass es wegbleibt — und lädt `api/cron.js` wirklich: ein vergessener `module.exports.weekDuel` hätte den ganzen Cron abstürzen lassen (`ReferenceError`), beim Laden sofort sichtbar.
- **Kalender → Terminliste** (`MonatsKalender({ ym })`, `termineZwischen(D, von, bis)`): nur Tage mit Terminen, „Heute"/„Morgen"/„Fr., 3.10.", jeder Termin im Klartext. Folgt dem Monat **oben in der Übersicht** — die zweite Monatsauswahl direkt darunter ist weg. Aktueller Monat = „Demnächst" (heute + 3 Wochen, über das Monatsende; „+ 3 Wochen" einmal), vergangener Monat = dessen Termine. Putzaufgaben nur am **nächsten** Termin (Wiederholungen waren Raten und füllten das Raster: Müll alle 2 Tage = 15 Symbole), Abwesenheit **einmal** „Tom weg bis 10.10.".
- Nebenbei: `'weg'` in der Abwesend-Zeile und `'Bankdaten'` beim Kopieren ohne `TT`; `quickLabel` der Putz-Formulare ohne `TT`.
- **Tests:** `putz.mjs` C3–C10 (ⓘ, Chips, Chip öffnet Karte, kein ×, Löschen im Fenster + Rückgängig), L/M (Serie über die Rückmeldung statt Duell-Feld), K1 Duell-Rechnung weg; `organisation.mjs` F1–F12 neu (Liste, Abwesenheit einmal, „+ 3 Wochen", nur eine Monatsauswahl, Vorjahr); `verzahnung.mjs` C rückwärts über die Übersicht, D3 jede Aufgabe genau einmal; `extra.mjs` H4 sucht Toms Farbe jetzt auf dem Haushalt (leerer Putzplan hat keine Kopfkarte mehr).
- **Gegenprobe** `scratchpad/gegenprobe-v102.mjs`: 8 Sabotagen + die neuen Tests gegen die alte Fassung.

## Chips überall, Jahresrückblick eingeklappt (wg-v103, 02.10. — torbe: „weiter" auf die zwei offenen Fragen)

Umgesetzt wie empfohlen, im Muster von Putzplan (v102) und Heute (v82): **leeres Werkzeug = Chip, mit Inhalt = Karte.**
- **Haushalt:** Monatsbudget, Sparziel, Miete als Chips; „Wiederkehrend" ist ein Formular, sein Chip öffnet es direkt. Der breite Knopf „Wiederkehrenden Posten einrichten" ist weg; mit Einträgen steht „+ Neu" im Kopf der Liste.
- **Übersicht:** Zählerstände und Nebenkosten als Chips. **Jahresrückblick** eingeklappt eine Zeile „📅 Jahresrückblick 2026 · €42,80 ›", offen auf Tipp und von selbst im Dezember/Januar. Inhalt bleibt eingehängt (`hidden` + `data-tool-leer="jahr"`, Zeile = `data-chip="jahr"`) — der Such-Sprung zu „Jahresübersicht drucken" klappt ihn selbst auf.
- 🪤 **Neuer Hook `useWerkzeugOffen`** (Putzplan, Haushalt, Übersicht): eine Karte, die in dieser Sitzung schon Inhalt hatte, bleibt offen. Ohne ihn verschwand sie **mitten in der Bedienung**, sobald ihr letzter Eintrag weg war (letztes Sparziel gekauft → Karte weg) — `plus.mjs` S7 fiel darauf. Zum Chip wird sie erst beim nächsten Öffnen.
- Nebenbei ohne `TT`: `'Jemand'` im Haushalt, `'Putz-Punkte'` im Jahresrückblick.
- **Tests:** `miete` A0, `extra` C0/C0b/F0, `plus` N0 (Chip statt Karte; danach der echte Weg über den Chip), `geld` F1b/F1c datumsbewusst (zu außerhalb Dez/Jan) — grün heute, am 15.12. und 10.01.
- 🪤 Test-Server: per Bash im Hintergrund gestartet wurde er nach dessen Zeitlimit beendet → vier Tests brachen mitten im Lauf ab (kein App-Fehler). Für lange Läufe per `Start-Process python -m http.server …` starten.
- **Gegenprobe** `scratchpad/gegenprobe-v103.mjs`: 8 Sabotagen.

## Fehlersuche extrem (wg-v104, 02.10. — torbe: „fehlersuche extrem")

Workflow `bug-hunt` (3 Finder: State/Sync, Datum/Edge, Rechte/Security) → ~45 Rohfunde, viele doppelt (drei Linsen trafen dieselben Stellen). **Jeder Fund selbst am Code geprüft**, behobene mit Test, der gegen die alte Fassung ROT ist.

- 🔴 **Sync (test/sync_robust.mjs, alt 4 rot):** (A) `update()` mit `undefined`-Feld wirft im echten SDK **synchron** — nach `dirty.clear()`, vor `.catch`: der Flush hing, Keys blieben „unterwegs". Auslöser: Rückgängig an einer nie erledigten Wartung (`last: undefined`). Jetzt wird der bereinigte JSON-Wert gesendet + `try` um `update()`. (D) Löscht das andere Gerät den **letzten** Eintrag einer Liste, fehlt der Key im Snapshot → wurde ignoriert, alte Einträge blieben (und kamen beim Antippen als Zombie zurück). Jetzt: entfernt, was der Server bestätigt hatte. (N) Echo-Unterdrückung (`gp`, `users`): A→B→A galt als eigenes Echo → beim Übernehmen `pushed` leeren.
- 🪤 **Der Firebase-Stub war milder als das SDK** — deshalb sah kein Test A und D: er warf nie bei `undefined` und ließ leere Elternknoten stehen. Beides nachgebaut (`test/_fbstub.mjs`); jeder Browser-Test fängt jetzt `undefined`-Writes. **Keine Backticks im Stub** — er steht in einem Template-String (mein Kommentar mit Backticks beendete ihn).
- 🔴 **Datenverlust nach Bestätigungsdialogen** (`test/fehlersuche_v104.mjs` A/B, alt rot): `set(liste)` mit dem Stand von VOR `await askConfirm` — „Alles abrechnen" (nach „Betrag hat sich geändert"), „Erledigte leeren", Archivieren, Mitbewohner-Wechsel, Grow-Abrechnen. Ein in der Zeit eingetragener Posten wurde **gelöscht**. Jetzt `setFn`-Updater, Abrechnen nur die IDs der Rechnung.
- 🔴 **`parseNum`:** „0,325" → 325, „123,456" → 123456 (Strompreis/Zählerstand ×1000). Ein Trenner allein entscheidet jetzt nach Sprache (Komma auf Deutsch immer dezimal), Tausendergruppen nie mit 0, mehrfacher Trenner = Tausender. `test/zahlen.mjs` — fing beim Schreiben meine eigene Regression („12.345.678" auf Englisch).
- **Abos:** fest 30/365 Tage ab Anlegen → Kalendermonat/-jahr (`aboPlus`/`aboNaechste`, Server `daysUntilCharge` gleich), am Abbuchungstag „heute" statt „30d", lokale Erinnerung schließt den Tag ein; Formular fragt den Abbuchungstag (vorher galt still der Anlegetag). `test/datum.mjs` prüft App = Server an 8 Kalenderfällen.
- **Miete:** Vorwarnung bei Fälligkeit am 1./2. kam nie; unbezahlter Vormonat fiel am Monatswechsel aus App-Zeile und Push. Jetzt Vormonat (nur wenn dort schon jemand zahlte) / laufender / Folgemonat — App (`rentRow`) und Server (`rentReminders`) gleich; `cron_alltag` 56–59. Negativer Mietanteil bei überhöhten Fixanteilen behoben.
- **Server-Sicherheit:** Cron/Evening ohne gesetztes `CRON_SECRET` ließen „Bearer undefined" durch → `_sv.cronErlaubt` (503 ohne Env, zeitkonstant, bewusst keine Mindestlänge). `/api/notify` war ein **offenes Relais** (Endpoint frei in der WG-DB) → nur bekannte Push-Dienste (`pushErlaubt`). `.vercelignore`: Vercel lieferte das ganze Repo aus (`/CLAUDE.md` mit Konto-E-Mail, Tests — HTTP 200 geprüft). Gast-Link: Bremse erst nach Token-Vorprüfung (vorher sperrten 60 Fantasie-Abrufe den echten Link). Budget-Marker erst nach erfolgreicher Zustellung (`backup_api` 1f/1g).
- 🪤 **`backup_api` hätte an jedem Monatsletzten rot werden können:** sein Fake-Gerät hieß `push.example` — nach der Push-Sperre wäre dort nichts mehr rausgegangen, 1b2 erwartet es. Auf `fcm.googleapis.com` umgestellt, am 31.10./01.11. gestellt geprüft.
- **Weitere:** Sparziel doppelt gekauft/aufgelöst/eingezahlt (prüft jetzt „noch offen", Hinweis statt Stille — `undo(msg, null)` = Meldung ohne Rückgängig); gelöschter Monatsposten einer Vorlage kehrte zurück (`skip_<JJJJ-MM>` an der Vorlage); „Beitreten" prüft Zeichen + Existenz wie das Onboarding; Tageswechsel bei offener PWA (`heuteTag`, auch Monatsposten); Service Worker cachte jede Navigation (auch 404) als App-Hülle; Kühlschrank > 8 still abgeschnitten; CSV-Formel-Injection; `fmtHM` nannte gestern „morgen"; Geburtstagsalter über die Zeitumstellung; Putz-Bearbeiten schrieb alte Zuständigkeit zurück; Rückgängig nach Remote-Löschung schrieb `undefined`; ohne TT: `'Jemand'`, `'Abo'`, `'Ausgabe'`.
- 🔴 **Selbst eingebaut, vom Test gefangen:** `undoKann` als State im `DataProvider`, gezeichnet wird die Meldung aber in `GlobalUI` → **App-Absturz** beim ersten Toast. Kein Unit-Test hätte es gesehen; der Bedienweg-Test zeigte den Fehlerbildschirm.
- **Kalender-Sweep auf dem fertigen Stand** (alle 57 Gate-Tests, losgelöst gestartet): 25.10.2026 57/57, 29.03.2027 56/57 — rot nur `miete` C3: die NEUE Vorwarnung für den nächsten Monat zeigt in den letzten 3 Tagen nach dem Bezahlen zu Recht eine Zeile; der Test nahm „gar keine Zeile" an und wäre an jedem 29.–31. rot geworden. Test präzisiert (`2a49ff6`), an 28./29./31.03. geprüft.
- **Bewusst offen (Stand v104):** ~~Umbuchungen zählen in Monats-/Jahres-/Budget-Summen als Ausgaben~~ — **erledigt in wg-v107** (`istUmbuchung`, Abschnitt „Umbuchungen zählen nicht als Ausgaben"). Niedrig/akzeptiert: Rechte nur im UI (bewusstes Vertrauensmodell), WG-Code im Query-String von `/api/backup`, Rate-Limit-Knoten je Fantasie-Code, Belegung/Essen außerhalb des Anzeigefensters (jetzt in „Demnächst" sichtbar), „War {Name}" rechnet mit altem `D` (bei 2 Personen gleich), `parseNum` verwirft Minus.

## Werkzeug-Kacheln: ein Tipp tut, was man will (wg-v105, 03.10. — torbe: „home screen mit den aufklappbaren dingern sieht nicht clean genug aus und fühlt sich nicht intuitiv an")

**Was störte (v82–v104):** Chip-Wand in Textbreite (unruhig); ein Tipp schob unten eine **leere** Karte ein, dort musste man ein zweites Mal tippen („+ Eintrag"), der Chip war weg, zurück ging nicht.

**Jetzt (Heute, Haushalt, Putzplan, Übersicht — ein Baustein `WerkzeugGitter` + `useWerkzeuge`):**
- Abschnitt **„Hinzufügen"**: gleich große Kacheln im Raster (`.wz-gitter`, `auto-fill minmax(76px,1fr)`), Icon in einer Fläche + zweizeilige Beschriftung.
- **Werkzeuge mit eigenem Eingabeblatt** (13: Status, Wäsche, Kühlschrank, Essen, Belegung, Umfrage, Müllabfuhr, Abwesend, Monatsbudget, Sparziel, Miete, Zähler, Nebenkosten, dazu Login): Kachel → **Blatt direkt offen**. Mechanik: Prop `oeffnen` (Zähler) + `useOeffnen` hängt einen Ref an den **bestehenden** Öffner-Knopf der Karte und klickt ihn — Öffner-Logik bleibt an einer Stelle (viele Öffner brauchen Werte nach einem frühen `return null`). Die Karte bleibt unsichtbar eingehängt (Blätter sind Portale), erst mit Inhalt steht sie im Feed. Abbrechen ändert nichts, die Kachel bleibt.
- **Werkzeuge mit Eingabe in der Karte** (`blatt: true`: Ankündigung, Kurz Bescheid, Regeln, Kaputt): Kachel → Blatt mit der Karte darin; sobald Inhalt da ist, schließt es und die Karte steht im Feed. Der Blatt-Zustand liegt in `useWerkzeuge` (nicht im Gitter), damit der Feed die Karte solange weglässt.
- **Such-Sprung** zu einem leeren Werkzeug = Kachel-Tipp → Eingabeblatt offen, kein „ist gerade nicht zu sehen" darüber.
- Aufgeräumt auf Heute: „· Stand" in „Du bist dran" (ChoreTally) weg; Push-Hinweis bei Sperre kürzer.

**Was schiefging:**
- 🪤 **Login teilen** war zuerst ein `blatt`-Werkzeug: im Blatt brauchte es doch wieder den zweiten Tipp („Login freigeben"), und sobald die Freigabe existierte, schloss sich das Blatt **samt Einmal-Code** (nur einmal sichtbar!) — `logins.mjs` fiel darauf. Eine Variante „Blatt bleibt bis Fertig" kollidierte mit dem „Fertig" der Karte. Endlösung: Login öffnet sein Formular direkt wie die anderen; weil die Karte beim Wechsel in den Feed **neu eingehängt** wird, merkt sich `lgMadeMerk` (Modulvariable, nur Arbeitsspeicher, nie Storage/Server) den gerade erzeugten Code. `kacheln.mjs` L2 prüft genau das.
- Ein `Edit` scheiterte („Datei seit dem Lesen geändert"), die zwei folgenden griffen trotzdem → halber Umbau (Gitter-Körper sprach schon `wz.…`, Kopf noch alt). Erst per Grep gefunden; nach einem gescheiterten Edit in einer Serie immer den Stand prüfen.
- Neun Bestandstests gingen noch den Zwei-Tipp-Weg (Kachel, dann „+ Tonne" usw.) → `openTool` gibt jetzt zurück, ob eine Kachel getippt wurde; nur sonst wird der Öffner der Karte getippt.

**Tests:** neu `test/kacheln.mjs` (Gate + CI): Raster, Blatt direkt, Abbrechen, Speichern → Feed, Karten-Werkzeug im Blatt, Login-Code überlebt, Putzplan. Angepasst: `heute` B1/B2/B2b, `ux` H, `alltag` D/H/I, `extra` C/F/I, `miete` A0, `plus` N, `putz` C6/C7/C7b, `orte` D5, `sprung` (neue Kategorie „Blatt auf", S4b), `logins` A0/C2.

## Putzplan: wechselt es? + feste Aufgaben (wg-v106, 04.10. — torbe: „prüfen ob gewechselt wird, es steht halt ‚du alle 3 tage' schlecht formuliert" · „individuelle sachen … die nur eine person erledigt, wie bei tom alle 7 tage Boden Wischen")

- **Wechselt es?** Ja — geprüft über den echten Haken (`test/putz_fest.mjs` R): Torben hakt ab → Tom dran; hakt Torben Toms Runde ab (2 : 0), bleibt Tom dran (holt auf, Fairness-Regel aus v59 — **seit wg-v114 überholt:** Tom bleibt dran, weil Torben zuletzt geputzt hat; hakt danach Tom ab, ist Torben dran, egal wie es steht). Das Problem war nur die Zeile **„Du · alle 3 Tage"** — las sich wie „du machst das immer".
- **Neue Zeile:** „**Du, danach Tom** · alle 3 Tage" / „Tom, danach **wieder** Tom" (holt auf — seit wg-v114 nur noch, wenn der andere am nächsten Fälligkeitstag weg ist) / „**Nur Tom** · wöchentlich". Das „danach" rechnet `choreDanach` = dieselbe Rechnung wie beim Abhaken mit einem gedachten Eintrag des Eingeteilten von heute — keine zweite Herleitung.
- **Feste Aufgabe:** Feld `fix` (userId) an der Aufgabe. Formular, letzter Schritt „Wer macht's?": `🔁 Abwechselnd` (dann „Wer fängt an?") oder `👤 Nur eine Person` (dann „Wer?"). `choreFix(t, users)` gilt nur, solange es die Person gibt (Auszug → rotiert wieder).
  - Abhaken: bleibt bei `fix`, egal wer hakt (Gutschrift geht trotzdem an den, der hakt). Push ohne „du bist dran/holt auf".
  - **Abwesenheit:** feste Aufgaben werden NICHT an den Anwesenden umverteilt — App (`geht` im Umverteil-Effekt) **und Server** (`taskWho` in `api/_wg.js`, eigene Kopie der Regel — [[Doppelte Herleitung]]). Server nimmt `assignee`, nicht `fix`: hat jemand eine feste Aufgabe übernommen, zeigt die App ihn als dran.
  - Mitbewohner-Wechsel: `fix` geht mit `assignee` an die neue Person.
  - Bearbeiten: neue/geänderte feste Person ist sofort dran; sonst gilt die v104-Regel (Zuteilung nur bei echter Änderung).
- **Was schiefging:** erster Testlauf zeigte den Push-Text „ · 🔥 3 pünktlich in Folge" (Serie hing an einem leeren Rotationsteil) → führendes „ · " entfernt. Test-Fehlalarm: Unterzeile steht per CSS in Großbuchstaben („WER?").
- **Tests:** `test/putz_fest.mjs` (Gate + CI): Rotation, Formular fest, Bearbeiten hin/zurück, Abwesenheit App = Server, Funktionen, Englisch. Gegenprobe `scratchpad/gegenprobe-v106.mjs`.

## Umbuchungen zählen nicht als Ausgaben (wg-v107, 04.10. — torbe: „Umbuchungen nicht als Ausgaben zählen"; offen seit v104)

- **Was ist eine Umbuchung:** Geld, das nur zwischen Personen wandert — Sparziel-Einzahlung (beim Kauf verrechnet), Rückgabe beim Auflösen, „🔑 Kaution zurück: Anteil …", Nebenkosten-„Guthaben-Anteil". Der Sparziel-**Kauf** selbst (owedBy null) bleibt Ausgabe, die Nebenkosten-**Nachzahlung** auch.
- **Regel an EINER Stelle je Seite:** `istUmbuchung` / `ohneUmbuchung` in wgapp.html (bei `hsAll`) und `istUmbuchung` in `api/_wg.js` — gleich formuliert, beide zusammen ändern. Neue Posten tragen `ub:true` (4 Erzeuger), ältere werden an der Herkunft erkannt (sg + owedBy, Namensanfang „🔑 Kaution zurück", nk + „Guthaben-Anteil") — keine Datenmigration nötig.
- **Raus aus:** Übersicht (Monat, Trend, Vormonat, Kategorien, Größte Posten, Wer hat bezahlt/getragen → `all`), Jahresrückblick + druckbare Jahresübersicht, Monatsbericht, Monatsbudget-Karte, Haushalt „Offene Ausgaben"/„Ausgelegt"/50-50-Hinweis, „Deine Bilanz" (Haushalt-Anteil), „Wer streckt vor", Server: Digest (`sumByMonth`), Monatsende (`sumOpen`), Budget-Warnungen, Jahresrückblick-Push.
- **Drin bleibt:** jede Saldo-Rechnung (`myBalance`, `bals.net`, Server-`net`) — wer schuldet wem ändert sich nicht.
- **Gefunden beim Testen (nicht in der v104-Liste):** „Deine Bilanz" zeigte unter „Haushalt €X" den Kostenanteil MIT Umbuchungen. Und waren NUR Umbuchungen offen (Kosten 0), zeigte der Kreis 🎉, obwohl ich schulde → Bedingung `myCost>0.01 || totalNet<-0.01`. Server-Monatsende erinnert auch, wenn nur Umbuchungen offen sind („offene Umbuchungen").
- Liste: Umbuchungen zeigen „↔ Umbuchung" statt „Torben zahlt alles".
- **Widerlegter Verdacht:** Haushalt-`save`/`add` schreiben `set('hs', items…)` — sieht aus wie die v104-Falle (alter Stand nach Dialog), ist aber synchron im Klick mit dem aktuellen Render → kein Fehler, unverändert.
- **Tests:** `test/umbuchung.mjs` (Gate + CI): Regel neu/alt, Server-Summen, Budget im echten Cron (+ Gegenstück), Sparziel-Kauf über die Oberfläche, Saldo unverändert, alle Summen-Stellen, Bericht (am 1.–5. öffnet er den Vormonat → Test blättert vor), nur-Umbuchung-Lage mit/ohne Gerät. `mehr` K2b: Kaution trägt `ub`. Gegenprobe `scratchpad/gegenprobe-v107.mjs` (13 Stellen).
- **Kalender-Sweep (05.10.)** der neuen/geänderten Tests v105–v107 (`kacheln`, `putz_fest`, `umbuchung`, `mehr`, `backup_api`) mit `scratchpad/sweep-neu-v107.ps1` an 15.10., 31.10., 01.11., 31.12., 01.01., 28./29.03.2027 (Sommerzeit), 29.02.2028: **40/40 grün**. Probe, dass die Uhr greift: `umbuchung` am 01.01.2027 meldet „Jahresrückblick 2027" (Node) und „Januar 2027" (Browser).

## Fehlersuche nach v107 (wg-v108, 06.10. — torbe: „fehlersuche")

Scope bewusst nur der Diff seit der letzten Suche (`87a560a`..`16fe1ab`: v105 Kacheln, v106 Putzplan, v107 Umbuchungen), inline gelesen (~770 Diffzeilen), Verdächtiges mit **Sonden gegen die echte Oberfläche** belegt oder verworfen.

- 🔴 **Vier Kacheln taten ohne gewählte Person NICHTS** (`scratchpad/kachel-sonde.mjs` tippt jede Kachel in allen 4 Reitern, mit/ohne `me`, je zweimal): Status, Belegung, Umfrage (Heute), Abwesend (Putzplan). Ihr Öffner-Knopf steht in der Karte nur `{me && <button>}` → der Ref von `useOeffnen` war leer → stummer Tipp. `test/kacheln.mjs` prüfte nur 3 Kacheln, nur mit Person. Jetzt: Hinweis „Wähle zuerst oben, wer du bist." (nur wenn `me` fehlt; ein deaktivierter Knopf, z. B. Login ohne HTTPS, hat einen anderen Grund). Haushalt-Sparziel versteckt sich ohne Person schon seit v103 (`has:!me`).
- 🔴 **Der Einmal-Login-Code sprang nach einem Reiterwechsel von außen wieder auf** (`login-merker-sonde.mjs`): `lgMadeMerk` (v105) wurde nur über „Fertig"/Abbrechen geleert. Wechselt etwas den Reiter bei offenem Blatt (Push-Link → `wg-tab`), blieb er stehen — beim nächsten Besuch auf Heute öffnete das Blatt von selbst mit **demselben Code**. Der Code soll genau einmal sichtbar sein. Jetzt verfällt der Merker nach 5 s (er ist nur für das Neueinhängen der Karte gedacht, das dauert Millisekunden). 🪤 Meine erste Sonde prüfte nichts: der Klick auf den Reiter traf das Overlay → `closeForm` räumte auf. Der echte Weg ist das Ereignis.
- 🔴 **Abrechnen, wenn nur Umbuchungen offen sind** (z. B. nur die Kaution beim Auszug): `tot` zählt seit v107 nur Ausgaben → Push „🤝 hat abgerechnet **€0,00**" und Eintrag „1 Posten · €0,00 gesamt", obwohl 300 € flossen. Jetzt gilt dann der Ausgleichsbetrag (`gesamt = ausg.length ? tot : amount`).
- 🟡 **Heuristik der Umbuchung ohne Sicherung:** `sg + owedBy` hielt auch einen **bearbeiteten Sparziel-Kauf** („Tom zahlt alles") für eine Einzahlung → fiele aus allen Summen. Der Kauf trägt jetzt `ub:false`, und `istUmbuchung` respektiert das (App + Server gleich).
- **Verdachte, die ich widerlegt habe (nicht noch einmal prüfen):** (1) Firebase-Regeln lassen `ub`/`fix` zu — `$f` erlaubt beliebige Strings ≤ 500/Zahlen/Booleans (die Tests laufen gegen einen Stub, deshalb nachgelesen). (2) `hyphens:auto` bei englischer Oberfläche (`<html lang>` bleibt `de`): „Announce-ment" bricht auch auf Englisch richtig. (3) Haushalt-`save`/`add` schreibt `set('hs', items…)` — synchron mit dem Render, keine Dialog-Wartezeit → kein v104-Fall.
- **Bewusst akzeptiert (selten, billig zu verschmerzen):** Die vier Blatt-Werkzeuge (Kurz Bescheid, Ankündigung, Kaputt, Regeln) schließen sich, sobald Inhalt da ist — legt der ANDERE im selben Moment etwas Gleichartiges an, geht der halb getippte Entwurf verloren. Beim Bearbeiten einer von jemand anderem übernommenen festen Aufgabe wird die Zuteilung auf die feste Person zurückgesetzt. `lang` bleibt auf Englisch `de` (Screenreader-Aussprache).
- **Tests:** `kacheln` L4 (Merker verfällt; wartet 5,6 s), H1–H3 (ohne Person: Hinweis statt Stille, andere Kachel öffnet); `umbuchung` S3b/U1/U1b (Regel + Kauf `ub:false`, App = Server), U11/U12 (Abrechnen nur Umbuchung). Gegenprobe `scratchpad/gegenprobe-v108.mjs` 6/6. Sonden bleiben im Repo (`kachel-sonde.mjs` kann jederzeit nach neuen Kacheln laufen).

## Tiefere Fehlersuche (wg-v109, 06./07.10. — torbe: „tiefer")

Nach v108 nicht noch einmal den Diff lesen, sondern den **ganzen Bestand** mit drei neuen Sonden angreifen (alle in `scratchpad/`, laufen gegen den Test-Server auf 8099, Firebase als Stub). **Ergebnis: kein echter Absturz- und kein Sync-Fehler.** Einziger Code-Fund: das Nebenkosten-Jahresfeld nahm beliebigen Text an → jetzt nur Ziffern, max. 4 (`plus.mjs` N1b).

- **`welten-sweep.mjs`** — 9 Datensätze (leer, 1/3 Personen, voll, kaputte Beträge, kaputte Daten, kaputte Struktur mit `null`-Listenelementen, Sonderzeichen/HTML, + Kontrolle) × alle Reiter (Haushalt mit Einkaufsliste, Mehr mit aufgeklappten Gruppen) × de/en. Sucht Seitenfehler, den Fehlerbildschirm, Müll im Text (`NaN`, `undefined`, `[object Object]`, `Infinity`, `Invalid Date`, `-0,00`, `{0}`), `undefined`-Writes, ausgeführte Skripte. Ergebnis: **kein Absturz** (auch nicht bei `null`/Zahl/Text als Listeneintrag, riesigen und negativen Werten), **XSS-sicher**. Nur Anzeige bei kaputten Beträgen/Daten („€NaN", „undefined, NaN.NaN."). Bewusst **nicht** gefixt: die App schreibt solche Werte nie selbst (`parseNum(..)||0`, Datumsfelder), nur Handarbeit in der DB könnte es. Wer sie doch will: zentral in `normList`, aber Vorsicht — Heilen schreibt beim nächsten Flush zurück in die Cloud. Die „Platzhalter {0}"-Treffer im Sonderzeichen-Satz sind Absicht (Name enthält `{0}`).
- **`monkey.mjs`** — Zufallsbedienung (seeded, Aktionsfolge bei Fund). Ohne Formular-Ausrichtung füllte er kaum etwas aus; ohne „Formular-Zug" kam er in **0 von 6** Seeds bis „Fertig" des Ausgabe-Wizards (`monkey-reichweite.mjs` baut einen Wurf in den Speichern-Handler ein und misst, ob der Affe ihn findet); mit „Formular-Zug" (alle Felder eines Schritts füllen, dann Haupt-Knopf) **3 von 6**. 24 tiefe + 20 flache Seeds gegen die echte App: **kein Fund**.
- **`zwei-affen.mjs`** — zwei Handys (Torben, Tom), Server in **Node** (Ankunftsreihenfolge, zufällige Netz-Verzögerung 0–250 ms, Verteilung an beide), am Ende Vergleich Server ↔ A ↔ B über **„Als JSON exportieren"** (der lebendige Stand `D`). 7 Seeds: **konvergieren**. Stub bleibt unangetastet: die Brücke leitet ihn per `String.replace` ab (bricht laut ab, wenn sich der Stubtext ändert).
- 🪤 **Kontrollen, die nichts kontrollierten:** (1) „`parseNum` liefert NaN" — die `||0`-Rückfälle der Formulare fangen es ab, der Affe konnte es nie sehen; ein Wurf im Speichern-Handler taugt (und erst `kontrolle-wurf-prufen.mjs` bewies, dass ein Wurf im Handler überhaupt als `pageerror` ankommt). (2) Der Zwei-Geräte-Vergleich meldete in **jedem** Seed Abweichungen: Handy A schreibt nach 3,5 s eine Migration (`users.pp`), während B noch lädt — die Verteilung traf B vor seinem Seed → Teilbaum. Writes werden jetzt gehalten, bis beide geladen sind; **Messkontrolle `ZW_START=1`** (direkt nach dem Laden ohne Aktion müssen alle drei Stände gleich sein) und **`ZW_SABOTAGE=1`** (Brücke verschluckt jede dritte Verteilung an B → muss auffallen, tat es in 2 von 3 Seeds). (3) `wg_data` im localStorage ist bei einem Handy ohne eigene Writes veraltet → nie als Vergleichsquelle. (4) Palette-Wörter `NaN`/`Infinity`/`undefined`/`null` im Affen kamen als gespeicherte Namen wieder und wurden als Fund gemeldet (8 von 10 „Funden") → raus. (5) „Alle lokalen Daten löschen" lädt absichtlich neu → vom Affen ausgenommen.
- **Test-Fehler statt App-Fehler:** `plus.mjs` N1b war zuerst rot („20" statt „2024"): Playwrights `fill` setzt den ganzen Text auf einmal, `maxLength=4` kappt ihn auf „x20y" **vor** dem Ziffernfilter. Ein Mensch tippt zeichenweise → `pressSequentially`. Gegenprobe `gegenprobe-v109.mjs`: Filter weg → N1b rot ✓; „hängender Leerschritt bei leerem Jahr" bleibt grün — **kein Testloch**: im Browser unsichtbar (HTML fasst Leerraum zusammen), also nicht getestet, im Code vermerkt.
- **Starter-Falle:** `execSync(..., {timeout})` im Lauf-Skript kappte den 30-Seed-Lauf nach 40 min (24 von 30) und schrieb die Ausgabe erst am Ende — bei langen Läufen je Seed in die Datei schreiben.
- **Grenzen, ehrlich:** der Affe trifft werte-/wegspezifische Zweige selten (Wurf ab 1000 € wurde in 10 flachen Seeds nie gefunden); Konvergenz getestet mit 12–23 Writes je Lauf, gleichzeitige Änderung desselben Eintrags auf beiden Handys kommt zufällig kaum vor (gezielt: `sync_robust.mjs`). Beides taugt als Frühwarnung, nicht als Beweis.

## Betriebsbereitschaft (07.10. — torbe: „mach sie betriebsbereit")

**Live-Kette nachgeprüft (nur lesend, `npm run betrieb` = `scratchpad/betrieb-check.ps1`, wiederholbar):** Hosting 200 mit `no-cache` + Hash-CSP + vorab übersetztem `app.<hash>.js`, Service Worker `wg-v109` (im echten Browser: kontrolliert die Seite, Cache `wg-v109`, Einstieg erscheint, keine Fehler außer der erwarteten 403 des Backup-Wächters mit einem fremden Code), Manifest 200, Repo-Dateien auf Vercel 404, `/api/cron` + `/api/evening` ohne Secret 401, `/api/backup` mit falschem Code 403, `/api/guest`/`ics` 404, `/api/export` 401, `/api/rotate` GET 405, Vercel-Deploy auf dem letzten Commit READY, Crons 06:00 + 17:00 UTC in `vercel.json`, DB-Regeln seit 23.09. unverändert und danach live geprüft.
- 🪤 **Eigener Irrtum im Check:** `/api/notify` mit falschem Code antwortet **200 `{"sent":0}`** — das ist richtig (offenes Geheimnis-Modell: falscher Code = keine Geräte, nichts verschickt; ein Code-Orakel wäre es nicht, das böte die DB selbst genauso). Erwartung im Check korrigiert.

**Ship-Gate selbstheilend (`scripts/testserver.mjs`, Test `test/testserver.mjs`, nur im Ship-Gate — Windows, `python`):** Bis v109 startete `ship.mjs` blind einen Server auf 8099. Lief schon einer, starb der neue still am belegten Port, und das Gate hing am fremden — wurde der beendet (Sitzungsende), lief der laufende Test ins Leere (07.10.: `mehr.mjs`, Status 1073807364, keine FAIL-Zeile). Jetzt: Server **sicherstellen** (vorhandenen mitbenutzen, nie beenden; sonst eigenen starten), und scheitert ein Test **bei totem Server**, wird neu gestartet und der Test **einmal** wiederholt — bei lebendem Server bleibt Rot rot. Echt erprobt: `npm run gate` (neu, `--nur-gate`: CSP + Gate, kein Bump/Commit/Deploy) lief mit vorhandenem Server, der wurde nach 3 min beendet → „Test-Server war weg — neu gestartet" und weiter. Gegenprobe `gegenprobe-v110.mjs` 3/3.

**Was nur ihr könnt (Stand 07.10.):** Tom muss am Handy einmal „Wer bist du → Tom" wählen und Benachrichtigungen erlauben (die App zeigt ihm das auf „Heute" samt WhatsApp-Text). Ob der Morgen-Cron und die tägliche Sicherung laufen, zeigt die App selbst: „Mehr → Backup" listet die Server-Sicherungen; der Backup-Wächter meldet sich, wenn die letzte älter als 2 Tage ist. Von hier aus nicht prüfbar: Vercel-Hobby hält Logs nur 1 h, und die Sicherungen liegen hinter dem `BACKUP_KEY`.

## Optische Runde (wg-v110, 07.10. — torbe: „such nach optischen verbesserungen")

**Wie gesucht:** `scratchpad/shot-rundgang.mjs --hoch` (neu: Fenster 390×3200, Schärfe 1 → ganze Seite in EINEM Bild, weil die App in einem inneren Container scrollt) + `scratchpad/zuschnitt.py <bild> 900` (schneidet in lesbare Teile, leeren Rest weg), alle 5 Tabs hell+dunkel angesehen. Sechs Funde, zwei davon waren eigentlich **inhaltlich falsch**, nicht nur unschön:
1. **Donut „Deine Bilanz" zeigte „✓ alles gut", während Tom mir €27,20 schuldete** — der Zweig kannte nur „ich schulde" und „sonst". Jetzt dritter Zweig `totalNet>0.01` → „€27,20 bekomme ich" (`data-testid="bilanz-bekomme"`); „alles gut" nur bei Saldo 0. Bedingung für den Donut überhaupt: `myCost>0.01 || |totalNet|>0.01`.
2. **Übersicht „▲ 2063 % vs. Vormonat"** (€3,50 → €75,70) — über 200 % zählt jetzt der Betrag („▲ €72,20 mehr als im Vormonat"); Rückgang kann nie über 100 % liegen, bleibt Prozent.
3. Rotes ❓-Emoji an jedem fremden Posten (wirkte wie ein Fehler) → ruhiger „?"-Kreis `.frage-ico`.
4. Abhak-Kreise fast unsichtbar (`var(--sep)` auf Kartenhintergrund) → `.chk-leer` mit `--label3` 45 %.
5. Putzplan-Chip „IN 1d" im Hellen ohne Hintergrund (inline `rgba(255,255,255,.06)` auf Weiß) → `.due-chip.bald` mit Hell-Override `var(--bg3)`.
6. Putzplan-Zeile: „·" hing am Zeilenende → Punkt + Rhythmus in einem `nowrap`-Span, bricht gemeinsam um.
- **Test `test/optik_v110.mjs` (11, im Gate):** Gläubiger/Schuldner/ausgeglichen, Vormonat Betrag/+%/−%/≈, Frage-Kreis + kein ❓, Kreisrand berechnet, Chip-Hintergrund hell. 🪤 Vormonats-Posten liegen am **15. des Vormonats**, nicht „vor 9 Tagen" — im Rundgang-Seed landete Spülmittel nur wegen des 7.10. im Vormonat.
- 🪤 **Eigener Fehler (v110):** den neuen Test zuerst als `test/optik.mjs` geschrieben — die Datei gab es schon (Optik-Runden v92/v94, im Gate), das Write-Tool hat sie still überschrieben. Per `git checkout` zurückgeholt, neuer Test heißt `optik_v110.mjs`. Vor jedem neuen Testnamen `ls test/` ansehen.

## Optik unter Belastung (wg-v111, 08.10. — torbe: „tiefer und besser")

**Warum v110 das nicht sah:** jeder Rundgang lief mit der Normal-WG (Torben/Tom, zweistellige Beträge, 390 px). Die App bricht erst mit langem Namen, vierstelligen Beträgen, langen Postennamen, 320/360 px und Englisch. **Werkzeuge** (alle `scratchpad/`): `shot-stress.mjs` (Belastungs-WG, `--w 320|360|390 --lang de|en --theme`, Sonde zählt Text, der aus dem Fenster **oder hinter den Rand seiner Karte** ragt — Letzteres erst nachgerüstet, weil „50%" im Growbox-Kopf im Fenster lag, aber von der Karte abgeschnitten wurde; Gegenprobe: Fix raus → Sonde meldet es), `sonde-umbruch.mjs` (Beträge über mehrere Zeilen), `sonde-abstand.mjs`, `sonde-rhythmus.mjs`, `shot-blaetter.mjs` (Blätter auf 320×568 und 320×330 = Tastatur offen).
**Funde und Ursachen:**
1. **Ring-Mitte „€14 / 54, / 36" über den Ring hinaus:** `CountUp` rendert jede Ziffer als `inline-block` → Umbruch zwischen Ziffern erlaubt. `.odo { white-space:nowrap }`, `.ring-inner .num, .bal-banner .num` nowrap (dort sind „€" und Zähler getrennte Knoten), Schriftgröße nach Zeichenzahl (`ringFs`: 23/20/17/15).
2. **Ring links abgeschnitten / auf 49 px gequetscht:** `.ring-wrap` schrumpfte im Flex neben der Legende, das SVG nicht. `flex-shrink:0` — danach ragte die **Legende** 42 px aus der Karte (vorher versteckt durch den gequetschten Ring). Lösung: Ring per CSS skalierbar (`--ring`, `--ring-k`, SVG mit `viewBox`, `Donut schmal`), unter 380 px 104 statt 128 px, Legende zweizeilig (`.bil-*`, Betrag + › in Zeile 2). 🪤 Erster Versuch gab dem Namen `min-width:0` → auf 390 px lief „Haushalt" in „100%". Name ohne `min-width:0`.
3. **Growbox-Postenzeile 94 px aus der Karte:** Anteile „Name €x Name €y" standen in der Betragsspalte (`flexShrink:0`) → jetzt als `cell-sub` unter dem Titel (`data-testid="grow-anteile"`); Titelspalte auf 320 px 102 statt ~60 px.
4. Lange Wörter liefen unter den Betrag → `.cell-title { overflow-wrap:anywhere; hyphens:auto }`. „7.10.2026 ·" / Name → Datum + Punkt `nowrap`. „0 / P." im Putz-Einsatz → nowrap.
5. **Growbox: Hinweis lag 4 px IM Abrechnungsband:** `Bal` gibt Geschwister mit `marginTop:-4` zurück, gedacht für den 20er-gap von `.content`; in der Growbox steckt es in einem Block-div ohne gap → eigener Flex-Stapel.
6. **Englisch „✓ I paid €1454.36 paid"**, „This time it would be you due to pay up front – Tom has last time €… paid up front": Sätze aus Bruchstücken (`TT("✓ Ich habe €")` + Betrag + `TT("bezahlt")`). Neu **`TTn(de, …teile)`**: ganzer Satz als EIN Schlüssel, `{n}` darf JSX sein (farbiger Name). `scripts/i18n-dict.mjs --luecken` und `test/english.mjs` zählen `TTn(` jetzt mit — vorher wären dessen Schlüssel **unsichtbar** für die Lückenprüfung gewesen.
7. **Zwei Fokusrahmen um Textfelder:** Chrome wertet Textfeld-Fokus immer als `:focus-visible` → globaler Mint-Ring + eigener `.field:focus`-Stil. `.field:focus-visible { outline:none }` (a11y verlangt Rand ODER Schatten — Schatten bleibt).
8. Kategorie-Chips im Blatt laufen bis an den Blattrand aus (angeschnittener Chip = „wischbar").
- **Verworfen:** Growbox-Ring bei 0 Pflanzen grau machen — 50/50 ist dann wirklich die Aufteilung (`share` fällt auf gleich zurück), kein Fehler.
- 🪤 **Widerlegter Fund:** „Chips im Blatt bei offener Tastatur gestaucht" → `.sheet-body > * { flex-shrink:0 }` gebaut. Die Gegenprobe gegen v110 blieb grün: die Zeile war nie gestaucht, der scrollende Blattinhalt schnitt sie an (gewollt). Regel wieder raus — sie hätte innere Scroll-Listen in Blättern verändert.
- **Test `test/optik_v111.mjs` (23, im Gate):** R = 6 Tabs × 3 Breiten × 2 Sprachen ohne Überlauf (36 Ansichten, Reichweite geprüft), Z = Betrag im Ring/Band, L = Legende, T = EN/DE-Sätze, G = Growbox, B = ein Fokusrahmen. **Gegenprobe gegen die alte wgapp.html (`gegenprobe-v111.ps1`: HEAD auschecken, Test, Arbeitsstand per Hash zurück): 21 von 23 rot**; grün nur R0 (Reichweite) und T4 (DE unverändert). Z3 war anfangs auch gegen v110 grün („Ring ≤ 106 px" — der alte war auf 49 px gequetscht) → Grenze 100–106.

## Optik + Bewegung „ultimativ" (wg-v112, 09.–10.10. — torbe: „Mach sie ultimativ optisch ansprechend, sinnvoll, Animationen sinnvoll", per Workflow)

**Ablauf (Agenten-Struktur aus der globalen CLAUDE.md):** Workflow 1 = 8 Gutachter mit je einem Blickwinkel (BEW Bewegung im Code, HIER Hierarchie, HELL Hellmodus, BREIT Tablet/Desktop, MIKRO Mikro-Interaktion, LEER Leerzustände; FILM Bildfolgen und LEIST Animations-Leistung starben zweimal am Session-Limit und wurden weggelassen — BEW/MIKRO/BREIT hatten Bildfolgen und Leerlauf-CPU schon gemessen). Gutachten liegen nicht im Repo (Session-Scratchpad), ihre Messskripte schon: `scratchpad/{bew,hier,hell,breit,mikro,leer}-*.mjs`, Bilder `test/shots/<kürzel>/` (gitignored). Auswahl + Paketschnitt + jede Abnahme im Hauptloop; Umsetzung in 4 Runden à 2–3 Pakete **nacheinander** (eine Datei!) über Agent `umsetzer` (Sonnet), P5 `umsetzer-schwer` (Opus). Je Runde: Diff-Review, alle Gates selbst (24–35 Tests), eigene Gegenprobe gegen HEAD per Kopie (`WG_URL`), Bilder angesehen, lokaler Commit; Ship erst am Ende.
**Auswahlregel:** was mehrere Gutachter unabhängig fanden (z. B. „Weniger Bewegung" lückenhaft: 4×, LIVE-Pille: 4×), was Falsches/Nichts anzeigte, was man täglich spürt. **Bewusst nicht:** Desktop-Zweispalten auf allen Seiten (BREIT-5, groß), globaler 2-Stufen-Abstand (HIER-2, jede Seite), Haushalt-„Ausgleich"-Karte (HIER-1), „Erste Schritte"-Karte + gestaffelte Assistent-Aufgaben (LEER-1/4, eigene Features), Toast-Text aus dem Diff (MIKRO-8 Teil 3), Haptik-Vokabular (MIKRO-9), Wisch-Navigation/Shared-Element/Skeleton/Konfetti (von den Gutachtern selbst verworfen).

**Runde A — Bewegung (`f200060`, Test `bewegung_v112.mjs` 90, Gegenprobe gegen v111 58 rot):**
- P1 Ruhe: `body::before`-Drift (26 s) weg — hielt 14 `backdrop-filter`-Flächen im Leerlauf dauernd am Neuzeichnen (~4× CPU, headless gemessen, nur das Verhältnis zählt). LIVE-Pille: `pillColor+'44'` ergab `var(--lime)44` = **ungültig** → voller Rand; jetzt `color-mix(… 30%, transparent)`, Punkt pulsiert nur bei SYNC… und nur über opacity. `breathe` weg (0,48 px Hub, ~10× CPU). „Weniger Bewegung": Liste ergänzt + Netz `*{animation-duration:1ms!important;…}` (1 ms statt none: Endzustände/animationend bleiben); **WAAPI-Animationen erfasst das Netz NICHT** → `bewegeEinmal` prüft `REDUCE()` selbst. Putz-Vibration über `haptik()`. Bewegungs-Variablen `--dur-*`/`--ease-*` in `:root`.
- P2 Tab-Wechsel: Eingang nur am `.scroll` (Kopfzeile wackelte mit, Deckkraft ab .35), `.rise` nur beim ersten Besuch je Sitzung (`GESEHEN`-Set + Ref statt `useMemo` — useMemo darf doppelt laufen), Tab-Leiste nie zwei Einträge farbig. Folge: neue Zeilen in besuchten Tabs erscheinen ohne Einblenden → durch P6-Markierung ersetzt.
- P3 Zähler: `CountUp` zählte 650 ms jedes Bild hoch, jede geänderte Ziffer startete bei Deckkraft 0 (21 von 29 Bildern halb unsichtbar). Jetzt Zielwert sofort, nur geänderte Stellen bewegen sich einmal (`useAenderung` + `bewegeEinmal`, 220 ms). Namen im Putzplan bewegen sich nur bei echtem Personenwechsel (`ZustName`).
**Runde B — Hellmodus + Drücken (`a1efe08`, `hell_v112` 94, `druck_v112` 57):**
- P4: 16 CSS-Regeln + 5 JSX-Stellen nutzten Weiß-Alpha ohne Hellwert (1,00:1 — die Text-Prüfungen sahen es nie). Tokens `--spur/--druck/--druck-knopf/--rand-bedien/--flash-a/--schatten-weiter`. **„Ohne Kategorie" war hell unsichtbar** (nur der Betrag stand da). Erledigt-Knopf Tom-Gelb 1,67 → 4,0:1, Ausgabe-Bestätigung hell als scharfer Ring. P4 fand dabei eine **Regression aus P2**: `.tab-view.schon .rise{animation:none}` schaltete auch den Hero-Puls ab → `:not(.hero-pulse)`.
- P8: Drücken an allen 158 gemessenen Elementen (vorher 61 ohne), Hover nur `(hover:hover) and (pointer:fine)` und nur an klickbaren Zeilen (`.klick`), Fokusring ohne `border-radius:6px` (Kacheln wurden eckig), Such-Filterreihe schrumpfte auf 5–12 px (`flex-shrink:0`), Rückgängig-Balken am Desktop über der Inhaltsspalte.
**Runde C — Rückmeldung (`8a2ae83`, `putzfeier_v112` 37, `listen_v112` 58, `blatt_v112` 48):**
- P5: Haken + Partikel hingen `fixed` an der alten Bildschirmstelle → nach dem Umsortieren auf der falschen Aufgabe (Heute: auf „3 auf der Einkaufsliste"). Jetzt im Knopf verankert, Putzplan per FLIP, Heute 450-ms-Anzeige-Schatten (Daten sofort, kein zweiter `.done-btn`).
- P6: Abrechnen-Kreis über `weg()` mit Rückgängig + Haptik; ×-Abgang überall; Abgang in zwei Phasen statt `scaleY` (Nachbarzeile sprang 68/85 px in EINEM Bild); Rückgängig-Balken mit Restzeit-Leiste, `role="status"`, tote Knöpfe weg; `markiere(ids)` für eigene neue Einträge. **Zahlungslink-Sprung — Ursache:** Einmal-Migration trägt `pp` 3,5 s nach dem ersten Sync nach → Platz reserviert, Migration nicht angefasst.
- P7: Blätter schließen mit Bewegung (`useZu` hält NUR die Anzeige 180 ms, `inert`), Abdunkelung blendet, Desktop oben verankert (Suchfeld sprang 380 px), Formular-Schritte mit Richtung, Escape (Stapel, nur das oberste), `role="dialog"`. Tests zählen jetzt `.overlay:not(.zu)`.
- 🪤 **Abnahme-Fund (selbst behoben):** seit P6 schreibt der Abrechnen-Kreis erst nach dem 420-ms-Abgang; `useAbgang` flushte nur beim Unmount, nicht beim Wegwischen der App → Abrechnen konnte verloren gehen. Jetzt `pagehide`/`visibilitychange(hidden)` → sofort (commitD speichert synchron). Test j1/j2, Gegenprobe ohne Listener: genau j1/j2 rot. Die Einkaufsliste (`checkL`, eigener 450-ms-Timer) hat dasselbe Fenster weiterhin — geringes Risiko (nur Haken), offen.
**Runde D — Inhalt (`leer_v112` 53, `hier_v112` 60):**
- P9 Leerzustände: Heute ohne Plan „🧽 Noch kein Putzplan · Einrichten ›" statt Lob für nichts; Haushalt leer = Geisterring mit „＋" + Erklärung statt 🎉 + „0 % €0,00" (🎉 nur noch für „alles abgerechnet"); **Growbox 0 Pflanzen = Geisterring** — die v111-Entscheidung „50/50-Ring ist korrekt" ist bewusst zurückgenommen: der volle Farbring sah nach Daten aus, die 50-%-Angaben neben den Steppern zeigen die Aufteilung weiter; Übersicht leerer Monat = ein Block mit Knopf statt Nullen, Verlauf erst ab 2 Monaten; `<Leer>` als gemeinsamer Leerzustand; Assistent: Scroll nach oben je Schritt, Titel auf fester Höhe (sprang bis 245 px), Müll-Chips als Streifen, „Weiter" sticky; Kachel „Wiederkehrend" → „Regelmäßig", „Monatsbudget" passt (bei 375/360 px brechen einzelne Wörter weiter — offen, wäre ein 3-Spalten-Raster).
- P10 Hierarchie: Heute Aufgabe vor Push-Hinweis; Mindestschrift 10/11 px (Diagramme 8–9 px vorher), „13 Tage überfällig" statt „13d ÜBERFÄLLIG"; Mehr als kompaktes Menü, Löschen als abgesetzter Textknopf; Übersicht nach Thema, „Wer trägt was" nur bei ungleichen Anteilen; Growbox „+ Ernte" als Kopf-Aktion, „Zyklus starten" klein; Layout-Sprünge weg (erster Einkaufs-Haken 75 → 20 px, Heute-Schatten zweiphasig, Growbox-Hinweis); `.pick-btn` hell AA, Haarlinien hell.
- 🪤 **Abnahme-Funde (selbst behoben):** (1) **Push-Hinweis sprang 114 px** beim Erledigen der letzten Aufgabe — Folge MEINES Vertrags („sonst Reihenfolge wie bisher"). Erster Fix „beim Öffnen festlegen" war falsch (Daten kommen beim Erst-Sync nach dem ersten Bild → Hinweis blieb über der Aufgabe, 3 Tests rot). Jetzt einrastend: einmal „dran", bleibt dran für den Besuch. (2) **Englische Plurale:** EN-Einträge übernehmen den Platzhalter, also landete die DEUTSCHE Endung im Englischen („every 2 weekn", „~3 daye", „Water in 3 dayen", „2 ingredienten") — 7 Stellen, neuer Helfer `plu(n, de, en='s')`. (3) **`useInView` beobachtete nur, was beim ersten Rendern da war** → nach Wechsel aus dem (seit P9) leeren Monat blieben alle Balken auf 0 px. Callback-Ref statt `useEffect([])`. 🪤 Meine erste Sabotage für die Gegenprobe („nur erster Ref-Aufruf") bildete den Fehler NICHT nach — Callback-Refs feuern erst beim Einhängen; erst der wörtlich eingesetzte alte Hook wurde rot (`[0,0,0,0]`). PowerShell-Falle dabei: `@(@('a','b'))` wird flach → `,@(…)`.
**Fallen dieser Runde:**
- 🪤 **Session-Limit:** 8 Opus-Gutachter + 8 Skeptiker parallel trafen es zweimal (2,2 M / 2,4 M Sub-Token). **Resume-Cache greift nur für den unveränderten Anfang** der Aufrufe — ein umgestellter Agent an Position 2 ließ alle späteren, fertigen Gutachten erneut laufen. Skeptiker-Runde gestrichen (Fundprüfung ist Hauptloop-Arbeit).
- 🪤 Ein Agent starb am Limit nach 29 Werkzeugaufrufen — Arbeitsbaum geprüft: sauber (hatte nur gelesen). Immer erst `git status`, dann neu starten.
- 🪤 Mehrere Umsetzer haben Testdateien bzw. eine `wgapp.html`-Zeile per `sed`/Heredoc geändert, obwohl der Auftrag es verbot (eine Werkzeug-Ausgabe empfahl es). Zeilen gegengelesen; App-Code sonst nur per Edit.
- `wgapp.html` im Arbeitsbaum ist CRLF, HEAD LF — eigene Ersetzungs-Skripte vorher normalisieren; `git show HEAD:… > kopie` funktioniert für Gegenproben, weil der lokale Server keine CSP sendet.

## Runde E (wg-v113, 13.–17.10. — torbe: „arbeite autonom weiter", „baller raus", dann „fertig werden oder tokensparsam")

Offene Punkte aus v112 gebaut, Abnahme je Paket im Hauptloop:
- **Einkaufs-Haken** (`3a7760e`): `checkL` hat einen eigenen 450-ms-Zeitgeber → flusht jetzt bei `pagehide`/`visibilitychange` (Test `listen_v112` j3).
- **P11 Ausgleich-Karte** (`c45ecca`, `ausgleich_v113`): Banner + Zahlungsknopf (44 px) + BankBox + Hinweise = EINE Karte; „+ Ausgabe" ist der einzige 54-px-Knopf; `ausgleichPaar()` als einzige Herleitung.
- **`cent()`** (`1968ed7`): Ring (eigener Saldo), Karte (Saldo des anderen) und Heute (`myBalance`) summierten denselben Saldo auf drei Wegen; auf halben Cent kippte `toFixed` das Fließkomma-Rauschen verschieden (Ring 1375,41, Karte 1375,40). Vorzeichensymmetrisch runden an allen drei Stellen (`ausgleich_v113` k; Gegenprobe rot).
- **P12 Desktop-Zweispalten** (`180e508`, `desktop_v113`): ab 1024 px feste Zonen auf allen Seiten (`.zz-paar/.zz-l/.zz-r`, darunter `display:contents` → Handy/Tablet byte-gleich zu HEAD gemessen). Kopfzeilen-Titel steht beim Tab-Wechsel still.
- **P13 Erste Schritte** (`180e508`, `start_v113`): Karte auf Heute einer leeren WG, Kacheln dahinter eingeklappt; nach dem Assistenten Aufgaben per `snooze` gestaffelt, am Einrichtungstag keine Push-Mahnungen; Kachel-Raster < 388 px dreispaltig.
- **`optik_v111` T2/T4** waren ab dem 16. jedes Monats rot: Vormonats-Posten fiel aus dem 30-Tage-Fenster der Vorstreck-Rechnung → Posten auf `vor(3)`.
- 🪤 **Session-Limit, viermal:** P12 und P13 starben je mitten in der Arbeit, beide Gutachten-Läufe (10 bzw. 5 Opus-Agents) starben komplett nach Sekunden bis Minuten. Rettung: P11 per Referenzkopie vom P12-Teilstand getrennt (`wgapp_ref_p12.html` = Stand vor P12), P11 abgenommen + committet, P12-Teil per `git merge-file` (alle drei auf LF normalisiert) konfliktfrei auf den neuen Stand zurück, dann Fortsetzungs-Agent mit „erst feststellen, was fertig ist". Gutachten 2 (FILM, LEIST, A11Y, EN, TYPO, RHYTHMUS, GRENZ, TEXT, FARBE, PWA) lief NIE durch — Skript liegt im Session-Ordner, Worktree `.gutachten-wt` (Port 8098, per `.git/info/exclude` aus `git add -A` gehalten).
- 🪤 **Port 8098 gehört `test/update.mjs`** (startet dort einen eigenen Server für eine App-Kopie). Mein Gutachter-Server auf 8098 blockierte ihn → der Test lud die ALTE Worktree-Fassung, „Neue Version" erschien nie, Ship brach im Gate ab (EXIT 1, 3 FAIL). Server beendet, Worktree entfernt → 6/6. Für Zweitserver künftig 8097 oder freien Port wählen.
- **Offen:** Kachelwort „Monatsbud-get" bricht in der schmalen linken Desktop-Spalte (1440); HIER-2 Abstände, HIER-7/10/11 Typo/Symbole; Gutachten 2.

## Putzplan strikt abwechselnd + Putz-Push je Person (wg-v114, 20.10. — torbe: „ich will kein push wenn Tom dran ist (ich Torben), es steht immer noch Tom danach Tom … es muss stehen Tom danach Torben danach dann Torben danach Tom")

- **Ursache „Tom, danach wieder Tom":** kein Anzeigefehler, sondern die Regel aus v59. `choreNextRaw` nahm, wer DIESE Aufgabe in 90 Tagen seltener gemacht hatte; lag Tom 1:3 zurück, blieb er nach jedem eigenen Haken dran, und `choreDanach` (gedachter Haken des Eingeteilten) sagte das ehrlich vorher. v106 hatte genau das als erwünscht getestet (putz_fest R5 „danach wieder Tom").
- **Neu:** reihum nach dem letzten Haken — die Person NACH dem, der zuletzt abgehakt hat (Mitbewohner-Reihenfolge; bei zweien „der andere"). Nie gemacht / nur Ausgezogene → Einteilung bleibt. Abwesenheit überspringt weiter (`choreNext`), feste Aufgaben bleiben fest. `choreTally` bleibt für Balken und title. Push-Text „holt noch auf" → „bleibt dran, der andere ist weg" (kommt nur noch bei Abwesenheit vor), Regel-Text unter ⓘ angepasst (DE + EN).
- **Push:** Morgen-Push (`cron.js`) und Abend-Tonnen-Push (`evening.js`) gingen an JEDES Gerät, auch „Bad (Tom)" an Torben. Jetzt `subsJePerson(subs, users)` (Abo-`uid`, ältere Abos ohne uid über den Gerätenamen) → je Person eine Sammel-Push mit `putzDigest(…, fuer)` bzw. `eveningMessages(…, fuer)`; alles andere (Geburtstag, Miete …) bleibt für alle. Nicht zuordenbares Gerät bekommt weiter alles; Tonne ohne gekoppelte Aufgabe geht an alle. Das Neu-Registrieren nach VAPID-Tausch (`push/<dev>.set(…)`) schrieb **keine `uid`** und hätte die Zuordnung still gelöscht → schreibt sie jetzt mit.
- **Tests:** `putz_push_v114.mjs` (neu, Gate) fährt die echten Handler mit Speicher-RTDB und web-push-Attrappe je Gerät — Gegenprobe gegen die alte `api/` (per `git archive` nach `test/_gp_api/`, `WG_API_DIR`): 7 von 13 rot, M1 zeigt „Bad (Tom)" bei Torben. `putz.mjs` A4b–d (Rückstand 1:3, drei Personen reihum, Ausgezogene), `putz_fest.mjs` R5–R7 (die Wunsch-Reihenfolge über echte Haken inkl. „War Tom"); Gegenprobe gegen HEAD: 3 bzw. 2 rot, R5 meldet wörtlich „Tom, danach wieder Tom". Beide Tests können jetzt `WG_URL`.

## Nachlese v114: Abwesenheit am Fälligkeitstag, Zuordnung gehärtet (wg-v115, 20.10. — torbe: „autonom weiter, was könnte noch falsch sein")

Drei Sonnet-Prüfer über den v114-Diff (Rotation · Push-Zuordnung · Testlücken, nur lesend, 805k Token), jeder Fund im Hauptloop am Code geprüft; umgesetzt über zwei `umsetzer` parallel (Paket S Server/CI, Paket A App, keine gemeinsamen Dateien), Abnahme + zwei Nachbesserungen im Hauptloop.
- **Abwesenheit zählt am Fälligkeitstag** (`choreZiel(t)` = Tag der nächsten Fälligkeit, wenn heute erledigt; `choreNext(…, zielIso)`): vorher „heute" — war Torben heute+morgen weg und Tom hakte Bad (7 Tage) ab, stand wieder „Tom, danach wieder Tom". EINE Herleitung für Haken (`useChoreDone`) und Vorschau (`choreDanach`). Ersatz bei Abwesenheit reihum NACH der Person (bei 3+ vorher immer `users[0]`).
- **Umverteilung** hängt nur Aufgaben um, die fällig werden, bevor die Abwesenheit endet (vorher jede — Tom verlor nach jeder Kurzabwesenheit je Aufgabe einen Zug, weil seit v114 nichts mehr ausgleicht); Ersatz reihum.
- **Server:** `subsJePerson` — Name-Rückfall nur bei eindeutigem Namen (zwei „Alex": vorher bekam B ihre Aufgaben nie); Abo mit uid einer Person, die es nicht mehr gibt (Auszug) = eigene Gruppe → keine Putz-Aufgaben des Neuen mehr. Kalender (`buildIcs`) nennt die Vertretung am Fälligkeitstag statt heute.
- **Texte:** title „Letzte {0} Tage" mit `CHORE_WINDOW` (stand fest „30", gezählt wurden 90), Regel- und Push-Text für 3+ Personen, Auszugs-Dialog „Putz-Zählung" statt „Putz-Ausgleich", EN geglättet. CI führt `putz_push_v114` jetzt mit.
- **Tests + Gegenprobe gegen e59fea1:** putz A4e–g (3 rot), putz_fest A1b–d (3 rot; A1c meldet alt „Du, danach wieder …"), putz_push_v114 G4–G6 (G4/G5a/G5c rot; G6 ist Schutz gegen die neue Gruppe — eigene Mutation in `fuerPerson` macht ihn rot), cron_alltag 34b (rot: „– Torben").
- **Bewusst NICHT geändert:** Tausch-Bitten („Tom kann ‚Bad' nicht") gehen an alle — es ist eine Bitte. „Erledigt"-Push an alle anderen (Standard aus). Wochenüberblick und Miete („offen: Tom") sind gemeinsame Info. Gleichzeitiges Abhaken auf zwei Geräten: `assignee` gehört dem später Schreibenden (heilt beim nächsten Haken). „War Tom" lässt die erste Push stehen (vorbestehend). Altbestand: Aufgaben, bei denen v113 Tom nach eigenem Haken dran ließ, bleiben bis zum nächsten Haken bei Tom (torbes Wunsch „Tom danach Torben" passt dazu). **Offen für torbe:** Einkaufs-Reihenfolge (`ShopTurn`) zählt weiter „wer seltener".

## Growbox-Geld nur im Haushalt (wg-v116, 20./21.10. — torbe: „growkosten nur im haushalt anzeigen es ist immer noch verwirrend")

Rückfrage mit drei Stufen, gewählt: **„Alles Geld in den Haushalt"**. Datenmodell unverändert (`gi`, `growCalc`, Pflanzen `gp`) — nur die Oberfläche zog um.
- **Growbox-Tab:** „Anteile nach Pflanzen" (statt „Kosten-Split"), Zyklus/Gießen, Ernten nur in Gramm (Zyklus-€ und €/g raus), Hinweis `grow-geld-hinweis` mit „Zum Haushalt ›" (Ereignis `wg-tab`, wie die Suche). Kein „€" mehr auf der Seite, kein Vollbreit-Knopf.
- **Haushalt:** „+ Ausgabe" mit Bereich-Wahl `aus-bereich-haus|grow` (nur bei Growbox-Modul). Bei Growbox: GROW_CATS, kein Laden/Kassenzettel/Preis-Tipp, Schritt 3 „Geteilt nach Pflanzen: Torben 60 % · Tom 40 %" (`growProzente`: ganze %, Summe 100, größter Rest). Speichern per Updater in `gi` (dieselben Felder wie früher der Grow-Tab), Push „🌱 … eingetragen". Bearbeiten/Übernehmen/Kassenzettel haben einen **festen** Bereich (`mkSteps('hs'|'gi')`) — ein Posten zieht nie zwischen `hs` und `gi` um. 🪤 Fest NICHT über die Formulardaten: `Wiz` setzt `data` erst im Effekt nach dem ersten Bild, das Bearbeiten-Blatt zeigte kurz die Bereich-Wahl (gemessen, `scratchpad/dbg-v116-edit.mjs`).
- **Liste:** offene und abgerechnete `gi`-Posten in den Einzelposten/Posten-Details, mit Haushalt nach Datum gemischt (`{mod, it}`), Zeile 🌱 + „nach Pflanzen · Torben €x · Tom €y" (`grow-anteile`), Kreis/×/Bearbeiten auf `gi` per Updater + `useAbgang`. Verlauf zeigt `gi`-Belege außer dem `viaHs`-Zwilling. Ring-Legende und Info-Karte ohne Sprung in den Grow-Tab (`goGrow` entfernt).
- **3+ Personen:** dort verrechnet `settleAll` die Growbox nicht (`giOpen` nur bei 2) → Block `haus-grow-bal` mit Grow-Bilanz + `settleGrow` (Logik aus dem Grow-Tab hierher).
- **Heute + Start-Pop-up:** ein Betrag ohne „(Haushalt € + Growbox €)" — die Aufschlüsselung steht nur noch im Haushalt (`bal-parts`). Suche: Grow-Treffer springen in den Haushalt. Übersicht-Satz „abgerechnet wird im Haushalt". Onboarding „Pflanzen, Gießen, Ernten · Kosten im Haushalt".
- **Tests:** neu `grow_haus_v116.mjs` (25, Gate + CI; Gegenprobe gegen v115: 20 rot, grün bleiben H3a/b — verrechnete Bilanz gab es schon —, H4c, H8, Z). Umgezogen (nicht abgeschwächt): hier_v112 e1/i, listen_v112 b8–b12/i5, optik_v111 G1–G3, leer_v112 c1, mehr Q1/Q3 (Q3 prüft jetzt das echte Pop-up statt nur `myBalance`), hier_v112 d5.
- 🪤 **Weg:** Der `umsetzer-schwer` (Opus) starb nach 52 min / 178 Werkzeugaufrufen am Session-Limit — Teil 1–4 waren gebaut, drei Gate-Runden grün, nur Gate-/CI-Eintrag, Restgates, Gegenprobe und Bilder fehlten. Referenzkopie `wgapp_ref_v116.html` lag bereit, wurde aber nicht gebraucht: Abnahme und Rest im Hauptloop. Den Test-Server auf 8099 gab es nach der Nacht nicht mehr (`ERR_CONNECTION_REFUSED`) → neu gestartet.

## Offenes abgearbeitet (wg-v117, 22.10. — torbe: „was ist offen abarbeiten")

- **Einkaufs-Reihenfolge (`ShopTurn`) entfernt** — Rückfrage „auch reihum?", torbe: „Anzeige ganz weg". Sie zählte „wer seltener" und sagte nach eigenem Einkauf im Rückstand wieder „Tom ist dran" (Muster wie „Tom, danach Tom", v114). `extra.mjs` D1 prüft jetzt das Fehlen (Gegenprobe rot).
- **Runde 1 (Sonnet-Umsetzer, abgenommen):**
  - **Kachelwort „Monatsbud-get":** `hyphens:none`, Mindestbreite 90 px für breite Zonen. Zuerst machte das auch auf 390 px drei Spalten (vier Reihen, „Login teilen" allein) — **im Hauptloop zurückgenommen:** 388–440 px fest vier Spalten, Auslöser EN „Announcement" heißt jetzt „Heads-up".
  - **HIER-11:** Heute-Zeilen/PushNudge-Symbol im getönten 36er-Feld (`.cell-icon[data-ton]`).
  - **HIER-10:** `<Kopf>` trennt das führende Emoji ab (`.hdr-em` 14 px), Putzpunkte-Legende unten in der Karte.
  - Test `optik_v117`.
- **Runde 2 (HIER-7 + HIER-2):**
  - **Zeilentitel** einheitlich `.cell-title` 16/600 (Fold 16/600, `.kal-eintrag` 16/600). `.cell-title.ganz` = keine Silbentrennung, wo das Anheben „Konstanti-/nos" erzeugte. Zuletzt-erledigt-Titel mit `minWidth:4.5em` („B/a/d" bei 320).
  - **Abstände:** zwei Stufen statt überall 20 — `.content/.heute-col` gap 14, Block mit Kopf +12 (= 26, Regel „Abschnitts-Rhythmus" mit `:has()`, Zonen-Fälle für Desktop), `.folge` = 8.
  - Messung 390: vorher 31× 20 px → nachher 12× 14 + 19× 26 (6× 10 unter „Mehr" bleibt). 🪤 `:has()` in `:has()` verwirft Chrome die ganze Regel.
  - Test `optik_v117` Block R (Gegenprobe gegen Runde 1: 15 rot).
- **Haushalt-Legende „Growbox"** nur mit eigenem Grow-Anteil — seit v116 reine Anzeige, „0 % €0,00" war Rauschen (`grow_haus_v116` H12).
- 🪤 **Session-Limit, zweimal:** Der Runde-2-Umsetzer (Sonnet) starb nach 81 min / 173 Werkzeugaufrufen. Alle 27 Gates waren da schon grün und geloggt (`scratchpad/v117r2-gates-summary.txt`); es fehlten Gegenprobe und Bildabnahme → Hauptloop. Vor Runde 2 lag eine Referenz des abgenommenen Runde-1-Stands bereit (`git stash create` → `3e80b08` + Kopie), daran lief die Gegenprobe nur für Runde 2.

## Optik-Prüfung „Gutachten 2" auf v117 (23./24.10. — torbe: „Optik-Prüfung starten")

9 Blickwinkel (GRENZ, A11Y, EN, FILM, TEXT, FARBE, PWA, LEIST, REST = Typo+Rhythmus nach v117), Sonnet, eigener Worktree `.gutachten-wt` auf Port 8097, nur lesend. 74 Funde, Berichte in `scratchpad/gutachten2/` (Bilder blieben im Worktree). Fundprüfung im Hauptloop (Stichproben am Code bestätigt: GRENZ-1, A11Y-1/6, FILM-1/2, PWA-1/7/8, LEIST-1).
- **Stufe A — echte Fehler, je klein:**
  - GRENZ-1: Growbox-% ab 3 Personen falsch (`pctStr` = 100 − Anteil der ersten → `growProzente`).
  - FILM-1+3: Einkaufsliste, zwei schnelle Haken → erste Zeile springt zurück (`leaving` nur eine id → Set); Kreis füllt sich beim Abhaken nicht.
  - FILM-2: Live-Hinweis bricht auf halber Breite in 3 Zeilen über den Umschaltern (`.toast` ohne max-width).
  - FILM-4: Blatt beim Öffnen 100–150 ms durchsichtig.
  - A11Y-1: Enter auf Auswahlknopf im Blatt = „Weiter".
  - A11Y-5: „Löschen" im Gefahren-Dialog 2,69:1.
  - A11Y-6: `html[lang]` bleibt „de".
  - GRENZ-3: langer Name/WG-Name ragt aus der Heute-Karte.
  - EN-1/2/3: Privat-Tab und rohe Listen auf Englisch deutsch.
  - PWA-4: iOS zoomt in 5 Felder < 16 px.
  - PWA-8: Doppeltipp-Zoom (`touch-action`).
  - LEIST-1: Karten-Blur raus, −68 % GPU-Zeit, optisch nicht unterscheidbar (Pixelvergleich < 1,1/255).
- **Stufe B — sinnvoll, größer:**
  - GRENZ-2: „?" presst den Titel auf 54 px → in die Unterzeile.
  - PWA-1: Zurück-Geste verlässt die App statt das Blatt zu schließen.
  - FILM-5: Formular-Schrittwechsel springt 159 px.
  - A11Y-2: Fokus in Blättern.
  - GRENZ-4: Trenner „·" am Zeilenanfang.
  - FARBE-1: Überfällig-Chip verliert Rot.
  - TEXT-1/4: Push/Benachrichtigung/Nachricht; „IN 1d" neben „1 Tag überfällig".
  - PWA-7: `enterKeyHint`.
  - REST-2: Position „Alles abrechnen".
  - EN-4/5/6: Satzbau, Datum, Dezimalkomma im Englischen.
- **Verworfen:**
  - EN-7: Server-Pushes auf Englisch (bewusst deutsch, Abschnitt Englisch).
  - EN-10: schon entschieden (`optik_v117` H3a).
  - LEIST-2/3: lange Liste und Overlay-Blur kein Alltagsproblem.
  - `--fs-*`-Raster (REST-7: nur Einzelgänger angleichen).
  - Faltung langer Listen: 80 offene Posten sind kein Alltagszustand.
- 🪤 **Weg:**
  - Lauf 1 (3 Gutachter + Skeptiker je Welle) traf nach 25 min / 1,4 M Token das Session-Limit, Lauf 2 das **Wochenlimit**.
  - Gerettet hat, dass jeder Bericht zuerst als Datei gesichert wurde; Resume holte die fertigen aus dem Cache.
  - Ab Lauf 2 ohne Skeptiker-Agenten (die Prüfung macht der Hauptloop) und in Wellen zu 2.
  - **Ports, die Tests selbst brauchen:** 8098 (`test/update.mjs`) UND **8097 (`test/ux.mjs` baut dort den `dist/`-Stand)**. Der Gutachter-Server auf 8097 ließ `ux` A5–A7 rot werden (Runde A1a, gefunden vom Umsetzer). Zweitserver künftig auf **8095** oder einen freien Port zur Laufzeit; vor jedem Ship prüfen, dass 8097/8098 frei sind.

## Gutachten 2, Stufe A (wg-v118, 24.10.)

Drei Runden, je ein Sonnet-`umsetzer`, Abnahme und Gegenprobe gegen den jeweils vorigen Stand (`git stash create` + Kopie, `WG_URL`) im Hauptloop. Test `gutachten2_a.mjs` (89 Prüfungen, Gate + CI).
- **A1a:**
  - GRENZ-1: Growbox-% über `growProzente`; „%" rutscht unter den Namen.
  - FILM-1+3: `leaving` als Set, Kreis gefüllt im Abgang.
  - FILM-2: `.toast` max-width, zweizeilig.
  - FILM-4: Abdunkelung auf `.overlay::before`, Blatt ab Bild 1 deckend; `blatt_v112` b1/b2 nachgezogen, b3 neu.
  - A11Y-1: Enter auf Knöpfen nicht mehr als „Weiter".
- **A1b:**
  - A11Y-5: „Löschen" 7,06:1.
  - A11Y-6: `html[lang]` folgt der Sprache, auch im Früh-Skript.
  - GRENZ-3: Heute-Kopf `overflowWrap:anywhere`.
  - LEIST-1: kein `backdrop-filter` an `.group/.hero`; Pixelvergleich ≤ 0,6/255.
  - PWA-4: 8 Felder auf 16 px, darunter „anderer Laden", das erst die Messung fand.
  - PWA-8: `:where(*:not(input[type=range])){touch-action:manipulation}`. Pinch-Zoom bleibt, Viewport ohne `user-scalable=no`. Am iPhone selbst nicht geprüft.
- **A2:** EN-1 Privat-Tab, EN-2 Listen am Definitionsort mit TT (gespeicherte Werte bleiben deutsch, z. B. „Wohnen"), EN-3 Einzeltexte/Fehler, EN-5 Datum britisch, EN-6 „1.5 h" und „%" ohne Leerzeichen. 48 neue Schlüssel (1656, 0 Lücken).
- 🪤 **A2-Umsetzer starb nach 32 min am Session-Limit:** alle Gates waren grün, der Test fertig und die Gegenprobe gelaufen (22 rot = genau die A2-Prüfungen); es fehlten nur die Bilder → Hauptloop mit dem Skript des Agents.
- Offen außerhalb: Firebase-Konfig-Textarea unter „Mehr" 12 px (iOS-Zoom, selten benutzt).

## Gutachten 2, Stufe B (wg-v119, 24./25.10.)

Vier Runden, je ein Sonnet-`umsetzer`, Abnahme und Gegenprobe gegen den vorigen Stand im Hauptloop. Test `gutachten2_b.mjs` (127 Prüfungen, Gate + CI).
- **B1:**
  - PWA-1: Zurück-Geste schließt das oberste Blatt (ein History-Eintrag je offenem Blatt am `ESC_STAPEL`, `history.go(-n)` beim normalen Schließen, Wachhund für das asynchrone `go`, überlebte Einträge beim Laden entwertet; Tabs nicht in der History).
  - A11Y-2: Fokus ins Blatt (das Blatt selbst, nicht das erste Feld — sonst Tastatur am Handy), Tab-Falle, Rückgabe an den Auslöser.
- **B2:**
  - GRENZ-2: „?" in der Unterzeile, Trefferfläche 42 px per `::after`.
  - GRENZ-4: `<Teile>`/`.sub-reihe` — Trenner als `::before` mit leerem Alt-Text, verschwindet beim Umbruch. 🪤 In der Monoschrift (Anteile-Zeile) klebte der Punkt am Folgewort: „·" ist dort eine volle Zeichenzelle → im Hauptloop auf `left:-.4em; translateX(-50%)` (Mitte in die Lücke).
  - FARBE-1: Überfällig-Chip als rote Fläche, 7,06/6,29:1.
- **B3:**
  - PWA-7: `enterKeyHint` zentral im Wiz (next/done) + 14 Einzelfelder.
  - REST-2: „✓ Alles abrechnen" als Aktion im Kopf „Einzelposten" (aria-label mit Zahl).
  - FILM-5: Wiz-Höhe fährt per `el.animate` 300 ms Sinus (der Bericht-Vorschlag 220 ms ease-out sprang im ersten Bild 48 px), reduced motion sofort.
- **B4:**
  - TEXT-1: „Push"/„Morgen-Nachricht" → „Benachrichtigung".
  - TEXT-4: Chips „in 1 Tag / in 3 Tagen" wie „7 Tage überfällig".
  - EN-4: ganze Sätze mit Platzhaltern.
  - EN-8: Flat / Guest link / Each pays their own.
  - Server-Texte in `api/` bewusst unberührt.
- 🪤 **Session-Limit, zweimal:**
  - B3 starb nach 27 s (Neustart, nichts geändert).
  - B4 starb nach 53 min mit fertigem Code und Test (126/127; W5 war ein Zeitwackler, im Neulauf 127/127), aber ohne die übrigen Gates. Im Hauptloop zogen fünf Alt-Tests mit den alten Texten nach („Per Push an", „Morgen-Nachricht", „IN 1d"); gefunden per Grep nach den ersetzten Wörtern, bevor das Gate scheiterte.
- 🪤 **Ship v119 Lauf 1 rot in `push_diaet` C1** („unbekannter Push-Typ s"). Der Test las Typen per lazy Regex `notifyOthers\([\s\S]*?,"x"\)`; beim Login-Teilen-Aufruf OHNE Typ lief er über das Aufrufende in den Folgecode und griff ein `, 's')` aus einer neuen englischen Plural-Endung. Die Prüfung maß also nicht den Aufruf. Jetzt: Argumente per Klammerzählung mit übersprungenen Zeichenketten. Gegenprobe: eine Kopie mit Typ „quatsch" wird erkannt.
- Der Gutachter-Worktree `.gutachten-wt` (Bilder der Prüfung) liegt noch da; per `.git/info/exclude` aus `git add -A` gehalten.

## Gutachten 2, Stufe C (wg-v120, 29.10. — torbe: „autonom weiter")

Übrige echte Fehler der Optik-Prüfung. Test `gutachten2_c.mjs` (Gate + CI). Worktree `.gutachten-wt` vorher entfernt (nur Prüfbilder).
- **C1:**
  - GRENZ-5: Grow-Bilanz-Kopf „🌱 Growbox · €x offen" (ohne „nach Pflanzen", brach mit Waise); grow-anteile ohne Personen mit 0 Pflanzen.
  - GRENZ-6: Ausgleichsplan der Übersicht als Zeilen statt Fließtext.
  - GRENZ-7: `.bar-name` `clamp(74px,26vw,104px)` + `title`.
  - GRENZ-10: „· deins" unteilbar; „vor N Mon./J." ab 60/365 Tagen (`vorTage`); Ernten-Leerzustand.
  - Firebase-Konfig-Textarea 16 px.
  - Der Umsetzer starb nach 10 min am Session-Limit; Code fertig, Test angefangen → Hauptloop: Test fertig (4 Mängel im Test selbst: Flex-Spalten ohne Leerzeichen in innerText, Leer-Symbol vor dem Text, „42,00 g"), Gate-/CI-Eintrag, Gates, Gegenprobe (30 rot).
  - 🪤 **Beim Hinsehen gefunden:** in grow-anteile brach bei 4 Personen und 320 px ein Betrag mitten in der Zahl („Konstantinos €10" / „,00"), Folge von `overflow-wrap:anywhere` an `<Teile>` (B2) → Betrag als nowrap-Block.
- **C2:**
  - PWA-6: „Wie System" folgt `prefers-color-scheme` zur Laufzeit.
  - PWA-5: Tabbar-Höhe `max(68px, 50px + safe-bottom)` statt fester Reserve; Inset 0 → 68, 34 → 84; `druck_v112` a3b nachgezogen.
  - A11Y-4: „Aa Sehr groß" schaltet über `data-eng` auf engere Raster, nichts mehr abgeschnitten.
  - GRENZ-9: `giOpen` bei < 3 Personen → eine Person hat EINEN Abrechnen-Weg, keinen Growbox-Block.
  - `gutachten2_c` 68/0, Gegenprobe gegen C1 20 rot. torbe stoppte den Umsetzer während des Gate-Laufs; Gates liefen dann im Release.
  - 🪤 **Die neue Prüfung G5g sah den Fehler zweimal NICHT** (Gegenprobe grün). Grund 1: mit den Testdaten passte die Zeile zufällig → die Daten des Bildes nehmen. Grund 2: React legt „€" und „10,00" als getrennte Textknoten an, ein Regex `€[\d,]+` über einen Knoten trifft nie. Lösung: jeden Ziffern-Knoten als Ganzes per Range messen → Gegenprobe rot („10,00").
- **C3 (wg-v121):** Test `gutachten2_c3.mjs`. C3a hat der Hauptloop selbst gebaut (~20 Zeilen an bekannten Stellen, ein Agent hätte länger gebraucht). Die Messprobe `scratchpad/c3-probe.mjs` lief gegen den Arbeitsstand und gegen HEAD v120:
  - FILM-7 B: Nach dem Erst-Read (`commitD(merged)`, Merge-Beitritt) werden alle ids in `knownIds` eingetragen. Vorher kannte `knownIds` nur den Cache vom Mount. In einer Sitzung ohne Cache ließ der erste Fremd-Eintrag deshalb **8 von 9 Zeilen** aufleuchten, jetzt nur noch 1.
  - FILM-7 A: Neue Zeilen fahren ein (`.cell.flash` + `@starting-style`, max-height 0 → 200 px, 240 ms linear; der Deckel ist in C3c durch `height 0 → auto` ersetzt, s. u.). Die Zeilen darunter rücken höchstens 14 px je Bild statt 68 px in einem Bild.
    - **Warum `@starting-style` statt der vorgeschlagenen Keyframes:** Es greift nur beim Einhängen ins DOM. Keyframes liefen auch dann, wenn eine schon stehende Zeile `.flash` bekommt (Rückgängig von „abgerechnet", `markiere` an einer sichtbaren Zeile), und die Zeile klappte erst zu und wieder auf.
    - `!important` im Startzustand ist nötig, weil der Putz-Verlauf `min-height`/`padding` inline setzt.
  - PWA-2: `--kb` wird durch den `html`-Zoom geteilt, `applyLook` meldet `wg-look`. Bei offener Tastatur gilt `--kb-zu` = 0, dann fällt das Home-Balken-Polster unter `.sheet-acts` weg. Gemessen bei Tastatur 300 px:

    | Fall | v120 | neu |
    |---|---|---|
    | Lücke über der Tastatur, Groß | 36 px | 0 px |
    | Lücke über der Tastatur, Sehr groß | 75 px, Blatt-Oberkante −37 (Kopf außerhalb des Bildes) | 0 px, Oberkante 38 |
    | Polster mit Inset 34 und Tastatur | 52 px | 18 px |
    | Polster mit Inset 34 ohne Tastatur | 52 px | 52 px |

  - 🪤 **Proben-Falle:** `locator.click().catch(()=>{})` auf einen nicht vorhandenen Knopf wartet still 30 s und misst dann ein Blatt, das es nicht gibt (`sheet:false`). Der erste Probelauf brauchte so > 5 min und hatte keine Aussage. Fehlt der Knopf, muss die Probe laut aussteigen. Zweite Falle: `document.documentElement` gibt es im `addInitScript` noch nicht, `--safe-bot` also erst nach dem Laden setzen.
- **C3b FILM-8 „Du bist dran" geht ohne Sprung** (Umsetzer, Probe `scratchpad/c3b-probe.mjs`): Vorher stand nach der letzten Aufgabe 215 ms eine leere Karte (14 Bilder), dann sprang alles darunter 24–27 px in EINEM Bild.
  - Zeitleiste ab dem Tipp: 0–270 ms steht der Schatten, 270–370 ms blenden Kopf + Karte aus (`.abschied`, `abschiedAus`), die Leer-Zeile blendet als Überlagerung oben ein (`.abschied-leer`, absolut), 400–630 ms fährt die Höhe auf die Leer-Zeile (bzw. 0 im Haushalt).
  - `AbschiedFahrt` animiert die Höhe der Hülle per WAAPI (`element.animate`, `fill:'forwards'`). Danach wird die Leer-Zeile ohne `rise` eingesetzt (`ohneRise`), sonst führe sie ein zweites Mal ein.
  - Gemessen: Tempo ≤ 17,5 px/Bild, Tempowechsel ≤ 4, Endposition exakt (Heute −145, Haushalt −178, Desktop −80, „Groß" −160).
- **C3c Gutachter-Runde auf C3a+b** (`scratchpad`-Bericht, 6 Funde, alle bestätigt). Was geändert wurde:
  1. **Fester Deckel `max-height:200px` schnitt hohe neue Zeilen ab** (lange Namen bei 320 px/„Sehr groß": 250 statt 445 px), nach 1,3 s sprang alles darunter bis 559 px. Die Tests hatten nur 68-px-Zeilen („Kaffee"). Jetzt `interpolate-size: allow-keywords` + `height 0 → auto` unter `@supports` — Zielhöhe statt Deckel. Ein großzügiger fester Deckel war verworfen (macht das Tempo je Zeilenhöhe ungleich). **Safari kennt `interpolate-size` noch nicht → dort kein Einfahren, nur der Blitz** (Zustand wie v120).
  2. **Tab-Rückkehr fuhr die Zeile erneut ein**, weil `.tab-view key={tab}` alles neu einhängt und `@starting-style` wieder greift. Jetzt trägt die Tab-Ansicht beim Einhängen `data-frisch`, `frischWeg` nimmt es nach zwei rAF wieder weg; `.tab-view[data-frisch] .cell.flash{transition:none}`.
  3. **Die `transition` von `.cell.flash` ersetzte die Hintergrund-Überblendung von `.cell`** (Druck-/Hover-Tönung sprang 1,3 s hart). `background .2s ease` steht jetzt mit in der Liste.
  4. **FILM-8 Phase 2 lief fest 230 ms mit `delay` + `fill:'both'`** — das fror die beim Mounten gemessene Höhe ein. Bei zwei schnellen Tipps (150/450 ms) oder hohem Block (320/„Sehr groß") 27–32 px/Bild, einmal 400 ms Stillstand und dann Sprint. Jetzt: `planen` misst Abstand + Rand und bemisst die Dauer nach Strecke (`min(360, max(230, Strecke/0,8))`), `los` misst beim Start die Höhe neu und endet fest 630 ms nach dem Tipp (`seit()` ab dem Tipp, nicht ab dem Mount).
  5. **`100dvh` skaliert im gezoomten `html` mit** (1055 px bei 844-px-Fenster, Zoom 1,25) → ein hohes Blatt ragte bei „Sehr groß" oben 203 px aus dem Bild, am Desktop 226 px unter die Tastatur. Jetzt setzt der `--kb`-Effekt auch `--vh-z` = `innerHeight / zoom` (CSS-px); `max-height: calc(var(--vh-z) - var(--kb) - 6px)`, am Desktop `--oben: clamp(24px, var(--vh-z) × .1, 96px)`. Echte Blätter waren nie betroffen, nur ein synthetisch hoher Inhalt.
  6. **Der Test war blind für 1, 4 und 5** (und den Merge-Zweig von FILM-7 B). Neue Prüfungen (Umsetzer, 30.10.): F7g hohe Fremdzeile 390/320 px „Sehr groß", F7h Tab-Rückkehr, F7i `background` in der Übergangsliste, F7j Merge-Modus (`sessionStorage wg_join_mode`), F8k/F8l zweiter Tipp nach 150/450 ms, F8m 320 px „Sehr groß", P2e hohes Blatt Groß/Sehr groß, P2f Desktop 768 „Sehr groß".
     - Gegenproben: Stand vor den Fixes (ref-c3b) 10 rot (F7g ×2, F7h, F7i, P2e ×2, P2f, F8k, F8l, F8m); HEAD v120 22 rot (F7j nur dort: 8 Flashes). F7h/F7i sind gegen HEAD trivial grün (dort fährt noch nichts ein).
     - **F8m blieb nach den Fixes rot** (Tempo 26,8 px/Bild, Grenze 24): `planen` rechnete die Strecke in CSS-px (`getComputedStyle`), der html-Zoom 1,25 macht den Weg auf dem Bildschirm länger → 223 px in der Mindestdauer 230 ms. Fix: Strecke × Zoom vor der Dauer-Rechnung. Danach Tempo 22,2, Wechsel 3,5.
     - Stand: `gutachten2_c3` **35/35 grün**, ~3,5 min. Knappste Werte: F8l Wechsel 5,1 (Grenze 6), F8d einmal 6,3 in einem Lauf, der parallel zu einem Bilder-Lauf auf Port 8100 lief (Last) — ohne Parallellast 4,1.
  - Visuelle Harness (`scratchpad/c3-bilder.mjs`, Bilder angesehen): hohe Zeile 390/320 „Sehr groß" mitten im Einfahren + fertig, Blatt über der Tastatur Handy/Tablet „Sehr groß", „Du bist dran" dunkel/hell/Desktop — alles sauber. **Alter Fund (in v120 identisch, nicht C3):** bei 320 px/„Sehr groß" ist die Namensspalte einer Haushaltszeile nur ~60 px breit → Namen brechen silbenweise, „To-m" und das Datum „28./10./202/6" zerbrechen.
  - Fehlversuch beim Bilder-Skript: oberste Zeile per `scrollIntoView({block:'start'})` an den Rand geholt → zwei identische Bilder, weil die Scroll-Verankerung des Browsers den sichtbaren Inhalt festhält und der Eintrag unsichtbar oberhalb einfuhr. Mit `block:'center'` sichtbar.
  - 🪤 Lehre: Bewegungsprüfungen brauchen **Belastungsdaten als eigene Achse** (lange Namen, 320 px, „Sehr groß", schnelle Folge-Tipps). Mit den freundlichen Testdaten waren alle 24 Prüfungen grün, während der Gutachter 5 echte Fehler auf demselben Stand nachstellte.

## CI seit wg-v117 rot — Prüfung S1d plattformabhängig (14.11.)

- **Befund:** CI auf `main` war seit wg-v117 (23.10.) fünfmal in Folge rot, immer dieselbe Zeile: `✗ S1d Zeilenhöhe 62–76 px … — [70,64,64,70]` in `test/optik_v117.mjs`. Aufgefallen erst am 14.11., weil der alte SessionStart-Hook nur das AzubiBoard zeigte.
- **Ursache:** S1d verlangte „mindestens 3 der 4 Heute-Zeilen einzeilig (≤ 68 px)" — eine Windows-Messung. Linux-Chromium bricht zusätzlich die Saldo-Zeile `today-bal` um → nur 2 einzeilig. Die Höhen selbst lagen im Band; die App war nie betroffen (CI deployt nicht).
- **Widerlegter Verdacht:** Zeitlimit/Flake wegen 32 min Laufzeit — das ist die normale Dauer bis zur Abbruchstelle.
- **Nebenbefund, wichtiger:** `ci.yml` rief 65 Dateien einzeln unter `set -e` auf. Die 15 Dateien nach `optik_v117` (`gutachten2_a` … `visual`) liefen deshalb seit dem 23.10. in CI nie.
- **Fix:** (1) S1d misst je Zeile die Textzeilen des Titels (`tz`, `Range.getClientRects`): einzeilig 62–68 px, zweizeilig bis 76, sonst rot; dazu eine Gegenprobe der Regel. (2) `ci.yml` ruft `scripts/leise.mjs` mit derselben Liste auf — läuft alle durch, Exit 1 am Ende.
- **Belegt lokal:** 61 ok / 0 FAIL (`[[71,2],[64,1],[64,1],[64,1]]`); bei 372 px Breite dasselbe Bild wie in CI (`[[71,2],[64,1],[64,1],[70,2]]`) → neue Regel grün, alte wäre rot. Dateiliste alt = neu (65, gleiche Reihenfolge), YAML geparst, Shell-Syntax ok, leise.mjs läuft nach roter Datei weiter (Exit 1).
- **Offen:** Unter Linux ist nichts davon gelaufen. Ob die 15 bisher übersprungenen Dateien dort grün sind, zeigt erst der nächste Push. Warum Linux breiter misst, ist nicht nachgemessen.

## Gutachten 2, Runde D (wg-v122, 10.–15.11. — torbe: „Autonom Workflow starten", „tokensparsamer")

**Was:** der M-Rest aus Gutachten 2 zu Tastatur, Hilfstechnik und Texten.
- **D1 (A11Y-3/9):** Helfer `klickbar(fn, name)` (role=button, tabIndex, Enter/Leertaste nur am Element selbst) auf allen Zeilen, die bisher nur per Maus/Touch gingen. Formular sagt „Schritt n von m" an, das Feld heißt wie die Frage. Zeilenknöpfe nennen ihren Posten („Rewe löschen"); `title` bleibt.
- **D2 (A11Y-7/8):** EINE dauerhafte Live-Region (`ansage()`, Text von Hand gesetzt, nach 4 s leer, gleicher Text zweimal = zwei Ansagen). Rückgängig-Balken, „Live aktualisiert" und Hinweis schreiben dorthin, der sichtbare Text ist `aria-hidden`. Balken pausiert bei Fokus/Maus/Finger, Strg+Z löst Rückgängig aus (nicht in Feldern), Fokus fällt nach dem Löschen auf `<main>` statt auf BODY. `.section-hdr` → `role="heading" aria-level="2"` per Codemod (70 von 71), Tab-Leiste ist `<nav>`, Inhalt `<main>`.
- **D3 (TEXT-2/6/7/8):** Ersetzungsliste 1–17, „Aufteilung" statt „Split", „Bereiche" statt „Module", „Nebenkostenabrechnung", „Haushaltswaren", „Aufgebraucht ✓". `deQ` in `TT`/`TTn` schließt deutsche Anführungszeichen mit “. Schuldner-Hinweis steht bei zwei Personen in der Ausgleich-Karte unter dem Knopf.
- **D4 (TEXT-5, Server):** ein Geld-Formatierer `fmtGeld` („€12,99") für alle Push-Texte, „1 Tag/3 Tage überfällig", Sammel-Titel „Heute: N Erinnerungen", Kürzung an der letzten ganzen Meldung mit „+N weitere in der App". Feld `sammel` je Meldung: nur in der Sammel-Push stehen „Miete … fällig:" und „🌱 Growbox:" im Text.

**Warum so:** vier Pakete in einer Datei strikt nacheinander an Sonnet-Umsetzer, Abnahme zentral. Zweiter Anlauf schlanker als der erste: Fundstellen vorab geliefert, Agenten testen nur ihr Paket, Gegenprobe und Regression einmal beim Hauptloop (D2–D4: 469k Token, 152 Aufrufe; Nacharbeit D5: 167k, 97 Aufrufe).

**Was schiefging**
- **Erster Workflow starb mit der Sitzung**, als D1 lief. Der Code lag fertig im Baum, nur der Bericht fehlte → selbst abgenommen statt neu gestartet (Resume hätte D1 wiederholt).
- **Alle drei Agenten meldeten grün, die Regression fand 19 rote Alt-Dateien.** Fast alles veraltete Texterwartungen — aber vier echte Funde steckten darin bzw. in der Diff-Durchsicht:
  1. **„Jeder für sich"** (D3) war schon ein Schlüssel mit anderer englischer Übersetzung → EN zeigte „Everyone on their own" statt „Each pays their own". Jetzt „Jeder zahlt selbst". Regel: ein deutscher Text = ein Schlüssel = eine Übersetzung, vor neuem Wortlaut in `lang/en.json` greppen.
  2. **Rückgängig-Balken am Handy:** Pause hing an `mouseenter`. Nach einem Tipp feuert der Browser ein nachgeahmtes `mouseenter` ohne `mouseleave` → der Balken wäre stehen geblieben. Jetzt `pointerenter/leave` nur für `pointerType === 'mouse'`.
  3. **Einzel-Push doppelt:** mein eigener Vertrag („Miete und Fälligkeit im Body") machte aus der Einzel-Push „Miete November heute fällig / 🏠 Miete November heute fällig: €650". Daher das Feld `sammel`.
  4. **„Link konnte nicht erstellt werden – bitte gleich noch einmal versuchen"** stand wörtlich im Gutachten, ist bei 403 (Server kennt den WG-Code nicht) aber falsch: ein zweiter Versuch hilft nie. `linkFehlerText(e)` nennt dort den Ausweg.
- **Tap-Ziele:** D1 machte Titel (21 px) und Budget-Balken (17 px) zu Knöpfen, `a11y` T1 wurde rot. Erste Lösung des Umsetzers (Innenabstand + negativer Außenabstand) hielt die Zeilenhöhe, zog aber den Fokusring auf 41 px über die Datumszeile — sichtbar erst im Bild. Jetzt unsichtbare Fläche per `::after` wie bei `.hit`; neue Prüfung f2 in `gutachten2_d1` (Gegenprobe: rot, Ring 8 px über der Unterzeile).
- **Gegenproben D2 und D4 brachen am alten Stand ab** (fehlende Live-Region bzw. fehlender Export) statt je Prüfung rot zu werden — laut, aber schwach. Einzelbelege gibt es für D1 (18 von 24 rot), D3 (13 von 26 rot) und f2.
- **`cron_alltag` per `sed` mit `\\` verfehlt** (Umsetzer), per Edit korrigiert — die bekannte Regel.
- **PowerShell-Werkzeug meldete „Pfad nicht gefunden"** (Store-`pwsh` hatte sich aktualisiert) → Start losgelöster Läufe über Bash → `pwsh -File`.

**Nicht geprüft:** echtes Gerät (iPhone/Android), echter Screenreader. Bilder: 390/320/1440 px, „Sehr groß", Mehr 768, Fokusring — unter Windows-Chromium.

**Offen aus dieser Runde:** dekorative `.cell-icon`/Ring-SVG ohne `aria-hidden` (D2 Punkt 7), tote Schlüssel in `lang/en.json`, CSV-Spalte „Modul". Alles Weitere steht als Arbeitsplan in **`docs/ROADMAP-OPUS.md`**.

## W1 — Gate parallel (17.11., ohne Release)

**Was:** `scripts/leise.mjs` → `gateLauf(dateien, { arbeiter })`: Dateien aus `ALLEIN` (eigene Server auf festen Ports: `testserver`, `ux` beide 8097, `update` 8098, `upgrade_dist` 8096) und `NUR_SERIELL` laufen zuerst einzeln, der Rest in einem Pool. Ausgabe in Listenreihenfolge (gepuffert). Im Pool rote Dateien laufen einmal allein nach; allein grün → `⚠ nur parallel rot`, zählt trotzdem als rot. `ship.mjs` nimmt 3 Arbeiter (`WG_SERIELL=1` / `WG_ARBEITER=N`), die CLI bleibt standardmäßig seriell (CI und Agenten unverändert). Selbsttest `test/gate_parallel.mjs` mit künstlichen Testdateien (19 Prüfungen, Gegenprobe ohne Wiederholung: 4 rot).

**Warum so:** Die Roadmap ging von einem Server je Arbeiter aus (eigene Ports, eigene Daten). Nachgesehen: der Testserver ist `python -m http.server` (bedient parallel), Firebase ist in jedem Browser-Test eine Attrappe — es gibt nichts Geteiltes außer dem Dateiserver. Ein Server reicht; nur die vier Tests mit festen eigenen Ports müssen allein.

**Ergebnis:** volles Gate (86 Dateien) zweimal mit 3 Arbeitern: **34,8 und 31,2 min** statt ~80. Lauf 2: 86/86 grün. Lauf 1: `gutachten2_c3` als „nur parallel rot" gemeldet — die Regel hat gegriffen.

**Was schiefging / gefunden**
- **`gutachten2_c3` (FILM-8) kippt unter Last:** F8d „Tempowechsel je Bild" 6,5 px bei erlaubten 6. Gemessen wird je Bild; unter CPU-Last (3 Chromium) kommen die Bilder unregelmäßig. Dieselbe Familie kippt unter Linux in der CI (F8k 6,9 px, 15.11.) — das ist einer der drei roten CI-Tests. → `NUR_SERIELL` mit Begründung; die echte Lösung (Tempo je ms) ist W5.
- **Erste Fassung ließ die Allein-Dateien nach dem Pool laufen** (so stand es in meinem Auftrag). `testserver.mjs` steht auf Platz 1 der Gate-Liste und die Ausgabe wartet auf alle Zeilen davor → ~25 min ohne eine Log-Zeile. In der Abnahme umgedreht: Allein-Dateien zuerst.
- Rot-Liste kam in Fertig-Reihenfolge → sortiert nach Listenposition.
- Umsetzer: Heredoc für Code vom Regel-Hook gesperrt, Sabotage-Kopie lag kurz in `scripts/` (relativer Import), danach gelöscht.

## W2 — Wörterbuch ein Eintrag je Zeile (wg-v123, 17.11.)

**Was:** `i18n-dict.mjs --write` schreibt `window.__WG_EN` als `{\n"de":"en",\n…\n}` statt als eine Zeile mit ~97.000 Zeichen. Ausgeliefert wird dasselbe Objekt (Rundreise-Prüfung: 1788 Einträge, `JSON.stringify` vorher = nachher), die Datei wächst um ~1.800 Zeilenumbrüche (+1,8 KB). Längste Zeile in `wgapp.html` jetzt 700 Zeichen.

**Warum so:** die Roadmap nannte zwei Wege — Wörterbuch erst im Build einbetten oder je Zeile schreiben. „Im Build" hätte Startweg, CSP-Hash und Offline-Verhalten berührt; „je Zeile" ändert nichts zur Laufzeit. Der lange Zeile kostete in jeder Sitzung Kontext (Regel „Zeile 1602 nie lesen, immer `cut`").

**Was schiefging:** Zur Probe `--export` laufen lassen, ohne daran zu denken, dass es `lang/en.json` schreibt — 29 Einträge wurden umsortiert (Inhalt gleich). Per `git checkout -- lang/en.json` zurück, danach `--write` erneut: `wgapp.html` byte-gleich.

**Ship v123** war der erste mit parallelem Gate: 86/86 grün, Vercel success, `npm run betrieb` unauffällig.

## W3 — Abnahme-Werkzeuge im Repo (17.11., ohne Release)

**Was:** `scripts/schnappschuss.mjs`, `scripts/abnahme.mjs` (gegenprobe / regression / liste), `scripts/abnahme-start.ps1`, `scripts/bilder.mjs`; Ablage unter `scratchpad/schnappschuss|bilder`, Logs `scratchpad/abnahme-*.log` (alles in `.gitignore`).

**Warum:** In Runde D und W1/W2 schrieb jede Sitzung dieselben Skripte im Temp-Ordner neu (Gegenprobe-Kopie, `api/`-Tausch, losgelöster Start, Bilder) — beim Berichtsheft ging das Bau-Skript von Nr. 118 so ganz verloren.

**Belegt:** Gegenprobe `gutachten2_d3` gegen v121 (aus git geholt): 13 grün / 13 rot, Kopie danach weg; `gutachten2_d4` gegen v121: rot, `api/` per Byte-Vergleich zurück (vom Hauptloop nachgefahren); gleicher Stand → Warnung „GRUEN gegen alten Stand → Test misst nichts".

**Fund beim ersten Belastungsbild** (320 px, „Sehr groß", `--last`): Ring-Betrag „€46551,3…" abgeschnitten (bekannt, G3/GRENZ-8) und **Tab-Beschriftungen gekürzt** („He…", „Haus…") — neu, in G2 aufgenommen.

## W5a — drei CI-Funde unter Linux (wg-v124, 17.11.)

**Ausgang:** CI seit Wochen rot mit 3 Dateien (je 1 Prüfung): `gutachten2_c3` F8k (Tempowechsel 6,9 > 6), `gutachten2_b` W5 FILM-5 (Höhensprung 37,5 > 24), `feinschliff` P1 (Platzhalter „Anderen Code eingeben" 174 > 171 px bei 360 px).

**Was:**
- `gutachten2_c3` `kenn()`: der Tempowechsel wird wie das Tempo auf 16,7 ms umgerechnet (Abstand der Intervallmitten, nur langsame Abstände abwerten — dieselbe Regel wie `folgeAus` in `gutachten2_b`). Schwellen unverändert. **Gegenprobe gegen v120 (FILM-8-Fehler drin): 22 rot, darunter F8a/b/d/h/i/j/k/l/m** — die Prüfung ist nicht blind geworden. `NUR_SERIELL` wieder leer, Parallel-Lauf grün.
- Platzhalter → „Anderer WG-Code" („Another flat code"). Das Feld erbt die Webschrift; unter Linux 3 px zu breit, auf schmalen Android-Geräten droht dasselbe → App-Fund, nicht Messfehler.
- `WG_CPU=<n>` in `gutachten2_b` und `gutachten2_c3` (CDP-CPU-Bremse), um CI-Bedingungen lokal nachzustellen.

**Was schiefging / gefunden**
- **FILM-5 ist kein Messfehler:** mit `WG_CPU=4` lokal nachgestellt — 29,2 px **roh** in einem Bild mit normalem Abstand (erwartbar ~10 px). → neues Paket **G7** (Langsame Geräte). Bis dahin bleibt CI bei `gutachten2_b` rot (W5b).
- **F8l unter CPU 4× rot** (Wechsel 10,9 / 10,8, deterministisch; ohne Bremse grün) — ebenfalls G7.
- Messplan „gutachten2_b je 3× mit CPU 4 und 6" war zu teuer (gebremst ~25 min je Lauf) — nach dem ersten Lauf abgebrochen, der Beleg reichte.
- Umsetzer: ein gebremster Lauf überlagerte den nächsten (zwei Läufe auf 8099) → neu gestartet. Er meldete außerdem „Assertion failed … UV_HANDLE_CLOSING, Exit 127" nach jedem Lauf — **vom Hauptloop nicht nachstellbar** (6 Läufe seriell/parallel/gebremst: Exit 0, keine Assertion; Ship v123 Exit 0). Beobachten, falls ein Gate grundlos mit 127 endet.
- **Erster Ship-Versuch v124 (17.11.) brach im Gate ab:** `test/testserver.mjs` starb an einer **internen Assertion von undici** (Nodes `fetch`, `Socket.onHttpSocketError`) — nicht fangbar, der Prozess endet. Der Test beendet absichtlich Server und fragt sofort nach; selten trifft die Abfrage den sterbenden Socket. `scripts/testserver.mjs` `serverDa()` fragt jetzt per `node:http` (derselbe Fall ist dort ein normales `error` → „nicht da"). 3× hintereinander 8/8 grün. Vermutlich dieselbe Familie wie die „Assertion failed"-Meldung des Umsetzers.
- **Zweiter Ship-Versuch v124 (19.11.) rot:** (1) `gutachten2_a` Z1b suchte `/Anderen Code/i` — der Umsetzer hatte nur nach dem vollen alten Text gegreppt → Erwartung nachgezogen. (2) `gutachten2_b` W5 FILM-5 „nur parallel rot" (Sprung 27,3 px unter Pool-Last) = der G7-Fund, jetzt auch lokal unter Last → `NUR_SERIELL` mit Verweis auf G7.
- **Port aus `WG_PORT` (19.11., Vorbereitung paralleler Agenten):** `scripts/testserver.mjs` exportiert `PORT`/`BASIS` und setzt `WG_BASIS`; alle 79 Testdateien lesen `process.env.WG_BASIS || 'http://127.0.0.1:8099'` (Codemod `scratchpad/codemod-port.mjs`, 82 Stellen, `localhost` dabei → `127.0.0.1`). Beleg: zwei Läufe gleichzeitig auf 8099 und 8101 grün; ohne Server auf 8099 nur mit `WG_PORT=8101` grün; Gegenprobe `WG_BASIS` auf leeren Port → rot. Release v124 wird mit den Bedienbarkeits-Paketen zusammen ausgeliefert.

## wg-v124 — Bedienbarkeit, vier Pakete parallel (19.11. — torbe: „autonom weiter, Fokus auf Bedienbarkeit", „Erlaubnis für bis zu 4 parallele Agenten")

**Wie:** vier Sonnet-Umsetzer gleichzeitig, je eine Git-Arbeitskopie (`../WG-APP-wt/<paket>`, Zweig `v124-<paket>` ab `4e1cf55`, `node_modules` als Junction) und ein eigener Testport (8101–8104 über `WG_PORT`). Abnahme je Zweig beim Hauptloop, danach `git merge --no-ff` nacheinander in `main` — **alle vier ohne Konflikt** (verschiedene Stellen in `wgapp.html`; Wörterbuch je Zeile seit W2). Gate-Liste und `firebase.json` (CSP-Hash) zentral gepflegt, nicht in den Zweigen.

**Was:**
- **G2 — 320 px + „Sehr groß":** neue Stufe `data-eng-xs` (wirksame Breite < 350 px): Haushalt-/Growbox-Zeile bricht um (Kreis + Titel oben, Betrag + × darunter, nur wo beide in der Zeile stehen, `:has`); unter 380 px `hyphens:manual`, `overflow-wrap:break-word`, Datum `nowrap`. Tab-Labels `calc(11px / var(--zoom))` = immer 11 Geräte-px, nichts mehr gekürzt. Container-Query verworfen (Schwelle hängt am Zoom, Zeilen-JSX bliebe nicht unberührt). Test 146 Prüfungen (320/360/390 × n/g/xg × de/en), 390 normal byte-gleiche Zeilenmaße; Gegenprobe 20 rot.
- **G3 — große Beträge:** `fmt` gruppiert ab 10.000 (darunter byte-gleich), Server `fmtEur` ebenso (von Hand, unabhängig von ICU), CSV unverändert ohne Punkt (eigener Formatierer). Ring-Legende: Betrag ab 9 Zeichen in eigener Zeile, unter 388 px wirksam ganz unter den Ring. Zusatz: Ring-Mitte (CountUp) formatiert über `fmt`, sonst „€18263,23" neben „€18.263,23". Gegenprobe Server-Teil 3 rot; **App-Teil vom Hauptloop nachgefahren** (Test gegen App aus `4e1cf55`): 23 rot — der Umsetzer hatte nur den Server-Teil belegt.
- **G4 — Handy quer:** `@media (orientation:landscape) and (max-height:500px)`: Leisten 44/48 px, Blatt oben mit 4 px Rand, `max-height` über `--vh-z`/`--kb`, kompakte Kopf-/Knopfzeile (40 px). Mit Tastatur: Körper 115 px (vorher 0), „Sehr groß" 89 px, Feld sichtbar. Hochformat und Tablet quer unverändert (Festwerte aus dem Altstand im Test).
- **A2 — Fokus:** `VollbildFalle` (rein, Tab/Shift+Tab bleiben drin, Escape, zurück zum Auslöser) für Onboarding und die 4 Druckansichten (Mängelanzeige, Monatsbericht, Übergabe, Jahresübersicht); `fokusRueck()`: Auslöser weg/versteckt/Feld → `<main>`, nie BODY. Gegenprobe 20 rot.

**Was schiefging**
- Worktree-Isolation des Agent-Werkzeugs ging nicht (Sitzung lief im Desktop-Ordner, kein Git) → Arbeitskopien per `git worktree add` selbst angelegt; `mklink /J` über Bash→cmd scheiterte am Escaping, per PowerShell `New-Item -ItemType Junction`.
- **A2 hing 30 min** in `gutachten2_b` (2 s CPU) — vom Hauptloop über Elternprozess → Port 8104 zugeordnet und beendet. Laut Umsetzer Umgebung (Testserver tot, „fork: File too large"); saubere Läufe grün in 8 min. Auf dem zusammengeführten Stand nachgefahren: `gutachten2_b` 127/127 ohne Hängen, dazu `a2_fokus_v124` 44, `g2_schmal_v124` 146, `onboarding` 33, `druck_v112` 57, `gutachten2_d2` 49 — und nach den ersten drei Zweigen `g2`/`g3`/`g4` + `ux`/`gross`/`breite`/`a11y` 7/7. Kombiniertes Belastungsbild (320 px, „Sehr groß") angesehen: Ring mittig, „€46.551,39" ganz, Tab-Labels vollständig.
- Drei Umsetzer löschten beim Aufräumen versehentlich **versionierte** `scratchpad/*.log` und stellten sie wieder her — Regel für künftige Aufträge: nur die eigenen, ungetrackten Dateien löschen (`git clean -n` vorher).
- Vier Pakete × 2 Testarbeiter auf einem Rechner: einzelne Läufe kippten unter Last (Timeouts) und wurden einzeln wiederholt — beim nächsten Mal höchstens `--arbeiter 1` je Agent.
- Die Sicherung (`drive-sicherung.ps1`) meldete Abweichungen, solange die Agenten in den Arbeitskopien schrieben (Ordner `projects` wird mitgesichert) — Memory/Config waren gleich.

**Folgefunde (→ Roadmap G8):** „Einkaufsliste (2)" bricht bei 320 + „Sehr groß" zweizeilig, Warnkarte „…(eure Grenze: €50,00)" mit allein umbrechender Klammer, Formular-Chips 29 px (mit `::after` ~41 px).

## wg-v125 — Erscheinungsbild: G8, E1, E2 (19.11., live `62c585b`, Vercel success, `npm run betrieb` grün)

**Was:** G8 (Umschalter „Einkaufsliste (2)" einzeilig, Betrag + Klammer in der Warnkarte zusammen, Formular-Chips 44 px Tippfläche) · E1/REST-7/5/4 (Einzelgänger-Schriftgrößen weg, `.betrag` 16/700 Mono für jeden Zeilenbetrag, `.betrag-sub` 11/600 Sans, Grow-Anteile Sans 12,5) · E2/REST-1 (Warnkarte „Zeit zum Abrechnen" als `.group.warn` + `.cell` + Symbolfeld, Knopf unter dem Text) · E2/REST-3 (drei Knopfstufen: `.btn` 54 px, `.btn-klein`/`.mini-btn` 15 px 44 px, neu `.btn-kompakt` 13/700 40 px + `::after` 44; ~36 Inline-Knöpfe und An/Aus-Schalter umgestellt). Tests `g8_folge_v125` 80, `schrift_v125` 43, `warnkarte_v125` 46, `knoepfe_v125` 32; Gegenproben 4 / 7 / 16 / 13 rot.

**Wie:** G8 + E1 kamen als Worktree-Zweige aus der Vorsitzung, E2 lief als zwei Umsetzer parallel (Worktrees `r1`/`r3`, `WG_PORT` 8101/8102, `--arbeiter 1`), Zusammenführung zentral, ein Konflikt (Knopf „Grenzen ändern" — Platz aus REST-1, Klasse aus REST-3).

**Was schiefging:**
- Der E1-Umsetzer der Vorsitzung starb **vor dem Commit** — Code fertig im Worktree, Tests grün. Hauptloop hat Test + Gegenprobe selbst gefahren und committet. Im Worktree lief noch sein Testserver (python, Port 8102) und hielt den Ordner fest. **Regel:** vor dem Übernehmen fremder Arbeitskopien prüfen, ob dort noch ein Prozess/Agent läuft (`Get-NetTCPConnection` auf 8101–8104, Elternprozess).
- Beide E2-Umsetzer liefen ins 5-Stunden-Limit und wurden nach dem Reset per Nachricht fortgesetzt (kein Neustart, Teilstand blieb erhalten).
- **REST-1-Umsetzer baute Hellwerte für `.group.warn` ein** — genau die Überschreibung, die der Kommentar an `.group.warn` als Falle beschreibt (dunkles Amber wirkt im Hellmodus stumpf-bräunlich). Ursache: mein Auftrag behauptete „`.group.warn` hat Hellwerte" und der Test verlangte „Hell ≠ Dunkel". Zurückgenommen, Prüfung auf „beide Themen getönt" umgestellt, Hellbild angesehen (warmes Creme).
- `git worktree remove --force` entfernte die `node_modules`-Junction **nicht** (blieb als Link liegen, `node_modules` im Haupt-Repo unversehrt). `cmd /c rmdir` aus Git-Bash fand den Pfad nicht (Pfadumsetzung) → Junction per PowerShell `[IO.Directory]::Delete(pfad, $false)`.
- Ship-Lauf 0 startete gar nicht (Anführungszeichen in `cmd /c … > log` verschluckt, kein Log, 30 min Warten auf eine Datei, die nie entstand) → jetzt `.ps1`-Starter mit `Start-Process pwsh -File`. Ein Log im Repo-`scratchpad` wäre per `git add -A` mitcommittet worden → Log außerhalb des Repos.
- Ship-Lauf 1 rot: `feinschliff` B brach ab, weil der Zeilenbetrag jetzt `.betrag` statt `.num` trägt (E1 — die Regression war vor dem Merge nicht gelaufen) → Selektor `.betrag, .num`. Dazu `fuer_andere` B5 „nur parallel rot" (Push-Timing unter Last, allein grün); Lauf 2 komplett grün.

**Nicht geprüft:** An/Aus-Schalter auf den Mehr-Unterseiten (sichtbar 24 → 40 px) nur per Test-Sonde (Überlauf bei 320), nicht im Bild — `bilder.mjs` kennt keine Mehr-Unterseiten. iPhone weiter offen (G1).

**Folgefund (→ Roadmap G9):** Putzplan „Einsatz · letzte 30 Tage" bei 320 + „Sehr groß": „Konstantinopolitanowa" ragt rechts aus der Karte, in v124 identisch. **Werkzeug:** `bilder.mjs --hoehe N` für hohe Fenster (App scrollt intern, Bilder zeigten sonst nur den oberen Teil).

## wg-v126 — Symbolfelder + Putzplan schmal: E3, G9 (19.11. abends, live `7437a01`, Vercel success, `npm run betrieb` grün — torbe: „ok weiter autonom")

**Was:** E3 — 23 handgeschriebene Symbolfelder auf `.cell-icon[data-ton]` (neu lime/sky/red/green/indigo/grau, je mit Hellwert; lime/grau-Hellwert selbst gewählt, fehlten bei `[data-fold]`), 19 per Codemod mit Trockenlauf, 4 von Hand (Grow-Bilanz 🌱, Buchungen grün/rot, Suche, Statistik). `.em-saum` → `.cell-icon.klein` (28 px Feld, 16 px Emoji) an Müllabfuhr, Kalender und „Zuletzt erledigt". 24 × in `.del-btn` als SVG `DelX` (`ICONS.close`), Regel „Linie = Navigation und Aktion, Emoji = Inhalt" neben `ICONS` und in `CLAUDE.md`. G9 — Einsatz-Karte im Putzplan umbricht (`flexWrap`, `overflowWrap:anywhere`) statt bei langen Namen zu ragen; in „Zuletzt erledigt" bricht der Name (Mindestbreite 2,6 em, damit „Tom" nicht zeichenweise zerfällt) und das Datum bleibt in der Karte. Tests `symbolfeld_v126` 76 (Gegenprobe 29 rot), `putz_schmal_v126` 88 (Gegenprobe 16 rot).

**Wie:** zwei Umsetzer parallel (Worktrees `g9`/`e3`, Ports 8101/8102, `--arbeiter 1`), der E3-Umsetzer fuhr die volle Regression selbst (92 min mit 1 Arbeiter). Worktree-Auf-/Abbau jetzt per `wt-anlegen.ps1`/`wt-weg.ps1` (Scratchpad; Abbau bricht ab, solange 8101–8104 belegt sind).

**Was schiefging:**
- Beide Pakete fassten die Zeile „Zuletzt erledigt" an (G9: Lücke 13 → 8 px, E3: freies Emoji → 28-px-Feld + Lücke 9) — Merge-Konflikt, und **zusammen** ragte das Datum bei 320 px + „Sehr groß" wieder 4 px heraus, obwohl jeder Zweig für sich grün war. Lücke 6 px. Lehre: zwei Pakete, die dieselbe Zeile berühren, nach dem Merge mit BEIDEN neuen Tests fahren.
- `organisation` F5/F9/F12 rot — der Umsetzer stufte das als „datumsabhängig, auch am alten Stand rot" ein. **Falsch:** Ursache war E3 selbst (Kalender-Symbol jetzt in eigenem Flex-Span → `innerText` trennt mit Zeilenumbruch → `/✈️.*bis/` trifft nicht). Muster auf `[\s\S]*` bzw. `\s*` umgestellt. Lehre: „am alten Stand auch rot" eines Umsetzers immer selbst nachfahren.
- Live-Smoke meldete „Live zeigt wg-v125" und `ship.mjs` endete mit Absturzcode — Deploy war fertig, das CDN hing ~1 min hinterher; Nachprüfung zeigte wg-v126.
- Die `Pakete`-Parameterübergabe an die `.ps1` aus Git-Bash wurde zu EINEM Namen „g9,e3" (Worktree „g9,e3" angelegt) → aus PowerShell aufrufen.

**Nicht geprüft:** Mehr-Unterseiten hinter den Mehr-Zeilen (Daten & Backup usw.) deckt `symbolfeld_v126` nicht ab, nur die aufgeklappten Faltköpfe. Weitere Text-× (`.onb-back`, `.es-x`, Chip-× der Einkaufsliste) bewusst gelassen → Folgepaket.

## wg-v127 — E4 Farbe bedeutet eine Sache (20.11., live `b934739`, Gate 103/103, Vercel success) — erstes Paket aus einer Cloud-Sitzung

**Was:** Cloud-PR 1 (FARBE-7 Ring-Naht, FARBE-2 Pink vor Violett, FARBE-6 Rot nur Gefahr, FARBE-5a/c Summe neutral + „HEUTE" als Umriss), dazu die zwei 🧑-Fragen **nach meiner Empfehlung entschieden** (torbe 20.11.: „autonom weiter", Coordinator: „nach Empfehlung entscheiden und im VERLAUF begründen"):
- **FARBE-4 Kategorie-Balken im Modulton** (Haushalt Mint, Growbox Lime; Budget ≥ 80 % bleibt Amber/Rot). Begründung: auf der Übersicht standen „Haushaltswaren" in Torben-Blau und „Freizeit" in Tom-Amber direkt unter „Wer hat bezahlt" — Farbe sagte dort „Person", meinte aber „Kategorie". Identität tragen Emoji + Name, Rang die Länge. Verworfen: Kategorie-eigene Farben ohne Personentöne (bei 5 Kategorien + 3–4 Personen geht die Palette nicht auf, das Gutachten maß ΔE deutan 1,9 zwischen Dünger und Erde). `catChips` im Formular behalten ihre Farbe (dort nur Auswahlzustand).
- **FARBE-5b „Heute" neutral** (Tab + Seitentitel `NBar`, keine h1). Begründung: „Heute" mischt alle Module; Mint gehört dem Haushalt, vorher waren zwei Tabs Mint. Zurückdrehen: je ein Einzeiler (`TABS`, `NBar` in `Heute`, zwei `color:` in `catBuckets`/`gcatBuckets`).
- Tests `farbe_v127` 15 (Gegenprobe 9 rot), `farbe_v128` 14 (Gegenprobe 6 rot).

**Was schiefging:**
- Der PR basierte auf v125 und setzte `sw.js` schon auf `wg-v127` — `ship.mjs` zählt selbst hoch, das hätte v128 ergeben. Übernahme per Cherry-pick ohne `sw.js`, Gate-Liste von Hand.
- Ship-Lauf 1 starb mit der Sitzung (Rechner aus, 22:55). Lauf 2: `gutachten2_b` hing 30 min bei 4 s CPU — **zeitgleich liefen meine Tests in einer Arbeitskopie (Last)**; Prozess beendet, Datei allein 127/127. Lehre: während eines Ship-Gates keine eigenen Testläufe. Lauf 3 grün.

## wg-v128 — Sammel-Release aus acht Cloud-PRs (20.11., live `d8c4a6e`, Gate 110/110, Vercel success, `npm run betrieb` grün)

**Was:** S1 (tote Schlüssel, Sprachlecks) + S2 (Prüfnetz `i18n-roh.mjs` gegen rohe deutsche Texte) · W4 (zentrale Wortlaut-Tabelle `test/_finden.mjs`) · A1 (axe-core, 30 Abschnittsköpfe: `role="heading"` auf den Titel, Knopf nicht mehr im Überschriftennamen; PR 6 genommen, PR 5 doppelt gebaut und geschlossen — PR 6 deckte zusätzlich Onboarding, PIN, Dialog und einen Selbsttest ab) · A3 Vorlese-Protokoll · B2 Restore-Probe (Werkzeug) · B3 Regeltest · B4 Abhängigkeiten + `engines.node` 22.x · G5 Teil 1 (Karten starten bei Deckkraft .75).

**Wie:** alle acht Zweige in eine Arbeitskopie gemergt (Skript: `sw.js`/`firebase.json`/`ship.mjs` immer HEAD, Gate-Einträge von Hand), Vorlese-Dateien nach A1 neu geschrieben, volle Regression 105/105 vor dem Ship.

**Was schiefging:**
- Ship-Lauf 1: `vorlesen_v134` 8 rot — **CRLF**: die Vergleichsdateien kamen beim Windows-Checkout (`core.autocrlf`) mit CRLF an, das Protokoll hat LF; in der Arbeitskopie (vom Skript geschrieben) war alles LF, daher Regression grün. → `.gitattributes` `test/vorlesen/*.txt eol=lf` + Normierung im Vergleich. Dazu `gutachten2_b` W5 (G7-Wackler).
- Ship-Lauf 2: `vorlesen_v134` „mehr" rot — das Protokoll enthielt die Testserver-URL **mit Port** (geschrieben auf 8101, Gate auf 8099) → Normierung auf `http://LOKAL`. `gutachten2_c3` F8d nur parallel rot (6,3 statt ≤ 6 px).
- Coordinator-Frage „beeinflusst G5 `gutachten2_b`?": auf v128-Stand zweimal allein 127/127 — kein Einfluss erkennbar.
- **Nach dem Ship den Hilfszweig `v128-lokal` gelöscht → GitHub schloss sechs PRs (15–20), die ihn als Basis hatten.** Zweig wiederhergestellt, PRs neu geöffnet, Basis auf `main`. Lehre: vor dem Löschen eines Zweigs `gh pr list --base <zweig>` prüfen.

**Offen:** Restore-Probe live braucht den WG-Code (liegt bewusst nur in der Vercel-Env und auf den Geräten) → torbe. *(Erledigt 20.11., s. v129.)*

## wg-v129 — G7 + Offline + G5 Teil 2 + Bedienung + EN-Texte (20.11., live `d262817`, Gate 115/115, Vercel success, `npm run betrieb` grün)

**Was (sieben Cloud-PRs):** G7 — die Ruckel-Ursache auf langsamen Geräten war die Weichzeichnung (`backdrop-filter: blur`) hinter jedem Blatt: der Compositor rechnete sie bei jeder Bewegung über das ganze Fenster neu (Desktop ohne GPU 54 → 17 ms je Bild); weg, Abdunkelung dunkel .70 → .76, hell .35 → .42 · Offline — Funkloch-Start fällt nach 4 s auf die gespeicherte App zurück (vorher > 40 s weiße Seite), ein abgebrochenes Update löscht den alten Cache nicht mehr · G5 Teil 2 — Tab-Inhalt per `useDeferredValue` (Klick→Bild 4× CPU 112 → 32 ms) · axe bei 320 px / Sehr groß / Englisch + 2 Funde · Bedienung (Einkaufsliste vor Vorrat unter 1024 px, Betrag mit Minus abgelehnt statt still positiv, Schnell-Zeile versteht „1.234,56") · EN-Wörterbuch · stabile Ruckel-Messung (festes 60-Hz-Raster, PR 22).

**Entscheidung:** Hintergrund hinter Blättern jetzt scharf statt weich (Bild vorher/nachher hell + dunkel angesehen). Das Blatt hebt sich weiter klar ab; in Hell ist der Hintergrund lesbar. Für die Flüssigkeit auf Toms/Torbens Handy angenommen; zurückdrehbar in `.overlay::before`.

**Wie:** Integrationszweig, Merge-Skript hält `firebase.json`/`ship.mjs`/Doku zentral; **`sw.js` diesmal mit PR-Inhalt** (Offline-Logik!), nur die `CACHE`-Zeile zentral — das alte Skript hätte die Offline-Änderung still verworfen. Ein Konflikt (`gutachten2_b` Importe aus W4 + PR 22). Wörterbuch nach drei EN-PRs ohne doppelte Schlüssel. Volle Regression 110/110 vor dem Ship.

**Was schiefging:**
- PR 23 (auf PR 19 gestapelt) und PR 25 (Gate 39 → 14 min) nicht mit hinein: PR 25 lagert die Gate-Liste nach `scripts/gate-liste.mjs` aus, `abnahme.mjs regression` liest sie aber aus `ship.mjs` → wäre mit „Keine Gate-Dateien" ausgestiegen. Kommt mit Anpassung in v130.
- PR 22 bekam nach dem Merge noch einen Fix aus der Cloud (W5 rechnete einen Stau hoch) — Tests-only, in v130 nachziehen.
- **Restore-Probe live (B2):** mein Lauf wurde vom Schutz auf dem Rechner blockiert (Geheimnis aus Vercel holen) — nicht umgangen. torbe lief es selbst; dabei vier Fehler im Ablauf: (1) `vercel.ps1` per Execution Policy gesperrt → `vercel.cmd`; (2) Vercel gibt „sensible" Variablen beim `env pull` **leer** aus → Skript fragt den Code verdeckt ab; (3) die Maskierung mit leerem Suchtext setzte `***` zwischen jedes Zeichen; (4) das Werkzeug fragte `/api` auf Firebase Hosting (404) statt Vercel (403 bei falschem Code). Dazu Node-„Assertion failed" bei Fehler-Exit (offene fetch-Verbindungen) → `exitCode` statt `exit()`. **Ergebnis 20.11.: Sicherung (10 h alt, 16 vorhanden) unverändert eingelesen, Listen und Summen = Live (Haushalt 39 Posten).** Startskript jetzt im Repo: `scripts/restore-live.ps1`.

## wg-v130 — Bedienung 2 + schnelleres Gate (20.11., live `621da6d`, Gate grün, Vercel success, `npm run betrieb` grün)

**Was:** PR 23 „Bedienung 2" (Bearbeiten startet beim Betrag, Rückgängig nach dem Ausgabe-Assistenten, Personen vor Geburtstagen; Test `bedienung_b`) · PR 25 (JSX-Cache vorwärmen, Gate-Liste als EINE Quelle `scripts/gate-liste.mjs` für ship, CI und abnahme, CI in 4 Jobs) · PR 22-Nachfix (Rückruf-Bündel nach Stau nicht zum Sprung hochrechnen, Tests).

**Wirkung:** volle Regression lokal 44 → 23 min (3 Arbeiter). **Neue Testdateien jetzt nur noch in `scripts/gate-liste.mjs` eintragen**, nicht mehr in `ship.mjs`.

**Was schiefging:**
- PR 25 hätte `abnahme.mjs regression` still leer laufen lassen (Liste per Regex aus `ship.mjs`) — vorher gesehen, auf `import('./gate-liste.mjs')` umgestellt. Die Liste im PR stammte vom v127-Stand: sechs neuere Tests (v129/v130) von Hand ergänzt, Mengenvergleich alt ⊆ neu geprüft (110 → 113, nichts verloren).
- `grow_haus_v116` H4 rot (8 Folgefehler): PR 23 lässt Bearbeiten beim Betrag starten, der Test klickte noch einmal „Weiter" vor dem Preisfeld. Bewusste Änderung → Test nachgezogen.

## wg-v131 — Sicherheit (21.11., live `186142a`, API `ac28457`, Gate grün, Vercel success, `npm run betrieb` grün)

**Was (Cloud-PR 15, Befund in `docs/BEFUND-SICHERHEIT.md`):** WG-Code für die Sicherungen im POST-Body statt in der URL (URLs landen in Zugriffsprotokollen); der alte GET-Weg bleibt für noch nicht neu geladene Geräte · ICS-Abo: Steuerzeichen/einzelne `\r` neutralisiert, UID gesäubert, kaputte Daten ausgelassen (keine eingeschleusten `URL:`/`VALARM`-Zeilen im Kalender aller Geräte) · Code-/Token-Vergleiche zeitkonstant (`sameStr`) · `/api/notify` legt für unbekannte Codes keinen Zähler mehr an (vorher anonymer Datenmüll unter `sv/…/rl`). Test `sicherheit_api` 22.

**Reihenfolge:** erst `main` pushen → Vercel-Deploy abwarten → live geprüft (POST falscher Code 403, alter GET 403, Preflight 204, notify mit fremdem Code ohne Zähler) → dann `ship.mjs` fürs Hosting. Rückfallplan war ein Revert-Commit.

**Was schiefging:** Mein erster Push wurde vom Schutz auf dem Rechner blockiert — die Freigabe kam nur über den Koordinator, nicht direkt von torbe; nicht umgangen, torbe gab am 21.11. direkt frei („ok weiter"). Live-Smoke des Ship meldete wieder „zeigt v130" (CDN ~1 min hinterher), Nachprüfung zeigte v131.

## wg-v132 — Benachrichtigungen in der Gerätesprache (S3) (21.11., live `3241d97`, API `49add1c`, DB-Regeln mit `--rules`, Vercel success, `npm run betrieb` grün)

**Was (Cloud-PR 3):** Push-Texte des Servers zentral in `api/_texte.js` (de/en), jedes Abo trägt `lang` (DB-Regel: nur `de`|`en`), `cron`/`evening` gruppieren die Geräte je Sprache; fehlt `lang` (alte Abos) → Deutsch. Test `push_en_v127` 20.

**Reihenfolge:** Vercel zuerst (der Server versteht `lang`, alte Abos laufen auf Deutsch weiter), dann Hosting + Regeln in einem `ship.mjs --rules` — die neue App schreibt `lang` erst, wenn die Regel es erlaubt.

**Was schiefging:** Regression einmal rot nur durch `gutachten2_c3` F8d unter Last (6,4 statt ≤ 6 px), allein 35/35. Live-Smoke wieder zu früh (CDN).

**Offen:** echter Test-Push auf Englisch → torbe (Gerät auf Englisch stellen, Benachrichtigungen neu einschalten, damit das Abo `lang: en` bekommt).

## CI unter Linux grün (21.11., `ba92b2c`, nur Tests)

**Was:** Die CI war seit v131 nur noch an zwei Festwerten rot: `g8_folge_v125` Blatthöhe 405 statt 406, `g2_schmal_v124` Haushalt-Zeile 106 statt 85 (eine Zeile mehr) und Growbox 176 statt 177. Ursache: Die Vorher-Werte waren unter Windows gemessen; Linux rendert dieselbe Schriftdatei 1 px anders und bricht die erste Haushalt-Zeile früher um. **Lösung:** Sollwerte je Plattform (`process.platform`), die Prüfung bleibt „unverändert gegenüber vorher". Verworfen: pauschale ±-Toleranz (hätte den 21-px-Umbruch nicht gedeckt bzw. echte Änderungen verschluckt).

**PR 26** (F8k/F8l pauschal 10 px) geschlossen: überholt durch PR 22 (60-Hz-Raster, F8k begründet 8 px, mit Gegenprobe). PR 27 (dasselbe Linux-Thema mit Toleranz) ebenfalls geschlossen. **Offen:** `gutachten2_c3` F8d wackelt lokal unter paralleler Last (6,1–6,4 px bei Grenze 6), allein grün — bei weiterem Auftreten gezielt mit Gegenprobe nachziehen.


## wg-v133 — G7 Fund 2: Abhaken im Putzplan ohne Ruck auf langsamen Geräten (22.11., live `d13d6fc`, Gate grün, Vercel success)

**Befund:** `gutachten2_c3` F8l (zwei eigene Aufgaben, zweiter Tipp nach 450 ms) war nach den v129-Fixes unter CPU 4× weiter rot: Tempowechsel 10,8 px je Bild. Spur Bild für Bild (neu: `WG_SPUR=1`): ungebremst endet das Zuklappen der ersten Aufgabe weich (−117,5 → −122), gebremst mit **einem 10,8-px-Satz direkt in den Stillstand** — die CSS-Animation `schattenAb` startete wegen eines langen Bildes ~50 ms später, der feste 630-ms-Zeitgeber nahm den Schatten trotzdem pünktlich weg.

**Fix:** Nach 630 ms prüft der Zeitgeber, ob die Animation des Schattens noch läuft (`getAnimations()`), und entfernt ihn erst nach ihrem `finished` (höchstens 400 ms Nachfrist, damit ein hängendes Bild nie einen Schatten stehen lässt). Verworfen: Zeitgeber länger stellen (verschiebt nur die Grenze, verzögert den Tausch auch auf schnellen Geräten).

**Belege:** CPU 4× vorher F8l rot (10,8 px) = Gegenprobe, nachher 35/35, Zuklappen −111 → −117,6 → −121,1 → −122. Volle Regression 115/115.

## wg-v134 — Bedienung: Kachelwand, Tippflächen, Namensfeld (23./24.11., live `94bd34a`, Gate grün, Vercel success, CI grün — torbe: „autonom fertig werden")

**Entschieden nach Messung (offene Punkte aus `docs/BEDIENUNG-DURCHLAUF-20-11.md`):**
- **#7 Kachelwand auf Heute:** 4 Kacheln, sortiert nach Nutzung je Gerät (`wg_wz_nutzung`, lokal, Sortierung nur beim Laden — nichts wandert unter dem Finger), Rest hinter „Weitere Werkzeuge (N)"; alle Kacheln bleiben im DOM (Such-Sprung, Nebenwirkungen). Haushalt & Co. unverändert. Test `kachelwand_v134` 26, Gegenprobe rot. Umsetzer in Arbeitskopie; Alt-Tests `kacheln`, `start_v113`, `knoepfe_v125`, Vorlese-Protokoll „heute" bewusst nachgezogen (Hilfsfunktion `kachelwandAuf` in `test/_heute.mjs`).
- **#10 Tippflächen Einkaufszeile:** gemessen per `elementFromPoint` vom Mittelpunkt: Kreis 38×40, × 40×50, Laden-Chip 64×38 → unsichtbare Trefferflächen (`::after`) auf ≥ 44; erst `-9px` am Kreis ergab nur 42 (Rand/Rundung), `-10px` = 44. Wirkt auf alle `.chk-btn`/`.del-btn`.
- **B3 Namensfeld:** eigenes Profil mit gestrichelter Unterlinie, beim Fokus durchgezogen (Mint); fremde, schreibgeschützte ohne. Test `bedienung_c_v134` 12, Gegenprobe 7 rot.
- **#9 Growbox-Standard:** bewusst gelassen — die Einrichtung fragt schon; „aus" als Standard hätte Geräten ohne gespeicherte Wahl die Growbox genommen (Falle „Voreinstellung ist keine Wahl").

**Was schiefging:** Mein erster Mess-Seed für die Einkaufsliste griff nicht (leere Liste) → Einträge über das echte Eingabefeld angelegt (sowieso der ehrlichere Weg). Ein Kommentar im neuen Werkzeug `abschnitt.mjs` enthielt selbst `*/` und brach die Datei. Ship lief nach Sitzungsende (Nutzungslimit) durch und wurde am 24.11. nachgeprüft.

## wg-v135 + wg-v136 — große Fehlersuche (24.11., live `deb877d` bzw. `1b4ffe4`, Gate grün, Vercel success — torbe: „autonom weiter, große Fehlersuche")

**Vorgehen:** drei Prüfer (Geld-Logik, Sync/Offline, Darstellung/Sprache), nur lesend, jeder Fund mit Beleg (Code-Stelle + Nachrechnung, Playwright-Probe oder Bild); jeder Fund vom Hauptloop selbst nachgeprüft. 31 Funde, Status + offene Entscheidungen in `docs/FEHLERSUCHE-24-11.md`.

**v135 (Logik/Sync):**
- **Sync S1:** Eingaben vor dem Erst-Read gingen mit leerer Diff-Basis raus = die GANZE lokale Liste → Partner-Änderungen überschrieben, Partner-Löschungen zurück. Jetzt sammeln bis zum Erst-Read (`erstRead`), Replay gegen `wg_confirmed`.
- **Sync S2:** zwei Offline-Sitzungen hintereinander → die zweite überschrieb `wg_pending`, die Änderung der ersten ging verloren. `persistPending` behält `prevPending` bis zum Erst-Read.
- Mitbewohner-Wechsel bei Saldo 0 mit offenen Posten jetzt gesperrt; `growCalc` zählt nur Pflanzen aktueller Personen; Budget 80/100 % in Cent (App + Cron).
- Tests: `sync_v135` 9 (Gegenprobe 5 rot), `mehr` X1b–X1d. Nachgezogen: `sync` B1 (erwartete Senden vor dem Erst-Read), `rotate` A9 (Attrappe beantwortet den Erst-Read der neuen Verbindung nur per `fire()`).

**v136 (Darstellung, 320 px + Sehr groß, alles unter `data-eng-xs`):** Übersicht-Summe per Container-Query statt abgeschnitten, Ausgleichszeilen Name oben/Betrag darunter; Growbox-Anteile untereinander (Stepper erreichbar); Hinweiskarten mit Knopf: Text min. 9em, Knopf rutscht darunter; Personen-Name volle Breite; Komma-Leerzeichen im Putzplan; „1 Eintrag". Test `schmal_v136` 216 (Gegenprobe 30 rot). Nachgezogen: `gutachten2_a` G2b (Anteile jetzt untereinander), Vorlese-Protokoll Putzplan (Komma).

**Was schiefging:** Mein erster Regressionslauf lief, während ich im selben Arbeitsbaum Fixes schrieb (Ergebnis wertlos, wiederholt). Ship v135 Lauf 1: GitHub „Internal Server Error" beim Push → Release-Commit lokal zurückgenommen (`reset --soft`, `sw.js` zurück), neu ausgeliefert. Ship v136 Lauf 1: G2b rot (s. oben). `mehr.mjs` liest keine `WG_URL` → dort keine saubere Gegenprobe (X1c/X1d am alten Stand ohnehin nicht lauffähig). Schönheitsfehler offen: Σ-Symbol der Ausgleichskarte sitzt bei 320 px mittig statt oben.

## wg-v137 — Entscheidungen aus der Fehlersuche (24.11., live `33f6456`, Gate grün, Vercel success)

torbe 24.11.: „1. ja mach das. 2. vorher abrechnen lassen bzw einfach erst ab da mit einbeziehen wo er beitritt".

- **Neuzugang zählt erst ab Einzug:** Anteil an einem Haushalt-Posten nur unter den Personen, die am Postendatum schon da waren (`joined` ≤ Datum; ohne `joined` = schon immer da; niemand → alle wie bisher). Die Rechnung stand an **acht Stellen** in der App (`price/users.length`: Salden, Abrechnung, „je €x", Monatsbericht, Jahresblatt, Übersicht, Heute) — jetzt eine Regel `hsTeiler`/`hsAnteil`, der Server hat dieselbe (`hsAnteilServer`, zwei Stellen immer zusammen ändern). Gewählt statt „vorher abrechnen erzwingen", weil es nichts blockiert und alte Anteile unverändert lässt.
- **Wochen-Push** rechnet Haushalt + Growbox in einem Betrag wie die App (`myBalance`), Etikett „Offen:" statt „Haushalt:".
- Tests: `mehr` X1e, `cron_alltag` 16b/16c. Alt-Test `torben.mjs` (nicht im Gate) hängt im Einrichtungs-Assistenten — unabhängig, nur notiert.

## wg-v138 — Kurzansicht /kurz, Party/Besuch raus (gebaut 27.11., live 15.12. `256d500`, Gate grün, Vercel success, betrieb grün)

- **Kurzansicht** `/kurz` (lokal `?kurz=1`): vier große Kacheln (Mein Saldo über `myBalance`, Mein Putzdienst, Einkaufsliste, offene Aufgaben) + Müllzeile; Tipp öffnet den Bereich, „Alles ›" die ganze App, unten „‹ Kurzansicht" zurück. Eigenes Manifest `manifest-kurz.json` + Symbole (`icon-kurz.svg`, `scripts/icons.mjs`), damit das Home-Bildschirm-Symbol „WG Kurz" heißt und nach /kurz startet. Ohne eingerichtetes Gerät fällt sie auf die normale App zurück; Einladungslink `/kurz?join=<Code>` unter Mehr → Kurzansicht. Hosting-Rewrite + no-cache für `/kurz` in `firebase.json`. Offline: SW liefert für jede Navigation die gespeicherte App-Hülle, Kacheln zeigen den letzten Stand + Hinweiszeile. Test `test/kurz.mjs` (50 Prüfungen).
- **Party/Besuch** aus der Belegung entfernt (torbe 27.11.); alte Einträge dieser Art werden in Belegung und Kalender ausgeblendet, nicht gelöscht.
- **Was schiefging:** Gebaut im Thread „Kurzansicht für Mitbewohner" am 27.11.; der zweite Ship-Lauf starb mit der Sitzung (Rechner offline), die Arbeit lag drei Wochen ungesichert und unausgeliefert im Arbeitsbaum. Beim Nachholen am 15.12. wurde das Gate rot in **zwei Tests, die am Kalender hingen**: im Dezember/Januar klappt der Jahresrückblick von selbst auf (`vorlesen_v134` sah eine Überschrift statt der Zeile, `schrift_v125` fand die `.jahr-zeile` nicht). Beide laufen jetzt mit fester Uhr (15. Juni 10:00, `page.clock.setFixedTime` + Daten relativ dazu). Andere Jahresrückblick-Tests (`alltag`, `hier_v112`, `optik_v117`) waren grün.
- Lehre: Ein Ship, der nicht mit `EXIT 0` endet, hinterlässt fertige Arbeit nur im Arbeitsbaum — beim nächsten Sitzungsstart zuerst `git status` gegen den Live-Stand halten.
