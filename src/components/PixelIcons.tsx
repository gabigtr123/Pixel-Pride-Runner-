import { buildCustomSpriteSet, createDefaultCustomConfig } from '../game/creator';
import {
  CHARACTER_SPRITES,
  PET_CYBER_CAT_PALETTE,
  PET_CYBER_CAT_SPRITE,
  PET_DRAGON_PALETTE,
  PET_DRAGON_SPRITE,
  PET_FOX_PALETTE,
  PET_FOX_SPRITE,
  PET_OWL_PALETTE,
  PET_OWL_SPRITE,
  PET_PHOENIX_PALETTE,
  PET_PHOENIX_SPRITE,
  PET_REINDEER_PALETTE,
  PET_REINDEER_SPRITE,
  type PixelGrid,
} from '../game/sprites';
import type { CharacterId, CustomCharacterConfig, PetId } from '../game/types';

export function CharacterPreviewIcon({
  characterId,
  customCharacter,
  className = 'w-8 h-9',
}: {
  characterId: CharacterId;
  customCharacter?: CustomCharacterConfig;
  className?: string;
}) {
  const sprite =
    characterId === 'custom'
      ? buildCustomSpriteSet(customCharacter ?? createDefaultCustomConfig())
      : CHARACTER_SPRITES[characterId];
  const grid = sprite.frames.run[1];
  const rows = grid.length;
  const cols = grid[0].length;

  return (
    <svg
      viewBox={`0 0 ${cols} ${rows}`}
      className={className}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {grid.map((line, r) =>
        Array.from(line).map((ch, c) => {
          if (ch === '.' || ch === ' ') return null;
          const fill = sprite.palette[ch];
          if (!fill) return null;
          return <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill={fill} />;
        }),
      )}
    </svg>
  );
}

const PET_SPRITE_MAP: Record<Exclude<PetId, 'none'>, { grid: PixelGrid; palette: Record<string, string> }> = {
  fox: { grid: PET_FOX_SPRITE, palette: PET_FOX_PALETTE },
  owl: { grid: PET_OWL_SPRITE, palette: PET_OWL_PALETTE },
  dragon: { grid: PET_DRAGON_SPRITE, palette: PET_DRAGON_PALETTE },
  reindeer: { grid: PET_REINDEER_SPRITE, palette: PET_REINDEER_PALETTE },
  cyberCat: { grid: PET_CYBER_CAT_SPRITE, palette: PET_CYBER_CAT_PALETTE },
  phoenix: { grid: PET_PHOENIX_SPRITE, palette: PET_PHOENIX_PALETTE },
};

export function PetPreviewIcon({
  petId,
  className = 'w-6 h-6',
}: {
  petId: PetId;
  className?: string;
}) {
  if (petId === 'none') return null;
  const entry = PET_SPRITE_MAP[petId];
  const rows = entry.grid.length;
  const cols = entry.grid[0].length;

  return (
    <svg
      viewBox={`0 0 ${cols} ${rows}`}
      className={className}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {entry.grid.map((line, r) =>
        Array.from(line).map((ch, c) => {
          if (ch === '.' || ch === ' ') return null;
          const fill = entry.palette[ch];
          if (!fill) return null;
          return <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill={fill} />;
        }),
      )}
    </svg>
  );
}

export function DashIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <path d="M5 1h4v2H7v2h3v2H8v2H6v2H3V9h2V7H2V5h2V3h1V1z" fill="#101830" />
      <rect x="6" y="2" width="2" height="2" fill="#FFFFFF" />
      <rect x="4" y="4" width="4" height="2" fill="#78F0FF" />
      <rect x="5" y="6" width="3" height="2" fill="#58C8FF" />
      <rect x="4" y="8" width="2" height="2" fill="#FFE848" />
    </svg>
  );
}

export function StarCoinIcon({
  filled = true,
  className = 'w-4 h-4',
}: {
  filled?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 12 12" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <path
        d="M5 0h2v3h3v2H8v2h1v3H7V9H5v1H3V7h1V5H2V3h3V0z"
        fill="#141020"
      />
      <rect x="5" y="1" width="2" height="2" fill={filled ? '#FFFDF0' : '#3A4468'} />
      <rect x="3" y="3" width="6" height="2" fill={filled ? '#FFE048' : '#2C3454'} />
      <rect x="4" y="5" width="4" height="2" fill={filled ? '#F09820' : '#242B48'} />
      <rect x="3" y="7" width="2" height="2" fill={filled ? '#FFE048' : '#2C3454'} />
      <rect x="7" y="7" width="2" height="2" fill={filled ? '#F09820' : '#242B48'} />
      {filled && <rect x="5" y="3" width="2" height="2" fill="#FFFDF0" />}
    </svg>
  );
}

export function GhostIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <path d="M3 1h6v1h1v8H9V9H7v1H5V9H3v1H2V2h1V1z" fill="#0A1E2E" />
      <rect x="3" y="2" width="6" height="6" fill="#58F0FF" />
      <rect x="4" y="2" width="4" height="2" fill="#D8FFFF" />
      <rect x="3" y="8" width="2" height="1" fill="#58F0FF" />
      <rect x="7" y="8" width="2" height="1" fill="#58F0FF" />
      <rect x="4" y="4" width="1" height="2" fill="#0B1E30" />
      <rect x="7" y="4" width="1" height="2" fill="#0B1E30" />
    </svg>
  );
}

export function HeartSocketIcon({ state }: { state: 'full' | 'cracked' | 'empty' }) {
  return (
    <svg
      viewBox="0 0 12 11"
      className="w-7 h-6 sm:w-8 sm:h-7 shrink-0"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {/* Dark outer pixel silhouette */}
      <path
        d="M2 0h3v1h2V0h3v1h1v1h1v3h-1v1h-1v1H9v1H8v1H7v1H5V9H4V8H3V7H2V6H1V5H0V2h1V1h1V0z"
        fill="#111324"
      />
      {state === 'empty' ? (
        <>
          {/* Hollow dark socket */}
          <path
            d="M2 1h3v1h2V1h3v1h1v3h-1v1H9v1H8v1H7v1H5V8H4V7H3V6H2V5H1V2h1V1z"
            fill="#272D4F"
          />
          <rect x="2" y="2" width="2" height="1" fill="#3B4575" />
        </>
      ) : state === 'cracked' ? (
        <>
          <path
            d="M2 1h3v1h2V1h3v1h1v3h-1v1H9v1H8v1H7v1H5V8H4V7H3V6H2V5H1V2h1V1z"
            fill="#FF9858"
          />
          <rect x="2" y="2" width="2" height="2" fill="#FFF4D0" />
          {/* Crack line */}
          <path d="M6 2h1v2H6v1H5v2h1v1" fill="#111324" />
        </>
      ) : (
        <>
          {/* Full vibrant crimson heart with top highlight & bottom shade */}
          <path
            d="M2 1h3v1h2V1h3v1h1v3h-1v1H9v1H8v1H7v1H5V8H4V7H3V6H2V5H1V2h1V1z"
            fill="#F03854"
          />
          <rect x="2" y="2" width="2" height="1" fill="#FFB2C0" />
          <rect x="2" y="3" width="1" height="1" fill="#FFB2C0" />
          <rect x="9" y="2" width="1" height="3" fill="#B21836" />
          <rect x="8" y="5" width="1" height="2" fill="#B21836" />
          <rect x="6" y="7" width="2" height="1" fill="#B21836" />
        </>
      )}
    </svg>
  );
}

export function CoinIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 10" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="0" width="6" height="10" fill="#181210" />
      <rect x="1" y="1" width="8" height="8" fill="#181210" />
      <rect x="0" y="2" width="10" height="6" fill="#181210" />
      <rect x="2" y="1" width="6" height="8" fill="#FFD838" />
      <rect x="1" y="2" width="8" height="6" fill="#FFD838" />
      <rect x="2" y="2" width="2" height="2" fill="#FFF8C0" />
      <rect x="4" y="3" width="2" height="4" fill="#D88018" />
      <rect x="7" y="5" width="1" height="2" fill="#D88018" />
    </svg>
  );
}

export function ShieldIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <path d="M2 0h8v1h1v5h-1v2H9v1H8v1H7v1H5v-1H4V9H3V8H2V6H1V1h1V0z" fill="#101830" />
      <path d="M2 1h8v5H9v2H8v1H7v1H5V9H4V8H3V6H2V1z" fill="#58D8FF" />
      <rect x="3" y="2" width="3" height="3" fill="#E8FCFF" />
      <rect x="7" y="5" width="2" height="3" fill="#2878D8" />
    </svg>
  );
}

export function MagnetIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 10" className={className} shapeRendering="crispEdges" aria-hidden="true">
      <path d="M1 1h3v5h2V1h3v6H8v2H2V7H1V1z" fill="#181024" />
      <rect x="2" y="2" width="1" height="2" fill="#E8EEF8" />
      <rect x="7" y="2" width="1" height="2" fill="#E8EEF8" />
      <rect x="2" y="4" width="1" height="3" fill="#F04068" />
      <rect x="7" y="4" width="1" height="3" fill="#F04068" />
      <rect x="3" y="7" width="4" height="1" fill="#F04068" />
    </svg>
  );
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className="w-4 h-4" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M2 6h3l3-3h1v10H8l-3-3H2V6z" fill="currentColor" />
      {muted ? (
        <>
          <rect x="11" y="5" width="1" height="1" fill="#FF6878" />
          <rect x="15" y="5" width="1" height="1" fill="#FF6878" />
          <rect x="12" y="6" width="1" height="1" fill="#FF6878" />
          <rect x="14" y="6" width="1" height="1" fill="#FF6878" />
          <rect x="13" y="7" width="1" height="2" fill="#FF6878" />
          <rect x="12" y="9" width="1" height="1" fill="#FF6878" />
          <rect x="14" y="9" width="1" height="1" fill="#FF6878" />
          <rect x="11" y="10" width="1" height="1" fill="#FF6878" />
          <rect x="15" y="10" width="1" height="1" fill="#FF6878" />
        </>
      ) : (
        <>
          <rect x="11" y="6" width="1" height="4" fill="#FFD872" />
          <rect x="13" y="4" width="1" height="8" fill="#FFD872" />
        </>
      )}
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 16 16" className="w-4 h-4" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="3" y="2" width="4" height="12" fill="currentColor" />
      <rect x="9" y="2" width="4" height="12" fill="currentColor" />
    </svg>
  );
}

export function RestartIcon() {
  return (
    <svg viewBox="0 0 16 16" className="w-4 h-4" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M4 3h7v2H5v6h6V9h2v4H3V3h1z" fill="currentColor" />
      <path d="M10 1h2v5H7V4h3V1z" fill="currentColor" />
    </svg>
  );
}

export function PixelStrideTitleLogo() {
  return (
    <div className="flex flex-col items-center select-none max-w-full pointer-events-none">
      <svg
        viewBox="0 0 420 88"
        className="title-logo-svg w-[250px] sm:w-[360px] md:w-[410px] max-w-full h-auto drop-shadow-[0_6px_14px_rgba(6,10,24,0.65)]"
        role="img"
        aria-label="Pixel Stride"
      >
        <defs>
          <linearGradient id="psGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF6B8" />
            <stop offset="48%" stopColor="#FFE05C" />
            <stop offset="100%" stopColor="#F59E1B" />
          </linearGradient>
          <linearGradient id="psIvory" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#D6E6FF" />
          </linearGradient>
        </defs>

        {/* Crisp 8-bit crimson-gold speed accent flanking the title (zero heavy dark box!) */}
        <g shapeRendering="crispEdges">
          <rect x="34" y="42" width="34" height="4" fill="#0B0E1E" />
          <rect x="24" y="47" width="24" height="4" fill="#0B0E1E" />
          <rect x="35" y="43" width="32" height="2" fill="#FF4868" />
          <rect x="25" y="48" width="22" height="2" fill="#FFE05C" />

          <rect x="352" y="42" width="34" height="4" fill="#0B0E1E" />
          <rect x="372" y="47" width="24" height="4" fill="#0B0E1E" />
          <rect x="353" y="43" width="32" height="2" fill="#FF4868" />
          <rect x="373" y="48" width="22" height="2" fill="#FFE05C" />
        </g>

        {/* PIXEL — deep stepped shadow + crisp dark outline + luminous golden fill */}
        <text
          x="210"
          y="38"
          textAnchor="middle"
          fill="#090C1A"
          stroke="#090C1A"
          strokeWidth="10"
          strokeLinejoin="round"
          fontFamily="'Press Start 2P', monospace"
          fontSize="30"
          letterSpacing="4"
          transform="translate(0, 4)"
        >
          PIXEL
        </text>
        <text
          x="210"
          y="38"
          textAnchor="middle"
          fill="url(#psGold)"
          stroke="#0F1428"
          strokeWidth="7"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fontFamily="'Press Start 2P', monospace"
          fontSize="30"
          letterSpacing="4"
        >
          PIXEL
        </text>

        {/* STRIDE — deep stepped shadow + crisp dark outline + bright ivory fill */}
        <text
          x="210"
          y="74"
          textAnchor="middle"
          fill="#090C1A"
          stroke="#090C1A"
          strokeWidth="10"
          strokeLinejoin="round"
          fontFamily="'Press Start 2P', monospace"
          fontSize="28"
          letterSpacing="5"
          transform="translate(0, 4)"
        >
          STRIDE
        </text>
        <text
          x="210"
          y="74"
          textAnchor="middle"
          fill="url(#psIvory)"
          stroke="#0F1428"
          strokeWidth="7"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fontFamily="'Press Start 2P', monospace"
          fontSize="28"
          letterSpacing="5"
        >
          STRIDE
        </text>
      </svg>
    </div>
  );
}
