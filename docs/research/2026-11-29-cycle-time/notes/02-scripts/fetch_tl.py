import json,subprocess,sys,os
S=sys.argv[1]; repo=sys.argv[2]; kind=sys.argv[3]  # issue|pr
d=json.load(open(f'{S}/raw/issues-{repo}.json'))
W='2026-11-15T00:00:00Z'
nums=[x['number'] for x in d if (('pull_request' in x)==(kind=='pr')) and (x['created_at']>=W or (x.get('closed_at') or '')>=W)]
out=f'{S}/raw/tl-{kind}-{repo}.json'
cache=json.load(open(out)) if os.path.exists(out) else {}
nums=[n for n in nums if str(n) not in cache]
ITEMS='LABELED_EVENT, UNLABELED_EVENT, CLOSED_EVENT, REOPENED_EVENT' + (', READY_FOR_REVIEW_EVENT, CONVERT_TO_DRAFT_EVENT, MERGED_EVENT' if kind=='pr' else '')
frag='''timelineItems(first:100, after:%s, itemTypes:[%s]){pageInfo{hasNextPage endCursor} nodes{__typename
 ... on LabeledEvent{createdAt label{name}} ... on UnlabeledEvent{createdAt label{name}}
 ... on ClosedEvent{createdAt} ... on ReopenedEvent{createdAt} %s}}'''
prx='... on ReadyForReviewEvent{createdAt} ... on ConvertToDraftEvent{createdAt} ... on MergedEvent{createdAt}' if kind=='pr' else ''
def q(batch):
    parts=[]
    for n,cur in batch:
        a='null' if cur is None else json.dumps(cur)
        extra=' closingIssuesReferences(first:10){nodes{number}} headRefOid' if kind=='pr' else ''
        typ='pullRequest' if kind=='pr' else 'issue'
        parts.append(f'n{n}: {typ}(number:{n}){{number{extra} '+frag%(a,ITEMS,prx)+'}')
    return 'query{repository(owner:"its-everdred",name:"%s"){%s}}'%(repo,' '.join(parts))
pending=[(n,None) for n in nums]
while pending:
    batch=pending[:15]; pending=pending[15:]
    r=subprocess.run(['gh','api','graphql','-f','query='+q(batch)],capture_output=True,text=True)
    if r.returncode!=0:
        print('ERR',r.stderr[:300],file=sys.stderr)
        try: data=json.loads(r.stdout)['data']['repository']
        except Exception: continue
    else: data=json.loads(r.stdout)['data']['repository']
    for n,cur in batch:
        node=data.get(f'n{n}')
        if not node: continue
        c=cache.setdefault(str(n),{'events':[]})
        c['events']+=node['timelineItems']['nodes']
        if kind=='pr': c['closing']=[x['number'] for x in node['closingIssuesReferences']['nodes']]; c['sha']=node['headRefOid']
        pi=node['timelineItems']['pageInfo']
        if pi['hasNextPage']: pending.append((n,pi['endCursor']))
    json.dump(cache,open(out,'w'))
print(repo,kind,len(cache))
