import type { CSSProperties, ReactElement } from 'react';
import grandGouleUrl from '../assets/grandegoule-poitiers.webp';
import type { ClubDemoConfig } from './demoConfig';

export type MascotVariant = 'modal' | 'companion' | 'compact';

export interface MascotFigureProps {
  club: ClubDemoConfig;
  variant?: MascotVariant;
  side?: 'left' | 'right';
  height?: number;
  className?: string;
}

const DEFAULT_HEIGHT: Record<MascotVariant, number> = {
  modal: 204,
  companion: 146,
  compact: 108,
};

/**
 * Illustration plein pied de la Grand'Goule avec son ballon de rugby (fond transparent, object-contain).
 * Remplace l'ancien avatar rond rogné dans tout le parcours de démonstration.
 */
export function MascotFigure({
  club,
  variant = 'companion',
  side = 'left',
  height,
  className = '',
}: MascotFigureProps): ReactElement {
  const resolvedHeight = height ?? DEFAULT_HEIGHT[variant];
  const style: CSSProperties = {
    ['--mascot-h' as string]: `${resolvedHeight}px`,
  };

  if (club.mascotType !== 'dragon-atlas') {
    return (
      <div
        className={`mascot-figure mascot-figure-${variant} mascot-figure-fallback ${className}`.trim()}
        style={style}
        role="img"
        aria-label={club.clubName}
      >
        <span className="mascot-fallback-badge">{club.mascotFallbackLabel}</span>
      </div>
    );
  }

  return (
    <figure
      className={`mascot-figure mascot-figure-${variant} mascot-side-${side} ${className}`.trim()}
      style={style}
    >
      <img
        src={grandGouleUrl}
        alt={`${club.mascotName} — mascotte ${club.clubName}`}
        className="mascot-figure-img"
        draggable={false}
      />
      <span className="mascot-ground-shadow" aria-hidden="true" />
    </figure>
  );
}

interface DemoMascotProps {
  club: ClubDemoConfig;
  size?: number;
}

/** Compatibilité pour DemoGate et DemoExpiredModal — affiche la mascotte plein pied. */
export function DemoMascot({ club, size = 160 }: DemoMascotProps): ReactElement {
  const displayHeight = size < 96 ? Math.round(size * 2.3) : size;
  return <MascotFigure club={club} variant="modal" height={displayHeight} />;
}
