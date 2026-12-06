import { useState } from 'react';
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
  { id: 'odyssey', label: 'ODYSSEY', hint: '8-World Campaign · 24 Stars & Final Boss Omega Eclipse' },
  { id: 'endless', label: 'ENDLESS', hint: 'Classic run · Boss & Relic Draft every 90s' },
  { id: 'daily', label: 'DAILY', hint: 'Same seed for everyone today + PB Ghost' },
  { id: 'hardcore', label: 'HARDCORE', hint: '1 HP · 1.25× Speed · 2× Coins & Score' },
  { id: 'bossRush', label: 'BOSS RUSH', hint: 'Back-to-back Mini-Boss & Relic gauntlets!' },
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

  const isPortrait = orientation === 'portrait';
  const customSprite = buildCustomSpriteSet(customCharacter);
  const activeSprite =
    characterId === 'custom'
      ? customSprite
      : (CHARACTER_SPRITES[characterId] ?? CHARACTER_SPRITES.stride);
  const activeModeInfo = GAME_MODES.find((m) => m.id === gameMode) ?? GAME_MODES[1];

  const trimmedCode = challengeInput.trim();
  const decodedGhost = trimmedCode ? decodeGhostCode(trimmedCode) : null;
  const decodedChallenge =
    trimmedCode && !decodedGhost ? decodeChallengeCode(trimmedCode) : null;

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
      {/* Top bar: Daily Quests + Pixel Shop + Trophy + Weather/Theme on left, Sound toggle on right */}
      <div className="flex flex-col gap-3 sm:gap-4 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <button
              type="button"
              data-testid="open-daily-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenDaily();
              }}
              aria-label="Open Daily Quests and Streak Bonus"
              className="relative pixel-icon-btn h-11 px-2.5 sm:px-3 flex items-center gap-1.5 sm:gap-2 cursor-pointer"
            >
              <span className="font-pixel-display text-[10px] text-[#FFE05C] tracking-wider whitespace-nowrap">
                DAY {streakDays}
              </span>
              <span className="font-pixel-ui text-[11px] text-[#E4EAF8] whitespace-nowrap">
                {completedMissions}/{totalMissions}
              </span>
              {hasUnclaimedDaily && (
                <span
                  className="w-2.5 h-2.5 bg-[#78F0A8] border border-[#111324] animate-pulse"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              data-testid="open-shop-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenShop();
              }}
              aria-label="Open Pixel Shop and Leaderboard"
              className="pixel-icon-btn h-11 px-2.5 sm:px-3 flex items-center gap-1.5 cursor-pointer"
            >
              <CoinIcon className="w-4 h-4 shrink-0" />
              <span className="font-pixel-display text-[10px] text-[#FFF4A8] whitespace-nowrap">
                {coinsBank.toLocaleString()}
              </span>
              <span className="hidden sm:inline font-pixel-ui text-[10px] text-[#78E8FF]">
                SHOP
              </span>
            </button>

            <button
              type="button"
              data-testid="open-trophy-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenTrophy();
              }}
              aria-label="Open Trophy Room and Achievements"
              className="relative pixel-icon-btn h-11 px-2.5 sm:px-3 flex items-center gap-1 cursor-pointer"
            >
              <span className="text-sm leading-none">🏆</span>
              <span className="hidden sm:inline font-pixel-ui text-[10px] text-[#FFE05C]">
                TROPHIES
              </span>
              {hasUnclaimedTrophy && (
                <span
                  className="w-2.5 h-2.5 bg-[#78F0A8] border border-[#111324] animate-pulse"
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
              aria-label="Open Winter Theme and Live Weather Sync"
              className="pixel-icon-btn h-11 px-2.5 sm:px-3 flex items-center gap-1 cursor-pointer"
            >
              <span className="font-pixel-ui text-[11px] text-[#E8FCFF] whitespace-nowrap">
                {weatherLabel}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
            <label
              className="pixel-icon-btn h-11 px-2 flex items-center gap-1 cursor-pointer"
              title="Chiptune Jukebox Track"
            >
              <span className="text-xs leading-none" aria-hidden="true">
                🎵
              </span>
              <select
                aria-label="Chiptune Jukebox Track"
                data-testid="title-jukebox-select"
                value={jukeboxTrack}
                onChange={(e) => {
                  e.currentTarget.blur();
                  onSelectJukeboxTrack(e.target.value as MusicTrackId);
                }}
                className="bg-transparent font-pixel-ui text-[10px] text-[#FFE89C] focus:outline-none cursor-pointer max-w-[92px] sm:max-w-[138px]"
              >
                {JUKEBOX_TRACKS.map((t) => (
                  <option key={t.id} value={t.id} className="bg-[#141830] text-[#FFF9E8]">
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
              className="pixel-icon-btn w-11 h-11 flex items-center justify-center cursor-pointer shrink-0"
            >
              <SoundIcon muted={muted} />
            </button>
          </div>
        </div>

        {/* In Portrait mode, anchor the Title Logo cleanly in the upper sky so the horizon & running hero stay 100% visible */}
        {isPortrait && (
          <div className="flex justify-center pt-1">
            <PixelStrideTitleLogo />
          </div>
        )}
      </div>

      {/* Landscape center lockup OR Portrait underground masonry deck */}
      <div
        className={`title-center-stack flex flex-col items-center min-h-0 overflow-y-auto px-1 ${
          isPortrait ? 'gap-2 pb-2' : '-mt-3 md:-mt-6 gap-2 sm:gap-2.5'
        }`}
      >
        {!isPortrait && <PixelStrideTitleLogo />}

        {/* Retro 8-bit character selector (all 8 heroes!) */}
        <div className="flex flex-col items-center gap-1.5 pointer-events-auto max-w-2xl w-full">
          <div
            className="flex flex-wrap items-center justify-center gap-1.5"
            role="radiogroup"
            aria-label="Choose character"
          >
            {CHARACTER_IDS.map((id) => {
              const price = getHeroPrice(id);
              const unlocked =
                id === 'custom' || price === 0 || unlockedCharacters.includes(id);
              const selected = characterId === id;
              const canAfford = !unlocked && coinsBank >= price;
              const info = id === 'custom' ? customSprite : CHARACTER_SPRITES[id];
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={
                    unlocked
                      ? `Select ${info.name}`
                      : canAfford
                        ? `Buy and select ${info.name} for ${price} coins`
                        : `Unlock ${info.name} in Shop for ${price} coins`
                  }
                  data-testid={`select-char-${id}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (id === 'custom' && selected) {
                      onOpenCreator();
                    } else if (unlocked) {
                      onSelectCharacter(id);
                    } else if (canAfford) {
                      onBuyHero(id);
                    } else {
                      onOpenShop('gear');
                    }
                  }}
                  className={`flex items-center gap-1.5 px-2 py-1 cursor-pointer transition-transform duration-75 active:translate-y-0.5 ${
                    selected
                      ? 'bg-[#1F2952] border-[3px] border-[#FFE05C] shadow-[0_4px_0_#0A0C18] text-[#FFF4A8]'
                      : unlocked
                        ? 'bg-[#141830]/90 border-2 border-[#6B79A8] shadow-[0_3px_0_#0A0C18] text-[#C8D2EE] hover:border-[#F4EFE0]'
                        : canAfford
                          ? 'bg-[#1C2446]/90 border-2 border-[#FFE05C] text-[#FFE05C] hover:bg-[#293568]'
                          : 'bg-[#111428]/85 border-2 border-[#465284] text-[#A2B0D8] hover:border-[#FFE05C]'
                  }`}
                >
                  <CharacterPreviewIcon
                    characterId={id}
                    customCharacter={id === 'custom' ? customCharacter : undefined}
                    className={`w-5 h-6 shrink-0 ${unlocked ? '' : 'opacity-65'}`}
                  />
                  <span className="font-pixel-display text-[8px] sm:text-[9px] tracking-wider whitespace-nowrap">
                    {unlocked ? info.name : `${info.name} 🔒${price}C`}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            <span className="font-pixel-ui text-[10px] text-[#78F0A8] bg-[#111324]/75 px-2.5 py-0.5 tracking-wider">
              PERK: {activeSprite.perk}
            </span>
            <button
              type="button"
              data-testid="open-creator-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenCreator();
              }}
              className="font-pixel-display text-[9px] text-[#FFE05C] bg-[#1A2246] border border-[#FFE05C] px-2 py-0.5 cursor-pointer hover:bg-[#293568]"
            >
              {characterId === 'custom' ? 'EDIT HERO' : 'CUSTOMIZE'}
            </button>
          </div>
        </div>

        {/* 5-Mode Selector Pills (Odyssey + Endless + Daily + Hardcore + Boss Rush) */}
        <div className="flex flex-col items-center gap-1 pointer-events-auto max-w-full">
          <div className="flex flex-wrap items-center justify-center gap-1">
            {GAME_MODES.map((m) => {
              const active = gameMode === m.id;
              const modeBest = modeBestScores?.[m.id] ?? 0;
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
                  className={`px-2 py-1 font-pixel-display text-[8px] sm:text-[9px] border-2 cursor-pointer transition-colors flex flex-col items-center leading-tight ${
                    active
                      ? isOdysseyTab
                        ? 'bg-[#2E184E] border-[#FF88F4] text-[#FFE8FF]'
                        : m.id === 'hardcore'
                          ? 'bg-[#481626] border-[#FF5874] text-[#FFD0D8]'
                          : m.id === 'bossRush'
                            ? 'bg-[#3A240C] border-[#FFE05C] text-[#FFF4A8]'
                            : 'bg-[#1F2952] border-[#78E8FF] text-[#E8FCFF]'
                      : isOdysseyTab
                        ? 'bg-[#1C1438]/90 border-[#B878FF] text-[#F0D8FF] hover:border-[#FFE05C]'
                        : 'bg-[#12162D]/85 border-[#3A467A] text-[#B0BEE6] hover:border-[#C8D4F4]'
                  }`}
                >
                  <span>{isOdysseyTab ? '🗺️ ODYSSEY' : m.label}</span>
                  {isOdysseyTab ? (
                    <span className="font-pixel-ui text-[7px] text-[#FFE05C] mt-0.5">
                      ★ {odysseyTotalStars}/24
                    </span>
                  ) : (
                    modeBest > 0 && (
                      <span className="font-pixel-ui text-[7px] text-[#FFE05C] mt-0.5">
                        ★ {modeBest.toLocaleString()}
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </div>
          <span className="font-pixel-ui text-[9px] text-[#D4E0FF] bg-[#111324]/75 px-2 py-0.5 text-center">
            {activeModeInfo.hint}
          </span>
        </div>

        <div className="flex flex-col items-center gap-1.5 pointer-events-auto max-w-full">
          <div className="flex flex-wrap items-center justify-center gap-2">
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
              className={`title-start-btn pixel-btn-primary font-pixel-display text-sm sm:text-base tracking-wider whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFF4A8] ${
                isPortrait ? 'px-7 py-2.5' : 'px-8 py-3.5'
              }`}
            >
              {gameMode === 'odyssey' ? 'WORLD MAP' : 'START RUN'}
            </button>
            <button
              type="button"
              data-testid="toggle-challenge-code-btn"
              aria-expanded={challengeOpen}
              onClick={(e) => {
                e.currentTarget.blur();
                setChallengeOpen((prev) => !prev);
                setChallengeError(null);
              }}
              className="pixel-btn-secondary px-3 py-2.5 sm:py-3 font-pixel-display text-[9px] sm:text-[10px] text-[#78F0FF] cursor-pointer whitespace-nowrap"
            >
              🎯 CODE / GHOST
            </button>
            {armedBoosterCount > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenShop('gadgets');
                }}
                className="px-2 py-1 font-pixel-display text-[8px] bg-[#2A2044] border-2 border-[#FFE05C] text-[#FFE05C] cursor-pointer whitespace-nowrap"
              >
                ⚡ {armedBoosterCount} ARMED
              </button>
            )}
          </div>

          {/* Inline Offline Challenge / Ghost Code Entry Box */}
          {challengeOpen && (
            <div
              className="pixel-panel w-full max-w-md p-3 flex flex-col gap-2 text-left"
              data-testid="challenge-code-panel"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel-display text-[9px] text-[#78F0FF] tracking-wider">
                  PASTE CHALLENGE OR GHOST CODE
                </span>
                <button
                  type="button"
                  onClick={() => setChallengeOpen(false)}
                  aria-label="Close Code panel"
                  className="font-pixel-display text-[9px] text-[#A2B0D8] hover:text-[#FFFFFF] cursor-pointer px-1"
                >
                  X
                </button>
              </div>
              <div className="flex items-center gap-1.5">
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
                  className="flex-1 min-w-0 bg-[#0B0E1D] border-2 border-[#4C5C96] px-2 py-1.5 font-pixel-ui text-xs text-[#FFFFFF] focus:border-[#78F0FF] focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="launch-challenge-btn"
                  onClick={handleLaunchChallenge}
                  className="pixel-btn-primary px-3 py-1.5 font-pixel-display text-[9px] cursor-pointer whitespace-nowrap"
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
                  ✓ {decodedChallenge.hero.toUpperCase()} · {decodedChallenge.mode.toUpperCase()} ·
                  LV {decodedChallenge.startLevel} · TARGET{' '}
                  {decodedChallenge.targetScore.toLocaleString()}
                </p>
              ) : challengeError ? (
                <p className="font-pixel-ui text-[10px] text-[#FF6878]">{challengeError}</p>
              ) : (
                <p className="font-pixel-ui text-[9px] text-[#A2B0D8]">
                  Paste a PS5C- Challenge Code or PS6G- Ghost Replay Code (Android &amp; Web)!
                </p>
              )}
            </div>
          )}

          {bestScore > 0 && (
            <div className="font-pixel-ui text-xs sm:text-sm text-[#FFF4A8] pixel-text-shadow tracking-wider">
              {((modeBestScores?.[gameMode] ?? 0) > 0 && gameMode !== 'endless')
                ? `${activeModeInfo.label} BEST ${(modeBestScores?.[gameMode] ?? 0).toString().padStart(6, '0')} · TOP ${bestScore.toString().padStart(6, '0')}`
                : `HIGH SCORE ${bestScore.toString().padStart(6, '0')}`}
            </div>
          )}
        </div>
      </div>

      {/* Flat, borderless single-line control hint in bottom safe margin (desktop only) */}
      {!isPortrait && (
        <div className="desktop-control-hint flex justify-center pb-1 shrink-0">
          <p className="font-pixel-ui text-xs text-[#FFF9E8] bg-[#111324]/80 px-4 py-1.5 text-center tracking-wide">
            SPACE / UP Jump · SHIFT / X Air Dash · DOWN Duck / Ground Slam · P Pause · M Audio
          </p>
        </div>
      )}
    </div>
  );
}
