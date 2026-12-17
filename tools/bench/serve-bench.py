import subprocess,sys,time,json,tempfile,threading,http.client,shutil,os,random
# python3 serve-bench.py JSONATAD DATA_DIR [WORKERS] : requests per second and latency
# over HTTP with the benchmark's rules. Clients are separate processes.
BIN,D=sys.argv[1:3];W=sys.argv[3] if len(sys.argv)>3 else None
if BIN=='client':
    port,seed=int(sys.argv[3]),int(sys.argv[4]);cs=[(r,b.encode()) for r,b in map(json.loads,open(D+'/bench-http.jsonl'))]
    c=http.client.HTTPConnection('127.0.0.1',port);random.seed(seed);lat=[];end=time.time()+4;bad=0
    while time.time()<end:
        r,b=random.choice(cs);t=time.perf_counter();c.request('POST','/v1/rules/%s/evaluate'%r,b);x=c.getresponse();x.read();lat.append(time.perf_counter()-t);bad+=x.status!=200
    print(json.dumps([lat,bad]));sys.exit()
tmp=tempfile.mkdtemp();data=tempfile.mkdtemp();port=random.randint(18000,28000)
rules=json.load(open(D+'/rules.json'))
cases=[json.loads(l) for l in open(D+'/cases.jsonl')]
srv=subprocess.Popen([BIN,'--addr','127.0.0.1:%d'%port,'--data-dir',data,'--bindings',D+'/bindings']+(['--workers',W] if W else []),stderr=subprocess.DEVNULL)
for _ in range(100):
    try: h=http.client.HTTPConnection('127.0.0.1',port);h.request('GET','/healthz');h.getresponse().read();break
    except OSError: time.sleep(.1)
try:
    c=http.client.HTTPConnection('127.0.0.1',port);ok=set()
    for i,r in enumerate(rules):
        c.request('PUT','/v1/rules/r%d'%i,json.dumps({'expression':r['text']}));x=c.getresponse();x.read()
        if x.status==200: ok.add(i)
    with open(tmp+'/bench-http.jsonl','w') as f:
        for k in cases:
            if k['r'] in ok: f.write(json.dumps(['r%d'%k['r'],k['data']])+'\n')
    for n in (1,8,24):
        ps=[subprocess.Popen([sys.executable,__file__,'client',tmp,str(port),str(i)],stdout=subprocess.PIPE,text=True) for i in range(n)]
        lat=[];bad=0
        for p in ps: l,b=json.loads(p.communicate()[0]);lat+=l;bad+=b
        lat.sort();print('%2d clients: %6.0f req/s  p50 %.2f ms  p99 %.2f ms  not-200 %d'%(n,len(lat)/4,lat[len(lat)//2]*1e3,lat[len(lat)*99//100]*1e3,bad),flush=True)
    print('rss MB',int(subprocess.run(['ps','-o','rss=','-p',str(srv.pid)],capture_output=True,text=True).stdout)//1024)
finally: srv.terminate();srv.wait();shutil.rmtree(tmp);shutil.rmtree(data)
