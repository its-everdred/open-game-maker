import re,glob,os,csv,collections,sys
out=csv.writer(open(os.path.expanduser('~/.cache/ogm-cycle-time/17/transitions.csv'),'w'))
out.writerow(['ts','inst','run','issue','action','to','expected','writer','outcome'])
rx=re.compile(r'^(\S+) \w+: ticket_transition issue_id=(\S+) action=(\S+) to="?([^" ]+)"? expected=("?[^" ]+"?) writer=(\S+) outcome=(.*)$')
runs={}
for f in sorted(glob.glob('*/log/aiur.log')):
    run=f.split('/')[0]; inst=None
    with open(f,errors='replace') as fh:
        for line in fh:
            if inst is None:
                m=re.search(r'\.config/aiur/([0-9a-f]{10})/',line) or re.search(r'aiur-orangekid-([0-9a-f]{10})@',line)
                if m: inst=m.group(1)
            if 'ticket_transition' in line:
                m=rx.match(line.rstrip('\n'))
                if m:
                    ts,i,a,to,exp,w,o=m.groups()
                    out.writerow([ts,inst,run,i,a,to,exp.strip('"'),w,o[:120]])
    runs[run]=inst
for r,i in runs.items(): print(r,i)
