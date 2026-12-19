import type { CSSProperties, ReactElement } from 'react';
import atlasUrl from '../assets/dragon/atlas.webp';
import atlasData from '../assets/dragon/atlas.json';
import type { ClubDemoConfig } from './demoConfig';

/** [sx, sy, sw, sh, dx, dy, dw, dh] */
type AtlasFrame = readonly [number, number, number, number, number, number, number, number];

interface AtlasJson {
  frames: ReadonlyArray<AtlasFrame | null>;
}

const atlas = atlasData as unknown as AtlasJson;

/** Dimensions de la planche (puissance de 2 englobant les frames : max x 2043, max y 1005). */
const ATLAS_WIDTH = 2048;
const ATLAS_HEIGHT = 1024;
/** Frame 71 : dragon entier, lisible (182×167). */
const AVATAR_FRAME_INDEX = 71;
/** Part du cadre occupée par le dragon (le reste = marge). */
const FILL_RATIO = 0.86;

interface DemoMascotProps {
  club: ClubDemoConfig;
  size?: number;
}

export function DemoMascot({ club, size = 48 }: DemoMascotProps): ReactElement {
  const frame = atlas.frames[AVATAR_FRAME_INDEX];
  const boxStyle: CSSProperties = { width: size, height: size };

  if (club.mascotType !== 'dragon-atlas' || !frame) {
    return (
      <span
        className="demo-mascot demo-mascot-fallback"
        style={{ ...boxStyle, fontSize: Math.max(10, Math.round(size * 0.28)) }}
        role="img"
        aria-label={club.clubName}
      >
        {club.mascotFallbackLabel}
      </span>
    );
  }

  const [sx, sy, sw, sh] = frame;
  const scale = (size * FILL_RATIO) / Math.max(sw, sh);
  const offsetX = (size - sw * scale) / 2 - sx * scale;
  const offsetY = (size - sh * scale) / 2 - sy * scale;

  const spriteStyle: CSSProperties = {
    ...boxStyle,
    backgroundImage: `url(${atlasUrl})`,
    backgroundRepeat: 'no-repeat',
    backgroundSize: `${ATLAS_WIDTH * scale}px ${ATLAS_HEIGHT * scale}px`,
    backgroundPosition: `${offsetX}px ${offsetY}px`,
  };

  return (
    <span
      className="demo-mascot demo-mascot-sprite"
      style={spriteStyle}
      role="img"
      aria-label={club.mascotName}
    />
  );
}
