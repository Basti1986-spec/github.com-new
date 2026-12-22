{
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (x, a = 2, b = a) => Number(x).toLocaleString('de-DE', { minimumFractionDigits: a, maximumFractionDigits: b });
const usd = x => (x < 0 ? '−' : '') + nf(Math.abs(x), 0) + ' $';
const usdv = x => (x > 0 ? '+' : '') + usd(x);
const px = x => nf(x, Math.abs(x) >= 1000 ? 0 : Math.abs(x) >= 10 ? 2 : 4);
const pxGenau = x => String(+(+x).toPrecision(7)).replace('.', ',');
// Deutsch und Englisch: "45.047,52", "45047.52", "0.754". Ein Punkt mit genau 3 Ziffern gilt als Tausender.
const zahl = s => {
  s = String(s ?? '').trim().replace(/[\s$%]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.lastIndexOf('.') > s.lastIndexOf(',') ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^-?\d*\.?\d+$/.test(s) ? +s : NaN;
};
const iso = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const isoD = s => s.split('-').reverse().join('.');
const tagD = t => new Date(t * 864e5).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const utcTag = () => Math.floor(Date.now() / 864e5);

// ppp = $ pro Punkt je Einheit, sch = Schrittweite, k = Kosten je Seite in %
const M = {
  BTC: { n: 'Bitcoin', s: 'BTCUSDT', ppp: 1, sch: .001, k: .1 }, ETH: { n: 'Ethereum', s: 'ETHUSDT', ppp: 1, sch: .01, k: .1 },
  SOL: { n: 'Solana', s: 'SOLUSDT', ppp: 1, sch: .1, k: .1 }, BNB: { n: 'BNB', s: 'BNBUSDT', ppp: 1, sch: .01, k: .1 },
  XRP: { n: 'XRP', s: 'XRPUSDT', ppp: 1, sch: 1, k: .1 }, XAU: { n: 'Gold', s: 'PAXGUSDT', ppp: 100, sch: .01, k: .02 },
  NAS100: { n: 'Nasdaq 100', ppp: 10, sch: .01, k: .01 }, GER40: { n: 'DAX', ppp: 1, sch: .01, k: .01 }
};
const SIG = Object.keys(M).filter(m => M[m].s);
const CFG0 = { start: 100000, ziel: 8, dd: 6, mpl: 1, wand: .75, risk: .6, bremse: 1.5, atr: 2, ppp: {} };
const FELD = { start: 'Startkapital in $', ziel: 'Ziel in %', dd: 'Drawdown in %', mpl: 'Max. Verlust pro Position in %', wand: 'Eigene Risiko-Mauer in %', risk: 'Normales Risiko in %', bremse: 'Tagesbremse in %' };
let cfg = { ...CFG0 }, trades = [], tage = [], kerzen = MARKT.kerzen, live = {}, quelle = 'archiv', sig = {}, dir = 1, plan = null, K, chanceKey = '';

/* ---------- Speicher: privat im Artifact (db), sonst im Browser ---------- */
let db = null, uid = null, bereit = false;
const LK = 'proppilot1';
const lokal = { lesen() { try { return JSON.parse(localStorage.getItem(LK)) } catch { return null } }, schreiben(x) { try { x ? localStorage.setItem(LK, JSON.stringify(x)) : localStorage.removeItem(LK); return true } catch { return false } } };
const gueltig = t => t && typeof t.id === 'string' && /^[a-z0-9]+$/i.test(t.id) && t.ein > 0 && t.u > 0 && t.ppp > 0 && typeof t.m === 'string' && /^\d{4}-\d\d-\d\d$/.test(t.start) && (t.pnl == null || (Number.isFinite(t.pnl) && /^\d{4}-\d\d-\d\d$/.test(t.ende)));
function uebernehmen(d) {
  if (!d) return;
  if (d.cfg) for (const f in CFG0) if (typeof d.cfg[f] === typeof CFG0[f]) cfg[f] = d.cfg[f];
  if (Array.isArray(d.trades)) trades = d.trades.filter(gueltig);
  if (Array.isArray(d.tage)) tage = d.tage.filter(x => /^\d{4}-\d\d-\d\d$/.test(x?.tag) && x.stand > 0);
}
let kette = Promise.resolve();
function sichern(was, t) {
  if (!db) { if (!lokal.schreiben({ cfg, trades, tage })) melde('Speichern im Browser ist gesperrt. Bitte unten eine Sicherung kopieren.'); return }
  const c = db.collection('data/users/' + uid);
  const job = was === 'cfg' ? () => c.doc('konto').set({ art: 'konto', cfg, tage }) : was === 'weg' ? () => c.doc('t' + t.id).delete() : () => c.doc('t' + t.id).set({ art: 'trade', ...t });
  kette = kette.then(job).catch(() => melde('Speichern hat nicht geklappt. Bitte unten eine Sicherung kopieren und neu laden.'));
}
async function speicherStart() {
  uebernehmen(lokal.lesen());
  if (window.claude?.use) {
    try {
      const frist = new Promise((_, n) => setTimeout(n, 12000, new Error('zeit')));
      await Promise.race([frist, (async () => {
        const d = await claude.use('db'), u = d && await claude.use('user'), id = u && await u.id();
        if (!id) return;
        const s = await d.collection('data/users/' + id).get();
        if (s.metadata?.fromCache && !s.docs.length) return;
        const alle = s.docs.map(x => x.data()), konto = alle.find(x => x.art === 'konto'), fern = alle.filter(x => x.art === 'trade').map(({ art, ...t }) => t);
        const nurHier = trades.filter(t => !fern.some(f => f.id === t.id));
        db = d; uid = id;
        uebernehmen({ cfg: konto?.cfg, tage: konto?.tage, trades: [...fern, ...nurHier] });
        nurHier.forEach(t => sichern('trade', t));
        if (nurHier.length) kette.then(() => lokal.schreiben(null));
      })()]);
    } catch { }
  }
  bereit = true;
  $('j-wo').textContent = db ? 'Gespeichert in deinem Claude-Konto, auf allen Geräten gleich.' : 'Gespeichert nur in diesem Browser. Unten kannst du eine Sicherung kopieren.';
  formFuellen(); alles();
}

/* ---------- Kurse ---------- */
async function holen(pfad) {
  for (const h of ['https://data-api.binance.vision', 'https://api.binance.com']) {
    try { const r = await fetch(h + pfad, { signal: AbortSignal.timeout(8000) }); if (r.ok) return await r.json() } catch { }
  }
  throw new Error('offline');
}
async function kurse() {
  try {
    const neu = {}, l = {};
    await Promise.all(SIG.map(async m => {
      const k = (await holen(`/api/v3/klines?symbol=${M[m].s}&interval=1d&limit=321`)).map(x => [Math.floor(x[0] / 864e5), +x[1], +x[2], +x[3], +x[4]]);
      if (k.length < 100 || k.some(x => x.some(v => !Number.isFinite(v)))) throw new Error('daten');
      l[m] = k[k.length - 1][4];
      neu[M[m].s] = k.filter(x => x[0] < utcTag());
    }));
    kerzen = neu; live = l; quelle = 'live';
  } catch { if (quelle === 'live') quelle = 'alt' }
  signale(); alles();
}
function signale() {
  for (const m of SIG) sig[m] = E_(kerzen[M[m].s]);
}
const E_ = k => Engine.strategie(k, { ...Engine.REGELN, nachlaufAtr: cfg.atr });
const kursVon = m => live[m] ?? sig[m]?.kurs;
const alter = () => utcTag() - 1 - Math.min(...SIG.map(m => sig[m].tag));

/* ---------- Auswertung ---------- */
const offene = () => trades.filter(t => t.pnl == null);
const lauf = (t, x) => t.dir * (x - t.ein) * t.u * t.ppp - (t.k / 100) * (t.ein + x) * t.u * t.ppp;
const offenRisiko = () => offene().reduce((a, t) => a + Math.max(0, -lauf(t, t.stop)), 0);
// Neuer Stop nach Regel: bester Kurs seit Einstieg minus Nachlauf, nur nach oben.
function sollStop(t) {
  if (!t.plan || t.dir < 0 || !M[t.m]?.s) return null;
  const k = kerzen[M[t.m].s], A = Engine.atr(k, 20), ab = Math.floor(Date.parse(t.start) / 864e5);
  let best = t.ein, s = t.stop;
  k.forEach((x, i) => { if (x[0] >= ab) { best = Math.max(best, x[2]); s = Math.max(s, best - cfg.atr * A[i]) } });
  return s > t.stop * 1.0005 ? s : null;
}

function urteil() {
  const todo = [], off = offene(), heute = iso(), verlustHeute = -K.heute, bremse = cfg.start * cfg.bremse / 100;
  const serieHeute = (() => { const h = K.zu.filter(t => t.ende === heute); let n = 0; for (let i = h.length - 1; i >= 0 && h[i].pnl <= 0; i--) n++; return n })();
  const alt = alter(), frisch = alt <= 0;
  for (const t of off) {
    const p = kursVon(t.m), s = sollStop(t);
    if (p && M[t.m]?.s && t.dir * (p - t.stop) <= 0) todo.push([`${M[t.m].n}: Der Kurs hat deinen Stop erreicht. Prüfen und schließen.`, 'journal', 'Zum Trade']);
    else if (s) todo.push([`${M[t.m].n}: Stop auf ${px(s)} nachziehen (bisher ${px(t.stop)}).`, 'nach:' + t.id, 'Erledigt']);
  }
  const kauf = SIG.filter(m => sig[m].order === 'kauf' && !off.some(t => t.m === m));
  const sperre = K.stand <= K.boden ? ['Das Konto ist durch', 'Der Stand liegt auf oder unter der Drawdown-Grenze.']
    : K.verstoesse >= 3 ? ['Das Konto ist durch', 'Drei Trades haben die Grenze pro Position verletzt.']
    : K.stand >= K.ziel ? ['Ziel erreicht', off.length ? 'Schließe jetzt die offenen Trades und handle nicht weiter.' : 'Nicht weiterhandeln. Jetzt die nächste Phase beantragen.']
    : verlustHeute >= bremse ? ['Schluss für heute', `Du liegst heute ${usd(verlustHeute)} im Minus. Deine Tagesbremse greift bei ${usd(bremse)}.`]
    : serieHeute >= 3 ? ['Schluss für heute', 'Drei Verluste in Folge an einem Tag. Morgen ist wieder ein Tag.'] : null;
  if (!sperre && frisch) for (const m of kauf) todo.push([`${M[m].n}: Kaufsignal. Größe prüfen und einsteigen.`, 'tick:' + m, 'Prüfen']);
  const naechst = SIG.map(m => [m, sig[m].hoch / kursVon(m) - 1]).sort((a, b) => a[1] - b[1])[0];
  let t, g;
  if (sperre) [t, g] = sperre;
  else if (!frisch && !todo.length) { t = 'Kurse sind veraltet'; g = `Letzte Tageskerze: ${tagD(sig.BTC.tag)}. Prüfe die Signale heute direkt in TradingView.` }
  else if (todo.length) { t = todo.length === 1 ? 'Heute eine Sache' : `Heute ${todo.length} Sachen`; g = 'Danach kannst du die Charts zumachen.' }
  else { t = 'Heute nichts zu tun'; g = `Kein Signal. Am nächsten dran ist ${M[naechst[0]].n}: Der Kurs müsste noch ${nf(naechst[1] * 100, 1)} % steigen.` }
  if (!sperre && K.verstoesse === 2) g += ' Achtung: Zwei Verstöße gegen die Positionsgrenze sind verbraucht. Der nächste beendet das Konto.';
  $('urteil').textContent = t; $('grund').textContent = g;
  $('held').classList.toggle('alarm', !!sperre && K.stand < K.ziel);
  if (!todo.length) todo.push([off.length ? `${off.length} offene${off.length === 1 ? 'r Trade läuft' : ' Trades laufen'}, die Stops passen.` : 'Keine offenen Trades.'], ['Nächster Check: morgen früh nach 1 Uhr (Sommer 2 Uhr), eine Minute reicht.']);
  $('todo').innerHTML = todo.map(([x, a, b]) => `<li><span>${esc(x)}</span>${a ? `<button type="button" data-a="${esc(a)}">${esc(b)}</button>` : ''}</li>`).join('');
}

function skala() {
  const a = K.boden - (K.ziel - K.boden) * .06, b = K.ziel, X = v => Math.max(0, Math.min(100, (v - a) / (b - a) * 100)), n = X(K.stand), or = offenRisiko();
  const seite = n > 60 ? `right:${100 - n}%` : `left:${n}%`;
  $('skala').innerHTML = `<div class="bahn" role="img" aria-label="Kontostand ${esc(usd(K.stand))}, Grenze ${esc(usd(K.boden))}, Ziel ${esc(usd(K.ziel))}"><div class="tot" style="width:${X(K.boden)}%"></div><div class="nadel" style="left:${n}%"></div><span class="ob" style="${seite}">Stand ${esc(usd(K.stand))}</span><span class="un" style="left:0">Aus bei ${esc(usd(K.boden))}</span><span class="un" style="right:0">Ziel ${esc(usd(K.ziel))}</span></div>
  <div class="werte">${[[usd(K.puffer), 'Luft bis zur Grenze'], [usd(Math.max(0, K.bisZiel)), 'fehlen zum Ziel'], [usd(or), 'Risiko in offenen Trades'], [`${K.verstoesse} von 3`, 'Verstöße pro Position']].map(([z, l]) => `<div><div class="z">${esc(z)}</div><p>${l}</p></div>`).join('')}</div>`;
}

function maerkte() {
  $('mliste').innerHTML = SIG.map(m => {
    const s = sig[m], p = kursVon(m), k = kerzen[M[m].s], ab = (s.hoch / p - 1) * 100;
    const in30 = Math.max(p, ...k.slice(-25).map(x => x[2]));
    const st = s.order === 'kauf' ? '<b class="rt">Kaufsignal</b>' : s.offen ? `<b>Trend läuft seit ${tagD(s.offen.start)}</b><br><span class="dim kl">Einstieg verpasst? Nicht nachlaufen.</span>` : `<b>noch ${nf(ab, 1)} %</b> bis ${px(s.hoch)}<br><span class="dim kl">in 30 Tagen ca. ${px(in30)}</span>`;
    const tv = m === 'XAU' ? 'OANDA:XAUUSD' : 'BINANCE:' + M[m].s;
    return `<div class="markt ${s.order === 'kauf' ? 'an' : ''}"><div><h3>${M[m].n}</h3><div class="z">${px(p)}</div><a class="kl" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tv)}&interval=D" target="_blank" rel="noopener">Chart öffnen</a></div><svg data-m="${m}" role="img" aria-label="${M[m].n}, letzte 120 Tage"></svg><div>${st}</div><button type="button" data-a="tick:${m}">Prüfen</button></div>`;
  }).join('');
  document.querySelectorAll('.markt svg').forEach(zeichne);
}
function zeichne(svg) {
  const m = svg.dataset.m, k = kerzen[M[m].s], n = 120, W = svg.clientWidth, H = 64; if (!W) return;
  const c = k.slice(-n).map(x => x[4]); if (live[m]) c.push(live[m]);
  const h = []; for (let i = k.length - n; i <= k.length; i++) h.push(Math.max(...k.slice(i - 55, i).map(x => x[2])));
  h.length = c.length;
  const lo = Math.min(...c), hi = Math.max(...h), X = i => i / (c.length - 1) * (W - 6) + 2, Y = v => 4 + (hi - v) / (hi - lo) * (H - 8), P = a => a.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
  svg.innerHTML = `<title>${M[m].n}: Kurs und Auslöser, 120 Tage</title><polyline points="${P(h)}" fill="none" stroke="var(--dim)" stroke-width="1.5" stroke-dasharray="4 3"/><polyline points="${P(c)}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(c.length - 1)}" cy="${Y(c[c.length - 1])}" r="4" fill="var(--rot)"/>`;
}

/* ---------- Ticket ---------- */
const TF = ['t-m', 't-ein', 't-stop', 't-risk', 't-u', 't-n'];
function marktWahl(m, fuellen) {
  $('t-m').value = m; $('t-ppp').value = pxGenau(cfg.ppp[m] ?? M[m].ppp); $('t-k').value = pxGenau(M[m].k);
  $('t-u').value = ''; $('t-ein').value = ''; $('t-stop').value = '';
  if (fuellen && sig[m]) { dir = 1; const p = kursVon(m); $('t-ein').value = pxGenau(p); $('t-stop').value = pxGenau(p - 1.5 * sig[m].atr); plan = sig[m].order === 'kauf' ? true : null }
}
let letztes = null;
function rechne() {
  $('t-l').ariaPressed = dir > 0; $('t-s').ariaPressed = dir < 0; $('t-plan').ariaPressed = plan === true; $('t-bauch').ariaPressed = plan === false;
  const m = $('t-m').value, v = i => zahl($(i).value), ein = v('t-ein'), stop = v('t-stop'), ppp = v('t-ppp'), k = $('t-k').value.trim() ? v('t-k') : 0, u = v('t-u'), risk = v('t-risk');
  const T = Engine.ticket({ start: cfg.start, stand: K.stand, boden: K.boden, riskPct: risk, mplPct: cfg.mpl, wandPct: cfg.wand, richtung: dir, ein, stop, ppp, schritt: M[m].sch, kosten: k / 100, einheiten: u, offenRisiko: offenRisiko() });
  if (!(k >= 0) || !(risk > 0) || ($('t-u').value.trim() && !(u > 0))) { T.ok = false; T.f.push(['stop', 'Bitte Risiko, Kosten und Einheiten als Zahl eingeben.']) }
  if (plan === true && !(sig[m]?.order === 'kauf' && dir > 0)) T.f.push(['warn', 'Für diesen Markt gibt es heute kein Signal nach Plan.']);
  if (offene().some(t => t.m === m)) T.f.push(['warn', 'In diesem Markt läuft schon ein Trade.']);
  const krypto = SIG.filter(x => x !== 'XAU'), kn = offene().filter(t => krypto.includes(t.m) && t.dir === dir).length;
  if (krypto.includes(m) && kn >= 2) T.f.push(['warn', `Schon ${kn} Krypto-Trades in diese Richtung. Die fallen meist gemeinsam.`]);
  const zeigt = T.einheiten >= 0;
  $('e-u').textContent = zeigt ? nf(T.einheiten, 0, 4) : '–';
  $('e-dl').innerHTML = [['Verlust am Stop inkl. Kosten', zeigt ? `${nf(T.risiko)} $` : '–'], ['Anteil am Startkapital', zeigt ? `${nf(T.pct)} % von erlaubt unter ${nf(cfg.mpl, 0, 2)} %` : '–'], ['Positionswert', zeigt ? usd(T.wert) : '–'], ['Freier Puffer danach', zeigt ? usd(T.puffer - T.risiko) : '–']].map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('');
  const f = T.leer ? [['', 'Einstieg und Stop eingeben.']] : T.f.length ? T.f : [['', 'Passt zu deinen Regeln.']];
  $('e-m').innerHTML = f.map(([a, x]) => `<div class="meld ${a}" style="margin-top:4px">${a === 'stop' ? 'Nein: ' : a === 'warn' ? 'Achtung: ' : ''}${esc(x)}</div>`).join('') + (T.ok && plan == null ? '<p class="dim kl" style="margin-top:8px">Wähle noch: nach Plan oder eigene Idee?</p>' : '');
  $('e-ok').disabled = !(T.ok && plan != null && bereit);
  letztes = { m, dir, ein, stop, u: T.einheiten, ppp, k, risiko: T.risiko, plan };
  try { localStorage.setItem(LK + 't', JSON.stringify({ dir, plan, ppp: $('t-ppp').value, k: $('t-k').value, f: TF.map(i => $(i).value) })) } catch { }
}

/* ---------- Journal ---------- */
function journal() {
  const off = offene();
  $('j-offen').innerHTML = off.map(t => {
    const p = M[t.m]?.s ? kursVon(t.m) : null, g = p ? lauf(t, p) : null;
    return `<div class="offen" data-id="${esc(t.id)}"><div class="zeile" style="justify-content:space-between"><h3>${esc(M[t.m]?.n || t.m)} ${t.dir > 0 ? 'Long' : 'Short'}, ${nf(t.u, 0, 4)} Einheiten</h3><b class="z ${g < 0 ? 'rt' : ''}">${g == null ? '' : 'jetzt ' + usdv(g)}</b></div><p class="kl dim">Seit ${isoD(t.start)} bei ${px(t.ein)}. Verlust am Stop: ${usd(Math.max(0, -lauf(t, t.stop)))}. ${t.plan ? 'Nach Plan' : 'Eigene Idee'}.${t.notiz ? ' ' + esc(t.notiz) : ''}</p><div class="o"><label>Stop<input id="s-${esc(t.id)}" inputmode="decimal" value="${pxGenau(t.stop)}"></label><button type="button" data-j="stop">Stop ändern</button><label>Ausstiegskurs<input id="x-${esc(t.id)}" inputmode="decimal"></label><button type="button" class="v" data-j="zu">Schließen</button><button type="button" data-j="weg">Löschen</button></div></div>`;
  }).join('');
  const s = Engine.statistik(K.zu);
  $('j-stat').innerHTML = !s.n ? '<p class="g">Noch keine abgeschlossenen Trades. Trage deinen ersten oben über „Trade prüfen“ ein.</p>' : [[usdv(s.summe), `aus ${s.n} Trade${s.n === 1 ? '' : 's'}`], [nf(s.treffer * 100, 0) + ' %', 'im Plus'], [s.avgR == null ? '–' : (s.avgR > 0 ? '+' : '') + nf(s.avgR) + ' R', 'im Schnitt pro Trade'], [s.plan.n ? usdv(s.plan.summe) : '–', `nach Plan (${s.plan.n})`], [s.ohne.n ? usdv(s.ohne.summe) : '–', `eigene Ideen (${s.ohne.n})`]].map(([z, l]) => `<div><div class="z">${esc(z)}</div><p>${esc(l)}</p></div>`).join('');
  $('j-zu').innerHTML = K.zu.length ? `<table class="stack"><thead><tr><th>Ende</th><th>Markt</th><th>Grund</th><th class="r">Ein</th><th class="r">Aus</th><th class="r">Ergebnis</th><th></th></tr></thead><tbody>${[...K.zu].reverse().slice(0, 100).map(t => `<tr data-id="${esc(t.id)}"><td data-l="Ende">${isoD(t.ende)}</td><td data-l="Markt">${esc(M[t.m]?.n || t.m)} ${t.dir > 0 ? 'Long' : 'Short'}</td><td data-l="Grund">${t.plan ? 'Plan' : 'Eigene Idee'}</td><td class="r" data-l="Ein">${px(t.ein)}</td><td class="r" data-l="Aus">${px(t.aus)}</td><td class="r ${t.pnl < 0 ? 'rt' : ''}" data-l="Ergebnis"><b>${usdv(t.pnl)}</b></td><td class="r"><button type="button" data-j="weg">Löschen</button></td></tr>`).join('')}</tbody></table>` : '';
}
let undoFn = null, undoT;
function melde(x, fn) { $('undo-t').textContent = x; $('undo-b').hidden = !fn; undoFn = fn; $('undo').hidden = false; clearTimeout(undoT); undoT = setTimeout(() => $('undo').hidden = true, 9000) }
function setze(t, neu, text) { const alt = { ...t }; Object.assign(t, neu); sichern('trade', t); alles(); melde(text, () => { for (const k in t) delete t[k]; Object.assign(t, alt); sichern('trade', t); alles() }) }

/* ---------- Chance ---------- */
const von = Date.UTC(2019, 0, 1) / 864e5;
function chance() {
  const pc = x => (x - cfg.start) / cfg.start * 100, key = [cfg.atr, cfg.ziel, cfg.dd, cfg.mpl, cfg.risk, K.stand, K.spitze].join();
  $('c-2').ariaPressed = cfg.atr === 2; $('c-3').ariaPressed = cfg.atr === 3;
  if (key === chanceKey) return; chanceKey = key;
  const T = MARKT.varianten[cfg.atr].map(([start, pfad]) => ({ start, pfad }));
  const q = r => Engine.quote(T, von, MARKT.ende, MARKT.ende, { risiko: r, ziel: cfg.ziel, dd: cfg.dd, mpl: cfg.mpl, stand: pc(K.stand), spitze: pc(K.spitze) });
  const st = [...new Set([.25, .4, .5, .6, .75, .9, cfg.risk])].sort((a, b) => a - b), E = st.map(r => [r, q(r)]), ich = E.find(x => x[0] === cfg.risk)[1];
  $('c-b').innerHTML = E.map(([r, x]) => `<div class="balken ${r === cfg.risk ? 'ich' : ''}" title="${x.ziel} bestanden, ${x.dd} am Drawdown, ${x.mpl} an der Positionsgrenze gescheitert, ${x.offen} noch offen"><span>${nf(r, 0, 2)} %</span><i style="width:${(x.quote || 0) * 100}%"></i><span>${x.quote == null ? '–' : nf(x.quote * 100, 0) + ' %'}${x.median ? `, ${x.median} Tage` : ''}</span></div>`).join('') + '<p class="kl dim" style="margin-top:8px">Die Tage sind die mittlere Dauer bis zum Ziel. Noch laufende Versuche zählen nicht mit.</p>';
  $('c-z').textContent = ich.quote == null ? '–' : nf(ich.quote * 100, 0) + ' %';
  $('c-p').textContent = `Mit deinen ${nf(cfg.risk, 0, 2)} % Risiko bestanden ${ich.ziel} von ${ich.fertig} beendeten Versuchen.` + (ich.median ? ` Die Hälfte davon brauchte höchstens ${ich.median} Tage, 80 % höchstens ${ich.p80}.` : '');
}

/* ---------- Zusammenbau ---------- */
function alles() {
  K = Engine.konto(cfg, trades, tage, iso());
  const a = alter();
  $('stand').textContent = quelle === 'live' ? 'Kurse live von Binance, ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : `Schlusskurse vom ${tagD(sig.BTC.tag)}${a > 0 ? `, ${a} Tag${a > 1 ? 'e' : ''} alt` : ''}${quelle === 'alt' ? ', gerade keine Verbindung' : ', hier nicht live'}`;
  urteil(); skala(); maerkte(); rechne(); chance();
  if (!$('j-offen').contains(document.activeElement)) journal();
}
function formFuellen() {
  $('cf').innerHTML = Object.entries(FELD).map(([f, l]) => `<label>${l}<input id="c-${f}" inputmode="decimal" value="${pxGenau(cfg[f])}"></label>`).join('');
}
$('t-m').innerHTML = Object.entries(M).map(([k, x]) => `<option value="${k}">${x.n}</option>`).join('');
$('t-risk').value = pxGenau(cfg.risk); marktWahl('BTC'); $('tag-d').value = iso();
try {
  const d = JSON.parse(localStorage.getItem(LK + 't'));
  if (d && M[d.f[0]]) { marktWahl(d.f[0]); TF.forEach((i, n) => $(i).value = d.f[n]); $('t-ppp').value = d.ppp; $('t-k').value = d.k; dir = d.dir < 0 ? -1 : 1; plan = d.plan }
} catch { }

document.addEventListener('click', e => {
  const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
  if (a === 'journal') $('journal').scrollIntoView();
  else if (a.startsWith('tick:')) { marktWahl(a.slice(5), true); rechne(); $('ticket').scrollIntoView() }
  else if (a.startsWith('nach:') && bereit) { const t = trades.find(x => x.id === a.slice(5)), s = t && sollStop(t); if (s) setze(t, { stop: +s.toPrecision(7) }, 'Stop im Journal nachgezogen. Auf der Plattform auch geändert?') }
});
$('tf').addEventListener('submit', e => e.preventDefault());
$('tf').addEventListener('input', e => {
  if (e.target.id === 't-m') { marktWahl(e.target.value); plan = null }
  rechne();
});
$('tf').addEventListener('change', e => { if (e.target.id === 't-ppp' && zahl(e.target.value) > 0 && bereit) { cfg.ppp = { ...cfg.ppp, [$('t-m').value]: zahl(e.target.value) }; sichern('cfg') } });
// Zeigt nach der Eingabe, wie die Zahl verstanden wurde
document.addEventListener('change', e => { if (e.target.inputMode === 'decimal') { const z = zahl(e.target.value); if (Number.isFinite(z)) e.target.value = String(z).replace('.', ',') } });
$('t-l').onclick = () => { dir = 1; rechne() }; $('t-s').onclick = () => { dir = -1; rechne() };
$('t-plan').onclick = () => { plan = true; rechne() }; $('t-bauch').onclick = () => { plan = false; rechne() };
$('e-ok').onclick = () => {
  rechne(); if ($('e-ok').disabled) return;
  const t = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...letztes, start: iso(), notiz: $('t-n').value.trim(), pnl: null };
  trades.push(t); sichern('trade', t); plan = null; ['t-ein', 't-stop', 't-u', 't-n'].forEach(i => $(i).value = '');
  alles(); $('journal').scrollIntoView();
  melde('Trade eingetragen. Die Order setzt du selbst auf der Plattform.', () => { trades = trades.filter(x => x !== t); sichern('weg', t); alles() });
};
$('journal').addEventListener('click', e => {
  const b = e.target.closest('[data-j]'); if (!b || !bereit) return;
  const t = trades.find(x => x.id === b.closest('[data-id]').dataset.id); if (!t) return;
  b.blur();
  if (b.dataset.j === 'weg') { trades = trades.filter(x => x !== t); sichern('weg', t); alles(); melde('Trade gelöscht.', () => { trades.push(t); sichern('trade', t); alles() }); return }
  const f = $((b.dataset.j === 'stop' ? 's-' : 'x-') + t.id), z = zahl(f.value);
  if (!(z > 0)) { f.focus(); melde('Bitte einen Kurs eingeben.'); return }
  if (b.dataset.j === 'zu') setze(t, { aus: z, ende: iso(), pnl: Math.round(lauf(t, z) * 100) / 100 }, `Trade geschlossen: ${usdv(lauf(t, z))}`);
  else setze(t, { stop: z }, t.dir * (z - t.stop) < 0 ? 'Stop vergrößert. Damit steigt dein Risiko.' : 'Stop geändert.');
});
$('undo-b').onclick = () => { undoFn?.(); $('undo').hidden = true };
$('tagf').addEventListener('submit', e => {
  e.preventDefault(); const z = zahl($('tag-s').value), d = $('tag-d').value; if (!(z > 0) || !d || !bereit) { $('tag-s').focus(); return }
  const alt = tage; tage = [...tage.filter(x => x.tag !== d), { tag: d, stand: z }]; sichern('cfg'); $('tag-s').value = ''; alles();
  melde(`Stand vom ${isoD(d)}: ${usd(z)}`, () => { tage = alt; sichern('cfg'); alles() });
});
$('cf').addEventListener('submit', e => e.preventDefault());
$('cf').addEventListener('change', e => {
  const f = e.target.id.slice(2), z = zahl(e.target.value); if (!bereit) return;
  if (!(z > 0) || (f !== 'start' && z > 100)) { e.target.value = pxGenau(cfg[f]); return }
  cfg[f] = z; if (f === 'risk') $('t-risk').value = pxGenau(z); sichern('cfg'); alles();
});
for (const n of [2, 3]) $('c-' + n).onclick = () => { if (!bereit) return; cfg.atr = n; sichern('cfg'); signale(); alles() };
$('io-ex').onclick = async () => { const x = JSON.stringify({ cfg, trades, tage }); $('io').value = x; try { await navigator.clipboard.writeText(x); $('io-m').textContent = 'Kopiert.' } catch { $('io').select(); $('io-m').textContent = 'Bitte den markierten Text kopieren.' } };
$('io-im').onclick = () => {
  if (!bereit) return;
  try {
    const d = JSON.parse($('io').value); if (!Array.isArray(d.trades)) throw 0;
    const neu = d.trades.filter(gueltig).filter(t => !trades.some(x => x.id === t.id));
    uebernehmen({ cfg: d.cfg, tage: d.tage, trades: [...trades, ...neu] }); sichern('cfg'); neu.forEach(t => sichern('trade', t));
    formFuellen(); signale(); alles(); $('io-m').textContent = `${neu.length} neue Trades eingelesen.`;
  } catch { $('io-m').textContent = 'Das ist keine gültige Sicherung.' }
};
const breite = new ResizeObserver(() => document.querySelectorAll('.markt svg').forEach(zeichne)); breite.observe($('mliste'));
signale(); formFuellen(); alles(); speicherStart(); kurse();
setInterval(() => { if (!document.hidden) kurse() }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) kurse() });
}
