import type { ReactElement } from 'react';
import { resetAppForTutorial } from '../store';
import { isDemoMode } from './demoConfig';
import { restartTutorial, useDemoSession, useRemainingSeconds } from './demoSession';
import './demo.css';

function formatClock(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DemoTimerBar(): ReactElement | null {
  const session = useDemoSession();
  const remaining = useRemainingSeconds(session.expiresAt);

  if (!isDemoMode || !session.active || session.status !== 'demo_active') return null;

  const handleRestart = (): void => {
    resetAppForTutorial();
    restartTutorial();
  };

  return (
    <div className="demo-timer" role="timer" aria-label="Temps de démo restant">
      <span className="eyebrow demo-timer-label">Démo</span>
      <span className="num demo-timer-clock">{formatClock(remaining)}</span>
      <button type="button" className="btn sm ghost" onClick={handleRestart}>
        Relancer le tuto
      </button>
    </div>
  );
}
