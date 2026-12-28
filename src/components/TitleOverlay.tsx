import { useEffect, useState } from 'react';
import { JUKEBOX_TRACKS } from '../game/audio';
import { decodeChallengeCode, type ChallengeSpec } from '../game/challenge';
import { buildCustomSpriteSet } from '../game/creator';
import { decodeGhostCode, type GhostData } from '../game/ghost';
import { getHeroPrice } from '../game/shop';
import { CHARACTER_SPRITES } from '../game/sprites';
import type {
  CharacterId,
  CustomCharacterConfig,
  GameMode,
  MusicTrackId,
  OrientationMode,
} from '../game/types';
import { CharacterPreviewIcon, CoinIcon, PixelStrideTitleLogo, SoundIcon } from './PixelIcons';

const CHARACTER_IDS: CharacterId[] = [
  'stride',
  'lily',
  'knight',
  'ninja',
  'astro',
  'volt',
  'golem',
  'custom',
];

const GAME_MODES: { id: GameMode; label: string; hint: string }[] = [
  { id: 'odyssey', label: 'ODYSSEY', hint: '8-World Campaign · 24 Stars & Omega Boss' },
  { id: 'endless', label: 'ENDLESS', hint: 'Classic Run · Boss & Relic Draft every 90s' },
  { id: 'daily', label: 'DAILY', hint: 'Shared Daily Seed + PB Ghost' },
  { id: 'hardcore', label: 'HARDCORE', hint: '1 HP · 1.25× Speed · 2× Rewards' },
  { id: 'bossRush', label: 'BOSS RUSH', hint: 'Back-to-Back Boss & Relic Gauntlet' },
];

interface TitleOverlayProps {
  bestScore: number;
  modeBestScores?: Record<GameMode, number>;
  muted: boolean;
  jukeboxTrack: MusicTrackId;
  characterId: CharacterId;
  customCharacter: CustomCharacterConfig;
  unlockedCharacters: CharacterId[];
  coinsBank: number;
  armedBoosterCount: number;
  orientation: OrientationMode;
  streakDays: number;
  hasUnclaimedDaily: boolean;
  hasUnclaimedTrophy: boolean;
  completedMissions: number;
  totalMissions: number;
  odysseyTotalStars: number;
  weatherLabel: string;
  render3D: boolean;
  camera3D: 'diorama' | 'chase';
  gameMode: GameMode;
  onSelectCharacter: (id: CharacterId) => void;
  onBuyHero: (id: CharacterId) => void;
  onSelectGameMode: (mode: GameMode) => void;
  onSelectJukeboxTrack: (track: MusicTrackId) => void;
  onStartChallenge: (spec: ChallengeSpec) => void;
  onStartGhost: (ghost: GhostData) => void;
  onOpenWorldMap: () => void;
  onOpenDaily: () => void;
  onOpenShop: (initialTab?: 'gear' | 'wardrobe' | 'gadgets' | 'scores') => void;
  onOpenTrophy: () => void;
  onOpenCreator: () => void;
  onOpenWeather: () => void;
  onToggle3D: () => void;
  onCycleCamera3D: () => void;
  onStart: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  bestScore,
  modeBestScores,
  muted,
  jukeboxTrack,
  characterId,
  customCharacter,
  unlockedCharacters,
  coinsBank,
  armedBoosterCount,
  orientation,
  streakDays,
  hasUnclaimedDaily,
  hasUnclaimedTrophy,
  completedMissions,
  totalMissions,
  odysseyTotalStars,
  weatherLabel,
  render3D,
  camera3D,
  gameMode,
  onSelectCharacter,
  onBuyHero,
  onSelectGameMode,
  onSelectJukeboxTrack,
  onStartChallenge,
  onStartGhost,
  onOpenWorldMap,
  onOpenDaily,
  onOpenShop,
  onOpenTrophy,
  onOpenCreator,
  onOpenWeather,
  onToggle3D,
  onCycleCamera3D,
  onStart,
  onToggleMute,
}: TitleOverlayProps) {
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [challengeInput, setChallengeInput] = useState('');
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [spotlightId, setSpotlightId] = useState<CharacterId>(characterId);

  useEffect(() => {
    setSpotlightId(characterId);
  }, [characterId]);

  const isPortrait = orientation === 'portrait';
  const customSprite = buildCustomSpriteSet(customCharacter);
  const spotlightIdx = Math.max(0, CHARACTER_IDS.indexOf(spotlightId));
  const spotlightInfo =
    spotlightId === 'custom'
      ? customSprite
      : (CHARACTER_SPRITES[spotlightId] ?? CHARACTER_SPRITES.stride);
  const spotlightPrice = getHeroPrice(spotlightId);
  const spotlightUnlocked =
    spotlightId === 'custom' ||
    spotlightPrice === 0 ||
    unlockedCharacters.includes(spotlightId);
  const spotlightCanAfford = !spotlightUnlocked && coinsBank >= spotlightPrice;

  const activeModeInfo = GAME_MODES.find((m) => m.id === gameMode) ?? GAME_MODES[1];
  const activeModeBest = modeBestScores?.[gameMode] ?? 0;

  const trimmedCode = challengeInput.trim();
  const decodedGhost = trimmedCode ? decodeGhostCode(trimmedCode) : null;
  const decodedChallenge =
    trimmedCode && !decodedGhost ? decodeChallengeCode(trimmedCode) : null;

  const cycleHero = (delta: number) => {
    const nextIdx = (spotlightIdx + delta + CHARACTER_IDS.length) % CHARACTER_IDS.length;
    const nextId = CHARACTER_IDS[nextIdx];
    setSpotlightId(nextId);
    const nextPrice = getHeroPrice(nextId);
    const nextUnlocked =
      nextId === 'custom' || nextPrice === 0 || unlockedCharacters.includes(nextId);
    if (nextUnlocked) {
      onSelectCharacter(nextId);
    }
  };

  const handleSpotlightAction = () => {
    if (spotlightId === 'custom') {
      if (characterId !== 'custom') {
        onSelectCharacter('custom');
      } else {
        onOpenCreator();
      }
      return;
    }
    if (spotlightUnlocked) {
      onSelectCharacter(spotlightId);
    } else if (spotlightCanAfford) {
      onBuyHero(spotlightId);
    } else {
      onOpenShop('gear');
    }
  };

  const handleLaunchChallenge = () => {
    const ghost = decodeGhostCode(challengeInput);
    if (ghost) {
      setChallengeError(null);
      setChallengeOpen(false);
      onStartGhost(ghost);
      return;
    }
    const spec = decodeChallengeCode(challengeInput);
    if (!spec) {
      setChallengeError('INVALID CODE — EXPECTED PS5C-... OR PS6G-...');
      return;
    }
    setChallengeError(null);
    setChallengeOpen(false);
    onStartChallenge(spec);
  };

  const modePillAccent =
    gameMode === 'odyssey'
      ? 'border-fuchsia-300/70 text-fuchsia-100 bg-fuchsia-500/20'
      : gameMode === 'hardcore'
        ? 'border-rose-400/70 text-rose-100 bg-rose-500/20'
        : gameMode === 'bossRush'
          ? 'border-amber-300/70 text-amber-100 bg-amber-500/20'
          : 'border-sky-300/65 text-sky-100 bg-sky-500/20';

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none safe-area-hud"
      data-testid="title-screen"
    >
      {/* 1. Featherlight Top Perimeter + Borderless Floating Sky Title (leaves >= 85% of the HD-2D biome 100% visible!) */}
      <div className="flex flex-col items-center gap-1 sm:gap-1.5 shrink-0">
        <div className="w-full flex items-center justify-between gap-2">
          {/* Left Perimeter: Coins + Weather */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenShop();
              }}
              aria-label="Open Heroes & Gear Coin Bank"
              className="v8-pill h-9 px-2.5 rounded-full flex items-center gap-1.5 cursor-pointer"
            >
              <CoinIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="font-pixel-display text-[10px] text-[#FFF4A8] whitespace-nowrap">
                {coinsBank.toLocaleString()}
              </span>
            </button>

            <button
              type="button"
              data-testid="top-weather-pill"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenWeather();
              }}
              aria-label="Open World and Weather Settings"
              className="v8-pill h-9 px-2.5 rounded-full flex items-center gap-1 cursor-pointer"
            >
              <span className="font-pixel-ui text-[10px] text-[#E8FCFF] whitespace-nowrap">
                {weatherLabel}
              </span>
            </button>

            <button
              type="button"
              data-testid="top-3d-toggle"
              aria-pressed={render3D}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggle3D();
              }}
              title="Toggle 3D Voxel Mode (Key 3)"
              aria-label={render3D ? 'Switch to 2D Pixel Mode (Key 3)' : 'Enable 3D Voxel Mode Beta (Key 3)'}
              className={`v8-pill h-9 px-2.5 rounded-full flex items-center gap-1.5 cursor-pointer transition-all ${
                render3D
                  ? 'border-[#58F0FF] bg-cyan-500/30 shadow-[0_0_16px_rgba(88,240,255,0.45)]'
                  : 'border-amber-300/45 hover:border-cyan-300/70'
              }`}
            >
              <span className="text-xs leading-none" aria-hidden="true">
                🧊
              </span>
              <span
                className={`font-pixel-display text-[8px] whitespace-nowrap ${
                  render3D ? 'text-[#78FAFF]' : 'text-[#FFE89C]'
                }`}
              >
                {render3D ? '3D ON' : '3D BETA'}
              </span>
            </button>

            {render3D && (
              <button
                type="button"
                data-testid="top-3d-camera"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleCamera3D();
                }}
                title="Switch 3D Camera Angle (Key C)"
                aria-label={`Switch 3D camera angle, currently ${camera3D}`}
                className="v8-pill flex h-9 px-2.5 rounded-full items-center gap-1 cursor-pointer border-fuchsia-300/50 bg-fuchsia-500/20"
              >
                <span className="font-pixel-display text-[8px] text-fuchsia-100 whitespace-nowrap">
                  <span className="hidden sm:inline">CAM · </span>
                  {camera3D === 'chase' ? 'CHASE' : 'DIORAMA'}
                </span>
              </button>
            )}
          </div>

          {/* Right Perimeter: Jukebox + Mute */}
          <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
            <label
              className="v8-pill h-9 px-2.5 rounded-full flex items-center gap-1.5 cursor-pointer"
              title="Chiptune Jukebox Track"
            >
              <span className="font-pixel-display text-[11px] leading-none text-[#FFE05C]" aria-hidden="true">
                ♪
              </span>
              <select
                aria-label="Chiptune Jukebox Track"
                data-testid="title-jukebox-select"
                value={jukeboxTrack}
                onChange={(e) => {
                  e.currentTarget.blur();
                  onSelectJukeboxTrack(e.target.value as MusicTrackId);
                }}
                className="bg-transparent font-pixel-ui text-[10px] text-[#FFE89C] focus:outline-none cursor-pointer max-w-[128px] sm:max-w-[156px] pr-1"
              >
                {JUKEBOX_TRACKS.map((t) => (
                  <option key={t.id} value={t.id} className="bg-[#0E1328] text-[#FFF9E8]">
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              className="v8-pill w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0"
            >
              <SoundIcon muted={muted} />
            </button>
          </div>
        </div>

        {/* Borderless Floating Sky Title (no dark box blocking mountain peaks!) */}
        <div className="flex flex-col items-center gap-0.5 -mt-1 sm:-mt-3">
          <div className="v8-float">
            <PixelStrideTitleLogo />
          </div>
          <div className="flex items-center gap-2 text-[10px] px-2.5 py-0.5 rounded-full bg-slate-950/35 backdrop-blur-sm border border-white/10">
            <span className="font-pixel-display text-[8px] text-[#FFE05C] tracking-widest pixel-text-shadow">
              {render3D ? '3D VOXEL BETA' : 'v8.7 BETA'}
            </span>
            <span className="text-white/35" aria-hidden="true">
              •
            </span>
            {gameMode === 'odyssey' ? (
              <span className="font-pixel-ui text-[10px] text-[#E6F4FF] pixel-text-shadow">
                ODYSSEY ★ {odysseyTotalStars}/24
              </span>
            ) : bestScore > 0 ? (
              <span className="font-pixel-ui text-[10px] text-[#FFF4A8] pixel-text-shadow">
                {activeModeBest > 0 && gameMode !== 'endless'
                  ? `${activeModeInfo.label} ${activeModeBest.toLocaleString()} · TOP ${bestScore.toLocaleString()}`
                  : `BEST ${bestScore.toLocaleString()}`}
              </span>
            ) : (
              <span className="font-pixel-ui text-[10px] text-[#E6F4FF] pixel-text-shadow">
                {activeModeInfo.label} MODE
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 2. Open Living-Diorama Vista — 100% unobstructed waterfalls, mountains, viaduct, clouds & running hero! */}
      <div className="flex-1 min-h-[24px]" aria-hidden="true" />

      {/* 3. Zero-Obstruction Bottom Rail (sits strictly inside the underground brick zone on BOTH Desktop & Mobile Portrait!) */}
      <div className="w-full flex flex-col items-center gap-1.5 shrink-0">
        {/* Upward Pop-up Mode Switcher (only shown when user opens Mode pill) */}
        {modeMenuOpen && (
          <div
            className="v8-glass v8-pop-in pointer-events-auto w-full max-w-[540px] rounded-2xl p-2 flex flex-col gap-1.5"
            data-testid="mode-picker-popover"
          >
            <div className="flex items-center justify-between px-1.5">
              <span className="font-pixel-display text-[8px] text-sky-300 tracking-widest">
                SELECT MODE
              </span>
              <button
                type="button"
                onClick={() => setModeMenuOpen(false)}
                aria-label="Close Mode Picker"
                className="font-pixel-display text-[8px] text-slate-300 hover:text-white cursor-pointer px-1"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-center gap-1">
              {GAME_MODES.map((m) => {
                const active = gameMode === m.id;
                const isOdysseyTab = m.id === 'odyssey';
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={isOdysseyTab ? 'open-odyssey-btn' : `mode-${m.id}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectGameMode(m.id);
                      setModeMenuOpen(false);
                      if (isOdysseyTab) {
                        onOpenWorldMap();
                      }
                    }}
                    className={`flex-1 min-w-[30%] sm:min-w-fit px-2.5 py-2 rounded-xl font-pixel-display text-[8px] tracking-wide border cursor-pointer transition-all whitespace-nowrap ${
                      active
                        ? isOdysseyTab
                          ? 'bg-fuchsia-500/25 border-fuchsia-300 text-fuchsia-100'
                          : m.id === 'hardcore'
                            ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                            : m.id === 'bossRush'
                              ? 'bg-amber-500/25 border-amber-300 text-amber-100'
                              : 'bg-sky-500/25 border-sky-300 text-sky-100'
                        : 'bg-white/6 border-white/10 text-slate-300 hover:bg-white/14 hover:text-white'
                    }`}
                  >
                    {isOdysseyTab ? `🗺️ ODYSSEY ★${odysseyTotalStars}` : m.label}
                  </button>
                );
              })}
            </div>
            <p className="font-pixel-ui text-[10px] text-slate-300 text-center px-1">
              {activeModeInfo.hint}
            </p>
          </div>
        )}

        {/* Upward Pop-up Challenge / Ghost Code Drawer */}
        {challengeOpen && (
          <div
            className="v8-glass v8-pop-in pointer-events-auto w-full max-w-lg rounded-2xl p-3 flex flex-col gap-2 text-left"
            data-testid="challenge-code-panel"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-pixel-display text-[9px] text-[#78F0FF] tracking-wider">
                🎯 PASTE CHALLENGE OR GHOST CODE
              </span>
              <button
                type="button"
                onClick={() => setChallengeOpen(false)}
                aria-label="Close Code panel"
                className="font-pixel-display text-[9px] text-slate-300 hover:text-white cursor-pointer px-1.5 py-0.5 rounded bg-white/10"
              >
                ✕
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={challengeInput}
                data-testid="challenge-code-input"
                onChange={(e) => {
                  setChallengeInput(e.target.value);
                  setChallengeError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleLaunchChallenge();
                  }
                }}
                placeholder="PS5C-... or PS6G-..."
                aria-label="Challenge or Ghost Code"
                className="flex-1 min-w-0 rounded-xl bg-slate-950/90 border border-sky-400/35 px-3 py-2 font-pixel-ui text-xs text-white focus:border-[#78F0FF] focus:outline-none"
              />
              <button
                type="button"
                data-testid="launch-challenge-btn"
                onClick={handleLaunchChallenge}
                className="v8-btn-play rounded-xl px-4 py-2 font-pixel-display text-[10px] cursor-pointer whitespace-nowrap"
              >
                {decodedGhost ? 'RACE' : 'PLAY'}
              </button>
            </div>
            {decodedGhost ? (
              <p className="font-pixel-ui text-[10px] text-[#78FFF0]">
                👻 GHOST · {decodedGhost.hero.toUpperCase()} · {decodedGhost.mode.toUpperCase()} ·{' '}
                {decodedGhost.mode === 'odyssey'
                  ? `STAGE ${decodedGhost.stageOrLevel}`
                  : `LV ${decodedGhost.stageOrLevel}`}{' '}
                · {decodedGhost.finalDistance}M
              </p>
            ) : decodedChallenge ? (
              <p className="font-pixel-ui text-[10px] text-[#78F0A8]">
                ✓ {decodedChallenge.hero.toUpperCase()} · {decodedChallenge.mode.toUpperCase()} · LV{' '}
                {decodedChallenge.startLevel} · TARGET{' '}
                {decodedChallenge.targetScore.toLocaleString()}
              </p>
            ) : challengeError ? (
              <p className="font-pixel-ui text-[10px] text-[#FF6878]">{challengeError}</p>
            ) : (
              <p className="font-pixel-ui text-[9px] text-slate-300">
                Works offline across Android &amp; Web (PS5C- Challenge or PS6G- Ghost Replay)
              </p>
            )}
          </div>
        )}

        {/* DESKTOP LANDSCAPE: Ultra-Slim Single-Row Bottom Command Rail (58px tall — fits 100% inside the brick floor, ZERO biome occlusion!) */}
        {!isPortrait ? (
          <div className="v8-dock v8-pop-in pointer-events-auto w-full max-w-[960px] rounded-2xl px-2.5 py-2 flex items-center justify-between gap-2">
            {/* Hero Spotlight Micro-Carousel */}
            <div className="flex items-center gap-1 bg-slate-950/55 border border-white/10 rounded-xl px-1 py-1 min-w-0">
              <button
                type="button"
                data-testid="hero-prev-btn"
                aria-label="Previous Hero"
                onClick={(e) => {
                  e.currentTarget.blur();
                  cycleHero(-1);
                }}
                className="w-7 h-8 rounded-lg bg-white/6 hover:bg-white/15 text-slate-200 hover:text-[#FFE05C] font-pixel-display text-[9px] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                ◀
              </button>

              <button
                type="button"
                data-testid={`select-char-${spotlightId}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleSpotlightAction();
                }}
                className="flex items-center gap-2 px-1.5 py-0.5 rounded-lg hover:bg-white/6 text-left cursor-pointer transition-colors min-w-[136px] max-w-[190px]"
              >
                <div className="w-8 h-8 rounded-lg bg-slate-900/90 border border-white/15 flex items-center justify-center shrink-0">
                  <CharacterPreviewIcon
                    characterId={spotlightId}
                    customCharacter={spotlightId === 'custom' ? customCharacter : undefined}
                    className={`w-5 h-6 ${spotlightUnlocked ? '' : 'opacity-65'}`}
                  />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-pixel-display text-[9px] text-[#FFF8DC] tracking-wide truncate">
                    {spotlightInfo.name}
                  </span>
                  {spotlightUnlocked ? (
                    <span className="font-pixel-ui text-[9px] text-[#78F0A8] truncate">
                      {spotlightInfo.perk}
                    </span>
                  ) : (
                    <span
                      className={`font-pixel-display text-[7px] truncate ${
                        spotlightCanAfford ? 'text-[#FFE05C]' : 'text-slate-400'
                      }`}
                    >
                      {spotlightCanAfford ? `BUY ${spotlightPrice}C` : `🔒 ${spotlightPrice}C`}
                    </span>
                  )}
                </div>
              </button>

              <button
                type="button"
                data-testid="hero-next-btn"
                aria-label="Next Hero"
                onClick={(e) => {
                  e.currentTarget.blur();
                  cycleHero(1);
                }}
                className="w-7 h-8 rounded-lg bg-white/6 hover:bg-white/15 text-slate-200 hover:text-[#FFE05C] font-pixel-display text-[9px] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                ▶
              </button>

              <button
                type="button"
                data-testid="open-creator-btn"
                title="Hero Creator & Colors"
                aria-label="Open Hero Creator"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenCreator();
                }}
                className="w-8 h-8 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-xs flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                🎨
              </button>
            </div>

            {/* Center: Mode Pill + Luminous ▶ PLAY CTA */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="toggle-mode-picker-btn"
                aria-expanded={modeMenuOpen}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setChallengeOpen(false);
                  setModeMenuOpen((prev) => !prev);
                }}
                className={`h-10 px-3 rounded-xl border font-pixel-display text-[8px] tracking-wider cursor-pointer transition-all flex items-center gap-1.5 whitespace-nowrap ${modePillAccent}`}
              >
                <span>{gameMode === 'odyssey' ? `🗺️ ODYSSEY ★${odysseyTotalStars}` : activeModeInfo.label}</span>
                <span className="text-[8px] opacity-80">{modeMenuOpen ? '▲' : '▼'}</span>
              </button>

              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setModeMenuOpen(false);
                  if (gameMode === 'odyssey') {
                    onOpenWorldMap();
                  } else {
                    onStart();
                  }
                }}
                className="title-start-btn v8-btn-play h-10 px-6 rounded-xl font-pixel-display text-xs tracking-wider whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>▶</span>
                <span>{gameMode === 'odyssey' ? 'MAP' : 'PLAY'}</span>
              </button>
            </div>

            {/* Right: 3 Unified Hub Buttons + Code */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="open-daily-btn"
                aria-label={`Play Hub & Daily Missions (${completedMissions}/${totalMissions})`}
                title={`Play Hub & Daily Missions (${completedMissions}/${totalMissions})`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenDaily();
                }}
                className="v8-card-lift relative h-10 px-2.5 rounded-xl bg-white/6 hover:bg-white/14 border border-white/12 flex items-center gap-1.5 cursor-pointer"
              >
                <span className="text-xs leading-none" aria-hidden="true">
                  🗺️
                </span>
                <span className="hidden lg:inline font-pixel-display text-[8px] text-emerald-200 whitespace-nowrap">
                  DAY {streakDays}
                </span>
                {hasUnclaimedDaily && (
                  <span
                    className="w-2 h-2 rounded-full bg-[#78F0A8] shadow-[0_0_8px_#78F0A8] animate-pulse shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                data-testid="open-shop-btn"
                aria-label="Heroes, Gear, Pets & Trophies"
                title="Heroes, Gear, Pets & Trophies"
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (hasUnclaimedTrophy) {
                    onOpenTrophy();
                  } else {
                    onOpenShop();
                  }
                }}
                className="v8-card-lift relative h-10 px-2.5 rounded-xl bg-white/6 hover:bg-white/14 border border-white/12 flex items-center gap-1.5 cursor-pointer"
              >
                <span className="text-xs leading-none" aria-hidden="true">
                  🛡️
                </span>
                <span className="hidden lg:inline font-pixel-display text-[8px] text-amber-200 whitespace-nowrap">
                  HEROES
                </span>
                {hasUnclaimedTrophy && (
                  <span
                    className="w-2 h-2 rounded-full bg-[#FFE05C] shadow-[0_0_8px_#FFE05C] animate-pulse shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                data-testid="open-weather-btn"
                aria-label="World, Weather Engine & Theme"
                title="World, Weather Engine & Theme"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenWeather();
                }}
                className="v8-card-lift h-10 px-2.5 rounded-xl bg-white/6 hover:bg-white/14 border border-white/12 flex items-center gap-1.5 cursor-pointer"
              >
                <span className="text-xs leading-none" aria-hidden="true">
                  🌦️
                </span>
                <span className="hidden lg:inline font-pixel-display text-[8px] text-sky-200 whitespace-nowrap">
                  WORLD
                </span>
              </button>

              <button
                type="button"
                data-testid="toggle-challenge-code-btn"
                aria-expanded={challengeOpen}
                aria-label="Enter Challenge or Ghost Code"
                title="Challenge / Ghost Code"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setModeMenuOpen(false);
                  setChallengeOpen((prev) => !prev);
                  setChallengeError(null);
                }}
                className={`h-10 px-2.5 rounded-xl border font-pixel-display text-[8px] cursor-pointer transition-colors flex items-center gap-1 shrink-0 ${
                  challengeOpen
                    ? 'bg-sky-500/25 border-sky-300 text-[#78F0FF]'
                    : 'bg-white/6 hover:bg-white/14 border-white/12 text-[#A8E6FF]'
                }`}
              >
                <span>🎯</span>
              </button>

              {armedBoosterCount > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenShop('gadgets');
                  }}
                  title="Armed Boosters"
                  className="h-10 px-2 rounded-xl bg-amber-400/20 border border-amber-300/60 font-pixel-display text-[8px] text-[#FFE05C] cursor-pointer whitespace-nowrap shrink-0"
                >
                  ⚡{armedBoosterCount}
                </button>
              )}
            </div>
          </div>
        ) : (
          /* MOBILE PORTRAIT: Compact Brick-Zone Dock (sits 100% BELOW the grass line — ZERO biome/hero occlusion!) */
          <div className="v8-dock v8-pop-in pointer-events-auto w-full rounded-2xl p-2.5 flex flex-col gap-2">
            {/* Row 1: Hero Spotlight Carousel */}
            <div className="flex items-center gap-1.5 bg-slate-950/55 border border-white/10 rounded-xl px-1.5 py-1">
              <button
                type="button"
                data-testid="hero-prev-btn"
                aria-label="Previous Hero"
                onClick={(e) => {
                  e.currentTarget.blur();
                  cycleHero(-1);
                }}
                className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/16 text-slate-200 font-pixel-display text-[9px] flex items-center justify-center cursor-pointer shrink-0"
              >
                ◀
              </button>
              <button
                type="button"
                data-testid={`select-char-${spotlightId}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleSpotlightAction();
                }}
                className="flex items-center gap-2 flex-1 min-w-0 px-1 py-0.5 text-left cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-slate-900/90 border border-white/15 flex items-center justify-center shrink-0">
                  <CharacterPreviewIcon
                    characterId={spotlightId}
                    customCharacter={spotlightId === 'custom' ? customCharacter : undefined}
                    className={`w-5 h-6 ${spotlightUnlocked ? '' : 'opacity-65'}`}
                  />
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-pixel-display text-[9px] text-[#FFF8DC] truncate">
                    {spotlightInfo.name}
                  </span>
                  <span className="font-pixel-ui text-[9px] text-[#78F0A8] truncate">
                    {spotlightUnlocked ? spotlightInfo.perk : `🔒 ${spotlightPrice} COINS`}
                  </span>
                </div>
              </button>
              <button
                type="button"
                data-testid="hero-next-btn"
                aria-label="Next Hero"
                onClick={(e) => {
                  e.currentTarget.blur();
                  cycleHero(1);
                }}
                className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/16 text-slate-200 font-pixel-display text-[9px] flex items-center justify-center cursor-pointer shrink-0"
              >
                ▶
              </button>
              <button
                type="button"
                data-testid="open-creator-btn"
                aria-label="Open Hero Creator"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenCreator();
                }}
                className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-300/35 text-xs flex items-center justify-center cursor-pointer shrink-0"
              >
                🎨
              </button>
            </div>

            {/* Row 2: Mode Selector Pill + Luminous PLAY + Code */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="toggle-mode-picker-btn"
                aria-expanded={modeMenuOpen}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setChallengeOpen(false);
                  setModeMenuOpen((prev) => !prev);
                }}
                className={`h-11 px-2.5 rounded-xl border font-pixel-display text-[8px] cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${modePillAccent}`}
              >
                <span>{activeModeInfo.label}</span>
                <span className="text-[7px] opacity-80">{modeMenuOpen ? '▲' : '▼'}</span>
              </button>

              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setModeMenuOpen(false);
                  if (gameMode === 'odyssey') {
                    onOpenWorldMap();
                  } else {
                    onStart();
                  }
                }}
                className="title-start-btn v8-btn-play flex-1 h-11 rounded-xl font-pixel-display text-xs tracking-wider whitespace-nowrap cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>▶</span>
                <span>{gameMode === 'odyssey' ? 'MAP' : 'PLAY'}</span>
              </button>

              <button
                type="button"
                data-testid="toggle-challenge-code-btn"
                aria-expanded={challengeOpen}
                aria-label="Enter Challenge or Ghost Code"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setModeMenuOpen(false);
                  setChallengeOpen((prev) => !prev);
                  setChallengeError(null);
                }}
                className={`w-11 h-11 rounded-xl border font-pixel-display text-xs cursor-pointer flex items-center justify-center shrink-0 ${
                  challengeOpen
                    ? 'bg-sky-500/25 border-sky-300 text-[#78F0FF]'
                    : 'bg-white/8 border-white/15 text-[#A8E6FF]'
                }`}
              >
                🎯
              </button>
            </div>

            {/* Row 3: 3 Unified Command Hub Buttons */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                data-testid="open-daily-btn"
                title={`Play Hub & Daily Missions (${completedMissions}/${totalMissions})`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenDaily();
                }}
                className="relative flex items-center justify-center gap-1 py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/12 cursor-pointer"
              >
                <span className="text-xs leading-none" aria-hidden="true">
                  🗺️
                </span>
                <span className="font-pixel-display text-[8px] text-emerald-200 whitespace-nowrap">
                  DAY {streakDays}
                </span>
                {hasUnclaimedDaily && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#78F0A8] animate-pulse shrink-0" />
                )}
              </button>

              <button
                type="button"
                data-testid="open-shop-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (hasUnclaimedTrophy) {
                    onOpenTrophy();
                  } else {
                    onOpenShop();
                  }
                }}
                className="relative flex items-center justify-center gap-1 py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/12 cursor-pointer"
              >
                <span className="text-xs leading-none" aria-hidden="true">
                  🛡️
                </span>
                <span className="font-pixel-display text-[8px] text-amber-200 whitespace-nowrap">
                  HEROES
                </span>
                {hasUnclaimedTrophy && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FFE05C] animate-pulse shrink-0" />
                )}
              </button>

              <button
                type="button"
                data-testid="open-weather-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenWeather();
                }}
                className="flex items-center justify-center gap-1 py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/12 cursor-pointer"
              >
                <span className="text-xs leading-none" aria-hidden="true">
                  🌦️
                </span>
                <span className="font-pixel-display text-[8px] text-sky-200 whitespace-nowrap">
                  WORLD
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Whisper-light single-line control hint tucked right below Desktop rail */}
        {!isPortrait && (
          <div className="desktop-control-hint flex justify-center">
            <p className="font-pixel-ui text-[9px] text-slate-200/85 pixel-text-shadow text-center tracking-wider">
              SPACE Jump · DOWN Slide / Vault / Drop · SHIFT Dash · P Pause · M Audio
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
