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
