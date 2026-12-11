"""Reproduzierbarer Backtest des XAG Trend Consensus (exakte Pine-Logik).

Lädt 4h-Kerzen aus dem öffentlichen Binance-Datenarchiv (data.binance.vision):
  - XAGUSDT Perpetual (Silber, ab Jan 2026)
  - XAUUSDT Perpetual (Gold, ab Jan 2026)      -> Gegenprobe
  - PAXGUSDT Spot     (Gold, 2022 bis heute)   -> Langzeit-Gegenprobe
Aufruf: python3 backtest.py   (benötigt pandas, numpy)
"""
import io, zipfile, urllib.request, datetime as dt
import numpy as np, pandas as pd

FEE = 0.0005 + 0.0002          # Taker-Gebühr + Slippage je Seite
BASE = "https://data.binance.vision/data"

def fetch(sym, market, start):
    frames, y, m = [], start.year, start.month
    today = dt.date.today()
    while (y, m) <= (today.year, today.month):
        url = f"{BASE}/{market}/monthly/klines/{sym}/4h/{sym}-4h-{y}-{m:02d}.zip"
        try:
            z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(url, timeout=30).read()))
            frames.append(pd.read_csv(z.open(z.namelist()[0]), header=None))
        except Exception:
            pass
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    for day in pd.date_range(dt.date(today.year, today.month, 1), today - dt.timedelta(days=1)):
        url = f"{BASE}/{market}/daily/klines/{sym}/4h/{sym}-4h-{day:%Y-%m-%d}.zip"
        try:
            z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(url, timeout=30).read()))
            frames.append(pd.read_csv(z.open(z.namelist()[0]), header=None))
        except Exception:
            pass
    df = pd.concat(frames)
    df = df[df[0].astype(str).str.isdigit()].iloc[:, :6].astype(float)
    df.columns = ["t", "open", "high", "low", "close", "volume"]
    df.loc[df.t > 1e14, "t"] //= 1000                     # Spot ab 2025 in Mikrosekunden
    df.index = pd.to_datetime(df.t.astype("int64"), unit="ms")
    return df[~df.index.duplicated()].sort_index()

def rma(x, n):                                           # Pine ta.rma (SMA-Start)
    out = np.full(len(x), np.nan); s = None
    for i in range(len(x)):
        if s is None:
            if i >= n - 1: s = x[i - n + 1:i + 1].mean(); out[i] = s
        else:
            s = (s * (n - 1) + x[i]) / n; out[i] = s
    return out

def atr(d, n):
    h, l, c = d.high.values, d.low.values, d.close.values
    pc = np.r_[np.nan, c[:-1]]
    tr = np.nanmax(np.vstack([h - l, np.abs(h - pc), np.abs(l - pc)]), axis=0)
    return rma(tr, n)

def supertrend_dir(d, n, m):                             # Pine ta.supertrend, -1 = aufwärts
    A = atr(d, n); hl2 = ((d.high + d.low) / 2).values; c = d.close.values; N = len(d)
    lb, ub = hl2 - m * A, hl2 + m * A; st = np.full(N, np.nan); dr = np.ones(N)
    for i in range(N):
        pl = lb[i-1] if i and not np.isnan(lb[i-1]) else 0.0
        pu = ub[i-1] if i and not np.isnan(ub[i-1]) else 0.0
        if i:
            lb[i] = lb[i] if (lb[i] > pl or c[i-1] < pl) else pl
            ub[i] = ub[i] if (ub[i] < pu or c[i-1] > pu) else pu
        if i == 0 or np.isnan(A[i-1]): dr[i] = 1
        elif st[i-1] == pu: dr[i] = -1 if c[i] > ub[i] else 1
        else: dr[i] = 1 if c[i] < lb[i] else -1
        st[i] = lb[i] if dr[i] == -1 else ub[i]
    return dr

def simulate(d, th=50, vthr=0.9, sm=3.5):
    score = -sum(supertrend_dir(d, n, m) for n in (10, 14, 20) for m in (3.5, 4, 4.5, 5)) / 12 * 100
    a14, a100 = atr(d, 14), atr(d, 100); vol = a14 / a100 > vthr
    h, l, c = d.high.values, d.low.values, d.close.values
    pos, ep, sp, out = 0, np.nan, np.nan, []
    for i in range(1, len(d)):
        L = score[i] > th and score[i-1] <= th and vol[i]
        S = score[i] < -th and score[i-1] >= -th and vol[i]
        if pos == 1 and l[i] <= sp: out.append((d.index[i], 1, sp / ep - 1 - 2*FEE)); pos = 0
        elif pos == -1 and h[i] >= sp: out.append((d.index[i], -1, 1 - sp / ep - 2*FEE)); pos = 0
        if pos == 1 and (score[i] <= 0 or S): out.append((d.index[i], 1, c[i] / ep - 1 - 2*FEE)); pos = 0
        elif pos == -1 and (score[i] >= 0 or L): out.append((d.index[i], -1, 1 - c[i] / ep - 2*FEE)); pos = 0
        if pos == 0 and L: pos, ep, sp = 1, c[i], c[i] - sm * a14[i]
        elif pos == 0 and S: pos, ep, sp = -1, c[i], c[i] + sm * a14[i]
    return pd.DataFrame(out, columns=["exit_time", "side", "ret"])

def report(name, t):
    r = t.ret.values; eq = np.cumprod(1 + r); dd = (eq / np.maximum.accumulate(eq) - 1).min()
    pf = r[r > 0].sum() / -r[r < 0].sum()
    print(f"{name:10s} Trades {len(r):3d} | Trefferquote {np.mean(r > 0)*100:3.0f}% | PF {pf:4.2f} | "
          f"Rendite {(eq[-1]-1)*100:+5.0f}% | Max-DD {dd*100:4.0f}% | Long PF "
          f"{t[t.side==1].ret.clip(lower=0).sum()/-t[t.side==1].ret.clip(upper=0).sum():.2f} | Short PF "
          f"{t[t.side==-1].ret.clip(lower=0).sum()/-t[t.side==-1].ret.clip(upper=0).sum():.2f}")

if __name__ == "__main__":
    for name, sym, mkt, start in [("SILBER", "XAGUSDT", "futures/um", dt.date(2026, 1, 1)),
                                  ("GOLD-PERP", "XAUUSDT", "futures/um", dt.date(2026, 1, 1)),
                                  ("GOLD-PAXG", "PAXGUSDT", "spot", dt.date(2022, 1, 1))]:
        t = simulate(fetch(sym, mkt, start)); report(name, t)
        if sym == "PAXGUSDT":
            print("           pro Jahr:", "  ".join(f"{y}: {((1+g.ret).prod()-1)*100:+.0f}%" for y, g in t.groupby(t.exit_time.dt.year)))
