import { useState, type FormEvent, type ReactElement } from 'react';
import { findClubByCode, isDemoMode } from './demoConfig';
import { DemoMascot } from './DemoMascot';
import { readUrlCode, submitDemoCode, useDemoSession } from './demoSession';
import './demo.css';

const DEFAULT_CLUB_CODE = 'POITIERS-2026';

export function DemoGate(): ReactElement | null {
  const session = useDemoSession();
  const urlCode = readUrlCode();
  const [value, setValue] = useState<string>(urlCode ?? '');
  const [invalid, setInvalid] = useState<boolean>(urlCode !== null && findClubByCode(urlCode) === null);

  if (!isDemoMode || !session.active || session.status !== 'locked') return null;

  const mascotClub = findClubByCode(DEFAULT_CLUB_CODE);

  const onSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    setInvalid(!submitDemoCode(value));
  };

  return (
    <div className="demo-overlay demo-gate" role="dialog" aria-modal="true" aria-labelledby="demo-gate-title">
      <form className="card demo-panel" onSubmit={onSubmit} noValidate>
        {mascotClub ? (
          <DemoMascot club={mascotClub} pose="welcome" variant="avatar" size={84} />
        ) : null}
        <div className="eyebrow">Démo privée</div>
        <h1 className="page-title" id="demo-gate-title">
          Accès à la démo
        </h1>
        <p className="demo-text">Saisissez le code d’accès communiqué par Feel-Work.</p>
        <input
          className="demo-input num"
          type="text"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setInvalid(false);
          }}
          placeholder="CODE-2026"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-label="Code d’accès"
          aria-invalid={invalid}
          autoFocus
        />
        {invalid ? (
          <p className="demo-error" role="alert">
            Code invalide. Vérifiez votre code et réessayez.
          </p>
        ) : null}
        <button type="submit" className="btn primary" disabled={value.trim() === ''}>
          Accéder à la démo
        </button>
      </form>
    </div>
  );
}
