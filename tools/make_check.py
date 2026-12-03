"""Sample the official WHO SD columns (SD3neg..SD3) into tests/who_check.json.
The JS test then recomputes every value from L/M/S in data.js and compares."""
import json, os, openpyxl
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data-src")
FILES = {("wfa","std"):"std_wfa",("hfa","std"):"std_lhfa",("bfa","std"):"std_bmi",
         ("wfa","ref"):"ref_wfa",("hfa","ref"):"ref_hfa",("bfa","ref"):"ref_bmi"}
ZCOL = {-3:"SD3neg",-2:"SD2neg",-1:"SD1neg",0:"SD0",1:"SD1",2:"SD2",3:"SD3"}
out = []
for (ind, kind), pre in FILES.items():
    for sex in ("boys","girls"):
        ws = openpyxl.load_workbook(os.path.join(SRC, "%s_%s.xlsx" % (pre, sex)), read_only=True, data_only=True).worksheets[0]
        rows = list(ws.iter_rows(values_only=True))
        head = rows[0]; body = rows[1:]
        step = 37 if kind == "std" else 7
        for i, r in enumerate(body):
            if i % step and i != len(body)-1: continue
            key = int(r[0])
            m = key / 30.4375 if kind == "std" else key
            exp = {str(z): r[head.index(c)] for z, c in ZCOL.items()}
            out.append({"ind":ind,"sex":sex,"kind":kind,"key":key,"m":m,"exp":exp})
json.dump(out, open(os.path.join(ROOT,"tests","who_check.json"),"w"))
print(len(out),"rows")
