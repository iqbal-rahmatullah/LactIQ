import sys, numpy as np, pandas as pd, warnings, optuna, lightgbm as lgb
warnings.filterwarnings("ignore"); optuna.logging.set_verbosity(optuna.logging.WARNING)
D=sys.argv[1]
p=pd.read_excel(D+"/04_Milk_Receiving_Plan.xlsx",sheet_name="Receiving Plan"); a=pd.read_excel(D+"/03_Milk_Receiving_History.xlsx")
m=p.merge(a.drop(columns=["delivery_note_no","farm_id"]),on="delivery_id").sort_values("actual_arrival_time").reset_index(drop=True)
MIN=lambda s:s.dt.total_seconds()/60
m["ready"]=MIN(m.degassing_end_time-m.actual_arrival_time); m["mon"]=m.actual_arrival_time.dt.month; m["pday"]=(m.actual_arrival_time-pd.Timedelta(hours=6)).dt.date.astype(str)
T=lambda c:m[c].values.astype("datetime64[m]").astype(np.int64)
arr,lab,bay,dend,eta=T("actual_arrival_time"),T("lab_release_time"),T("bay_entry_time"),T("degassing_end_time"),T("eta_delivery_note")
labdur=(lab-T("sampling_end_time")).astype(float)
X=pd.DataFrame(index=m.index)
for f in ["01","02","03"]: X["farm_"+f]=(m.farm_id=="FARM-"+f).astype(int)
X["hour"]=m.actual_arrival_time.dt.hour+m.actual_arrival_time.dt.minute/60; X["dow"]=m.actual_arrival_time.dt.dayofweek; X["vol_plan"]=m.planned_volume_l
F={k:np.zeros(len(m)) for k in ["n_arr_2h","n_in_system","n_in_lab","n_wait_bay","n_in_bay","n_eta_next_2h","lab_recent5"]}
for i,t in enumerate(arr):
    o=np.arange(len(m))!=i; before=o&(arr<t)
    F["n_arr_2h"][i]=(before&(arr>=t-120)).sum()
    F["n_in_system"][i]=(before&(dend>t)).sum()
    F["n_in_lab"][i]=(before&(lab>t)).sum()
    F["n_wait_bay"][i]=(o&(lab<=t)&(bay>t)).sum()
    F["n_in_bay"][i]=(o&(bay<=t)&(dend>t)).sum()
    F["n_eta_next_2h"][i]=(o&(eta>=t)&(eta<t+120)).sum()
    done=o&(lab<=t); F["lab_recent5"][i]=labdur[done][np.argsort(lab[done])][-5:].mean() if done.any() else np.nan
for k,v in F.items(): X[k]=v
# audit: fitur tidak boleh memakai waktu SELESAI truk lain yang belum terjadi — hitung ulang 300 baris dengan pandas murni
rng=np.random.default_rng(3); bad=0
for i in rng.choice(len(m),300,replace=False):
    t=m.actual_arrival_time[i]; o=m.index!=i
    bad+=X.n_in_bay[i]!=((m.bay_entry_time<=t)&(m.degassing_end_time>t)&o).sum()
    bad+=X.n_wait_bay[i]!=((m.lab_release_time<=t)&(m.bay_entry_time>t)&o).sum()
    bad+=X.n_in_lab[i]!=((m.actual_arrival_time<t)&(m.lab_release_time>t)&o).sum()
print("audit:",bad,"kesalahan dari 900 cek"); assert bad==0
print("korelasi fitur dengan 'susu siap':",{k:round(np.corrcoef(X[k].fillna(X[k].median()),m.ready)[0,1],2) for k in ["n_arr_2h","n_in_system","n_in_lab","n_wait_bay","n_in_bay","n_eta_next_2h","lab_recent5","hour"]})
lt=lambda v:m.mon<v; eq=lambda v:m.mon==v
def mk(pp): return lgb.LGBMRegressor(objective="l1",verbose=-1,n_jobs=8,random_state=0,bagging_freq=1,**pp)
def obj(t):
    pp=dict(learning_rate=t.suggest_float("learning_rate",0.005,0.1,log=True),n_estimators=t.suggest_int("n_estimators",100,1500,log=True),num_leaves=t.suggest_int("num_leaves",4,64,log=True),min_child_samples=t.suggest_int("min_child_samples",20,400,log=True),bagging_fraction=t.suggest_float("bagging_fraction",.5,1),feature_fraction=t.suggest_float("feature_fraction",.4,1),reg_lambda=t.suggest_float("reg_lambda",1e-3,10,log=True))
    return np.mean([np.abs(m.ready[eq(v)].values-mk(pp).fit(X[lt(v)],m.ready[lt(v)]).predict(X[eq(v)])).mean() for v in (7,8)])
st=optuna.create_study(direction="minimize",sampler=optuna.samplers.TPESampler(seed=0)); st.optimize(obj,n_trials=40); print("parameter terbaik:",st.best_params)
P={"Konstanta 97 mnt (rencana tim)":[],"Median per farm":[],"Aturan: median per jumlah truk di sistem":[],"Aturan: median per farm × truk di sistem":[],"Aturan: median per truk di lab × antre bay":[],"LightGBM (tuned)":[]}; ys=[]; days=[]
for mon in (9,10):
    tr=lt(mon); te=eq(mon); ys.append(m.ready[te].values); days.append(m.pday[te].values)
    P["Konstanta 97 mnt (rencana tim)"].append(np.full(te.sum(),97.0)); P["Median per farm"].append(m[te].farm_id.map(m[tr].groupby("farm_id").ready.median()).values)
    b=lambda d:d.n_in_system.clip(upper=12); kk=X.assign(r=m.ready,f=m.farm_id,b=b(X),lb=X.n_in_lab.clip(upper=8).astype(str)+"_"+X.n_wait_bay.clip(upper=4).astype(str))
    g1=kk[tr].groupby("b").r.median(); P["Aturan: median per jumlah truk di sistem"].append(kk[te].b.map(g1).fillna(m.ready[tr].median()).values)
    g2=kk[tr].groupby(["f","b"]).r.median(); P["Aturan: median per farm × truk di sistem"].append(np.array([g2.get((f,bb),g1.get(bb)) for f,bb in zip(kk[te].f,kk[te].b)],dtype=float))
    g3=kk[tr].groupby("lb").r.median(); P["Aturan: median per truk di lab × antre bay"].append(kk[te].lb.map(g3).fillna(m.ready[tr].median()).values)
    P["LightGBM (tuned)"].append(np.round(mk(st.best_params).fit(X[tr],m.ready[tr]).predict(X[te])))
y=np.concatenate(ys); dd=np.concatenate(days); ud=np.unique(dd); idx={u:np.where(dd==u)[0] for u in ud}; e0=np.abs(y-np.concatenate(P["Aturan: median per truk di lab × antre bay"]))
print(f"\nUJI Sep+Okt · {len(y)} truk · target = menit dari truk tiba sampai susu selesai dipompa (median {np.median(y):.0f})")
for n,pl in P.items():
    e=np.abs(y-np.concatenate(pl)); bs=[(e[s]-e0[s]).mean() for s in (np.concatenate([idx[u] for u in rng.choice(ud,len(ud))]) for _ in range(2000))]; ci=np.percentile(bs,[2.5,97.5])
    win=((e0-e)>0.5).mean()*100; lose=((e-e0)>0.5).mean()*100
    print(f"  {n:32s} MAE {e.mean():6.2f} | total {e.sum()/60:7.0f} jam | ≤15 mnt {(e<=15).mean()*100:5.1f}% | ≤30 mnt {(e<=30).mean()*100:5.1f}% | P90 {np.percentile(e,90):5.0f} | vs ATURAN TERBAIK {(e-e0).mean():+.2f} [{ci[0]:+.2f},{ci[1]:+.2f}] | menang/kalah vs aturan {win:.0f}%/{lose:.0f}%")
