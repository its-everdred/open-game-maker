"""Angular rim profile of a round control: peak rim luminance above fill at N angles.
usage: rim_profile.py ref.png cx,cy,r cand.png cx,cy,r"""
import sys, math
from PIL import Image
def profile(path, geo, n=24):
    cx, cy, r = map(float, geo.split(','))
    g = Image.open(path).convert('L')
    fill = sorted(g.getpixel((int(cx + r*0.5*math.cos(t)), int(cy + r*0.5*math.sin(t)))) for t in (0.6, 2.5, 4.0, 5.5))[1]
    out = []
    for k in range(n):
        a = 2*math.pi*k/n
        band = [g.getpixel((int(round(cx+(r+d)*math.sin(a))), int(round(cy-(r+d)*math.cos(a)))))
                for d in [r*f for f in (-0.10,-0.08,-0.06,-0.04,-0.02,0,0.02)]]
        out.append(max(band) - fill)
    return out, fill
def corr(a, b):
    ma, mb = sum(a)/len(a), sum(b)/len(b)
    num = sum((x-ma)*(y-mb) for x, y in zip(a, b))
    den = math.sqrt(sum((x-ma)**2 for x in a)*sum((y-mb)**2 for y in b)) or 1e-9
    return num/den
pa, fa = profile(sys.argv[1], sys.argv[2]); pb, fb = profile(sys.argv[3], sys.argv[4])
mod = lambda p: (max(p)-min(p))/max(max(p),1)
print('angles 0=top, step 15deg')
print('ref ', pa, 'fill', fa, 'modulation %.2f' % mod(pa))
print('cand', pb, 'fill', fb, 'modulation %.2f' % mod(pb))
print('profile correlation %.2f' % corr(pa, pb))
ok = corr(pa, pb) >= 0.8 and abs(mod(pa)-mod(pb)) <= 0.25
print('RIM GATE', 'pass' if ok else 'FAIL')
sys.exit(0 if ok else 1)
