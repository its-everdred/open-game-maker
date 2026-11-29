import os,re,subprocess,csv,sys
from datetime import datetime,timezone
root=os.path.expanduser('~/.aiur/logs'); rows=[]
for d in sorted(os.listdir(root)):
  L=f'{root}/{d}/log'; f=f'{L}/aiur.log'
  if not os.path.exists(f): continue
  inst='?'
  for g in ('boot.out.log','aiur.log'):
    p=f'{L}/{g}'
    if os.path.exists(p):
      with open(p,errors='replace') as h: txt=h.read(20000)
      m=re.search(r'__AIUR_CONFIG_PATH__:(\S+)',txt)
      if m: inst='games' if 'open-games' in m.group(1) else 'core'; break
  if inst=='?':
    names=os.listdir(L); 
    if any('b3Blbi1nYW1lcw' in n for n in names): inst='games'
    elif any('b3Blbi1nYW1lLW1ha2Vy' in n for n in names): inst='core'
  first=open(f,errors='replace').readline()[:32]
  last=subprocess.run(['tail','-n','1',f],capture_output=True,text=True,errors='replace').stdout[:32]
  def P(s):
    m=re.match(r'(\d{4}-\d\d-\d\dT[\d:.]+[-+]\d\d:\d\d)',s)
    return datetime.fromisoformat(m.group(1)).astimezone(timezone.utc) if m else None
  # boot-ready marker
  rdy=subprocess.run(['grep','-m1','-n','aiur_boot phase=ready\|Running AiurWeb.Endpoint\|dispatch cycle',f],capture_output=True,text=True).stdout[:200]
  rows.append([inst,d,P(first),P(last),rdy.strip()[:120]])
w=csv.writer(open(sys.argv[1],'w')); w.writerow(['instance','rundir','first_utc','last_utc','gap_before_min','ready_line'])
for inst in ('core','games','?'):
  prev=None; n=0; gaps=[]
  for r in [r for r in rows if r[0]==inst]:
    n+=1; gap=(r[2]-prev).total_seconds()/60 if prev and r[2] else None
    if gap is not None: gaps.append(gap)
    w.writerow([inst,r[1],r[2],r[3],round(gap,1) if gap is not None else '',r[4]])
    print(inst,r[1],r[2],r[3],'gap_min=%s'%(round(gap,1) if gap is not None else '-'), 'run_h=%.1f'%((r[3]-r[2]).total_seconds()/3600) if r[3] and r[2] else '')
    prev=r[3]
  print(inst,'runs',n,'gaps>2min',[round(g) for g in gaps if g>2],'sum gaps min',round(sum(g for g in gaps if g>0)))
