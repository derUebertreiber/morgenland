# Morgenland

Ein ruhiges Aufbauspiel im Browser. Aus einer verlassenen Pumpstation entsteht ein Versorgungsnetz: Wasser sammeln, Betriebe bauen, Rohstoffe verarbeiten und neue Gebiete erschließen.

**[Jetzt spielen](https://deruebertreiber.github.io/morgenland/)**

Keine Installation, keine Anmeldung. Der Spielstand wird lokal im Browser gespeichert.

## Das Spiel

- Deutsch und Englisch, jederzeit direkt im Kopfbereich umschaltbar
- 24 Ressourcen und 46 Gebäudetypen mit mehrstufigen Produktionsketten
- Sieben Regionen, 22 Forschungen und 14 Wiederaufbauprojekte
- Zentrallager, einzelne Ressourcenlager und Sammelkäufe
- Nach der Kampagne: Bergbausiedlung und Flusstal mit eigenen Betrieben und Lagern
- Automatische Lieferrouten mit Mindestvorrat, Zielbestand und ausbaubarem Laderaum
- Bis zu acht Stunden Offline-Fortschritt
- Spielstände als Datei sichern und auf einem anderen Gerät laden

Beginne mit Schrott und einem Taukollektor. Ein Sammelposten übernimmt anschließend die Schrottversorgung. Forschung und Wiederaufbauprojekte öffnen weitere Produktionsmöglichkeiten.

Klicke auf eine Ressource, um ihre Hersteller, Verbraucher und Produktionskette zu sehen. Die Suche mit **Cmd+K** beziehungsweise **Ctrl+K** findet auch Gebäude, Forschung und Regionen.

## Sprache / Language

Oben im Spiel kannst du zwischen **Deutsch** und **English** wechseln. Beim ersten Besuch wird die erste unterstützte Sprache deiner Browser-Sprachliste verwendet; ohne passenden Eintrag startet das Spiel auf Englisch. Eine manuelle Auswahl hat Vorrang und bleibt in diesem Browser gespeichert.

Die Übersetzung umfasst Navigation, alle Ressourcen, Gebäude, Forschungen, Regionen, Projekte, Tagebuch, Einstiegshilfe, Suche und Meldungen. Zahlen und Zeitangaben passen sich der gewählten Sprache an. Du kannst während des Spielens wechseln, ohne neu zu laden. Spielfortschritt und die Einstellung der Einstiegshilfe bleiben erhalten.

**English:** Choose **English** in the selector at the top of the game. The entire game, tutorial and help are available in English. Your preference is saved in this browser, separately from your progress. You can switch languages at any time.

## Einstiegshilfe

Beim ersten Besuch kannst du die optionale Starthilfe wählen oder das Spiel selbst entdecken. Fünf Schritte begleiten dich von der ersten Wasserproduktion bis zum Gewächshaus. Die Hilfe erkennt bereits erledigte Schritte und lässt sich jederzeit über **Hilfe & Spielstand → Einstiegshilfe öffnen** wieder aufrufen.

Bestehende Spielstände bekommen keine ungefragte Tour. Die Einstellung der Hilfe wird getrennt vom Spielfortschritt gespeichert. Starten, Beenden oder Wiederöffnen der Hilfe verändert weder Vorräte noch Gebäude.

Die nächsten Schritte führen direkt zum benötigten Gebäude oder zur einzelnen Forschung. Gebäude zeigen einmalige Baukosten und laufende Ein-/Ausgaben getrennt. In der Kettenübersicht stehen die aktuellen Betriebszustände; spätere Hersteller bleiben zunächst eingeklappt.

## Produktion auf dem Handy

Unter **Produktion → Nach Rohstoff** findest du eine kompakte, durchsuchbare Rohstoffliste.
Wähle beispielsweise **Holz**: Holzsammler und Forststation stehen gemeinsam mit ihren
Bauknöpfen direkt in der Detailansicht. Über **Rohstoff wechseln** gelangst du zum nächsten
Material. Bilanz, Verbraucher und Produktionskette lassen sich bei Bedarf aufklappen;
das passende Lager steht darunter. **Alle Gebäude** öffnet weiterhin die vollständige
Liste mit Suche, Filtern und Kaufmenge.

Version 0.6.1 vergrößert mobile Bedienflächen und rückt die Betriebe vor die ausführlichen
Bilanzen. Die Änderung betrifft die Oberfläche; Spielstände, Vorräte, Basen und Routen
verwenden unverändert das vorhandene Speicherformat.

Ab Version 0.6.2 gilt dieselbe Auswahl auch im **Versorgungsnetz**: Basis auswählen und unter
**Betriebe vor Ort → Nach Rohstoff** beispielsweise Holz öffnen. Im Flusstal erscheinen
Holzsammler und Forststation, in der Bergbausiedlung der dort verfügbare Holzsammler.
Vorrat, Produktionsrate und Baukosten stammen dabei aus der ausgewählten Basis. **Alle Gebäude**
zeigt weiterhin sämtliche Betriebe dieses Standorts. Rohstoffe ohne lokale Herstellung
verweisen auf Lieferungen; Verbraucher und alle lokalen Vorräte lassen sich aufklappen.
Die Schaltfläche **Ressourcen** bleibt innerhalb der gerade geöffneten Basis.

## Nach dem Archiv: weitere Basen

Öffne nach „Das Archiv der Zukunft“ das **Versorgungsnetz**. Wähle Bergbausiedlung oder Flusstal
und bezahle die Gründung aus deiner Heimat. Ein Startpaket und zwei automatische Routen sind enthalten.
Baue vor Ort eine Eisenmine und Schmelzhütte beziehungsweise drei Gewächshäuser. Gelieferte
Versorgung und zurückgebrachtes Material erfüllen das neue Wiederaufbauprojekt; sein Abschluss
öffnet den zweiten Standort. Die Heimat, Forschung und alle bisherigen Fortschritte bleiben erhalten.

Zusätzliche Routen liefern beispielsweise Holz oder Ziegel für den Ausbau. Mindestvorräte bleiben
am Start, der Zielbestand begrenzt Lieferungen. Volle Ziellager lassen Fahrzeuge mit ihrer Fracht
warten. Die ersten Rücklieferungen sind für das Wiederaufbauprojekt reserviert. Energie und Wissen
werden vor Ort erzeugt beziehungsweise über die gemeinsame Forschung genutzt.

## Lokal spielen

Das Spiel verwendet HTML, CSS und JavaScript-Module. Es hat keine Laufzeitabhängigkeiten und benötigt keinen Build-Schritt.

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory docs
```

Danach [localhost:4173](http://localhost:4173) öffnen. Ein HTTP-Server ist nötig; das direkte Öffnen der HTML-Datei reicht für JavaScript-Module nicht aus.

## Entwickeln

Für die Tests wird Node.js 22 oder neuer benötigt. Prettier ist ausschließlich ein Entwicklungswerkzeug für einheitliche Formatierung.

```sh
npm ci
npm test
npm run format:check
npm run test:campaign
```

`npm run format` formatiert die Dateien. `npm run dev` startet denselben lokalen Python-Server wie oben.

| Pfad                                     | Aufgabe                                                      |
| ---------------------------------------- | ------------------------------------------------------------ |
| `docs/content.mjs`                       | Ressourcen, Gebäude, Forschung und Projekte                  |
| `docs/engine.mjs`                        | Simulation, Aktionen und Spielstandprüfung                   |
| `docs/app.mjs`                           | Ansichten, Bedienung und lokale Speicherung                  |
| `docs/guidance.mjs`                      | Nächste Schritte, Engpasshinweise und Tutorial-Fortschritt   |
| `docs/i18n.mjs`, `docs/translations.mjs` | Sprachwahl, Übersetzungskatalog und statische Beschriftungen |
| `docs/format.mjs`                        | Zahlen und Zeitangaben                                       |
| `docs/world.mjs`, `docs/icons.mjs`       | Verbindungsübersicht und Symbole                             |
| `docs/style.css`                         | Gestaltung und mobile Ansichten                              |
| `tests/`                                 | Regeltests und vollständiger Kampagnendurchlauf              |

Details zu Produktionsregeln und Speicherung stehen in [ARCHITECTURE.md](ARCHITECTURE.md).

## Veröffentlichung

GitHub Pages veröffentlicht den Ordner `docs` aus dem Branch `main`. Änderungen werden nach dem Push automatisch übernommen. Der Ordner heißt wegen dieser GitHub-Pages-Konvention `docs`; er enthält die direkt ausführbaren Quelldateien des Spiels.

## Spielstände

Der Speicher ist an Browser und Website-Adresse gebunden. Vor einem Umzug von einer anderen Adresse unter **Spielstand → Spielstand sichern** exportieren und auf der neuen Seite über **Spielstand laden** importieren. Ein Wechsel der Adresse übernimmt den alten Stand nicht automatisch.

Versionen 0.2 bis 0.6 verwenden dasselbe Speicherformat. Version 0.6 ergänzt alte Stände um ein zunächst leeres Versorgungsnetz und legt vor der ersten Speicherung eine lokale Sicherung an. Alte Spielstände aus Version 0.1 werden beim Laden migriert. Es gibt keine Cloud-Synchronisierung. Am zuverlässigsten läuft das Spiel in einem einzelnen Tab.

## Tests und Grenzen

Die Regeltests prüfen unter anderem Produktionsengpässe, volle Lager, Pausen, Kaufkosten, Offline-Berechnung und ältere Spielstände. Der Kampagnentest durchläuft alle 14 Projekte und den Wiederaufbau beider Außenposten mit regulärer Produktion. Er belegt die Erreichbarkeit des Endes; er ersetzt keinen Langzeit-Spieltest durch Menschen.

Die Spielidee ist von Incremental Games wie [Space Company](https://sparticle999.github.io/SpaceCompany/) inspiriert. Morgenland verwendet eine eigene Wiederaufbauwelt, eigene Regeln und eigene Grafiken.
