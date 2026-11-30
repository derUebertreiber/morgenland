# Aufbau und Spielregeln

## Module

`content.mjs` enthält die Spieldaten. Stabile IDs verbinden Ressourcen, Rezepte, Forschung und Projekte. Die IDs sind Teil der Spielstände und sollten bei Inhaltsänderungen erhalten bleiben.

`engine.mjs` kennt weder DOM noch Browser-Speicher. Funktionen erhalten einen Zustand; Aktionen und Simulationsschritte verändern ihn direkt. Die Oberfläche ruft diese Funktionen auf und speichert den resultierenden Zustand.

`app.mjs` verwaltet Navigation, Filter, Kaufmenge und geöffnete Ansichten unabhängig vom eigentlichen Spielstand. Die globale Suche navigiert zu denselben Ansichten wie die normalen Schaltflächen. HTML-Vorlagen verwenden ausschließlich die mitgelieferten Spieldaten und geprüfte Zahlen aus dem Zustand; importierte freie Texte werden nicht gerendert.

## Produktion

Ein Simulationsschritt dauert eine Sekunde. Gebäude teilen verfügbare Eingaben proportional. Ihre Ausgaben stehen am Ende des Schritts bereit und können im folgenden Schritt weiterverarbeitet werden.

Volle Ausgabelager begrenzen die Arbeit und damit den Verbrauch. Pausierte Betriebe verbrauchen nichts. Mehrere Hersteller teilen freien Lagerplatz proportional. Bei mehreren knappen Eingaben ist die Verteilung konservativ: Reservierte Mengen werden im selben Schritt nicht nochmals verteilt.

`advance` bewahrt Bruchteile einer Sekunde im Zustand. Viele kleine Aufrufe ergeben dadurch denselben Fortschritt wie ein zusammengefasster Aufruf. Die Nachberechnung ist auf acht Stunden begrenzt.

Die angezeigte tatsächliche Bilanz stammt aus einem Simulationsschritt auf einer Kopie des Zustands. Die Volllastbilanz ignoriert Eingabemangel und volle Lager. Sie zeigt damit Versorgungsdefizite, die durch stillstehende Betriebe verdeckt werden könnten. Projektzeiten sind Schätzungen bei unverändertem Nettofluss.

## Kosten und Lager

Gebäudekosten steigen je bereits gebautem Exemplar um den Faktor 1,16. Sammelkäufe berechnen die Einzelpreise nacheinander und werden vollständig oder gar nicht ausgeführt.

Die Basiskapazität wächst mit dem Weltfortschritt. Jede Zentrallagerstufe multipliziert sie mit 1,7; individuelle Ressourcenlager verdoppeln ihre jeweilige Kapazität. Ausbaukosten werden aus der aktuellen Kapazität berechnet, damit sie vor dem Ausbau lagerbar sind.

## Speicherung

Der aktive Schlüssel in `localStorage` lautet `morgenland.save.v2`. Das Speicherformat verwendet kompakte Felder:

| Feld                  | Inhalt                                  |
| --------------------- | --------------------------------------- |
| `r`                   | Ressourcenmengen nach ID                |
| `b`                   | Gebäudeanzahl nach ID                   |
| `tech`                | Abgeschlossene Forschungen              |
| `stage`               | Anzahl abgeschlossener Projekte         |
| `storage`, `stores`   | Zentraler und individueller Lagerausbau |
| `paused`              | Pausierte Gebäudetypen                  |
| `elapsed`, `fraction` | Simulierte Weltzeit und Sekundenrest    |
| `savedAt`             | Zeitpunkt der letzten Speicherung       |
| `pins`                | Gemerkte Ressourcen                     |
| `log`                 | Abschlusszeiten der Projekte            |

`parseSave` validiert Werte, Grenzen und bekannte IDs. Version 1 wird übernommen; frühere Lagerstufen werden in zusätzliche Basiskapazität umgerechnet. Der dritte frühere Projektabschluss öffnet die Rostroten Höhen.

Vor Migration, Import und Neustart werden nach Möglichkeit separate lokale Sicherungen angelegt. Nicht lesbare gespeicherte Daten werden nicht automatisch überschrieben. Kann der Browser nicht speichern, zeigt die Oberfläche einen Fehler und verweist auf den Dateiexport.

Neuere Speicherereignisse aus anderen Tabs ersetzen ältere lokale Schnappschüsse ohne erneute Offline-Berechnung. Gleichzeitiges Spielen in mehreren Tabs ist dennoch nicht als Mehrspielerbetrieb gedacht.

## Gestaltung

Eine helle, warme Fläche und gedämpftes Grün tragen die Oberfläche. Die Navigation bleibt sichtbar; Ressourcen stehen links und auf schmalen Bildschirmen hinter einer eigenen Schaltfläche. Das aktuelle Projekt ist überall oben erreichbar.

Gebäude und Forschung verwenden Zeilen mit Trennlinien. Vorrat, Kosten, Betriebszustand und Aktion stehen vor erklärenden Details. Aufklappbare Abschnitte behalten ihren Zustand und Tastaturfokus während der laufenden Aktualisierung. SVG-Symbole ergänzen Textbeschriftungen. Systemschriften vermeiden externe Anfragen.

## Einstiegshilfe und Orientierung (0.4)

`guidance.mjs` leitet nächste Schritte, Betriebszustände und Tutorial-Fortschritt aus dem Spielstand ab. Die Funktionen lesen den Zustand ausschließlich; Simulation und Speicherschema bleiben unverändert. Bei einer nicht produzierenden Zutat verfolgt der Hinweis die Kette bis zu einem konkreten Produzenten. Eine pausierte Quelle wird vor einem zusätzlichen Neubau vorgeschlagen.

`morgenland.tutorial.v1` ist ein separater `localStorage`-Schlüssel mit den Werten `offer`, `active`, `skipped` oder `completed`. Ohne vorhandenen Spielstand erscheint ein freiwilliges Angebot. Bestehende Spielstände starten ohne Angebot. Die Wahl überlebt einen Neuladevorgang und wird nicht in Spielstandexporte eingebettet. Auf einem anderen Browser kann die Hilfe erneut über das Hilfemenü geöffnet werden.

Die fünf Meilensteine werden aus Gebäuden, Forschung, Projektfortschritt und laufender Nahrungsproduktion erkannt. Ein Klick auf einen Erklärungsschritt vergibt keine Ressourcen und setzt keine Spielziele als erledigt. Eine aktive Hilfe bleibt beim Wechsel der Ansicht erhalten. Nach einem Bau, einer Forschung oder einem Projektabschluss führt sie zum aktuellen Schritt zurück. Eine beendete Hilfe taucht nicht ungefragt erneut auf.

Die Einzelansicht eines Gebäudes zeigt den Bauknopf und passende manuelle Sammelaktionen direkt. Die Forschungsnavigation kann eine einzelne Technologie öffnen; „Nächste Schritte“ zeigt nur Forschungen mit erfüllten Freischaltvoraussetzungen. Die Ressourcenansicht unterscheidet fehlende Eingaben, leere Vorräte, volle Lager und ungedeckten Bedarf bei Volllast. Die Kette bevorzugt vorhandene aktive Produzenten und zeigt deren Zustand, Mengen pro Sekunde und direkte Gebäudelinks.

Verifikation der Einführung: 19 automatisierte Tests einschließlich v1-Migration, v2-Roundtrip, schreibgeschützter Auswertung und Tutorial-Einstellungen. Ein vor dem Update im Browser gespielter v0.3.1-Stand wurde vor und nach Neuladen exportiert und verglichen: Gebäude, Forschung, Projektstufe, Lagerstufen, Pausen, Merkliste und Log blieben erhalten; Vorräte und Zeit entwickelten sich regulär weiter. Die ursprüngliche Exportdatei wurde unverändert behalten. Desktop- und schmale Browseransichten ergänzen diese technischen Prüfungen; sie ersetzen keinen Nutzertest auf einem physischen Telefon.

## Mehrsprachigkeit (0.5)

`i18n.mjs` verwaltet die aktive Sprache (`de` oder `en`), Browser-Sprachauflösung und Textersetzung. `translations.mjs` enthält den englischen Katalog; die vollständigen deutschen Quelltexte dienen als Schlüssel und als Rückfall, falls ein neuer Schlüssel noch nicht übersetzt wurde. Nummerierte Platzhalter (`{0}`, `{1}`) erlauben unterschiedliche Satzstellungen, etwa „Baue {0}“ und „Build {0}“. Werte werden in einem einzigen Durchlauf eingesetzt; eingesetzte Inhalte werden nicht erneut als Platzhalter interpretiert. HTML-Vorlagen verwenden weiterhin ausschließlich interne Inhalte und geprüfte Zahlen.

Die Sprachpräferenz liegt unter `morgenland.language.v1`, getrennt von `morgenland.save.v2` und dem Tutorial-Schlüssel. Eine gültige gespeicherte Auswahl hat Vorrang. Andernfalls wird die Browser-Sprachliste von vorne nach hinten auf `de` beziehungsweise `en` geprüft; regionale Varianten wie `de-AT` und `en-US` werden erkannt. Ohne unterstützte Browsersprache wird Englisch verwendet. Ist der Speicher gesperrt, funktioniert die Auswahl für die laufende Sitzung und eine Meldung erklärt die begrenzte Dauer.

`content.mjs` versieht ausschließlich lesbare Felder (`name`, `short`, `desc`, `unlocks`, `reward` und Gruppennamen) mit Gettern. Sie liefern die Übersetzung zum Zeitpunkt des Zugriffs. Ressourcen- und Gebäude-IDs, Rezeptdaten, Kosten, Freischaltungen und Objektidentitäten ändern sich nicht. Sprache wird nicht in Spielstände exportiert; das bestehende Speicherformat bleibt Version 2. Die Simulation erhält dieselben Werte in beiden Sprachen.

`app.mjs` initialisiert die Sprache vor dem Laden und Anzeigen des Spielstands. Statische Textknoten und beschriftende Attribute aus `index.html` werden einmal registriert und anschließend an Ort und Stelle aktualisiert. Das erhält Eingabefelder und Ereignisbehandlung. Live-Ansichten rufen `tr` beim Rendern auf. Beim Wechsel werden Filterbeschriftungen neu aufgebaut, ihre Werte bleiben erhalten; Ansicht, Kaufmenge, offene Details und Tutorial-Modus bleiben ebenfalls erhalten. Suchbegriffe bleiben als Eingabe erhalten. Der Suchkatalog wird beim Suchen aus den aktuell übersetzten Inhalten erzeugt, sodass etwa „Taukollektor“ beziehungsweise „Dew Collector“ funktioniert. `html.lang`, Seitentitel, Metabeschreibung, Platzhalter und zugängliche Beschriftungen werden mit umgestellt. Bereits sichtbare alte Kurzmeldungen werden geschlossen, Speichermeldungen in der neuen Sprache angezeigt.

`format.mjs` verwendet `de-DE` beziehungsweise `en-GB` für Zahlen sowie passende Kurzformen für Millionen und Zeitangaben. Feste Mengen in Tutorialtexten sind Teil der Übersetzung und verwenden die zugehörigen Dezimalzeichen.

### Weitere Texte und Sprachen ergänzen

Neue dynamische Texte mit `tr('Deutscher Quelltext', ...werte)` ausgeben und den englischen Eintrag in `translations.mjs` ergänzen. Ganze Sätze mit Platzhaltern bevorzugen, damit Übersetzungen die Wortstellung ändern können. Neue statische Beschriftungen müssen ebenfalls im Katalog stehen; die Registrierung erkennt Textknoten und `aria-label`, `placeholder`, `title` sowie die Metabeschreibung. Spieldaten brauchen nur die vorhandenen lesbaren Felder: deren Getter übernehmen die Übersetzung automatisch. Schlüssel und Anzahl der Platzhalter müssen in beiden Sprachen übereinstimmen.

Für eine dritte Sprache sind ein eigener vollständiger Katalog, ein Eintrag in `supportedLanguages`, die Katalog- und Locale-Auswahl in `i18n.mjs`, passende Kurzformen in `format.mjs` und eine Option in `index.html` zu ergänzen. Die deutsche Ausgangsfassung bleibt verfügbar. Danach Katalogabdeckung, Zahlenformate, alle Spielansichten und die schmale Darstellung prüfen.

### Prüfung

`tests/i18n.test.mjs` prüft Sprachauflösung, Vorrang der manuellen Wahl, Platzhalter, vollständige Inhaltsübersetzung, sofortige Namenswechsel, sprachunabhängige Spielstände und Simulation, Hinweise, Tutorial und Zahlen-/Zeitformate. Die bestehenden Regel- und Migrationstests bleiben unverändert. Der Kampagnentest prüft weiter alle 14 Projekte mit regulärer Produktion.

Die Browserprüfung verwendet ein getrenntes, temporäres Chrome-Profil. Sie umfasst den ersten Tutorial-Bau mit echten Schaltflächen, beide Sprachen, Neuladen der Auswahl, späte Inhalte, Hilfedialog, Suche, Filter und offene Details, Spielstandfelder sowie blockierten lokalen Speicher. Layouts werden bei 320, 390, 768, 1024 und 1440 Pixeln geprüft. Das sind Desktop-Browserprüfungen mit emulierten Ansichtsgrößen, keine Abnahme auf einem physischen Telefon oder in Safari/Firefox.

## Außenposten und Lieferungen (0.6)

Nach Projekt 14 öffnet sich das Versorgungsnetz. Der bisherige Zustand bleibt die Heimat;
`network` ergänzt das Format v2 um zwei mögliche Außenposten, eigene Lager und Betriebe,
Projektfortschritt sowie maximal acht Lieferrouten je Außenposten. Forschung wird geteilt.
Ein Wiederaufbauprojekt schaltet die zweite Basis frei. Alte Kampagnenfelder und IDs bleiben erhalten.
Fehlendes `network` wird als leeres Netz ergänzt; ungültige vorhandene Netzwerkdaten werden
abgelehnt statt verworfen. Vor der ersten Übernahme eines alten Browserstands wird unter
`morgenland.backup.before-expansion` eine unveränderte Sicherung abgelegt. Scheitert diese
Sicherung, bleibt automatisches Speichern gesperrt. Dateiexporte enthalten das gesamte Netz.

`expansion.mjs` enthält Regeln und Validierung, `expansion-view.mjs` die Oberfläche.
Die gemeinsame Produktionsroutine simuliert auch lokale Betriebe. Bergbaustandorte verdoppeln
Erz/Kupfer und benötigen 0,2 Nahrung pro aktiver Mine und Sekunde; das Flusstal verdoppelt
Wasser/Nahrung. Baukosten stammen aus dem lokalen Lager. Gründung, Routen und Lager-/Transportausbau
werden von der Heimat bezahlt. Energie und Wissen werden nicht transportiert.

Jede Route besitzt einen Transporter mit 100, 250 oder 500 Einheiten Laderaum und einem
60-Sekunden-Frachtzyklus. Abfahrt bucht den Vorrat ab und speichert die Ladung. Mindestvorräte,
Zielbestand und bereits unterwegs befindliche Ladung begrenzen Abfahrten. Bei Ankunft wird
nur verfügbarer Lagerplatz gefüllt; der Rest bleibt ohne Verlust im Fahrzeug. Pause verhindert
neue Abfahrten, stoppt aber keine laufende Fahrt. Richtung/Rohstoff können nur ohne Ladung
geändert werden. Die für das Wiederaufbauprojekt benötigten Rücklieferungen werden sichtbar
reserviert, auch bei vollem Heimatlager; spätere Lieferungen gehen ins reguläre Lager.

Alle Basen und Fahrzeuge werden im selben Sekundentakt simuliert, einschließlich des bestehenden
Achtstundenlimits. Die Formularansicht bleibt während einer geöffneten Routeneinstellung stabil.
Die Ressourcenleiste gehört weiterhin zur Heimat; lokale Vorräte und Produktionsraten stehen im
Versorgungsnetz. Frachteingänge sind einzelne Lieferungen, keine dauerhafte Produktionsrate.

Tests decken alte v1/v2-Spielstände, additive Migration, Fracht in laufenden Fahrten, volle Lager,
Mindestvorräte, konkurrierende Routen, Pause, ungültige Importe, Standortwahl, Zweitbasis und
Online-/Offline-Gleichheit ab. Der Kampagnentest spielt alle ursprünglichen Projekte und beide
Außenposten mit regulär erzeugten Ressourcen. `MORGENLAND_CAMPAIGN_EXPORT` kann optional den
alten Kampagnen-Endstand für eine getrennte Browserprüfung exportieren.

## Rohstoffnavigation und mobile Produktion (0.6.1)

Die Produktionsansicht startet mit einem gruppierten Verzeichnis der bereits sichtbaren
Ressourcen. Die Suche berücksichtigt Rohstoff- und Produzentennamen. Ein Eintrag öffnet
die vorhandene Ressourcenansicht mit allen verfügbaren Produzenten; spätere Gebäude,
Verbraucher und ausführliche Bilanzen bleiben separat aufklappbar. Die bisherige vollständige
Gebäudeliste bleibt über einen Ansichtswechsel erreichbar, einschließlich ihrer Filter.
Regionale Bauempfehlungen und „Alle Gebäude ansehen“ öffnen diese Liste direkt.

Ein natives, nach Ressourcengruppen gegliedertes Auswahlfeld erlaubt den direkten Wechsel.
Seine Optionen werden nur bei geänderten Freischaltungen oder Sprache ersetzt, damit ein
geöffnetes Auswahlmenü während Simulationsticks stabil bleibt. Suchfeld und Auswahl liegen
außerhalb des sekündlich erneuerten Inhalts. Ansichtsmodus und Suchtext sind reiner UI-Zustand;
Simulation, Speicherformat und gespeicherte Fortschritte ändern sich nicht.

Auf schmalen Ansichten führt die Schaltfläche „Ressourcen“ direkt ins Verzeichnis. Produktions-
und Rohstoffansichten lassen Projektbanner und gemerkte Ressourcen weg, damit Bauaktionen
früher erreichbar sind. Projekte bleiben in Übersicht und Welt zugänglich. Wesentliche
Bedienelemente sind mindestens 44 CSS-Pixel hoch; Eingaben verwenden mindestens 16 Pixel.

Geprüft wurden 320, 390, 768 und 1440 CSS-Pixel ohne horizontalen Seitenüberlauf.
Die Browserprüfung umfasst Holzsammler/Forststation, Kauf eines Sammlers, Erhalt nach Neuladen,
Wechsel zu Wasser, Suche nach Betriebsnamen, leere Suchergebnisse und Zurücksetzen, die
vollständige Gebäudeliste und den Sprachwechsel zu Englisch. Safari prüfte den Kauf und
Neuladen bei 390 Pixeln; die weiteren Größen wurden im integrierten Browser geprüft.
Dies ist keine Prüfung auf einem physischen Smartphone. Alle 38 automatisierten Tests
(einschließlich älterer Spielstände und Außenposten) sowie die Formatprüfung bestanden.

## Rohstoffkategorien in Außenposten (0.6.2)

`networkView(state, selectedBase, baseProduction)` erhält zusätzlich rein flüchtigen UI-Zustand.
Jede Basis merkt ihren Ansichtsmodus und ausgewählten Rohstoff separat während der Sitzung.
Die Simulation, das Speicherformat v2 und die vorhandene Migrationssicherung bleiben unverändert.
Kategorien entstehen aus den erlaubten Standortbetrieben (Erzeugnisse, Zutaten und Baukosten),
vorhandenen Vorräten und Lieferrouten. Dadurch bleibt notwendiger Nachschub auch bei null Vorrat
auffindbar. Ungültige Auswahlwerte fallen auf das Verzeichnis zurück.

Die Detailansicht verwendet `localState`, das lokale Lagerlimit und den lokalen Produktionsbericht.
Produzenten und Verbraucher sind strikt auf `sites[id].buildings` begrenzt; der zusätzliche
Nahrungsverbrauch der Minen wird bei den Verbrauchern berücksichtigt. Importressourcen ohne
Produzenten erhalten einen Lieferhinweis. Lagerausbau und Liefereinstellungen bleiben über
Sprungschaltflächen erreichbar. Produktion steht vor der aufklappbaren Gesamtbestandsliste,
dem Wiederaufbauprojekt und den Transporten. Der mobile Ressourcenknopf öffnet die Kategorien
der aktiven Basis, während er in der Heimat weiterhin deren Verzeichnis öffnet.

Die eigentlichen Bau- und Pauseaktionen nutzen unverändert `networkAction` und tragen weiter
die konkrete Basis-ID und Gebäude-ID. Beim Wechsel der Kategorien wird kein Spielstand verändert.
Während ein natives Rohstoff-Auswahlfeld fokussiert ist, bleibt es im DOM; nur der lokale
Produktionsinhalt wird aktualisiert. Dadurch schließen Simulationsticks das Auswahlmenü nicht,
und lokale Vorräte sowie Kaufmöglichkeiten bleiben aktuell. Geöffnete Routenformulare behalten
den bisherigen Schutz vor einem automatischen Austausch ihrer Eingaben.

Zwei zusätzliche Regressionstests prüfen Standortfilter, Aktionsziele, lokale Vorräte, beide
Sprachen, Importrohstoffe bei null Bestand, Minenverbraucher und unveränderte Spielstanddaten.

Die Browserprüfung mit getrenntem lokalem Teststand umfasst den Bau eines Holzsammlers in
der Bergbausiedlung und einer Forststation im Flusstal, getrennte Gebäudezahlen nach Neuladen,
den lokalen Ressourcenknopf, Kategorien und vollständige Standortlisten, Sprachwechsel,
weiterlaufende Bestandsanzeigen bei fokussiertem Picker sowie den Erhalt offener Lieferformulare.
320, 390, 768 und 1440 CSS-Pixel wurden ohne horizontalen Seitenüberlauf im integrierten
Browser geprüft, einschließlich Deutsch/Englisch und 48 Pixel hoher Bauknöpfe auf dem Handy.
Alle 40 automatisierten Tests und die Formatprüfung bestanden. Ein physisches Telefon wurde
nicht geprüft.
