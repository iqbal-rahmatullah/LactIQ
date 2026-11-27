import sys, numpy as np
from scipy.stats import wilcoxon
S=sys.path[0]; rng=np.random.default_rng(0); B=3000
def metrics(e):
    a=np.abs(e)
    return {"MAE (mnt)":a.mean(),"Total meleset (jam)":a.sum()/60,"RMSE (mnt)":np.sqrt((e**2).mean()),"Bias (mnt)":e.mean(),
            "≤5 mnt (%)":(a<=5).mean()*100,"≤10 mnt (%)":(a<=10).mean()*100,"≤15 mnt (%)":(a<=15).mean()*100,"≤30 mnt (%)":(a<=30).mean()*100,
            "Meleset P90 (mnt)":np.percentile(a,90),"Meleset terbesar (mnt)":a.max()}
LOWER={"MAE (mnt)","Total meleset (jam)","RMSE (mnt)","Meleset P90 (mnt)","Meleset terbesar (mnt)"}
TEST=["MAE (mnt)","RMSE (mnt)","≤5 mnt (%)","≤10 mnt (%)","≤15 mnt (%)","≤30 mnt (%)","Meleset P90 (mnt)","Menang head-to-head (%)"]
allp=[]; tables={}
for key,title in [("h1","H-1 (24 jam sebelum)"),("h0","Hari H, sebelum berangkat"),("after","Setelah berangkat")]:
    d0=np.load(f"{S}/preds_{key}.npz",allow_pickle=True); d={k:(np.round(d0[k]) if k not in ("y","day","farm") else d0[k]) for k in d0.files}; y=d["y"]; days=d["day"]; ud=np.unique(days); idx={u:np.where(days==u)[0] for u in ud}
    names=[k for k in d if k not in ("y","day","farm")]
    e0=y-d["Median per farm"]; rows={"Median per farm":metrics(e0)}; rows["Median per farm"]["Menang head-to-head (%)"]=np.nan
    boots=[np.concatenate([idx[u] for u in rng.choice(ud,len(ud))]) for _ in range(B)]
    for n in names:
        if n=="Median per farm": continue
        e=y-d[n]; r=metrics(e); diff=np.abs(e0)-np.abs(e); win=(diff>0.5).mean()*100; lose=(diff<-0.5).mean()*100
        r["Menang head-to-head (%)"]=win; r["(kalah / seri) %"]=f"{lose:.1f} / {100-win-lose:.1f}"; rows[n]=r
        for met in TEST:
            if met=="Menang head-to-head (%)":
                obs=win-lose; bs=np.array([((diff[b]>0.5).mean()-(diff[b]<-0.5).mean())*100 for b in boots])
            else:
                f=lambda ix,ee:metrics(ee[ix])[met]; obs=r[met]-rows["Median per farm"][met]
                bs=np.array([f(b,e)-f(b,e0) for b in boots])
            p=min(1,2*min((bs<=0).mean(),(bs>=0).mean()))
            better=(obs<0) if met in LOWER else (obs>0)
            allp.append([title,n,met,obs,p,better])
        r["Wilcoxon p (|e| beda?)"]=wilcoxon(np.abs(e),np.abs(e0)).pvalue
    tables[title]=rows
order=np.argsort([x[4] for x in allp]); m=len(allp); adj=np.empty(m); run=0
for rank,i in enumerate(order): run=max(run,min(1,(m-rank)*allp[i][4])); adj[i]=run
for i,x in enumerate(allp): x.append(adj[i])
for title,rows in tables.items():
    print(f"\n==================== {title} · 3.051 truk (Sep+Okt) ====================")
    names=list(rows); print(f"{'metrik':26s}"+"".join(f"{n[:17]:>18s}" for n in names))
    for met in list(rows["Median per farm"].keys())[:-1]+["Menang head-to-head (%)","(kalah / seri) %","Wilcoxon p (|e| beda?)"]:
        vals=[]
        for n in names:
            v=rows[n].get(met,"")
            vals.append(f"{v:>18.2f}" if isinstance(v,(float,np.floating)) and not np.isnan(v) else f"{str(v) if v!='' and not (isinstance(v,float) and np.isnan(v)) else '—':>18s}")
        print(f"{met:26s}"+"".join(vals))
print(f"\n==== Uji: {m} perbandingan (3 skenario × 4 model × 8 metrik), dikoreksi Holm ====")
sig=[x for x in allp if x[6]<0.05]
print("Hasil NYATA setelah koreksi:" if sig else "Tidak ada satu pun perbedaan yang nyata setelah koreksi Holm.")
for x in sig: print(f"   {x[0]} · {x[1]} · {x[2]}: selisih {x[3]:+.2f} → ML {'LEBIH BAIK' if x[5] else 'lebih buruk'} (p Holm {x[6]:.3f})")
raw=sorted([x for x in allp if x[4]<0.05],key=lambda x:x[4])
print(f"\nYang 'nyata' kalau TIDAK dikoreksi (p mentah < 0,05): {len(raw)} dari {m}")
for x in raw: print(f"   {x[0]} · {x[1]} · {x[2]}: selisih {x[3]:+.2f} → ML {'lebih baik' if x[5] else 'lebih buruk'} (p mentah {x[4]:.3f}, p Holm {x[6]:.2f})")
