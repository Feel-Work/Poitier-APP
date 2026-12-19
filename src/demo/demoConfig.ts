/** Valeur de repli si `VITE_DEMO_MODE` n'est pas défini. Passer à `false` pour l'app finale client. */
export const DEMO_MODE_DEFAULT = true;

function resolveDemoMode(): boolean {
  const raw: unknown = import.meta.env.VITE_DEMO_MODE;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return DEMO_MODE_DEFAULT;
}

export const isDemoMode: boolean = resolveDemoMode();

/** Durée de la démo après le tutoriel (mettre 20 pour un test rapide). */
export const DEMO_DURATION_SECONDS = 15 * 60;

export type MascotType = 'dragon-atlas' | 'fallback';

export interface ClubDemoConfig {
  code: string;
  clubName: string;
  slug: string;
  accent: string;
  mascotName: string;
  mascotType: MascotType;
  mascotFallbackLabel: string;
  contactLabel: string;
  contactHref: string;
}

/** Clés = codes d'accès en MAJUSCULES. */
export const CLUB_DEMO_CONFIGS: Readonly<Record<string, ClubDemoConfig>> = {
  'POITIERS-2026': {
    code: 'POITIERS-2026',
    clubName: 'Stade Poitevin Rugby',
    slug: 'poitiers-rugby',
    accent: '#D9232E',
    mascotName: "Grand'Goule",
    mascotType: 'dragon-atlas',
    mascotFallbackLabel: 'SPR',
    contactLabel: 'Prendre rendez-vous',
    // À remplacer par le vrai lien de prise de RDV.
    contactHref: 'mailto:contact@feel-work.fr?subject=Rendez-vous%20Stade%20Poitevin%20Rugby',
  },
  'AMIENS-2026': {
    code: 'AMIENS-2026',
    clubName: 'Amiens SC',
    slug: 'amiens-sc',
    accent: '#D9232E',
    mascotName: 'Mascotte',
    mascotType: 'fallback',
    mascotFallbackLabel: 'ASC',
    contactLabel: 'Nous contacter',
    // À remplacer par le vrai lien de contact.
    contactHref: 'mailto:contact@feel-work.fr?subject=Rendez-vous%20Amiens%20SC',
  },
};

export function findClubByCode(code: string): ClubDemoConfig | null {
  const key = code.trim().toUpperCase();
  return CLUB_DEMO_CONFIGS[key] ?? null;
}

export function findClubBySlug(slug: string): ClubDemoConfig | null {
  const list = Object.values(CLUB_DEMO_CONFIGS);
  return list.find((c) => c.slug === slug) ?? null;
}
