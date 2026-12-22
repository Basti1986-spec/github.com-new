# Prop-Pilot

Tägliches Cockpit für eine Prop-Trading-Challenge. Eine Seite, kein Server, keine Anmeldung.

- **Heute:** sagt in einem Satz, was zu tun ist (Signal, Stop nachziehen, Schluss für heute, nichts).
- **Konto:** Abstand zur nachlaufenden Drawdown-Grenze und zum Ziel.
- **Signale:** 55-Tage-Ausbruch, nur Long, auf BTC, ETH, SOL, BNB, XRP und Gold (PAXG).
- **Trade prüfen:** Positionsgröße inklusive Kosten, mit Regelprüfung.
- **Journal:** Trades, Ergebnis nach Plan und aus eigenen Ideen getrennt.
- **Chance:** aktueller Kontostand, durchgespielt an Kursen seit 2019.

## Starten

`index.html` im Browser öffnen oder über GitHub Pages ausliefern. Die Kurse kommen direkt von Binance.
Ohne Verbindung nutzt die Seite die Schlusskurse aus `markt.js` und zeigt deren Datum.
Trades bleiben im Browser. Sie werden nie in dieses Repository geschrieben.

## Entwickeln

```
node --test                                            # Tests des Rechenkerns
python3 werkzeug/holen.py && node werkzeug/bauen.js    # markt.js mit neuen Kursen bauen
```

`engine.js` ist der Rechenkern (Browser und Node), `app.js` die Oberfläche.

Rechenhilfe, keine Anlageberatung. Es werden keine Orders gesendet.
