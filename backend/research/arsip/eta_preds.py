import sys, numpy as np, pandas as pd, warnings, optuna, lightgbm as lgb, xgboost as xgb
from catboost import CatBoostRegressor
from sklearn.ensemble import HistGradientBoostingRegressor as HGB, RandomForestRegressor as RF, ExtraTreesRegressor as ET
from sklearn.linear_model import QuantileRegressor
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.inspection import permutation_importance
warnings.filterwarnings("ignore"); optuna.logging.set_verbosity(optuna.logging.WARNING)
D=sys.argv[1]
p=pd.read_excel(D+"/04_Milk_Receiving_Plan.xlsx",sheet_name="Receiving Plan")
a=pd.read_excel(D+"/03_Milk_Receiving_History.xlsx")
m=p.merge(a.drop(columns=["delivery_note_no","farm_id"]),on="delivery_id").sort_values("planned_departure_time").reset_index(drop=True)
MIN=lambda s:s.dt.total_seconds()/60
m["dep"]=MIN(m.actual_departure_time-m.planned_departure_time); m["tt"]=MIN(m.actual_arrival_time-m.actual_departure_time); m["late"]=MIN(m.actual_arrival_time-m.eta_delivery_note)
m["mon"]=m.planned_departure_time.dt.month; m["pday"]=(m.planned_departure_time-pd.Timedelta(hours=6)).dt.date
pdt=m.planned_departure_time; S0=pd.DataFrame(index=m.index)
for f in ["01","02","03"]: S0["farm_"+f]=(m.farm_id=="FARM-"+f).astype(int)
S0["hour"]=pdt.dt.hour+pdt.dt.minute/60; S0["dow"]=pdt.dt.dayofweek; S0["dom"]=pdt.dt.day; S0["vol"]=m.planned_volume_l; S0["tanker"]=m.tanker_id.str[-3:].astype(int)
S0["gap_prev"]=m.groupby("farm_id").planned_departure_time.diff().dt.total_seconds()/60
S0["gap_next"]=-m.groupby("farm_id").planned_departure_time.diff(-1).dt.total_seconds()/60
ptm=pdt.values.astype("datetime64[m]").astype(np.int64); S0["n_plan_2h"]=np.array([((ptm>=t-120)&(ptm<=t+120)).sum()-1 for t in ptm])
STD={"FARM-01":90,"FARM-02":150,"FARM-03":190}
mt=m.sort_values(["tanker_id","planned_departure_time"]); prev_out=pd.Series(pd.NaT,index=m.index,dtype="datetime64[ns]"); prev_out.loc[mt.index]=mt.groupby("tanker_id").weigh_out_time.shift().values
S0["tanker_slack"]=MIN(m.planned_departure_time-(prev_out+pd.to_timedelta(m.farm_id.map(STD),unit="m")))
def lag(cut,col,known,ks,same_farm,tag):
    out={f"{tag}{k}":np.full(len(m),np.nan) for k in ks}; K=max(ks)
    groups=[g.index.values for _,g in m.groupby("farm_id")] if same_farm else [m.index.values]
    for idx in groups:
        kt=m.loc[idx,known].values; o=np.argsort(kt,kind="stable"); kts=kt[o]; ids=idx[o]; vs=m.loc[idx,col].values[o]
        pos=np.searchsorted(kts,cut[idx],side="left")
        for i,j in zip(idx,pos):
            lo=max(0,j-K-1); w=vs[lo:j][ids[lo:j]!=i]
            for k in ks: out[f"{tag}{k}"][i]=w[-k:].mean() if len(w) else np.nan
    return pd.DataFrame(out,index=m.index)
def build(scen):
    cut={"H-1":(pdt-pd.Timedelta(hours=24)).values,"Hari H, sebelum berangkat":(pdt-pd.Timedelta(minutes=15)).values,"Setelah berangkat":m.actual_departure_time.values}[scen]
    X=S0.copy(); X.loc[~(prev_out.values<cut),"tanker_slack"]=np.nan
    X=X.join(lag(cut,"dep","actual_departure_time",[1,3,10,30],True,"lagdep_farm_")).join(lag(cut,"dep","actual_departure_time",[5,20],False,"lagdep_all_"))
    X=X.join(lag(cut,"tt","actual_arrival_time",[1,3,10,30],True,"lagtt_farm_")).join(lag(cut,"late","actual_arrival_time",[10,30],True,"laglate_farm_"))
    if scen=="Setelah berangkat": X["dep_own"]=m.dep; X["dep_hour"]=m.actual_departure_time.dt.hour+m.actual_departure_time.dt.minute/60
    X["noise"]=np.random.default_rng(1).normal(size=len(m)); return X,cut
def audit(X,cut,scen):
    rng=np.random.default_rng(7); bad=0
    for i in rng.choice(len(m),300,replace=False):
        for col,known,tag,k,same in [("dep","actual_departure_time","lagdep_farm_",3,True),("dep","actual_departure_time","lagdep_all_",5,False),("tt","actual_arrival_time","lagtt_farm_",10,True)]:
            c=m[(m[known]<cut[i])&(m.index!=i)]; c=c[c.farm_id==m.farm_id[i]] if same else c
            exp=c.sort_values(known,kind="stable")[col].tail(k).mean() if len(c) else np.nan
            got=X.loc[i,f"{tag}{k}"]; bad+=not((np.isnan(exp) and np.isnan(got)) or abs(exp-got)<1e-6)
    if scen!="Setelah berangkat": bad+=int((m.actual_departure_time.values<cut).sum())
    print(f"  audit anti-bocor: {bad} kesalahan dari 900 cek + cek 'truk sendiri belum berangkat'",flush=True); assert bad==0
def fixed():
    imp=lambda mdl:make_pipeline(SimpleImputer(strategy="median"),mdl)
    return {"Regresi kuantil linear":imp(make_pipeline(StandardScaler(),QuantileRegressor(quantile=.5,alpha=1e-3,solver="highs"))),
            "Random forest":imp(RF(n_estimators=400,min_samples_leaf=50,max_features=.5,n_jobs=8,random_state=0)),
            "ExtraTrees":imp(ET(n_estimators=400,min_samples_leaf=50,max_features=.5,n_jobs=8,random_state=0))}
def mk(kind,p):
    if kind=="HistGB (sklearn)": return HGB(loss="absolute_error",random_state=0,**p)
    if kind=="LightGBM": return lgb.LGBMRegressor(objective="l1",verbose=-1,n_jobs=8,random_state=0,bagging_freq=1,**p)
    if kind=="XGBoost": return xgb.XGBRegressor(objective="reg:absoluteerror",tree_method="hist",n_jobs=8,random_state=0,**p)
    return CatBoostRegressor(loss_function="MAE",verbose=0,thread_count=8,random_seed=0,**p)
def space(kind,t):
    lr=t.suggest_float("learning_rate",0.005,0.1,log=True)
    if kind=="HistGB (sklearn)": return dict(learning_rate=lr,max_iter=t.suggest_int("max_iter",100,1200,log=True),max_leaf_nodes=t.suggest_int("max_leaf_nodes",4,63,log=True),min_samples_leaf=t.suggest_int("min_samples_leaf",20,400,log=True),l2_regularization=t.suggest_float("l2_regularization",1e-3,10,log=True),max_features=t.suggest_float("max_features",.4,1))
    if kind=="LightGBM": return dict(learning_rate=lr,n_estimators=t.suggest_int("n_estimators",100,1500,log=True),num_leaves=t.suggest_int("num_leaves",4,64,log=True),min_child_samples=t.suggest_int("min_child_samples",20,400,log=True),bagging_fraction=t.suggest_float("bagging_fraction",.5,1),feature_fraction=t.suggest_float("feature_fraction",.4,1),reg_lambda=t.suggest_float("reg_lambda",1e-3,10,log=True))
    if kind=="XGBoost": return dict(learning_rate=lr,n_estimators=t.suggest_int("n_estimators",100,1500,log=True),max_depth=t.suggest_int("max_depth",2,8),min_child_weight=t.suggest_float("min_child_weight",1,50,log=True),subsample=t.suggest_float("subsample",.5,1),colsample_bytree=t.suggest_float("colsample_bytree",.4,1),reg_lambda=t.suggest_float("reg_lambda",1e-3,10,log=True))
    return dict(learning_rate=lr,iterations=t.suggest_int("iterations",200,1500,log=True),depth=t.suggest_int("depth",3,8),l2_leaf_reg=t.suggest_float("l2_leaf_reg",1,20,log=True))
TRIALS={"LightGBM":40,"XGBoost":30,"CatBoost":20}
import json
for scen,y,key in [("H-1","late","h1"),("Hari H, sebelum berangkat","late","h0"),("Setelah berangkat","tt","after")]:
    X,cut=build(scen); audit(X,cut,scen)
    lt=lambda s,v:s<v; eq=lambda s,v:s==v
    best={}
    for kind,n in TRIALS.items():
        def obj(t,kind=kind):
            pp=space(kind,t); return np.mean([np.abs(m[eq(m.mon,v)][y].values-mk(kind,pp).fit(X[lt(m.mon,v)],m[lt(m.mon,v)][y]).predict(X[eq(m.mon,v)])).mean() for v in (7,8)])
        st=optuna.create_study(direction="minimize",sampler=optuna.samplers.TPESampler(seed=0)); st.optimize(obj,n_trials=n); best[kind]=st.best_params
        print(scen,kind,"val",round(st.best_value,2),flush=True)
    out={"y":[],"day":[],"farm":[],"Median per farm":[]}
    for mon in (9,10):
        tr=lt(m.mon,mon); te=eq(m.mon,mon)
        out["y"].append(m[te][y].values); out["day"].append(m[te].pday.astype(str).values); out["farm"].append(m[te].farm_id.values)
        out["Median per farm"].append(m[te].farm_id.map(m[tr].groupby("farm_id")[y].median()).values)
        for kind,pp in best.items(): out.setdefault(kind,[]).append(mk(kind,pp).fit(X[tr],m[tr][y]).predict(X[te]))
        out.setdefault("Ensemble 3 boosting",[]).append(np.mean([out[k][-1] for k in best],axis=0))
    np.savez(sys.path[0]+f"/preds_{key}.npz",**{k:np.concatenate(v) for k,v in out.items()})
    json.dump(best,open(sys.path[0]+f"/params_{key}.json","w"),indent=1)
    print(scen,"disimpan",flush=True)
