const test = require('node:test'), a = require('node:assert/strict'), E = require('../engine.js');
const flach = (n, p = 100) => Array.from({ length: n }, (_, i) => [i, p, p + 1, p - 1, p]);

test('Ausbruch: Einstieg erst zur nächsten Eröffnung, Stop 1,5 ATR', () => {
  const k = flach(80); k.push([80, 100, 104, 100, 103]);
  let r = E.strategie(k);
  a.equal(r.order, 'kauf'); a.equal(r.trades.length, 0); a.equal(r.offen, null);
  const atr = r.atr; k.push([81, 105, 106, 104.5, 105]);
  r = E.strategie(k);
  a.equal(r.offen.ein, 105); a.ok(Math.abs(r.offen.stop0 - (105 - 1.5 * atr)) < 1e-9);
});
test('Kurslücke unter den Stop wird zur schlechteren Eröffnung abgerechnet', () => {
  const k = flach(80); k.push([80, 100, 104, 100, 103], [81, 105, 106, 104.5, 105], [82, 90, 91, 89, 90]);
  const t = E.strategie(k).trades[0];
  a.equal(t.aus, 90); a.ok(t.r < -4);
});
test('Short ist das Spiegelbild von Long', () => {
  const k = flach(80); k.push([80, 100, 100, 96, 97], [81, 95, 95.5, 94, 95]);
  const r = E.strategieShort(k);
  a.equal(r.offen.ein, 95); a.ok(r.offen.stop0 > 95);
});
test('Challenge: Ziel, Drawdown, 3 Positionsverstöße', () => {
  const T = (s, r) => ({ start: s, pfad: [[r, Math.min(r, 0)]] }), o = { risiko: 1, ziel: 8, dd: 6 };
  a.equal(E.challenge([T(1, 9)], 0, 10, o).aus, 'ziel');
  a.equal(E.challenge([T(1, 5), T(2, -6)], 0, 10, o).aus, 'dd');
  a.equal(E.challenge([T(1, -1), T(2, -1), T(3, -1)], 0, 10, o).aus, 'mpl');
  a.equal(E.challenge([T(1, 1)], 0, 10, o).aus, 'offen');
  a.equal(E.challenge([T(1, 9)], 2, 10, o).n, 0);
});
const basis = { start: 100000, stand: 100000, boden: 94000, riskPct: 0.6, mplPct: 1, wandPct: 0.6, richtung: 1, ein: 45000, stop: 43000, ppp: 1, schritt: 0.001, kosten: 0.001 };
test('Ticket: Größe inkl. Kosten bleibt unter dem Budget', () => {
  const t = E.ticket(basis); a.ok(t.ok); a.ok(t.risiko <= 600 && t.risiko > 595); a.equal(t.einheiten, 0.287);
});
test('Ticket: exakt 1 % ist schon ein Verstoß', () => {
  const t = E.ticket({ ...basis, kosten: 0, einheiten: 0.5 }); a.equal(t.pct, 1); a.equal(t.ok, false);
});
test('Ticket: falsche Stop-Seite und zu kleiner Puffer', () => {
  a.equal(E.ticket({ ...basis, richtung: -1 }).ok, false);
  a.equal(E.ticket({ ...basis, stand: 94900, offenRisiko: 400 }).ok, false);
});
test('Konto: Boden zieht erst nach Tagesschluss nach und fällt nie', () => {
  const k = { start: 100000, ziel: 8, dd: 6, mpl: 1 };
  const T = [{ ende: '2026-12-01', pnl: 3000 }, { ende: '2026-12-02', pnl: -1000 }];
  let r = E.konto(k, T, [], '2026-12-01'); a.equal(r.boden, 94000);
  r = E.konto(k, T, [], '2026-12-03'); a.equal(r.boden, 97000); a.equal(r.stand, 102000); a.equal(r.verstoesse, 1);
  r = E.konto(k, T, [{ tag: '2026-12-02', stand: 101900 }], '2026-12-03'); a.equal(r.stand, 101900);
});
test('Statistik trennt Plan von Bauchgefühl', () => {
  const s = E.statistik([{ pnl: 200, risiko: 100, plan: true }, { pnl: -100, risiko: 100, plan: false }]);
  a.equal(s.pf, 2); a.equal(s.avgR, 0.5); a.equal(s.ohne.summe, -100); a.equal(s.serie, 1);
});
