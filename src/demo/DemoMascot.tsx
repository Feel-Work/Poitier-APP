import { useEffect, type CSSProperties, type ReactElement } from 'react';
import ballonUrl from '../assets/grandegoule-poitiers.webp';
import calculatriceUrl from '../assets/mascot/grand-goule-calculatrice.webp';
import calendrierUrl from '../assets/mascot/grand-goule-calendrier.webp';
import cartonBleuUrl from '../assets/mascot/grand-goule-carton-bleu.webp';
import essouffleUrl from '../assets/mascot/grand-goule-essouffle.webp';
import megaphoneUrl from '../assets/mascot/grand-goule-megaphone.webp';
import montreGpsUrl from '../assets/mascot/grand-goule-montre-gps.webp';
import tableauCourbesUrl from '../assets/mascot/grand-goule-tableau-courbes.webp';
import telephoneUrl from '../assets/mascot/grand-goule-telephone.webp';
import type { ClubDemoConfig } from './demoConfig';

export type CanonicalMascotPose =
  | 'ballon'
  | 'telephone'
  | 'carton-bleu'
  | 'calculatrice'
  | 'tableau-courbes'
  | 'essouffle'
  | 'calendrier'
  | 'montre-gps'
  | 'megaphone';

/** Alias rétrocompatibles acceptés par DemoGate, DemoExpiredModal et les étapes du tour. */
export type MascotPose =
  | CanonicalMascotPose
  | 'welcome'
  | 'recruit'
  | 'guide'
  | 'focus'
  | 'medical'
  | 'effort'
  | 'analyze'
  | 'export'
  | 'celebrate';

export type MascotVariant = 'avatar' | 'stage';

export type MascotFacing = 'left' | 'right';

export interface MascotPoseAttitude {
  rotateDeg: number;
  offsetY: number;
  scale: number;
}

export interface MascotPoseConfig {
  imageUrl: string;
  altLabel: string;
  attitude: MascotPoseAttitude;
}

export const MASCOT_POSE_ASSETS: Readonly<Record<CanonicalMascotPose, MascotPoseConfig>> = {
  ballon: {
    imageUrl: ballonUrl,
    altLabel: 'Grand’Goule avec un ballon de rugby',
    attitude: { rotateDeg: 0, offsetY: 0, scale: 1.02 },
  },
  telephone: {
    imageUrl: telephoneUrl,
    altLabel: 'Grand’Goule au bureau avec son téléphone',
    attitude: { rotateDeg: -1, offsetY: 0, scale: 1.02 },
  },
  'carton-bleu': {
    imageUrl: cartonBleuUrl,
    altLabel: 'Grand’Goule arbitre brandissant le Carton Bleu FFR',
    attitude: { rotateDeg: 1.2, offsetY: -2, scale: 1.03 },
  },
  calculatrice: {
    imageUrl: calculatriceUrl,
    altLabel: 'Grand’Goule à lunettes calculant la charge interne',
    attitude: { rotateDeg: -1.2, offsetY: 0, scale: 1.01 },
  },
  'tableau-courbes': {
    imageUrl: tableauCourbesUrl,
    altLabel: 'Grand’Goule présentant un tableau de courbes d’analyse',
    attitude: { rotateDeg: 0.8, offsetY: -1, scale: 1.04 },
  },
  essouffle: {
    imageUrl: essouffleUrl,
    altLabel: 'Grand’Goule essoufflé illustrant la fatigue et la vigilance charge',
    attitude: { rotateDeg: -1.5, offsetY: 2, scale: 1.0 },
  },
  calendrier: {
    imageUrl: calendrierUrl,
    altLabel: 'Grand’Goule pointant le calendrier de planification',
    attitude: { rotateDeg: 0.8, offsetY: -1, scale: 1.04 },
  },
  'montre-gps': {
    imageUrl: montreGpsUrl,
    altLabel: 'Grand’Goule consultant son chrono / montre GPS terrain',
    attitude: { rotateDeg: -1.2, offsetY: 0, scale: 1.02 },
  },
  megaphone: {
    imageUrl: megaphoneUrl,
    altLabel: 'Grand’Goule annonçant au mégaphone rouge et blanc',
    attitude: { rotateDeg: 1.4, offsetY: -2, scale: 1.04 },
  },
};

const POSE_ALIASES: Readonly<Record<MascotPose, CanonicalMascotPose>> = {
  ballon: 'ballon',
  telephone: 'telephone',
  'carton-bleu': 'carton-bleu',
  calculatrice: 'calculatrice',
  'tableau-courbes': 'tableau-courbes',
  essouffle: 'essouffle',
  calendrier: 'calendrier',
  'montre-gps': 'montre-gps',
  megaphone: 'megaphone',
  welcome: 'ballon',
  celebrate: 'ballon',
  focus: 'ballon',
  guide: 'ballon',
  recruit: 'telephone',
  medical: 'carton-bleu',
  effort: 'essouffle',
  analyze: 'tableau-courbes',
  export: 'tableau-courbes',
};

export function resolveCanonicalPose(pose: MascotPose): CanonicalMascotPose {
  return POSE_ALIASES[pose] ?? 'ballon';
}

export const ALL_MASCOT_IMAGE_URLS: readonly string[] = Object.values(MASCOT_POSE_ASSETS).map(
  (cfg) => cfg.imageUrl,
);

let preloadedImages: HTMLImageElement[] | null = null;

/**
 * Précharge immédiatement les 9 variantes détourées de Grand'Goule (ballon + 8 poses dédiées)
 * afin que chaque changement de pose entre les étapes du tour soit instantané sans clignotement.
 */
export function preloadMascotPoses(): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  if (preloadedImages) return;

  preloadedImages = ALL_MASCOT_IMAGE_URLS.map((url) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    if (typeof img.decode === 'function') {
      void img.decode().catch(() => {
        /* ignore decode errors */
      });
    }
    return img;
  });
}

export interface DemoMascotProps {
  club: ClubDemoConfig;
  pose?: MascotPose;
  variant?: MascotVariant;
  /** Conservé pour compatibilité ; les illustrations textuelles/chiffrées ne sont jamais inversées en miroir. */
  facing?: MascotFacing;
  size?: number;
  className?: string;
}

const DEFAULT_SIZE: Record<MascotVariant, number> = {
  avatar: 84,
  stage: 164,
};

/**
 * Mascotte Grand'Goule multi-poses (9 visuels détourés haute netteté à fond 100 % transparent).
 * - `variant="avatar"` : format compact encadré (DemoGate, DemoExpiredModal).
 * - `variant="stage"` : grande silhouette libre, détourée, sans boîte carrée, avec drop-shadow propre
 *   et micro-flottement + transition ressort à chaque changement de pose.
 */
export function DemoMascot({
  club,
  pose = 'ballon',
  variant = 'avatar',
  size,
  className = '',
}: DemoMascotProps): ReactElement {
  const resolvedSize = size ?? DEFAULT_SIZE[variant];
  const canonical = resolveCanonicalPose(pose);
  const poseConfig = MASCOT_POSE_ASSETS[canonical];

  useEffect(() => {
    if (club.mascotType === 'dragon-atlas') {
      preloadMascotPoses();
    }
  }, [club.mascotType]);

  const rootStyle: CSSProperties = {
    ['--mascot-size' as string]: `${resolvedSize}px`,
    ['--mascot-rot' as string]: `${poseConfig.attitude.rotateDeg}deg`,
    ['--mascot-offset-y' as string]: `${poseConfig.attitude.offsetY}px`,
    ['--mascot-scale' as string]: `${poseConfig.attitude.scale}`,
  };

  if (club.mascotType !== 'dragon-atlas') {
    return (
      <div
        className={`demo-mascot demo-mascot-${variant} demo-mascot-fallback ${className}`.trim()}
        style={rootStyle}
        role="img"
        aria-label={club.clubName}
      >
        <span className="demo-mascot-fallback-badge">{club.mascotFallbackLabel}</span>
      </div>
    );
  }

  const label = `${poseConfig.altLabel} — ${club.clubName}`;
  const imgSize = variant === 'avatar' ? Math.max(48, resolvedSize - 8) : resolvedSize;

  return (
    <figure
      className={`demo-mascot demo-mascot-${variant} demo-mascot-pose-${canonical} ${className}`.trim()}
      style={rootStyle}
      aria-label={label}
    >
      <span className={variant === 'stage' ? 'demo-mascot-float' : 'demo-mascot-static'}>
        <span key={canonical} className="demo-mascot-attitude">
          <img
            src={poseConfig.imageUrl}
            alt={label}
            className="demo-mascot-img"
            width={imgSize}
            height={imgSize}
            decoding="sync"
            draggable={false}
          />
        </span>
      </span>
    </figure>
  );
}
