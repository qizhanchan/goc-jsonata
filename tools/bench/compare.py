"""goc-jsonata against jsonata-js on the synthetic workload in data/.
python3 compare.py BENCH_BINARY JSONATA.js [RUNS]
The two take turns; medians of RUNS (5). goc uses threads, Node one process per core."""
import os,re,statistics as st,subprocess,sys
BIN,JS=os.path.abspath(sys.argv[1]),os.path.abspath(sys.argv[2]);RUNS=int(sys.argv[3]) if len(sys.argv)>3 else 5
HERE=os.path.dirname(os.path.abspath(__file__));D=[HERE+'/data/rules.json',HERE+'/data/cases.jsonl',HERE+'/data/bindings']
def wait(ps):
    out=[];rss=0
    for p in ps:
        out.append(p.stdout.read());_,_,u=os.wait4(p.pid,0);rss+=u.ru_maxrss
    return out,rss/(1<<20 if sys.platform=='darwin' else 1<<10)
def go(*a): return subprocess.Popen(a,stdout=subprocess.PIPE,text=True)
rate=lambda t:int(re.search(r'evals per s (\d+)',t).group(1))
def goc(n): o,m=wait([go(BIN,*D,'3000',*([str(n)] if n>1 else []))]);return rate(o[0]),m,o[0]
def node(n): o,m=wait([go('node',HERE+'/node.cjs',*D,'400',JS) for _ in range(n)]);return sum(map(rate,o)),m,o[0]
rules={}
print('cores  jsonata-js          goc-jsonata         ratio   (evaluations per second, peak memory MB)')
for n in (1,4,8):
    r={'node':[],'goc':[]}
    for _ in range(RUNS):
        for name,f in (('node',node),('goc',goc)):
            x=f(n);r[name].append(x[:2])
            if n==1:
                for m in re.finditer(r'rule (\S+) ([\d.]+)',x[2]): rules.setdefault(m.group(1),{}).setdefault(name,[]).append(float(m.group(2)))
    a,b=[[st.median(v) for v in zip(*r[k])] for k in('node','goc')]
    print('%5d  %7d /s %5d MB  %7d /s %5d MB  %5.1fx'%(n,*a,*b,b[0]/a[0]),flush=True)
print('\nrule                 jsonata-js us  goc-jsonata us')
for k,v in rules.items(): print('%-20s %13.1f  %14.1f'%(k,st.median(v['node']),st.median(v['goc'])))
