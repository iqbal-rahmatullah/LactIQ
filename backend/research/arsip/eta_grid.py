import runpy, json, sys, io, contextlib
with contextlib.redirect_stdout(io.StringIO()): g=runpy.run_path(sys.path[0]+"/eta_metrics_round.py")
out=[[x[0],x[1],x[2],round(float(x[3]),2),round(float(x[4]),4),bool(x[5]),round(float(x[6]),3)] for x in g["allp"]]
json.dump(out,open(sys.path[0]+"/grid.json","w"),ensure_ascii=False)
print(len(out),"uji |",sum(r[4]<.05 for r in out),"p mentah<0.05 |",sum(r[6]<.05 for r in out),"Holm<0.05")
for r in out:
    if r[4]<.05: print(r)
