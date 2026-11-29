import json,subprocess,sys,time
repo,out=sys.argv[1],sys.argv[2]
cut='2026-11-14T00:00:00Z'
with open(out,'w') as f:
  for page in range(1,400):
    for attempt in range(3):
      p=subprocess.run(['gh','api',f'repos/{repo}/issues/events?per_page=100&page={page}'],capture_output=True,text=True)
      if p.returncode==0: break
      time.sleep(10)
    else:
      print('fail page',page,p.stderr[:200]); break
    evs=json.loads(p.stdout)
    if not evs: print('empty',page); break
    for e in evs:
      iss=e.get('issue') or {}
      f.write(json.dumps({'id':e['id'],'event':e['event'],'at':e['created_at'],'n':iss.get('number'),'pr':'pull_request' in iss,
        'label':(e.get('label') or {}).get('name'),'actor':(e.get('actor') or {}).get('login'),'title':iss.get('title','')[:80]})+'\n')
    last=evs[-1]['created_at']
    if page%20==0: print(page,last,flush=True)
    if last<cut: print('done',page,last); break
    time.sleep(1.0)
