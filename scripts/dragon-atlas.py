# Détoure le dragon (fond gris uni, plaque propre = moyenne des 20 premières images vides)
# et construit la planche atlas.webp + atlas.json pour l'animation de rafraîchissement.
# Usage : ffmpeg -i video.mp4 SRC/frames/%03d.png ; SRC/plate.png = médiane des 20 premières images (vides)
#         python3 scripts/dragon-atlas.py SRC src/assets/dragon
import cv2, numpy as np, json, math, sys
SRC, OUT = sys.argv[1], sys.argv[2]
S = 0.36                       # échelle vidéo -> planche
B = cv2.imread(f'{SRC}/plate.png').astype(np.float32)
def load(i): return cv2.imread(f'{SRC}/frames/{i+1:03d}.png')

# Timeline : (début, fin, vitesse) en images vidéo
SEG = [(30, 52, 2.4), (52, 100, 2.8), (100, 125, 1.4), (125, 190, 3.4), (190, 234, 2.4)]
seq = []
for a, b, r in SEG:
    t = float(a)
    while t < b - 1e-6: seq.append(int(round(t))); t += r
seq.append(234)

def matte(I):
    If = I.astype(np.float32)
    d = np.abs(If - B).max(2)
    a = np.clip((d - 9) / 34, 0, 1)
    return If, a

pieces = []   # (img RGBA, ox, oy, kind, frame idx)
meta_frames, meta_ball = [], []
merged_from = None
for n, vf in enumerate(seq):
    I = load(vf); If, a = matte(I)
    m = (a > 0.25).astype(np.uint8)
    cnt, lab, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(m, np.ones((11, 11), np.uint8)))
    comps = sorted([j for j in range(1, cnt) if st[j, 4] > 400], key=lambda j: -st[j, 4])
    def crop(mask_lbl):
        reg = cv2.GaussianBlur((lab == mask_lbl).astype(np.float32), (5, 5), 0)
        al = a * np.clip(reg * 2, 0, 1)
        ys, xs = np.nonzero(al > 0.02)
        if len(xs) == 0: return None
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        A = al[y0:y1, x0:x1]; Ic = If[y0:y1, x0:x1]; Bc = B[y0:y1, x0:x1]
        safe = np.maximum(A, 0.12)[..., None]
        F = np.clip(Bc + (Ic - Bc) / safe, 0, 255)
        F = np.where((A < 0.12)[..., None], Ic * 0.6, F)   # bords quasi transparents : on assombrit le gris
        rgba = np.dstack([F, A * 255]).astype(np.uint8)
        w, h = max(1, round((x1 - x0) * S)), max(1, round((y1 - y0) * S))
        rgba = cv2.resize(rgba, (w, h), interpolation=cv2.INTER_AREA)
        return rgba, int(x0), int(y0), int(x1 - x0), int(y1 - y0), (x0 <= 1 or x1 >= 1279)
    body = crop(comps[0]) if comps else None
    ball = None
    if len(comps) > 1:
        # le ballon : le 2e morceau, à gauche du dragon
        bb = crop(comps[1])
        if bb and not bb[5]: ball = bb
    pieces.append((n, 'body', body)); pieces.append((n, 'ball', ball))

# Rangement en étagères
items = [(n, k, p) for n, k, p in pieces if p is not None]
items.sort(key=lambda t: -t[2][0].shape[0])
W = 2048; x = y = shelf = 0; pos = {}
for n, k, p in items:
    h, w = p[0].shape[:2]
    if x + w > W: x = 0; y += shelf + 2; shelf = 0
    pos[(n, k)] = (x, y); x += w + 2; shelf = max(shelf, h)
H = y + shelf
sheet = np.zeros((H, W, 4), np.uint8)
for n, k, p in items:
    px, py = pos[(n, k)]; h, w = p[0].shape[:2]
    sheet[py:py + h, px:px + w] = p[0]

tops, bots = [], []
frames, balls = [], []
for n in range(len(seq)):
    body = dict((k, p) for nn, k, p in pieces if nn == n)
    b, bl = body['body'], body['ball']
    if b:
        px, py = pos[(n, 'body')]; h, w = b[0].shape[:2]
        frames.append([px, py, w, h, b[1], b[2], b[3], b[4]]); tops.append(b[2]); bots.append(b[2] + b[4])
    else: frames.append(None)
    if bl:
        px, py = pos[(n, 'ball')]; h, w = bl[0].shape[:2]
        balls.append([px, py, w, h, bl[1], bl[2], bl[3], bl[4]])
    else: balls.append(None)

def first(vf): return next(i for i, v in enumerate(seq) if v >= vf)
meta = dict(fps=24, vw=1280, top=int(min(tops)), bottom=int(max(bots)), video=seq,
            driftStart=first(52), driftEnd=first(208), frames=frames, ball=balls)
cv2.imwrite(f'{OUT}/atlas.webp', sheet, [cv2.IMWRITE_WEBP_QUALITY, 74])
json.dump(meta, open(f'{OUT}/atlas.json', 'w'), separators=(',', ':'))
print('frames', len(seq), 'sheet', W, H, 'top/bottom', meta['top'], meta['bottom'],
      'ball frames', [i for i, b in enumerate(balls) if b], 'drift', meta['driftStart'], meta['driftEnd'])
