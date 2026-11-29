import csv,sys,statistics as st
def q(v,p):
    v=sorted(v); 
    if not v: return None
    i=min(len(v)-1,int(p*len(v))); return v[i]
for repo in ['core','games']:
    rows=list(csv.DictReader(open(f'data/ledger-{repo}.csv')))
    def f(x):
        try: return float(x)
        except: return None
    for name,sel in [('all merged filed>=11-15',lambda r:r['filed']>='2026-11-15' and r['merged']),
                     ('merged, filed>=11-26',lambda r:r['filed']>='2026-11-26' and r['merged']),
                     ('fast: filed->merged 2-8h',lambda r:r['merged'] and f(r['h_filed_merged']) is not None and 2<=f(r['h_filed_merged'])<=8 and r['filed']>='2026-11-15')]:
        R=[r for r in rows if sel(r)]
        print(f'\n== {repo} {name} n={len(R)}')
        for c in ['h_filed_todo','h_todo_dispatched','h_dispatched_pr','h_pr_ready','h_ready_cistart','h_ready_green','h_green_merged','h_merged_published','h_published_verified','h_filed_merged','h_filed_prod','h_filed_closed','lh_in_progress','lh_ci_wait','lh_human_review','lh_rework','lh_todo','dispatches','rework_rounds','ci_attempts','prs']:
            v=[f(r[c]) for r in R if f(r[c]) is not None]
            if v: print(f'{c:22s} n={len(v):3d} med={st.median(v)*60 if c.startswith(("h_","lh_")) else st.median(v):8.1f} p75={(q(v,.75))*(60 if c.startswith(("h_","lh_")) else 1):8.1f} p90={(q(v,.9))*(60 if c.startswith(("h_","lh_")) else 1):8.1f} sum_h={sum(v) if c.startswith(("h_","lh_")) else 0:8.0f}')
