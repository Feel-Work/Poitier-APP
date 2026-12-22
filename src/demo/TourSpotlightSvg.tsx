import { useId, type MouseEvent, type ReactElement } from 'react';
import type { SpotlightGeometry } from './useSpotlightTracker';

export interface TourSpotlightSvgProps {
  viewport: { width: number; height: number };
  /** Rectangle principal découpé + encadré rouge (source unique de vérité géométrique). */
  rect: SpotlightGeometry | null;
  /** Zone secondaire doucement dévoilée (ex. `.sidebar-nav` sur les étapes `nav` pour garder le repère menu). */
  contextRect?: SpotlightGeometry | null;
  /** Masque totalement le spotlight (opacité 0) pendant le layout settling ou un scroll guidé. */
  visible: boolean;
  /** True si la cible est absente du DOM : affiche un voile plein sans trou. */
  fullDimFallback?: boolean;
  /** Pulse discret sur le cadre rouge lors d'une étape de navigation guidée. */
  isNavStep?: boolean;
}

function roundedRectSubpath(g: SpotlightGeometry): string {
  const x = g.x;
  const y = g.y;
  const w = Math.max(0, g.width);
  const h = Math.max(0, g.height);
  const rx = Math.max(0, Math.min(g.rx, w / 2));
  const ry = Math.max(0, Math.min(g.ry, h / 2));

  if (rx <= 0.25 || ry <= 0.25) {
    return `M${x} ${y} H${x + w} V${y + h} H${x} Z`;
  }

  return [
    `M${x + rx} ${y}`,
    `H${x + w - rx}`,
    `A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}`,
    `V${y + h - ry}`,
    `A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}`,
    `H${x + rx}`,
    `A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}`,
    `V${y + ry}`,
    `A${rx} ${ry} 0 0 1 ${x + rx} ${y}`,
    'Z',
  ].join(' ');
}

function swallowSvgEvent(e: MouseEvent<SVGElement>): void {
  e.preventDefault();
  e.stopPropagation();
}

/**
 * Overlay `<svg>` plein écran unifié :
 * - Un seul `<mask>` découpe le trou lumineux exactement sur `rect` (`x, y, width, height, rx, ry`).
 * - Le cadre rouge club (`stroke`) réutilise les MÊMES coordonnées dans le MÊME `<svg>` → zéro décalage possible.
 * - Un `<path fill-rule="evenodd">` bloque les clics hors du trou tout en laissant passer 100 % des clics sur la cible.
 */
export function TourSpotlightSvg({
  viewport,
  rect,
  contextRect = null,
  visible,
  fullDimFallback = false,
  isNavStep = false,
}: TourSpotlightSvgProps): ReactElement {
  const rawId = useId();
  const maskId = `spr-tour-mask-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const W = Math.max(1, viewport.width);
  const H = Math.max(1, viewport.height);

  // Zone laissée traversable aux pointeurs : sur une étape `nav`, la sidebar entière reste survolable
  // pour afficher le tooltip « Cliquez sur l'onglet mis en avant » sur les onglets verrouillés.
  const hitHole = visible && rect ? (contextRect ?? rect) : null;
  const hitPathD = hitHole
    ? `M0 0 H${W} V${H} H0 Z ${roundedRectSubpath(hitHole)}`
    : `M0 0 H${W} V${H} H0 Z`;

  const showVisualSpotlight = visible && rect !== null;
  const showFullDim = !showVisualSpotlight && fullDimFallback;

  // Calage demi-pixel pour un trait 2.5 px net sur écrans 1x et Retina
  const ring = rect
    ? {
        x: Math.round(rect.x * 2) / 2,
        y: Math.round(rect.y * 2) / 2,
        width: Math.max(0, Math.round(rect.width * 2) / 2),
        height: Math.max(0, Math.round(rect.height * 2) / 2),
        rx: rect.rx,
        ry: rect.ry,
      }
    : null;

  return (
    <svg
      className={`demo-tour-svg${showVisualSpotlight || showFullDim ? ' is-visible' : ''}`}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width={W} height={H} fill="#ffffff" />
          {showVisualSpotlight && contextRect ? (
            <rect
              x={contextRect.x}
              y={contextRect.y}
              width={contextRect.width}
              height={contextRect.height}
              rx={contextRect.rx}
              ry={contextRect.ry}
              fill="#a8a8a8"
            />
          ) : null}
          {showVisualSpotlight && ring ? (
            <rect
              x={ring.x}
              y={ring.y}
              width={ring.width}
              height={ring.height}
              rx={ring.rx}
              ry={ring.ry}
              fill="#000000"
            />
          ) : null}
        </mask>
      </defs>

      {/* Voile mat assombri synchronisé avec le masque SVG */}
      {showVisualSpotlight || showFullDim ? (
        <rect
          x="0"
          y="0"
          width={W}
          height={H}
          className="demo-tour-svg-dim"
          mask={showVisualSpotlight ? `url(#${maskId})` : undefined}
          pointerEvents="none"
        />
      ) : null}

      {/* Bouclier anti-clic géométrique exact (even-odd) : laisse passer les clics uniquement dans le trou */}
      <path
        d={hitPathD}
        fill="rgba(0, 0, 0, 0.001)"
        fillRule="evenodd"
        pointerEvents="fill"
        onClick={swallowSvgEvent}
        onMouseDown={swallowSvgEvent}
      />

      {/* Cadre rouge club SPR strictement calé sur les mêmes coordonnées que la découpe du masque */}
      {showVisualSpotlight && ring ? (
        <rect
          x={ring.x}
          y={ring.y}
          width={ring.width}
          height={ring.height}
          rx={ring.rx}
          ry={ring.ry}
          fill="none"
          shapeRendering="geometricPrecision"
          className={`demo-tour-svg-ring${isNavStep ? ' is-nav-ring' : ''}`}
          pointerEvents="none"
        />
      ) : null}
    </svg>
  );
}
