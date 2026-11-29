import os,re,sys,csv,collections
rows=[]
for inst,repo in (('e110d74831/open-game-maker','core'),('940a3884be/open-games','games')):
  D=f'/home/orangekid/.config/aiur/{inst}/ticket-events'
  for fn in os.listdir(D):
    m=re.search(r'\.(\d+)\.events\.log$',fn)
    if not m: continue
    for l in open(f'{D}/{fn}',errors='replace'):
      if '[event:command]' in l or l[:10]<'2026-11-15': continue
      mm=re.search(r'ticket\.(\d+)\.(agent\.(?:blocked|unblocked|handoff\.blocked|work\.[a-z.-]*blocked|work\.dependency\.wait|push-blocked|review\.media\.blocked|attention\.[a-z_-]*))(?::\s*(.*))?$',l.strip())
      if mm: rows.append([repo,mm.group(1),l[:27],mm.group(2),(mm.group(3) or '')[:200]])
rows.sort(key=lambda r:(r[0],int(r[1]),r[2]))
w=csv.writer(open(sys.argv[1],'w')); w.writerow(['repo','ticket','at','event','text']); w.writerows(rows)
c=collections.Counter((r[0],r[3]) for r in rows); print(c.most_common(30))
# text classes for agent.blocked
cls=collections.Counter()
for r in rows:
  if r[3]=='agent.blocked':
    t=r[4].lower()
    k=('executor' if 'executor' in t else 'host/capture/upload' if re.search('host|capture|upload|still|render|preview',t) else 'ci/pr/draft' if re.search(r'\bci\b|draft|pr #|merge|review',t) else 'dependency/ticket' if re.search('#\d+|depend|wait',t) else 'asset/library/write' if re.search('asset|library|write|readonly|erofs|lock',t) else 'other')
    cls[(r[0],k)]+=1
print(cls)
