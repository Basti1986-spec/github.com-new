# WC-Finder Deutschland

Web-App mit Karte der öffentlichen Toiletten in Deutschland.

- Suche per Ort oder Standort, Liste nach Entfernung, Fußweg-Route in Google Maps
- Filter: kostenlos, rollstuhlgerecht, Wickeltisch, 24 Stunden (zeigt nur Einträge, bei denen die Angabe in OpenStreetMap steht)
- Kein Build, kein Server, kein API-Key

## Starten
`python3 -m http.server` im Ordner, dann http://localhost:8000. Online: auf einen statischen Hoster mit HTTPS legen, z. B. GitHub Pages (die Standortabfrage braucht HTTPS).

## Daten
Toiletten kommen live aus OpenStreetMap (Overpass API) für den sichtbaren Kartenausschnitt, die Ortssuche von Nominatim. Fehlt eine Toilette, kann sie jeder auf openstreetmap.org eintragen. Private Toiletten sind ausgeblendet. Nahe der Grenze erscheinen auch Toiletten im Nachbarland.

Die Dienste sind kostenlos, aber für kleine Nutzung gedacht. Bei vielen Nutzern braucht die App eigene Daten- und Kartenserver.
