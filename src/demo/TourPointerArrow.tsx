import type { CSSProperties, ReactElement } from 'react';
import type { SpotlightGeometry } from './useSpotlightTracker';

export type ArrowSide = 'right' | 'left' | 'top' | 'bottom';

export interface TourPointerArrowProps {
  /** Rectangle de l'élément cliquable ciblé. */
  targetRect: SpotlightGeometry | null;
  viewport: { width: number; height: number };
  /** Côté préféré si suffisamment dégagé (optionnel). */
  preferredSide?: ArrowSide;
  /** Affiche/masque la flèche (masquée pendant un scroll guidé ou transition). */
  visible: boolean;
}

const ARROW_LENGTH = 50;
const ARROW_CROSS = 38;
const TARGET_GAP = 10;
const EDGE_MARGIN = 10;

interface ArrowPlacement {
  side: ArrowSide;
  left: number;
  top: number;
  width: number;
  height: number;
}

function chooseBestSide(
  rect: SpotlightGeometry,
  vp: { width: number; height: number },
  preferred?: ArrowSide,
): ArrowSide {
  const spaceRight = vp.width - (rect.x + rect.width);
  const spaceLeft = rect.x;
  const spaceTop = rect.y;
  const spaceBottom = vp.height - (rect.y + rect.height);
  const needed = ARROW_LENGTH + TARGET_GAP + EDGE_MARGIN;

  const fits = (side: ArrowSide): boolean => {
    switch (side) {
      case 'right':
        return spaceRight >= needed;
      case 'left':
        return spaceLeft >= needed;
      case 'top':
        return spaceTop >= needed;
      case 'bottom':
        return spaceBottom >= needed;
    }
  };

  if (preferred && fits(preferred)) {
    return preferred;
  }

  // Règles anti-collision prioritaires :
  // 1. Onglet de la sidebar gauche → flèche à droite pointant vers la gauche (←)
  if (rect.x < 310 && fits('right')) {
    return 'right';
  }
  // 2. Bouton proche du bord droit → flèche à gauche pointant vers la droite (→)
  if (spaceRight < needed + 14 && fits('left')) {
    return 'left';
  }
  // 3. Élément proche du bord haut → flèche dessous pointant vers le haut (↑)
  if (spaceTop < needed + 14 && fits('bottom')) {
    return 'bottom';
  }
  // 4. Élément proche du bord bas → flèche dessus pointant vers le bas (↓)
  if (spaceBottom < needed + 14 && fits('top')) {
    return 'top';
  }

  // Sinon, ordre de lisibilité naturelle : gauche (vers droite) / droite (vers gauche) / dessus / dessous
  const ranked: readonly { side: ArrowSide; space: number }[] = [
    { side: 'left', space: spaceLeft },
    { side: 'right', space: spaceRight },
    { side: 'top', space: spaceTop },
    { side: 'bottom', space: spaceBottom },
  ];
  const viable = ranked.filter((r) => r.space >= needed);
  if (viable.length > 0) {
    return [...viable].sort((a, b) => b.space - a.space)[0].side;
  }
  return [...ranked].sort((a, b) => b.space - a.space)[0].side;
}

function computePlacement(
  rect: SpotlightGeometry,
  vp: { width: number; height: number },
  preferred?: ArrowSide,
): ArrowPlacement {
  const side = chooseBestSide(rect, vp, preferred);
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;

  if (side === 'right') {
    const w = ARROW_LENGTH;
    const h = ARROW_CROSS;
    const left = Math.min(vp.width - w - EDGE_MARGIN, rect.x + rect.width + TARGET_GAP);
    const top = Math.max(EDGE_MARGIN, Math.min(vp.height - h - EDGE_MARGIN, cy - h / 2));
    return { side, left, top, width: w, height: h };
  }
  if (side === 'left') {
    const w = ARROW_LENGTH;
    const h = ARROW_CROSS;
    const left = Math.max(EDGE_MARGIN, rect.x - TARGET_GAP - w);
    const top = Math.max(EDGE_MARGIN, Math.min(vp.height - h - EDGE_MARGIN, cy - h / 2));
    return { side, left, top, width: w, height: h };
  }
  if (side === 'bottom') {
    const w = ARROW_CROSS;
    const h = ARROW_LENGTH;
    const left = Math.max(EDGE_MARGIN, Math.min(vp.width - w - EDGE_MARGIN, cx - w / 2));
    const top = Math.min(vp.height - h - EDGE_MARGIN, rect.y + rect.height + TARGET_GAP);
    return { side, left, top, width: w, height: h };
  }
  // top
  const w = ARROW_CROSS;
  const h = ARROW_LENGTH;
  const left = Math.max(EDGE_MARGIN, Math.min(vp.width - w - EDGE_MARGIN, cx - w / 2));
  const top = Math.max(EDGE_MARGIN, rect.y - TARGET_GAP - h);
  return { side, left, top, width: w, height: h };
}

/**
 * Rotation de la flèche SVG (définie nativement pointant vers la DROITE `→`) :
 * - placée à `left`   → pointe `→` (0 deg)
 * - placée à `right`  → pointe `←` (180 deg)
 * - placée à `top`    → pointe `↓` (90 deg)
 * - placée à `bottom` → pointe `↑` (-90 deg)
 */
const SIDE_ROTATION: Record<ArrowSide, number> = {
  left: 0,
  right: 180,
  top: 90,
  bottom: -90,
};

/**
 * Flèche directionnelle SVG animée (sans glow kitsch) pointant avec précision sur chaque cible à cliquer.
 * Placement intelligent anti-collision avec clamping strict dans le viewport.
 */
export function TourPointerArrow({
  targetRect,
  viewport,
  preferredSide,
  visible,
}: TourPointerArrowProps): ReactElement | null {
  if (!visible || !targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
    return null;
  }

  const p = computePlacement(targetRect, viewport, preferredSide);
  const deg = SIDE_ROTATION[p.side];

  const style: CSSProperties = {
    transform: `translate3d(${Math.round(p.left)}px, ${Math.round(p.top)}px, 0)`,
    width: p.width,
    height: p.height,
  };

  return (
    <div
      className={`demo-tour-pointer-arrow is-side-${p.side}`}
      style={style}
      aria-hidden="true"
    >
      <div className="demo-tour-pointer-bounce">
        <svg
          width="48"
          height="36"
          viewBox="0 0 48 36"
          fill="none"
          style={{ transform: `rotate(${deg}deg)` }}
          className="demo-tour-pointer-svg"
        >
          {/* Halo de contraste mat fin (pour lisibilité parfaite sur fond sombre ET cartes claires) */}
          <path
            d="M4 13.5 H25 V6.5 L44.5 18 L25 29.5 V22.5 H4 Z"
            fill="#D9232E"
            stroke="#F8F9FA"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M4 13.5 H25 V6.5 L44.5 18 L25 29.5 V22.5 H4 Z"
            fill="#D9232E"
            stroke="#0B0C0E"
            strokeWidth="1"
            strokeLinejoin="round"
            opacity="0.72"
          />
          {/* Trait interne subtil de relief mat */}
          <path
            d="M7 16.2 H27.2 V11.2 L39.2 18 L27.2 24.8 V19.8 H7 Z"
            fill="#D9232E"
          />
        </svg>
      </div>
    </div>
  );
}
