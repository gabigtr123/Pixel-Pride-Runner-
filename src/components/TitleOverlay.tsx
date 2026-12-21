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

const GAME_MODES: { id: GameMode; label: string; shortLabel: string; hint: string }[] = [
  {
    id: 'odyssey',
    label: 'ODYSSEY',
    shortLabel: '🗺️ ODYSSEY',
    hint: '8-World Campaign · 24 Stars & Omega Boss',
  },
  {
    id: 'endless',
    label: 'ENDLESS',
    shortLabel: 'ENDLESS',
    hint: 'Classic Run · Boss & Relic Draft every 90s',
  },
  {
    id: 'daily',
    label: 'DAILY',
    shortLabel: 'DAILY',
    hint: 'Shared Daily Seed + PB Ghost',
  },
  {
    id: 'hardcore',
    label: 'HARDCORE',
    shortLabel: 'HARDCORE',
    hint: '1 HP · 1.25× Speed · 2× Rewards',
  },
  {
    id: 'bossRush',
    label: 'BOSS RUSH',
    shortLabel: 'BOSS RUSH',
    hint: 'Back-to-Back Boss & Relic Gauntlet',
  },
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
  onStart,
  onToggleMute,
}: TitleOverlayProps) {
  const [challengeOpen, setChallengeOpen] = useState(false);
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

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none safe-area-hud"
      data-testid="title-screen"
    >
      {/* 1. Minimal Floating Top Bar + Upper-Sky Emblem (keeps middle HD-2D vista & running hero 100% unobstructed!) */}
      <div className="flex flex-col items-center gap-2 sm:gap-3 shrink-0">
        <div className="w-full flex items-center justify-between gap-2">
          {/* Left Perimeter Pills: Coins + Live Weather/Theme */}
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenShop();
              }}
              aria-label="Open Heroes & Gear Coin Bank"
              className="v8-pill h-10 px-3 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <CoinIcon className="w-4 h-4 shrink-0" />
              <span className="font-pixel-display text-[10px] sm:text-[11px] text-[#FFF4A8] whitespace-nowrap">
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
              className="v8-pill h-10 px-3 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <span className="font-pixel-ui text-[11px] text-[#E8FCFF] whitespace-nowrap">
                {weatherLabel}
              </span>
            </button>
          </div>

          {/* Right Perimeter Pills: Jukebox + Mute */}
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
            <label
              className="v8-pill h-10 px-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
              title="Chiptune Jukebox Track"
            >
              <span className="font-pixel-display text-xs leading-none text-[#FFE05C]" aria-hidden="true">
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
                className="bg-transparent font-pixel-ui text-[10px] text-[#FFE89C] focus:outline-none cursor-pointer max-w-[112px] sm:max-w-[144px]"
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
              className="v8-pill w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer shrink-0"
            >
              <SoundIcon muted={muted} />
            </button>
          </div>
        </div>

        {/* Upper-Sky Emblem Lockup */}
        <div className="flex flex-col items-center gap-1.5 pt-0.5 sm:pt-1">
          <div className="v8-float">
            <PixelStrideTitleLogo />
          </div>
          <div className="v8-pill px-3 py-1 rounded-full flex items-center gap-2 text-[10px]">
            <span className="font-pixel-display text-[8px] sm:text-[9px] text-[#FFE05C] tracking-widest">
              APEX v8
            </span>
            <span className="text-white/25" aria-hidden="true">
              •
            </span>
            {gameMode === 'odyssey' ? (
              <span className="font-pixel-ui text-[10px] sm:text-[11px] text-[#E6F4FF] tracking-wide">
                ODYSSEY ★ {odysseyTotalStars}/24
              </span>
            ) : bestScore > 0 ? (
              <span className="font-pixel-ui text-[10px] sm:text-[11px] text-[#FFF4A8] tracking-wide">
                {activeModeBest > 0 && gameMode !== 'endless'
                  ? `${activeModeInfo.label} ${activeModeBest.toLocaleString()} · TOP ${bestScore.toLocaleString()}`
                  : `BEST ${bestScore.toLocaleString()}`}
              </span>
            ) : (
              <span className="font-pixel-ui text-[10px] sm:text-[11px] text-[#A8D8FF] tracking-wide">
                {activeModeInfo.hint}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 2. Open Living-Diorama Vista — intentionally empty so mountains, sky birds, pollen & running hero shine! */}
      <div className="flex-1 min-h-[24px]" aria-hidden="true" />

      {/* 3. Sleek Floating Bottom Command Dock */}
      <div className="w-full flex flex-col items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Pop-up Challenge / Ghost Code Drawer (only visible when toggled) */}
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

        {/* Main Frosted Glass Command Dock */}
        <div className="v8-dock v8-pop-in pointer-events-auto w-full max-w-[740px] rounded-2xl p-2.5 sm:p-3.5 flex flex-col gap-2 sm:gap-2.5">
          {/* Top Row: Hero Spotlight Carousel + Primary PLAY CTA */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-3">
            {/* Compact Hero Spotlight Carousel */}
            <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-950/55 border border-white/12 rounded-xl px-1.5 py-1.5 sm:px-2 flex-1 min-w-0">
              <button
                type="button"
                data-testid="hero-prev-btn"
                aria-label="Previous Hero"
                onClick={(e) => {
                  e.currentTarget.blur();
                  cycleHero(-1);
                }}
                className="w-8 h-9 rounded-lg bg-white/8 hover:bg-white/16 border border-white/10 text-slate-200 hover:text-[#FFE05C] font-pixel-display text-[10px] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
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
                className="flex items-center gap-2.5 flex-1 min-w-0 px-1.5 py-0.5 rounded-lg hover:bg-white/5 text-left cursor-pointer transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-sky-500/20 to-indigo-950/80 border border-white/15 flex items-center justify-center shrink-0">
                  <CharacterPreviewIcon
                    characterId={spotlightId}
                    customCharacter={spotlightId === 'custom' ? customCharacter : undefined}
                    className={`w-7 h-8 ${spotlightUnlocked ? '' : 'opacity-65'}`}
                  />
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-pixel-display text-[10px] sm:text-[11px] text-[#FFF8DC] tracking-wide truncate">
                      {spotlightInfo.name}
                    </span>
                    <span className="font-pixel-ui text-[9px] text-slate-400 shrink-0">
                      {spotlightIdx + 1}/{CHARACTER_IDS.length}
                    </span>
                  </div>
                  {spotlightUnlocked ? (
                    <span className="font-pixel-ui text-[10px] text-[#78F0A8] truncate">
                      {spotlightInfo.perk}
                    </span>
                  ) : (
                    <span
                      className={`font-pixel-display text-[8px] truncate ${
                        spotlightCanAfford ? 'text-[#FFE05C]' : 'text-slate-400'
                      }`}
                    >
                      {spotlightCanAfford
                        ? `UNLOCK · ${spotlightPrice}C`
                        : `🔒 ${spotlightPrice} COINS`}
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
                className="w-8 h-9 rounded-lg bg-white/8 hover:bg-white/16 border border-white/10 text-slate-200 hover:text-[#FFE05C] font-pixel-display text-[10px] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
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
                className="w-9 h-9 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/40 text-sm flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                🎨
              </button>
            </div>

            {/* Primary Luminous PLAY CTA + Code Toggle */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (gameMode === 'odyssey') {
                    onOpenWorldMap();
                  } else {
                    onStart();
                  }
                }}
                className={`title-start-btn v8-btn-play rounded-xl font-pixel-display tracking-wider whitespace-nowrap cursor-pointer flex-1 sm:flex-none flex items-center justify-center gap-2 ${
                  isPortrait ? 'px-6 py-3 text-xs' : 'px-7 py-3.5 text-sm'
                }`}
              >
                <span>▶</span>
                <span>{gameMode === 'odyssey' ? 'WORLD MAP' : 'PLAY'}</span>
              </button>

              <button
                type="button"
                data-testid="toggle-challenge-code-btn"
                aria-expanded={challengeOpen}
                aria-label="Enter Challenge or Ghost Code"
                title="Challenge / Ghost Code"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setChallengeOpen((prev) => !prev);
                  setChallengeError(null);
                }}
                className={`h-[44px] sm:h-[48px] px-3 rounded-xl border font-pixel-display text-[9px] cursor-pointer transition-colors flex items-center justify-center gap-1 shrink-0 ${
                  challengeOpen
                    ? 'bg-sky-500/25 border-sky-300 text-[#78F0FF]'
                    : 'bg-white/8 hover:bg-white/15 border-white/15 text-[#A8E6FF]'
                }`}
              >
                <span>🎯</span>
                <span className="hidden sm:inline">CODE</span>
              </button>

              {armedBoosterCount > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenShop('gadgets');
                  }}
                  title="Armed Boosters"
                  className="h-[44px] sm:h-[48px] px-2.5 rounded-xl bg-amber-400/20 border border-amber-300/60 font-pixel-display text-[9px] text-[#FFE05C] cursor-pointer whitespace-nowrap shrink-0"
                >
                  ⚡{armedBoosterCount}
                </button>
              )}
            </div>
          </div>

          {/* Middle Strip: Compact Mode Selector Pills (wraps cleanly on narrow mobile, single row on desktop — zero scrollbar!) */}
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
                    if (isOdysseyTab) {
                      onOpenWorldMap();
                    }
                  }}
                  className={`flex-1 min-w-[30%] sm:min-w-fit px-2 sm:px-2.5 py-1.5 rounded-lg font-pixel-display text-[8px] sm:text-[9px] tracking-wide border cursor-pointer transition-all whitespace-nowrap ${
                    active
                      ? isOdysseyTab
                        ? 'bg-fuchsia-500/25 border-fuchsia-300 text-fuchsia-100 shadow-[0_0_12px_rgba(232,121,249,0.28)]'
                        : m.id === 'hardcore'
                          ? 'bg-rose-500/25 border-rose-400 text-rose-100 shadow-[0_0_12px_rgba(251,113,133,0.28)]'
                          : m.id === 'bossRush'
                            ? 'bg-amber-500/25 border-amber-300 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                            : 'bg-sky-500/25 border-sky-300 text-sky-100 shadow-[0_0_12px_rgba(56,189,248,0.28)]'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  {isOdysseyTab ? `🗺️ ODYSSEY ★${odysseyTotalStars}` : m.label}
                </button>
              );
            })}
          </div>

          {/* Bottom Strip: 3 Unified Command Hub Buttons */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-1 border-t border-white/10">
            <button
              type="button"
              data-testid="open-daily-btn"
              title={`Play Hub & Daily Missions (${completedMissions}/${totalMissions})`}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenDaily();
              }}
              className="v8-card-lift relative flex items-center justify-center gap-1.5 py-2 px-1.5 sm:px-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/12 cursor-pointer"
            >
              <span className="text-xs leading-none" aria-hidden="true">
                🗺️
              </span>
              <span className="font-pixel-display text-[8px] sm:text-[9px] text-emerald-200 tracking-wide whitespace-nowrap">
                {isPortrait ? `DAY ${streakDays}` : `PLAY · DAY ${streakDays}`}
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
              onClick={(e) => {
                e.currentTarget.blur();
                if (hasUnclaimedTrophy) {
                  onOpenTrophy();
                } else {
                  onOpenShop();
                }
              }}
              className="v8-card-lift relative flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/12 cursor-pointer"
            >
              <span className="text-xs leading-none" aria-hidden="true">
                🛡️
              </span>
              <span className="font-pixel-display text-[8px] sm:text-[9px] text-amber-200 tracking-wide truncate">
                {isPortrait ? 'HEROES' : 'HEROES & GEAR'}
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
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenWeather();
              }}
              className="v8-card-lift flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/12 cursor-pointer"
            >
              <span className="text-xs leading-none" aria-hidden="true">
                🌦️
              </span>
              <span className="font-pixel-display text-[8px] sm:text-[9px] text-sky-200 tracking-wide truncate">
                {isPortrait ? 'WEATHER' : 'WORLD & WEATHER'}
              </span>
            </button>
          </div>
        </div>

        {/* Subtle single-line desktop control bar */}
        {!isPortrait && (
          <div className="desktop-control-hint flex justify-center">
            <p className="font-pixel-ui text-[10px] text-slate-200/90 bg-slate-950/60 backdrop-blur-md border border-white/10 rounded-full px-4 py-1 text-center tracking-wide">
              SPACE Jump · DOWN Slide / Vault / Drop · SHIFT Dash · P Pause · M Audio
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
