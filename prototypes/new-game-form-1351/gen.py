"""Generate the #1351 New Game look/camera/setting prototype.

One markup source feeds both the Claude Design canvas artboards (project/*.dc.html)
and standalone HTML pages (export/*.html) used for phone stills and the repo export.
Availability counts come from the asset library cards (see data.json).
"""
import json, os, sys, html

OUT = sys.argv[1]
D = json.load(open(os.path.join(os.path.dirname(__file__), 'data.json')))

LOOKS = [('ssi', 'SSI pixel'), ('pixel', '3D pixel finish'), ('stylized', 'Stylized 3D'),
         ('realistic', 'Realistic 3D'), ('lowpoly', 'Low-poly')]
CAMS = [('iso', 'Isometric'), ('topdown', 'Top-down'), ('third', 'Third person'),
        ('first', 'First person'), ('side', 'Side view')]
SETS = [('fantasy', 'Fantasy'), ('sci-fi', 'Sci-fi'), ('modern', 'Modern'), ('western', 'Western'),
        ('pirate', 'Pirate'), ('horror', 'Horror')]
SET_IMG = {'fantasy': 'set-fantasy', 'sci-fi': 'set-scifi', 'modern': 'set-modern', 'western': 'set-western',
           'pirate': 'set-pirate', 'horror': 'set-horror', 'post-apocalyptic': 'set-post'}
SET_IMG_3D = {'fantasy': 'set-fantasy-3d', 'modern': 'set-modern-3d', 'horror': 'set-horror-3d',
              'post-apocalyptic': 'set-post-3d'}
COL = {'look': '#74c8ed', 'cam': '#ffbf32', 'set': '#94d742'}
AV = D['avail']

LOCK = ('<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/>'
        '<path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>')
BACK = ('<button class="back" type="button" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true">'
        '<path d="M15 5l-7 7 7 7"/></svg></button>')

CSS = """
body{margin:0;background:#0f0e16}
.board{display:flex;gap:40px;padding:40px;background:#0f0e16;font-family:'Nunito',system-ui,sans-serif;color:#f2ead6}
.phone{position:relative;width:390px;height:844px;border-radius:44px;overflow:hidden;flex:none;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;gap:12px;padding:20px 18px 22px;box-sizing:border-box;
background:radial-gradient(240px circle at 8% 6%,rgb(214 93 14/.34),transparent),radial-gradient(240px circle at 96% 18%,rgb(177 98 134/.32),transparent),radial-gradient(240px circle at 24% 94%,rgb(69 133 136/.36),transparent),radial-gradient(240px circle at 90% 88%,rgb(215 153 33/.22),transparent),#0f0e16}
.phone.bd::before{content:'';position:absolute;inset:-40px;background-image:var(--bd);background-size:cover;background-position:center;filter:blur(28px) saturate(1.2);opacity:.34}
.phone>*{position:relative}
.head{display:grid;grid-template-columns:44px 1fr 44px;align-items:start;text-align:center}
.head>div{grid-column:2}
.back{width:44px;height:44px;border:0;border-radius:50%;background:transparent;color:#f2ead6;display:grid;place-items:center;padding:0}
.back svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
h1{margin:4px 0 10px;font:700 28px 'Fredoka','Nunito',sans-serif}
.dots{display:flex;justify-content:center;gap:8px}
.dots i{width:10px;height:10px;box-sizing:border-box;border:2px solid rgba(242,234,214,.18);border-radius:50%}
.dots i.done{background:#f2ead6;border-color:#f2ead6}.dots i.now{background:#ffbf32;border-color:#ffbf32}
.ask{margin:0;text-align:center;font:700 21px 'Fredoka','Nunito',sans-serif}
.chips{display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:-4px}
.chip{display:flex;align-items:center;gap:6px;min-height:32px;padding:0 12px 0 4px;border:1px solid rgba(242,234,214,.18);border-radius:16px;background:#1e1b28;color:#f2ead6;font:700 13px 'Nunito',sans-serif}
.chip img{width:24px;height:24px;border-radius:12px;object-fit:cover}
.grid{display:grid;gap:12px;align-content:start;overflow:hidden}
.g2{grid-template-columns:repeat(2,minmax(0,1fr))}.g3{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.g1{grid-template-columns:minmax(0,1fr)}
.opt{position:relative;display:grid;gap:6px;padding:7px 7px 8px;border:1px solid rgba(242,234,214,.18);border-radius:22px;background:#1e1b28;color:#f2ead6;font:700 15px 'Nunito',sans-serif;text-align:center;cursor:pointer}
.opt img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:15px}
.g1 .opt{grid-template-columns:132px 1fr;align-items:center;text-align:left;gap:14px;font-size:17px}
.g1 .opt img{aspect-ratio:4/3}
.g1.wide .opt{grid-template-columns:1fr;text-align:center}.g1.wide .opt img{aspect-ratio:16/7}
.g3 .opt{font-size:13px;border-radius:18px;padding:5px 5px 6px}.g3 .opt img{border-radius:13px;aspect-ratio:1}
.opt.on{border-color:var(--c);background:color-mix(in srgb,var(--c) 14%,#1e1b28);box-shadow:0 16px 48px -14px var(--c)}
.opt.on::after{content:'\\2713';position:absolute;top:13px;right:13px;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--c);color:#1d1b16;font-size:16px}
.opt.dis{opacity:.38;filter:grayscale(.85);cursor:default}
.opt.lk{cursor:default;color:rgba(242,234,214,.6)}
.opt.lk img{filter:grayscale(1) brightness(.45)}
.lock{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);width:30px;height:30px;fill:none;stroke:#f2ead6;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.g1 .lock{left:73px;top:50%}
.n{position:absolute;top:12px;left:12px;min-width:22px;height:22px;padding:0 6px;box-sizing:border-box;border-radius:11px;background:rgba(15,14,22,.78);color:#f2ead6;font:800 12px/22px 'Nunito',sans-serif}
.foot{display:flex;justify-content:flex-end}
.next{min-width:128px;min-height:52px;border:0;border-radius:20px;background:#94d742;color:#1d1b16;font:800 18px 'Nunito',sans-serif;box-shadow:0 10px 30px -10px #94d742}
.sub{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.cam{min-height:40px;padding:0 14px;border:1px solid rgba(242,234,214,.18);border-radius:20px;background:#1e1b28;color:#f2ead6;font:700 14px 'Nunito',sans-serif}
.cam.on{border-color:#ffbf32;background:color-mix(in srgb,#ffbf32 18%,#1e1b28)}
.cam.dis{opacity:.35}
.combo{display:grid;gap:12px;align-content:start}
.combo .lab{text-align:center;font:700 16px 'Fredoka',sans-serif;color:rgba(242,234,214,.82)}
"""


def img(n):
    return f'./img/{n}.jpg'


def cams_for(look):
    return [c for c, _ in CAMS if c in AV[look]]


def sets_for(look, cam):
    return AV[look].get(cam, {})


def set_img(look, s):
    if look not in ('ssi',) and s in SET_IMG_3D and look in ('realistic', 'stylized', 'lowpoly'):
        return SET_IMG_3D[s]
    return SET_IMG[s]


def opt(label, image, state, color, count=None, mode='dim'):
    cls = {'on': ' on', 'off': '', 'na': ' dis' if mode == 'dim' else ' lk'}[state]
    dis = ' disabled' if state == 'na' else ''
    pressed = 'true' if state == 'on' else 'false'
    lock = LOCK if (state == 'na' and mode == 'lock') else ''
    n = f'<span class="n">{count}</span>' if count else ''
    return (f'<button class="opt{cls}" type="button" aria-pressed="{pressed}"{dis} style="--c:{color}">'
            f'<img src="{img(image)}" alt="" />{lock}{n}<span>{html.escape(label)}</span></button>')


def head(title, step, total=3):
    dots = ''.join(f'<i class="{"done" if i < step else "now" if i == step else ""}"></i>' for i in range(total))
    return (f'<header class="head">{BACK}<div><h1>{title}</h1><div class="dots" role="img" '
            f'aria-label="Step {step + 1} of {total}">{dots}</div></div></header>')


def chiprow(items):
    if not items:
        return '<div></div>'
    return '<div class="chips">' + ''.join(
        f'<button class="chip" type="button"><img src="{img(i)}" alt="" />{html.escape(l)}</button>' for l, i in items) + '</div>'


def phone(inner_head, ask, chips, grid, bd=None):
    style = f' style="--bd:url({img(bd)})"' if bd else ''
    cls = ' bd' if bd else ''
    return (f'<section class="phone{cls}"{style}>{inner_head}'
            f'<div style="display:grid;gap:10px"><p class="ask">{ask}</p>{chips}</div>{grid}'
            f'<footer class="foot"><button class="next" type="button">Next</button></footer></section>')


def look_grid(v, sel):
    g = v.get('grid_look', 'g2')
    items = ''.join(opt(l, f'look-{k}', 'on' if k == sel else 'off', COL['look'], mode=v['mode']) for k, l in LOOKS)
    return f'<div class="grid {g}" role="group" aria-label="Look">{items}</div>'


def cam_grid(v, look, cam):
    av = cams_for(look)
    g = v.get('grid_cam', 'g2')
    out = []
    for k, l in CAMS:
        ok = k in av
        if not ok and v['mode'] == 'hide':
            continue
        if v.get('autoskip') and len(av) == 1 and not ok:
            continue
        image = 'look-ssi' if (k == 'iso' and look == 'ssi') else f'cam-{k}'
        cnt = sum(AV[look][k].values()) if (ok and v.get('counts')) else None
        out.append(opt(l, image, 'on' if k == cam else ('off' if ok else 'na'), COL['cam'], cnt, v['mode']))
    if v.get('autoskip') and len(av) == 1:
        g = 'g1 wide'
    return f'<div class="grid {g}" role="group" aria-label="Camera">{"".join(out)}</div>'


def set_grid(v, look, cam, picks):
    av = sets_for(look, cam)
    g = v.get('grid_set', 'g2')
    out = []
    for k, l in SETS:
        ok = k in av
        if not ok and v['mode'] == 'hide':
            continue
        cnt = av.get(k) if (ok and v.get('counts')) else None
        out.append(opt(l, set_img(look, k), 'on' if k in picks else ('off' if ok else 'na'), COL['set'], cnt, v['mode']))
    return f'<div class="grid {g}" role="group" aria-label="Setting">{"".join(out)}</div>'


def lab(look=None, cam=None):
    items = []
    if look:
        items.append((dict(LOOKS)[look], f'look-{look}'))
    if cam:
        items.append((dict(CAMS)[cam], 'look-ssi' if (cam == 'iso' and look == 'ssi') else f'cam-{cam}'))
    return items


def board(v):
    look, cam, picks = v['look'], v['cam'], v['sets']
    bd = f'look-{look}' if v.get('backdrop') else None
    phones = []
    if v.get('combined'):
        av = cams_for(look)
        cams = ''.join(
            f'<button class="cam{" on" if k == cam else "" if k in av else " dis"}" type="button" aria-pressed="{"true" if k == cam else "false"}"{"" if k in av else " disabled"}>{l}</button>'
            for k, l in CAMS)
        grid = (f'<div class="combo">{look_grid(v, look)}<div class="lab">How do you see the game?</div>'
                f'<div class="sub" role="group" aria-label="Camera">{cams}</div></div>')
        phones.append(phone(head('Look', 0, 2), 'What should it look like?', '', grid, bd))
        look2, cam2 = v['look2'], v['cam2']
        av2 = cams_for(look2)
        cams2 = ''.join(
            f'<button class="cam{" on" if k == cam2 else "" if k in av2 else " dis"}" type="button" aria-pressed="{"true" if k == cam2 else "false"}"{"" if k in av2 else " disabled"}>{l}</button>'
            for k, l in CAMS)
        grid2 = (f'<div class="combo">{look_grid(v, look2)}<div class="lab">How do you see the game?</div>'
                 f'<div class="sub" role="group" aria-label="Camera">{cams2}</div></div>')
        phones.append(phone(head('Look', 0, 2), 'What should it look like?', '', grid2, bd))
        phones.append(phone(head('World', 1, 2), 'Where does it take place?',
                            chiprow(lab(look, cam)) if v.get('chips') else '', set_grid(v, look, cam, picks), bd))
    else:
        phones.append(phone(head('Look', 0), 'What should it look like?', '', look_grid(v, look), bd))
        phones.append(phone(head('Camera', 1), 'How do you see the game?',
                            chiprow(lab(look)) if v.get('chips') else '', cam_grid(v, look, cam), bd))
        phones.append(phone(head('World', 2), 'Where does it take place?',
                            chiprow(lab(look, cam)) if v.get('chips') else '', set_grid(v, look, cam, picks), bd))
    return '<div class="board">' + ''.join(phones) + '</div>', len(phones)


FONT = '<link rel="preconnect" href="https://fonts.googleapis.com" /><link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&amp;family=Nunito:wght@600;700;800&amp;display=swap" rel="stylesheet" />'


def dc(title, body, w, h):
    props = json.dumps({'$preview': {'width': w, 'height': h}})
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{html.escape(title)}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONT}
<style>{CSS}</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{props}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>
'''


def standalone(title, body):
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>{html.escape(title)}</title>{FONT}<style>{CSS}</style></head>
<body>{body}</body></html>
'''


os.makedirs(os.path.join(OUT, 'project'), exist_ok=True)
os.makedirs(os.path.join(OUT, 'export'), exist_ok=True)
boards, order = {}, []
x, y = 0, 0
for i, v in enumerate(D['variants']):
    body, n = board(v)
    w, h = 40 * 2 + 390 * n + 40 * (n - 1), 844 + 80
    name = 'Main.dc.html' if i == 0 else f'V{i + 1:02d}-{v["slug"]}.dc.html'
    title = f'{chr(65 + i)} · {v["title"]}'
    open(os.path.join(OUT, 'project', name), 'w').write(dc(title, body, w, h))
    open(os.path.join(OUT, 'export', f'{chr(97 + i)}-{v["slug"]}.html'), 'w').write(standalone(title, body))
    boards[name] = {'x': x, 'y': y, 'w': w, 'h': h, 'title': title}
    order.append(name)
    y += h + 120 + 60
canvas = {'v': 3, 'createdOnFiles': {'v': 1, 'at': D['at']}, 'title': D['title'], 'launch': {'view': 'canvas'},
          'pages': [], 'boards': boards, 'order': order,
          'notes': {}, 'designSystems': []}
json.dump(canvas, open(os.path.join(OUT, 'project', 'canvas.json'), 'w'), indent=1)
print('\n'.join(order))
