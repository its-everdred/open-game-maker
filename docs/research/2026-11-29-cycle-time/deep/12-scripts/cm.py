import json,sys,re
n=int(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2].isdigit() else 350
for f in sys.argv[1].split(','):
    print('=======',f)
    for c in json.load(open(f'gh/{f}.json')):
        b=re.sub(r'\s+',' ',c['body'])
        print(f" [{c['created_at'][5:16]} upd {c['updated_at'][5:16]} {c['user']['login'][:14]}] {b[:n]}")
