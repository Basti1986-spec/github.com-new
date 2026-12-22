// Baut markt.js: letzte Kerzen je Markt plus alle Test-Trades für den Challenge-Rechner.
// Aufruf: python3 werkzeug/holen.py && node werkzeug/bauen.js
const fs = require('fs'), path = require('path'), E = require('../engine.js');
const H = JSON.parse(fs.readFileSync(path.join(__dirname, 'hist.json')));
const r2 = x => Math.round(x * 100) / 100, kerzen = {}, varianten = {};
for (const s in H) kerzen[s] = H[s].slice(-320);
for (const n of [2, 3]) {
  const t = Object.keys(H).flatMap(s => E.strategie(H[s], { ...E.REGELN, nachlaufAtr: n }).trades);
  t.sort((a, b) => a.start - b.start);
  varianten[n] = t.map(x => [x.start, x.pfad.map(p => p.map(r2))]);
}
const ende = Math.min(...Object.values(H).map(k => k[k.length - 1][0]));
fs.writeFileSync(path.join(__dirname, '../markt.js'), 'window.MARKT=' + JSON.stringify({ ende, kerzen, varianten }) + ';\n');
console.log('markt.js bis', new Date(ende * 864e5).toISOString().slice(0, 10));
