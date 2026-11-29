import sys,glob,os,collections
sys.path.insert(0,'/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time/deep/11-scripts')
import roll
tot=collections.Counter()
for n in sys.argv[1:]:
    fs=sorted(set(os.path.realpath(p) for p in glob.glob(os.path.expanduser(f'~/.claude/projects/-home-orangekid--aiur-w-its-everdred-open-games-{n}/*.jsonl'))))
    for f in fs:
        ts,rows=roll.claude(f)
        if not ts: continue
        wall=(max(ts)-min(ts)).total_seconds(); s=sum(r[1] for r in rows)
        iv=sorted((r[0].timestamp(),r[0].timestamp()+r[1]) for r in rows); u=0;ce=None
        for a,b in iv:
            if ce is None or a>ce: u+=b-a;ce=b
            elif b>ce: u+=b-ce;ce=b
        # gaps >5 min between consecutive events with no tool running = idle between turns
        idle=0; tss=sorted(t.timestamp() for t in ts)
        for a,b in zip(tss,tss[1:]):
            if b-a>300 and not any(x<=a and y>=b for x,y in iv): idle+=b-a
        by=collections.Counter()
        for r in rows: by[r[2]]+=r[1]
        tot['wall']+=wall;tot['sum']+=s;tot['union']+=u;tot['idle']+=idle
        print(f'#{n} wall {wall/60:.0f}m sum-of-calls {s/60:.0f}m union {u/60:.0f}m ({100*u/wall:.0f}%) idle-gaps {idle/60:.0f}m  top: '+', '.join(f'{k} {v/60:.0f}' for k,v in by.most_common(5)))
print({k:round(v/60) for k,v in tot.items()}, 'union share %.0f%%'%(100*tot['union']/tot['wall']), 'of active %.0f%%'%(100*tot['union']/(tot['wall']-tot['idle'])))
