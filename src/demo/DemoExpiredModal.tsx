import type { ReactElement } from 'react';
import { resetAppForTutorial } from '../store';
import { isDemoMode } from './demoConfig';
import { DemoMascot } from './DemoMascot';
import { resetDemoSession, useDemoSession } from './demoSession';
import './demo.css';

export function DemoExpiredModal(): ReactElement | null {
  const session = useDemoSession();
  const club = session.club;

  if (!isDemoMode || !session.active || session.status !== 'expired' || !club) return null;

  const handleDevReset = (): void => {
    resetAppForTutorial();
    resetDemoSession();
  };

  return (
    <div className="demo-overlay demo-expired" role="dialog" aria-modal="true" aria-labelledby="demo-expired-title">
      <div className="card demo-panel">
        <DemoMascot club={club} pose="celebrate" variant="avatar" size={84} />
        <div className="eyebrow">{club.clubName}</div>
        <h2 className="page-title" id="demo-expired-title">
          00:00 — Fin de l’essai
        </h2>
        <p className="demo-text">
          Votre démo est terminée. Merci d’avoir exploré l’application. Pour la déployer dans votre
          club avec vos propres données, échangeons ensemble.
        </p>
        <a className="btn primary" href={club.contactHref}>
          {club.contactLabel}
        </a>
        {import.meta.env.DEV ? (
          <button
            type="button"
            className="btn sm ghost"
            onClick={handleDevReset}
            style={{ marginTop: 4 }}
          >
            Réinitialiser la démo (DEV)
          </button>
        ) : null}
      </div>
    </div>
  );
}
