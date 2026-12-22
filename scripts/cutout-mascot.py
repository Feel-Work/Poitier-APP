#!/usr/bin/env python3
"""
Détourage propre des illustrations de la mascotte Grand'Goule (fond gris uni -> WebP transparent).
- Flood-fill extérieur sur le fond gris neutre + ombre portée au sol (sans manger les contours, le blanc, ni le gris des objets).
- Détection sélective des poches de fond gris uni enfermées (boucles de fil téléphonique, pieds de chaise, spirales calendrier, ailes/bras).
- Lissage anti-aliasing + décontamination couleur sur la frange de bord (zéro halo gris sur fond sombre #0B0C0E).
- Recadrage carré équilibré 640x640 (LANCZOS) + export WebP transparent dans src/assets/mascot/.
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter


def estimate_bg_rgb(rgb: np.ndarray) -> np.ndarray:
    corners = np.concatenate(
        [
            rgb[:36, :36].reshape(-1, 3),
            rgb[:36, -36:].reshape(-1, 3),
            rgb[-36:, :36].reshape(-1, 3),
            rgb[-36:, -36:].reshape(-1, 3),
        ],
        axis=0,
    )
    return np.median(corners, axis=0).astype(np.float32)


def bfs_mask(eligible: np.ndarray, seeds: list[tuple[int, int]]) -> np.ndarray:
    h, w = eligible.shape
    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for y, x in seeds:
        if 0 <= y < h and 0 <= x < w and eligible[y, x] and not visited[y, x]:
            visited[y, x] = True
            q.append((y, x))

    while q:
        y, x = q.popleft()
        if y > 0 and eligible[y - 1, x] and not visited[y - 1, x]:
            visited[y - 1, x] = True
            q.append((y - 1, x))
        if y + 1 < h and eligible[y + 1, x] and not visited[y + 1, x]:
            visited[y + 1, x] = True
            q.append((y + 1, x))
        if x > 0 and eligible[y, x - 1] and not visited[y, x - 1]:
            visited[y, x - 1] = True
            q.append((y, x - 1))
        if x + 1 < w and eligible[y, x + 1] and not visited[y, x + 1]:
            visited[y, x + 1] = True
            q.append((y, x + 1))
    return visited


def dilate_bool(mask: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return mask
    pil = Image.fromarray((mask.astype(np.uint8)) * 255, mode="L")
    pil = pil.filter(ImageFilter.MaxFilter(size=radius * 2 + 1))
    return np.array(pil) > 127


def erode_bool(mask: np.ndarray, radius: int) -> np.ndarray:
    if radius <= 0:
        return mask
    pil = Image.fromarray((mask.astype(np.uint8)) * 255, mode="L")
    pil = pil.filter(ImageFilter.MinFilter(size=radius * 2 + 1))
    return np.array(pil) > 127


def find_enclosed_bg_pockets(
    rgb: np.ndarray,
    bg_rgb: np.ndarray,
    exterior_bg: np.ndarray,
    min_pixels: int = 10,
) -> np.ndarray:
    """
    Identifie les poches fermées de fond gris strictement identiques au fond uni
    (ex. boucles du fil de téléphone, creux de bras sur la hanche, pieds de chaise,
    spirales du calendrier, lanière du sifflet), sans toucher aux objets gris ombrés.
    """
    h, w, _ = rgb.shape
    diff_inf = np.abs(rgb - bg_rgb).max(axis=2)
    chroma = rgb.max(axis=2) - rgb.min(axis=2)
    # Poche candidate : proche de la couleur exacte du fond gris neutre et non déjà dans l'extérieur
    cand = (~exterior_bg) & (diff_inf <= 14.0) & (chroma <= 9.0)

    visited = np.zeros((h, w), dtype=bool)
    pockets = np.zeros((h, w), dtype=bool)

    ys, xs = np.nonzero(cand)
    for sy, sx in zip(ys.tolist(), xs.tolist()):
        if visited[sy, sx]:
            continue
        comp: list[tuple[int, int]] = []
        q: deque[tuple[int, int]] = deque([(sy, sx)])
        visited[sy, sx] = True
        while q:
            y, x = q.popleft()
            comp.append((y, x))
            if y > 0 and cand[y - 1, x] and not visited[y - 1, x]:
                visited[y - 1, x] = True
                q.append((y - 1, x))
            if y + 1 < h and cand[y + 1, x] and not visited[y + 1, x]:
                visited[y + 1, x] = True
                q.append((y + 1, x))
            if x > 0 and cand[y, x - 1] and not visited[y, x - 1]:
                visited[y, x - 1] = True
                q.append((y, x - 1))
            if x + 1 < w and cand[y, x + 1] and not visited[y, x + 1]:
                visited[y, x + 1] = True
                q.append((y, x + 1))

        if len(comp) < min_pixels:
            continue

        cy = np.array([p[0] for p in comp])
        cx = np.array([p[1] for p in comp])
        vals = rgb[cy, cx]
        dists = np.abs(vals - bg_rgb).max(axis=1)
        # Cœur de la poche (40 % des pixels les plus proches du fond) : insensible aux bords anti-aliasés
        core_k = max(3, int(len(dists) * 0.4))
        core_dist = float(np.partition(dists, core_k - 1)[:core_k].mean())
        mean_dist = float(np.abs(vals.mean(axis=0) - bg_rgb).max())
        exact_ratio = float((dists <= 5.5).mean())

        if core_dist <= 3.2 and mean_dist <= 7.5 and exact_ratio >= 0.42:
            pockets[cy, cx] = True

    return pockets


def cutout_mascot(
    src_path: Path,
    dst_path: Path,
    target_size: int = 640,
    pad_ratio: float = 0.04,
) -> dict[str, object]:
    im = Image.open(src_path).convert("RGB")
    rgb = np.array(im, dtype=np.float32)
    h, w, _ = rgb.shape
    bg_rgb = estimate_bg_rgb(rgb)

    diff_inf = np.abs(rgb - bg_rgb).max(axis=2)
    chroma = rgb.max(axis=2) - rgb.min(axis=2)
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]

    # 1. Flood-fill extérieur strict sur le fond gris uni
    border_seeds: list[tuple[int, int]] = []
    for x in range(w):
        border_seeds.append((0, x))
        border_seeds.append((h - 1, x))
    for y in range(h):
        border_seeds.append((y, 0))
        border_seeds.append((y, w - 1))

    strict_bg = (diff_inf <= 14.0) & (chroma <= 10.0)
    exterior_strict = bfs_mask(strict_bg, border_seeds)

    # 2. Extension douce à travers l'ombre portée grise neutre au sol (uniquement si connectée au fond
    #    extérieur et dans le tiers inférieur / zone neutre sans franchir les contours sombres < 100 ni le blanc > 176)
    shadow_eligible = exterior_strict | (
        (chroma <= 11.0) & (lum >= 106.0) & (lum <= 174.0) & (diff_inf <= 56.0)
    )
    exterior_bg = bfs_mask(shadow_eligible, border_seeds)

    # 3. Poches fermées de fond gris uni (fil téléphone, chaise, spirales, ailes, creux de bras)
    pockets = find_enclosed_bg_pockets(rgb, bg_rgb, exterior_bg, min_pixels=10)
    bg_mask = exterior_bg | pockets

    # 4. Bande de transition anti-aliasing (3 px autour de la frontière fg/bg)
    near_bg = dilate_bool(bg_mask, 3) & (~bg_mask)
    near_fg = dilate_bool(~bg_mask, 2) & bg_mask
    edge_band = near_bg | near_fg

    # Alpha initial : 1 sur premier plan, 0 sur fond
    alpha = (~bg_mask).astype(np.float32)

    # Estimation douce de l'alpha dans la bande de frontière :
    # - Dans near_bg (pixels fg adjacents au fond), les pixels gris mélangés prennent un alpha progressif.
    # - Dans near_fg (pixels bg adjacents au fg), les pixels très proches du contour sombre gardent un micro-anti-aliasing.
    dist_rgb = np.linalg.norm(rgb - bg_rgb, axis=2)
    soft_alpha = np.clip((dist_rgb - 6.0) / 34.0, 0.0, 1.0)

    # Garde une opacité franche sur les traits blancs/clairs (ex. éclairs du mégaphone) et contours sombres
    alpha = np.where(near_bg, np.maximum(soft_alpha, np.where(dist_rgb > 28.0, 1.0, soft_alpha)), alpha)
    alpha = np.where(near_fg, np.where(dist_rgb > 16.0, soft_alpha * 0.65, 0.0), alpha)

    # Léger lissage gaussien uniquement sur la bande de bord (rayon 0.8 px à 1600 px)
    alpha_img = Image.fromarray(np.clip(alpha * 255.0, 0, 255).astype(np.uint8), mode="L")
    alpha_blur = np.array(alpha_img.filter(ImageFilter.GaussianBlur(radius=0.8)), dtype=np.float32) / 255.0
    alpha = np.where(edge_band, alpha_blur, alpha)
    alpha = np.where(alpha < 0.03, 0.0, np.where(alpha > 0.97, 1.0, alpha))

    # 5. Décontamination couleur sur les pixels semi-transparents (retire la teinte grise du fond)
    out_rgb = rgb.copy()
    semi = (alpha > 0.02) & (alpha < 0.98)
    if np.any(semi):
        a_s = np.maximum(alpha[semi], 0.14)[:, None]
        decontam = bg_rgb + (rgb[semi] - bg_rgb) / a_s
        # Pour les pixels très peu opaques sur contour sombre, évite tout sur-éclaircissement
        very_low = alpha[semi] < 0.25
        if np.any(very_low):
            decontam[very_low] = np.minimum(decontam[very_low], rgb[semi][very_low] * 0.72)
        out_rgb[semi] = np.clip(decontam, 0.0, 255.0)
    out_rgb[alpha <= 0.02] = 0.0

    rgba = np.dstack([out_rgb, alpha * 255.0]).round().astype(np.uint8)

    # 6. Recadrage serré sur la boîte englobante non transparente -> canvas carré équilibré
    ys, xs = np.nonzero(rgba[:, :, 3] > 12)
    if len(xs) == 0 or len(ys) == 0:
        raise RuntimeError(f"Empty cutout for {src_path}")
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    crop = Image.fromarray(rgba[y0:y1, x0:x1], mode="RGBA")

    cw, ch = crop.size
    inner_max = int(round(target_size * (1.0 - 2.0 * pad_ratio)))
    scale = inner_max / max(cw, ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    ox = (target_size - nw) // 2
    oy = (target_size - nh) // 2
    canvas.paste(resized, (ox, oy), resized)

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(dst_path, format="WEBP", quality=90, method=6)

    out_arr = np.array(canvas)
    corners_alpha = [
        int(out_arr[0, 0, 3]),
        int(out_arr[0, -1, 3]),
        int(out_arr[-1, 0, 3]),
        int(out_arr[-1, -1, 3]),
    ]
    transparent_pct = float((out_arr[:, :, 3] == 0).mean() * 100.0)
    return {
        "name": dst_path.name,
        "crop": (cw, ch),
        "pockets_px": int(pockets.sum()),
        "corners_alpha": corners_alpha,
        "transparent_pct": round(transparent_pct, 1),
        "bytes": dst_path.stat().st_size,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Cut out Grand'Goule mascot poses to transparent WebP.")
    parser.add_argument("--size", type=int, default=640, help="Output square dimension in px (default: 640)")
    parser.add_argument("--out", type=Path, default=Path("src/assets/mascot"), help="Output directory")
    parser.add_argument("pairs", nargs="+", help="name=path pairs")
    args = parser.parse_args()

    for pair in args.pairs:
        name, raw_path = pair.split("=", 1)
        src = Path(raw_path)
        dst = args.out / f"grand-goule-{name}.webp"
        info = cutout_mascot(src, dst, target_size=args.size)
        print(
            f"{info['name']:34s} crop={info['crop']} pockets={info['pockets_px']:6d}px "
            f"corners={info['corners_alpha']} transp={info['transparent_pct']:4.1f}% "
            f"size={info['bytes'] // 1024:3d} KB"
        )


if __name__ == "__main__":
    main()
