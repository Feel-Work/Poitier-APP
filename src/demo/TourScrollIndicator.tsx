import type { ReactElement } from 'react';
import type { ScrollDirection } from './guidedScroll';

export interface TourScrollIndicatorProps {
  visible: boolean;
  direction: ScrollDirection;
}

/**
 * Indicateur visuel sobre de défilement guidé :
 * petit pad tactile / geste de doigt animé glissant dans la direction du scroll,
 * avec halo de contact et micro-libellé lisible, sans effet néon.
 */
export function TourScrollIndicator({
  visible,
  direction,
}: TourScrollIndicatorProps): ReactElement {
  const isDown = direction === 'down';
  const label = isDown ? 'Défilement vers la suite…' : 'Retour vers le haut…';

  return (
    <div
      className={`demo-tour-scroll-indicator is-${direction}${visible ? ' is-visible' : ''}`}
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
    >
      <div className="demo-tour-scroll-pad" aria-hidden="true">
        {/* Piste verticale du pad tactile */}
        <span className="demo-tour-scroll-track">
          <span className="demo-tour-scroll-trail" />
        </span>

        {/* Doigt / curseur tactile animé avec anneau de contact */}
        <span className="demo-tour-scroll-finger">
          <span className="demo-tour-scroll-contact" />
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            className="demo-tour-scroll-hand-svg"
          >
            <path
              d="M9.5 12V5.5a1.5 1.5 0 0 1 3 0V11m0-1.2a1.5 1.5 0 0 1 3 0v1.4m0-.8a1.5 1.5 0 0 1 3 0v3.3c0 3.4-2.4 6.3-6 6.3h-1.4c-2.3 0-4.2-1.2-5.4-3.1L4 14.3a1.45 1.45 0 0 1 2.2-1.9L9.5 15V12Z"
              fill="var(--surface-elevated)"
              stroke="var(--text-primary)"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>

      <div className="demo-tour-scroll-copy">
        <span className="demo-tour-scroll-label">{label}</span>
        <span className="demo-tour-scroll-chevrons" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            {isDown ? (
              <path
                d="M6 8l6 6 6-6 M6 14l6 6 6-6"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <path
                d="M6 16l6-6 6 6 M6 10l6-6 6 6"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </svg>
        </span>
      </div>
    </div>
  );
}
