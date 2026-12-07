# Was geht?

Web-App. `index.html` ist das dunkle Design (schwarz/moosgrün, Feed-Stil), `klassisch.html` die frühere rote Fassung. Die App, die zeigt, was im gewählten Umkreis **gerade geöffnet** hat: Essen, Freizeit, Sport, Besorgungen. Sie wertet Bewertungen aus und gibt einen Top-Tipp mit Begründung. Extra-Tab: **lustige Bewertungen** aus der Umgebung.

## Funktionen
- Standort per GPS oder Ort eintippen, Umkreis 0,5–50 km
- 4 Themenbereiche mit 32 Kategorien plus „Gemerkt“ und „Lustige Bewertungen“ (Döner, Pizza, Burger, Sushi, Café, Eis, Kino, Bar, Bowling, Escape Room, Schwimmbad, Badesee, Therme, Bouldern, Park, Supermarkt, Späti, Apotheke, Tankstelle …)
- Filter „nur jetzt offen“; Parks, Badeseen u. Ä. gelten als jederzeit zugänglich
- Was-geht-Score: Sterne (nach Anzahl gewichtet), Stimmung der Bewertungstexte, Entfernung, verbleibende Öffnungszeit
- Themen-Auswertung pro Ort (+ Geschmack, + Service, − Wartezeit …) und das beste Zitat
- Sortierung, Sternefilter (ab 4,0 / 4,5), „Überrasch mich“, Route in Google Maps
- Liste oder Karte (Leaflet + OpenStreetMap, nummerierte Nadeln passend zur Liste)
- Merkliste („Gemerkt“) mit aktuellem Öffnungsstatus beim Öffnen
- Ortsvorschläge beim Tippen, zuletzt gesuchte Orte als Schnellwahl
- Öffnungszeiten der ganzen Woche, Teilen-Knopf
- Countdown „Schließt in X Min.“ aktualisiert sich jede Minute
- Verständliche Fehlermeldungen (ungültiger Key, API nicht aktiviert, keine Abrechnung, Kontingent)
- Lustige Bewertungen: Heuristik (Kopfkino-Wörter, BRÜLLEN in Großbuchstaben, „kurz & vernichtend“, Sterne passen nicht zum Text, Vergleiche wie „als hätte …“)

## Datenquellen (in den Einstellungen wählbar)
| Quelle | Kosten | Bewertungen | Hinweis |
|---|---|---|---|
| Google Places API (New) | Freikontingent, danach kostenpflichtig | ja (max. 5 pro Ort) | eigener API-Key nötig |
| OpenStreetMap (Overpass) | gratis | nein | Öffnungszeiten aus OSM, teils lückenhaft |
| Beispieldaten | – | erfunden | nur zur Vorschau |

### Google API-Key einrichten
1. console.cloud.google.com → Projekt anlegen → Abrechnung aktivieren
2. „Places API (New)“ aktivieren
3. Anmeldedaten → API-Schlüssel erstellen → auf **HTTP-Referrer** (deine Domain) und **Places API (New)** beschränken
4. In der App: Einstellungen → Google → Key eintragen (bleibt nur im Browser gespeichert)

## Online stellen
Alle Dateien des Ordners (index.html, sw.js, manifest.webmanifest, Icons) auf einen beliebigen statischen Hoster legen, z. B. GitHub Pages oder Netlify Drop (Ordner per Drag & Drop hochladen). Auf dem Handy: „Zum Startbildschirm hinzufügen“ → läuft wie eine App.
Standort-Abfrage braucht HTTPS.

## Grenzen
- Google liefert pro Ort nur 5 Bewertungen, die lustigen Bewertungen kommen also aus dieser Auswahl.
- Die Textauswertung ist regelbasiert (Deutsch/Englisch), kein KI-Modell.
