// Rechenkern: läuft unverändert im Browser und in Node (Tests, Datenbau).
// Kerze = [tag, open, high, low, close], tag = Tage seit 1.1.1970 (UTC).
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Engine = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const REGELN = { hoch: 55, tief: 20, atr: 20, stopAtr: 1.5, nachlaufAtr: 2, kosten: 0.001 };

  // Wilder-ATR, wie ta.atr() in TradingView
  function atr(k, n) {
    const out = new Array(k.length).fill(null);
    let sum = 0;
    for (let i = 0; i < k.length; i++) {
      const [, , h, l] = k[i], pc = i ? k[i - 1][4] : null;
      const tr = pc == null ? h - l : Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
      if (i < n) { sum += tr; if (i === n - 1) out[i] = sum / n; }
      else out[i] = (out[i - 1] * (n - 1) + tr) / n;
    }
    return out;
  }
  function max(k, bis, n) { let m = -Infinity; for (let j = bis - n; j < bis; j++) m = Math.max(m, k[j][2]); return m; }
  function min(k, bis, n) { let m = Infinity; for (let j = bis - n; j < bis; j++) m = Math.min(m, k[j][3]); return m; }

  // Nur-Long-Ausbruch auf Tageskerzen. Entscheidungen nur mit abgeschlossenen Kerzen,
  // Ausführung zur nächsten Eröffnung, Stop innerhalb des Tages (mit Kurslücken).
  function strategie(k, R = REGELN) {
    const A = atr(k, R.atr), trades = [];
    let p = null, order = null;
    for (let i = 0; i < k.length; i++) {
      const [tag, o, h, l, c] = k[i];
      if (order === 'kauf' && !p) {
        const a = A[i - 1];
        p = { start: tag, ein: o, dist: R.stopAtr * a, stop: o - R.stopAtr * a, best: o, pfad: [] };
        p.stop0 = p.stop;
      } else if (order === 'raus' && p) { zu(o, tag, 'Kanal'); }
      order = null;
      if (p) {
        if (l <= p.stop) zu(Math.min(o, p.stop), tag, p.stop > p.stop0 ? 'Nachlauf' : 'Stop');
        else {
          p.pfad.push([rr(c), rr(l)]);
          p.best = Math.max(p.best, h);
          p.stop = Math.max(p.stop, p.best - R.nachlaufAtr * A[i]);
          if (i >= R.tief && c < min(k, i, R.tief)) order = 'raus';
        }
      }
      if (!p && i >= R.hoch && c > max(k, i, R.hoch)) order = 'kauf';
    }
    function rr(x) { return (x - p.ein - R.kosten * Math.abs(p.ein + x)) / p.dist; }
    function zu(x, tag, grund) {
      const r = rr(x);
      p.pfad.push([r, r]);
      trades.push({ start: p.start, ende: tag, ein: p.ein, aus: x, r, grund, pfad: p.pfad });
      p = null;
    }
    const n = k.length - 1, hoch = max(k, k.length, R.hoch), a = A[n];
    return { trades, offen: p, order, tag: k[n][0], kurs: k[n][4], atr: a, hoch, tief: min(k, k.length, R.tief) };
  }

  // Short = Long auf gespiegelten Kursen. Ergebnis wieder in echten Preisen.
  function spiegeln(k) { return k.map(([t, o, h, l, c]) => [t, -o, -l, -h, -c]); }
  function strategieShort(k, R = REGELN) {
    const r = strategie(spiegeln(k), R), f = x => x && { ...x, ein: -x.ein, aus: -x.aus, stop: -x.stop, stop0: -x.stop0, best: -x.best };
    return { ...r, trades: r.trades.map(f), offen: f(r.offen), kurs: -r.kurs, hoch: -r.tief, tief: -r.hoch };
  }

  // Spielt ein Prop-Konto ab Tag `s` durch. trades: nach start sortiert, mit pfad [[schlussR, tiefR], ...].
  // Vorsichtig gerechnet: Die Drawdown-Grenze gilt auch innerhalb des Tages, und alle
  // Tagestiefs treffen gleichzeitig ein. Nachgezogen wird sie nur zum Tagesschluss.
  function challenge(trades, s, ende, o) {
    const { risiko, ziel, dd, mpl = 1 } = o;
    let fix = o.stand || 0, spitze = Math.max(o.spitze || 0, fix), i = 0, n = 0, mv = 0, akt = [];
    while (i < trades.length && trades[i].start < s) i++;
    for (let d = s; d <= ende; d++) {
      while (i < trades.length && trades[i].start === d) {
        if (!o.maxOffen || akt.length < o.maxOffen) { akt.push(trades[i]); n++; }
        i++;
      }
      let c = fix, l = fix; const rest = [];
      for (const t of akt) {
        const x = t.pfad[d - t.start];
        c += x[0] * risiko; l += x[1] * risiko;
        if (d - t.start === t.pfad.length - 1) {
          fix += x[0] * risiko;
          if (x[0] * risiko <= -mpl) mv++;
        } else rest.push(t);
      }
      akt = rest;
      if (Math.min(l, c) <= spitze - dd) return { aus: 'dd', tage: d - s + 1, n };
      if (mv >= 3) return { aus: 'mpl', tage: d - s + 1, n };
      if (c >= ziel) return { aus: 'ziel', tage: d - s + 1, n };
      spitze = Math.max(spitze, c);
    }
    return { aus: 'offen', tage: ende - s + 1, n };
  }

  function quote(trades, von, bis, ende, o, schritt = 5) {
    const z = { ziel: 0, dd: 0, mpl: 0, offen: 0 }, tage = [];
    let n = 0;
    for (let s = von; s <= bis; s += schritt) {
      const r = challenge(trades, s, ende, o);
      z[r.aus]++; n++;
      if (r.aus === 'ziel') tage.push(r.tage);
    }
    tage.sort((a, b) => a - b);
    const fertig = n - z.offen;
    return { n, fertig, ...z, quote: fertig ? z.ziel / fertig : null, median: tage[tage.length >> 1] ?? null, p80: tage[Math.floor(tage.length * 0.8)] ?? null };
  }

  // Positionsgröße und Regelprüfung in Kontowährung.
  function ticket({ start, stand, boden, riskPct, mplPct, wandPct, richtung, ein, stop, ppp, schritt, kosten, einheiten, offenRisiko = 0 }) {
    const dist = richtung * (ein - stop), f = [];
    if (!(ein > 0 && stop > 0 && ppp > 0)) return { ok: false, leer: true, f };
    if (!(dist > 0)) return { ok: false, f: [['stop', 'Der Stop liegt auf der falschen Seite.']] };
    const proEinheit = dist * ppp + kosten * ppp * (ein + stop);
    let u = einheiten > 0 ? einheiten : Math.floor((start * riskPct / 100) / proEinheit / schritt + 1e-9) * schritt;
    u = +u.toFixed(8);
    const risiko = u * proEinheit, pct = risiko / start * 100, puffer = stand - boden - offenRisiko;
    if (u <= 0) f.push(['stop', 'Zu klein: Das Risiko reicht nicht für die Mindestgröße.']);
    if (pct >= mplPct) f.push(['stop', 'Verstoß gegen die Positionsgrenze: Verlust am Stop wäre zu groß.']);
    else if (pct > wandPct) f.push(['warn', 'Über deiner eigenen Risiko-Mauer.']);
    if (risiko >= puffer) f.push(['stop', 'Mit den offenen Trades zusammen könnte das Konto die Drawdown-Grenze reißen.']);
    else if (risiko > puffer / 2) f.push(['warn', 'Dieser Trade riskiert mehr als die Hälfte deines freien Puffers.']);
    return { ok: !f.some(x => x[0] === 'stop'), einheiten: u, dist, risiko, pct, wert: u * ein * ppp, puffer, f };
  }

  // Kontostand aus dem Journal. Der Boden wird zum Tagesschluss nachgezogen: Spitze der
  // Tagesschluss-Stände (Startkapital zählt als erste Spitze) minus dd.
  // tage: optional [{tag:'JJJJ-MM-TT', stand}] mit echten Tagesschluss-Ständen von der Plattform.
  function konto(k, trades, tage, heute) {
    const zu = trades.filter(t => t.pnl != null && t.ende).sort((a, b) => a.ende < b.ende ? -1 : a.ende > b.ende ? 1 : 0);
    const map = new Map();
    for (const t of zu) map.set(t.ende, (map.get(t.ende) || 0) + t.pnl);
    const echt = new Map((tage || []).map(x => [x.tag, x.stand]));
    const alle = [...new Set([...map.keys(), ...echt.keys()])].sort();
    let s = k.start, spitze = k.start;
    const kurve = [];
    for (const d of alle) {
      s = echt.has(d) ? echt.get(d) : s + map.get(d);
      if (d < heute) spitze = Math.max(spitze, s);
      kurve.push({ tag: d, stand: s });
    }
    const dd = k.start * k.dd / 100, ziel = k.start * (1 + k.ziel / 100), boden = spitze - dd;
    const verst = zu.filter(t => t.pnl <= -k.start * k.mpl / 100).length;
    return { stand: s, spitze, boden, ziel, puffer: s - boden, bisZiel: ziel - s, verstoesse: verst, kurve, heute: map.get(heute) || 0, zu };
  }

  function statistik(zu) {
    const n = zu.length; if (!n) return { n: 0 };
    const g = zu.filter(t => t.pnl > 0), v = zu.filter(t => t.pnl <= 0), sum = a => a.reduce((x, t) => x + t.pnl, 0);
    const mitR = zu.filter(t => t.risiko > 0), sv = -sum(v);
    let serie = 0; for (let i = n - 1; i >= 0 && zu[i].pnl <= 0; i--) serie++;
    const plan = zu.filter(t => t.plan === true), ohne = zu.filter(t => t.plan === false);
    return {
      n, treffer: g.length / n, pf: sv > 0 ? sum(g) / sv : null, summe: sum(zu), serie,
      avgR: mitR.length ? mitR.reduce((x, t) => x + t.pnl / t.risiko, 0) / mitR.length : null,
      plan: { n: plan.length, summe: sum(plan) }, ohne: { n: ohne.length, summe: sum(ohne) }
    };
  }

  return { REGELN, atr, strategie, strategieShort, challenge, quote, ticket, konto, statistik };
});
