import json,subprocess,sys
owner,name,out=sys.argv[1],sys.argv[2],sys.argv[3]
Q='''query($o:String!,$n:String!,$c:String){repository(owner:$o,name:$n){pullRequests(first:50,after:$c,orderBy:{field:CREATED_AT,direction:DESC}){pageInfo{hasNextPage endCursor}
nodes{number title createdAt mergedAt closedAt isDraft state headRefName mergeCommit{oid}
commits(last:1){nodes{commit{committedDate pushedDate oid}}}
files(first:20){nodes{path}}
timelineItems(last:15,itemTypes:[READY_FOR_REVIEW_EVENT,CONVERT_TO_DRAFT_EVENT,HEAD_REF_FORCE_PUSHED_EVENT,MERGED_EVENT]){nodes{__typename ... on ReadyForReviewEvent{createdAt} ... on ConvertToDraftEvent{createdAt} ... on HeadRefForcePushedEvent{createdAt} ... on MergedEvent{createdAt}}}}}}}'''
res=[];c=None
while True:
  a=['gh','api','graphql','-f','query='+Q,'-F','o='+owner,'-F','n='+name]
  if c: a+=['-F','c='+c]
  r=subprocess.run(a,capture_output=True,text=True)
  if r.returncode: sys.exit(r.stderr[:500])
  d=json.loads(r.stdout)
  pr=d['data']['repository']['pullRequests'];res+=pr['nodes']
  print(len(res),res[-1]['createdAt'],file=sys.stderr)
  if not pr['pageInfo']['hasNextPage'] or res[-1]['createdAt']<'2026-11-08': break
  c=pr['pageInfo']['endCursor']
json.dump(res,open(out,'w'))
