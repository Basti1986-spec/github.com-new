# XAG Trend Consensus – Silber-Indikator für Binance

Ein Trendfolge-Indikator **nur für Silber** (`BINANCE:XAGUSDT.P`, Perpetual-Future), entwickelt und getestet auf echten Binance-Kursdaten.

| Datei | Zweck |
|---|---|
| `XAG_Trend_Consensus_Indikator.pine` | Der Indikator: Signale, Konsens-Band, Stop-Linien, Dashboard, Positionsgrößen-Rechner, Alarme |
| `XAG_Trend_Consensus_Strategie.pine` | Dieselbe Logik als `strategy()`, um die Ergebnisse im TradingView-Strategietester nachzuprüfen |
| `research/backtest.py` | Reproduzierbarer Backtest: lädt die Daten selbst aus dem Binance-Archiv |

## Einrichtung in TradingView

1. Chart öffnen: **`BINANCE:XAGUSDT.P`**, Zeitrahmen **4 Stunden** – oder kleiner, z. B. **15 Minuten**. Die Signale werden immer aus 4h berechnet (Einstellung „Signal-Zeiteinheit“), ohne Repainting. Auf dem 15m-Chart siehst du dieselben Trades, nur feiner aufgelöst.
2. Pine-Editor → Inhalt von `XAG_Trend_Consensus_Indikator.pine` einfügen → *Zum Chart hinzufügen*.
3. In den Einstellungen unter *Risiko-Management* deine Kontogröße und dein Risiko pro Trade eintragen (Standard: 1 %).
4. Alarme: *Alarm erstellen* → Bedingung „XAG Trend Consensus“ → „XAG Alle Signale“ (oder „Any alert() function call“ für JSON-Nachrichten an einen Bot).

## So funktioniert die Strategie

1. **Trend-Konsens (−100 % … +100 %)**: 12 Supertrends (ATR-Länge 10/14/20 × Faktor 3,5/4/4,5/5) stimmen über die Trendrichtung ab. Kein einzelner, zufällig gut passender Parameter: Das Signal kommt aus dem ganzen Bereich, in dem die Strategie stabil funktioniert.
2. **Einstieg**: Der Konsens kreuzt **+50 %** (Long) bzw. **−50 %** (Short), **und** die Volatilität expandiert (ATR14 / ATR100 > 0,9). Der Filter vermeidet Einstiege in toten Seitwärtsphasen.
3. **Ausstieg**: Der Konsens kreuzt **0** (die Mehrheit der Supertrends hat gedreht) **oder** der Notfall-Stop bei 3,5 × ATR wird erreicht.
4. Signale gelten erst bei **geschlossener Kerze**. Es gibt kein Repainting.

Das Profil ist typisch für Trendfolge: viele kleine Verluste (der größte bisher −4,4 %), wenige große Gewinne (bis +21 %). Das System ist sowohl long als auch short profitabel und hängt deshalb nicht nur von fallenden Silberpreisen ab.

## Backtest-Ergebnisse (4h, 0,05 % Gebühr + 0,02 % Slippage je Seite, 1× Hebel)

| Markt | Zeitraum | Trades | Trefferquote | Profit-Faktor | Rendite | Max. Drawdown* |
|---|---|---|---|---|---|---|
| **Silber XAGUSDT.P** | Jan–Dez 2026 | 18 | 67 % | 5,5 | **+103 %** (mit echtem Funding: +118 %) | ca. −17 % |
| Gold XAUUSDT.P (Gegenprobe) | Jan–Dez 2026 | 22 | 59 % | 2,6 | +27 % | ca. −11 % |
| Gold PAXGUSDT (Gegenprobe) | 2022–2026 | 76 | 50 % | 2,9 | +185 % | ca. −13 % |

\* Drawdown einschließlich nicht realisierter Verluste in offenen Trades.
Gold (PAXG) war **in jedem einzelnen Jahr** positiv: 2022 +15 %, 2023 +9 %, 2024 +6 %, 2025 +32 %, 2026 +62 %.

### Warum ich diesen Ergebnissen traue

- **Validierung über mehrere Märkte**: Silber-Perps gibt es bei Binance erst seit Januar 2026. Deshalb musste jede Regel zusätzlich auf Gold funktionieren, mit über 4 Jahren Daten. Regeln, die nur auf Silber funktionierten (z. B. RSI-Pullbacks, Orderflow-Filter), habe ich verworfen.
- **Stabile Parameterbereiche statt Bestwerte**: Supertrend-Faktoren 3,5–5 und alle ATR-Längen sind auf allen Märkten profitabel. Beim Volatilitätsfilter funktionieren alle getesteten Varianten (Länge 50/100/200, Schwelle 0,8–1,2).
- **Stresstests**: Auch mit **dreifachen Gebühren** bleibt die Strategie profitabel (Silber PF 4,7). Sie funktioniert auch auf 3h und 6h. 4h ist optimal; 2h ist zu verrauscht.
- **Die Pine-Logik ist verifiziert**: Eine Python-Nachbildung des Indikators (inklusive TradingViews ATR-Berechnung) liefert dieselben 18 Silber-Trades wie der Backtest.
- **Echtes Funding** aus dem Binance-Archiv ist berücksichtigt: Bei Silber zahlten Longs im Schnitt etwa 0,05 % pro Tag, Shorts haben es erhalten.

## Ehrliche Einschränkungen – bitte lesen

- **18 Silber-Trades sind statistisch wenig.** Die Gegenprobe auf Gold stützt das Ergebnis, garantiert aber nichts. Vergangene Ergebnisse sind keine Garantie für zukünftige Gewinne.
- **Ein PF von 5,5 bei Silber wird so nicht bleiben.** 2026 war ein extremes Trendjahr (105 → 43 USD). Realistischer für die Zukunft ist ein PF zwischen 1,5 und 3, wie bei Gold über mehrere Jahre.
- Trendfolge hat **Durststrecken**: In Seitwärtsphasen (z. B. August–September 2026) folgen mehrere kleine Verluste hintereinander. Wer dann aussteigt, verpasst den nächsten großen Trend.
- **Hebel vorsichtig einsetzen.** Mit 1 % Risiko pro Trade und dem 3,5-ATR-Stop berechnet das Dashboard die Positionsgröße. Ein Hebel über 3× ist bei Silber gefährlich.
- Der TradingView-Strategietester berücksichtigt **kein Funding** und füllt bei der nächsten Kerzeneröffnung. Kleine Abweichungen zu diesen Zahlen sind normal.

## Warum es keine eigenständige 15-Minuten-Strategie gibt

Ich habe auf 15m gezielt gesucht (Silber 2026, Gegenprobe Gold) und alles verworfen:

| Ansatz | Ergebnis nach Gebühren |
|---|---|
| 15m-Einstiege in Richtung des 4h-Trends (RSI, Donchian, Supertrend, EMA; 30 Varianten) | alle Profit-Faktoren unter 1,0 |
| Ausbrüche aus der Eröffnungsspanne (US-, Europa- und Asien-Session) | Profit-Faktor 0,3–0,8, also Verlust |
| 4h-Signal, aber Einstieg erst bei einem 15m-Rücksetzer | schlechter als sofort einzusteigen |

Vor Kosten gibt es auf 15m nur eine winzige Kante (Profit-Faktor ca. 1,1). Die Gebühr von 0,14 % pro Trade entspricht etwa der Hälfte einer typischen 15m-Kerze bei Silber und frisst die Kante komplett auf. Gewinn entsteht erst, wenn man Trends über Tage und Wochen hält. Deshalb nutzt der Indikator auf dem 15m-Chart die 4h-Signale. Getestet: Auf dem 15m-Chart entstehen dieselben 18 Silber-Trades, Profit-Faktor 5,0 und +98 %.

## Backtest selbst ausführen

```bash
pip install pandas numpy
python3 research/backtest.py
```

*Keine Anlageberatung. Der Handel mit gehebelten Futures kann zum Totalverlust führen.*
