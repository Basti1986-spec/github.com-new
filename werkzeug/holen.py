# Lädt alle Tageskerzen von data.binance.vision nach hist.json (Zwischendatei, nicht im Repo).
import datetime,urllib.request,urllib.error,zipfile,io,sys,concurrent.futures as cf,json,os
B="https://data.binance.vision/data/spot/"
S=["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT","XRPUSDT","PAXGUSDT"]
def g(u):
    for i in range(3):
        try: return urllib.request.urlopen(u,timeout=40).read()
        except urllib.error.HTTPError as e:
            if e.code==404: return None
        except Exception as e: err=e
    print("FAIL",u,file=sys.stderr)
heute=datetime.datetime.now(datetime.timezone.utc).date()
tage=[(heute-datetime.timedelta(n)).isoformat() for n in range(1,41)]
jobs=[]
for s in S:
    for y in range(2018,heute.year+1):
        for m in range(1,13):
            if (y,m)<(heute.year,heute.month): jobs.append((s,f"{B}monthly/klines/{s}/1d/{s}-1d-{y}-{m:02}.zip"))
    for t in tage: jobs.append((s,f"{B}daily/klines/{s}/1d/{s}-1d-{t}.zip"))
out={s:{} for s in S}
def run(j):
    b=g(j[1]); 
    if not b: return j[0],[]
    z=zipfile.ZipFile(io.BytesIO(b)); return j[0],z.read(z.namelist()[0]).decode().splitlines()
with cf.ThreadPoolExecutor(16) as ex:
    for s,L in ex.map(run,jobs):
        for l in L:
            p=l.split(',')
            if not p[0].isdigit(): continue
            t=int(p[0]); t=t//1000 if t>10**14 else t
            out[s][t//86400000]=[float(x) for x in p[1:5]]
for s in S:
    k=sorted(out[s]); print(s,len(k),k[-1]-k[0]+1,k[0],k[-1],out[s][k[-1]])
json.dump({s:[[k]+out[s][k] for k in sorted(out[s])] for s in S},open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"hist.json"),"w"))
