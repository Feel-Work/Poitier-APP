import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import atlasMeta from '../assets/dragon/atlas.json';
import atlasUrl from '../assets/dragon/atlas.webp';
import type { ClubDemoConfig } from './demoConfig';

export type MascotPose =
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
  /** Légère inclinaison en degrés (en orientation native vers la gauche ; inversée automatiquement si facing="right"). */
  rotateDeg: number;
  /** Léger décalage vertical en pixels. */
  offsetY: number;
  /** Léger facteur d'échelle (sobre, ~0.99 à 1.04). */
  scale: number;
}

export interface MascotPoseConfig {
  /** Frame clé de l'atlas (utilisée aussi lorsque prefers-reduced-motion est actif). */
  keyFrame: number;
  /** Courte micro-boucle de 2 à 3 frames expressives consécutives de l'atlas. */
  loopFrames: readonly number[];
  /** Cadence de la micro-boucle en millisecondes. */
  frameDurationMs: number;
  /** Position verticale normalisée (0..1) de la gueule dans le cadre rendu, pour aligner la queue de bulle. */
  mouthYRatio: number;
  /** Position horizontale normalisée (0..1) de la gueule en orientation native gauche. */
  mouthXRatio: number;
  /** Attitude CSS sobre et cohérente pour la pose. */
  attitude: MascotPoseAttitude;
  /**
   * Point d'extension : renseigner un import ES statique (webp/png) pour remplacer
   * la frame d'atlas de cette pose par un visuel dédié sans modifier les appelants.
   */
  customImageUrl?: string;
}

/** [sx, sy, sw, sh, ox, oy, vw, vh] dans src/assets/dragon/atlas.json */
type AtlasPiece = readonly [number, number, number, number, number, number, number, number];

interface DragonAtlasMeta {
  frames: readonly (AtlasPiece | null)[];
}

const ATLAS = atlasMeta as unknown as DragonAtlasMeta;

/**
 * Mapping multi-poses de la Grand'Goule (orientation native vers la gauche dans atlas.webp).
 * Chaque pose isole strictement sa frame d'atlas (gutter transparent vérifié) et reste
 * extensible via `customImageUrl` pour brancher ultérieurement des visuels dédiés.
 */
export const MASCOT_POSES: Readonly<Record<MascotPose, MascotPoseConfig>> = {
  welcome: {
    keyFrame: 24,
    loopFrames: [23, 24, 25],
    frameDurationMs: 270,
    mouthYRatio: 0.37,
    mouthXRatio: 0.24,
    attitude: { rotateDeg: 0, offsetY: 0, scale: 1 },
  },
  recruit: {
    keyFrame: 47,
    loopFrames: [46, 47, 48],
    frameDurationMs: 240,
    mouthYRatio: 0.36,
    mouthXRatio: 0.23,
    attitude: { rotateDeg: -2.5, offsetY: -2, scale: 1.02 },
  },
  guide: {
    keyFrame: 43,
    loopFrames: [42, 43, 44],
    frameDurationMs: 240,
    mouthYRatio: 0.36,
    mouthXRatio: 0.22,
    attitude: { rotateDeg: -2, offsetY: 0, scale: 1.02 },
  },
  focus: {
    keyFrame: 38,
    loopFrames: [37, 38, 39],
    frameDurationMs: 270,
    mouthYRatio: 0.37,
    mouthXRatio: 0.22,
    attitude: { rotateDeg: -1.5, offsetY: -1, scale: 1.01 },
  },
  medical: {
    keyFrame: 30,
    loopFrames: [29, 30, 31],
    frameDurationMs: 290,
    mouthYRatio: 0.35,
    mouthXRatio: 0.24,
    attitude: { rotateDeg: 1.5, offsetY: 2, scale: 0.99 },
  },
  effort: {
    keyFrame: 68,
    loopFrames: [68, 69],
    frameDurationMs: 210,
    mouthYRatio: 0.48,
    mouthXRatio: 0.16,
    attitude: { rotateDeg: -4, offsetY: -3, scale: 1.03 },
  },
  analyze: {
    keyFrame: 19,
    loopFrames: [18, 19, 20],
    frameDurationMs: 280,
    mouthYRatio: 0.37,
    mouthXRatio: 0.23,
    attitude: { rotateDeg: 2, offsetY: 1, scale: 1 },
  },
  export: {
    keyFrame: 74,
    loopFrames: [71, 73, 74],
    frameDurationMs: 220,
    mouthYRatio: 0.43,
    mouthXRatio: 0.15,
    attitude: { rotateDeg: -3.5, offsetY: -2, scale: 1.03 },
  },
  celebrate: {
    keyFrame: 56,
    loopFrames: [55, 56, 57],
    frameDurationMs: 240,
    mouthYRatio: 0.39,
    mouthXRatio: 0.23,
    attitude: { rotateDeg: 2, offsetY: -3, scale: 1.04 },
  },
};

export interface MascotMouthAnchor {
  xRatio: number;
  yRatio: number;
  offsetY: number;
}

/** Retourne les coordonnées normalisées de la gueule selon la pose et l'orientation active. */
export function getMascotMouthAnchor(pose: MascotPose, facing: MascotFacing): MascotMouthAnchor {
  const cfg = MASCOT_POSES[pose];
  return {
    xRatio: facing === 'right' ? 1 - cfg.mouthXRatio : cfg.mouthXRatio,
    yRatio: cfg.mouthYRatio,
    offsetY: cfg.attitude.offsetY,
  };
}

let cachedAtlasImage: HTMLImageElement | null = null;
let atlasPromise: Promise<HTMLImageElement | null> | null = null;

function loadAtlasSheet(): Promise<HTMLImageElement | null> {
  if (cachedAtlasImage) return Promise.resolve(cachedAtlasImage);
  atlasPromise ??= new Promise<HTMLImageElement | null>((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      cachedAtlasImage = img;
      resolve(img);
    };
    img.onerror = () => {
      atlasPromise = null;
      resolve(null);
    };
    img.src = atlasUrl;
  });
  return atlasPromise;
}

function getAtlasFrame(index: number): AtlasPiece | null {
  const candidate = ATLAS.frames[index];
  return candidate ?? null;
}

function buildPingPongSequence(frames: readonly number[], keyFrame: number): readonly number[] {
  const valid = frames.filter((idx) => getAtlasFrame(idx) !== null);
  if (valid.length <= 1) return [keyFrame];

  const keyPos = valid.indexOf(keyFrame);
  if (valid.length === 2) {
    return keyPos === 1 ? [valid[1], valid[0]] : [valid[0], valid[1]];
  }

  // Ping-pong sans saut brutal : ex. [23, 24, 25] avec key=24 -> [24, 25, 24, 23]
  const pingPong: number[] = [...valid, ...valid.slice(1, -1).reverse()];
  if (keyPos <= 0) return pingPong;
  return [...pingPong.slice(keyPos), ...pingPong.slice(0, keyPos)];
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent): void => setReduced(event.matches);
    setReduced(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  return reduced;
}

export interface DemoMascotProps {
  club: ClubDemoConfig;
  pose?: MascotPose;
  variant?: MascotVariant;
  facing?: MascotFacing;
  size?: number;
  className?: string;
}

const DEFAULT_SIZE: Record<MascotVariant, number> = {
  avatar: 80,
  stage: 148,
};

/**
 * Mascotte multi-poses de démonstration.
 * - `variant="avatar"` : format compact encadré (DemoGate, DemoExpiredModal).
 * - `variant="stage"` : silhouette détourée plus grande sur fond transparent (DemoTour).
 * - `facing="left" | "right"` : miroir horizontal uniquement si nécessaire pour orienter
 *   la gueule vers la bulle de dialogue (l'atlas regarde nativement vers la gauche).
 */
export function DemoMascot({
  club,
  pose = 'welcome',
  variant = 'avatar',
  facing = 'left',
  size,
  className = '',
}: DemoMascotProps): ReactElement {
  const resolvedSize = size ?? DEFAULT_SIZE[variant];
  const poseConfig = MASCOT_POSES[pose];
  const reducedMotion = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sheet, setSheet] = useState<HTMLImageElement | null>(() => cachedAtlasImage);
  const [seqIndex, setSeqIndex] = useState<number>(0);

  const sequence = useMemo(
    () => buildPingPongSequence(poseConfig.loopFrames, poseConfig.keyFrame),
    [poseConfig.loopFrames, poseConfig.keyFrame],
  );

  // Dimensions maximales des frames de la pose pour garantir un cadrage stable sans jitter.
  const poseBounds = useMemo(() => {
    let maxW = 1;
    let maxH = 1;
    for (const fi of poseConfig.loopFrames) {
      const f = getAtlasFrame(fi);
      if (!f) continue;
      if (f[2] > maxW) maxW = f[2];
      if (f[3] > maxH) maxH = f[3];
    }
    return { maxW, maxH };
  }, [poseConfig.loopFrames]);

  const useAtlas = club.mascotType === 'dragon-atlas' && !poseConfig.customImageUrl;

  useEffect(() => {
    if (!useAtlas || sheet) return undefined;
    let cancelled = false;
    void loadAtlasSheet().then((img) => {
      if (!cancelled && img) setSheet(img);
    });
    return () => {
      cancelled = true;
    };
  }, [useAtlas, sheet]);

  // Réinitialise la micro-boucle sur la frame clé à chaque changement de pose.
  useEffect(() => {
    setSeqIndex(0);
    if (!useAtlas || reducedMotion || sequence.length <= 1) return undefined;
    const timer = window.setInterval(() => {
      setSeqIndex((prev) => (prev + 1) % sequence.length);
    }, poseConfig.frameDurationMs);
    return () => window.clearInterval(timer);
  }, [useAtlas, reducedMotion, sequence, poseConfig.frameDurationMs, pose]);

  const activeFrameIndex = reducedMotion
    ? poseConfig.keyFrame
    : (sequence[seqIndex % sequence.length] ?? poseConfig.keyFrame);

  // Rendu isolé strict de la frame courante sur canvas DPR-aware (zéro débordement des frames voisines).
  useEffect(() => {
    if (!useAtlas || !sheet) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const frame = getAtlasFrame(activeFrameIndex) ?? getAtlasFrame(poseConfig.keyFrame);
    if (!frame) return;

    const dpr = Math.min(3, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const drawSize = variant === 'avatar' ? Math.max(40, resolvedSize - 10) : resolvedSize;
    const pixelSize = Math.round(drawSize * dpr);

    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
      canvas.width = pixelSize;
      canvas.height = pixelSize;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, drawSize, drawSize);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const [sx, sy, sw, sh] = frame;
    const scale = drawSize / Math.max(poseBounds.maxW, poseBounds.maxH);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (drawSize - dw) / 2;
    const dy = (drawSize - dh) / 2;

    ctx.drawImage(sheet, sx, sy, sw, sh, dx, dy, dw, dh);
  }, [useAtlas, sheet, activeFrameIndex, poseConfig.keyFrame, poseBounds, resolvedSize, variant]);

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

  const label = `${club.mascotName} — mascotte ${club.clubName}`;
  const isFlipped = facing === 'right';
  const canvasDrawSize = variant === 'avatar' ? Math.max(40, resolvedSize - 10) : resolvedSize;

  return (
    <figure
      className={`demo-mascot demo-mascot-${variant} demo-mascot-pose-${pose} ${className}`.trim()}
      style={rootStyle}
      aria-label={label}
    >
      <span className={`demo-mascot-facing${isFlipped ? ' is-flipped' : ''}`}>
        <span className={variant === 'stage' ? 'demo-mascot-float' : 'demo-mascot-static'}>
          <span key={pose} className="demo-mascot-attitude">
            {poseConfig.customImageUrl ? (
              <img
                src={poseConfig.customImageUrl}
                alt={label}
                className="demo-mascot-img"
                width={canvasDrawSize}
                height={canvasDrawSize}
                draggable={false}
              />
            ) : (
              <canvas
                ref={canvasRef}
                className="demo-mascot-canvas"
                style={{ width: canvasDrawSize, height: canvasDrawSize }}
                role="img"
                aria-label={label}
              />
            )}
          </span>
        </span>
      </span>
    </figure>
  );
}
