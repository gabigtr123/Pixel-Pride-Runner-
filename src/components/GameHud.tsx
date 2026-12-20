import { memo } from 'react';
import { CYCLES_PER_LEVEL, LEVEL_NAMES } from '../game/constants';
import { getRelicDef } from '../game/relics';
import type { HudSnapshot, OrientationMode } from '../game/types';
import {
  CoinIcon,
  DashIcon,
  GhostIcon,
  HeartSocketIcon,
  MagnetIcon,
  PauseIcon,
  RestartIcon,
  ShieldIcon,
  SoundIcon,
  StarCoinIcon,
} from './PixelIcons';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  orientation: OrientationMode;
  showTouchControls: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onTouchJumpStart: (pointerId: number) => void;
  onTouchJumpEnd: (pointerId: number) => void;
  onTouchDuckStart: (pointerId: number) => void;
  onTouchDuckEnd: (pointerId: number) => void;
  onTouchDash: () => void;
}

export const GameHud = memo(function GameHud({
  hud,
  muted,
  orientation,
  showTouchControls,
  onToggleMute,
  onTogglePause,
  onRestart,
  onTouchJumpStart,
  onTouchJumpEnd,
  onTouchDuckStart,
  onTouchDuckEnd,
  onTouchDash,
}: GameHudProps) {
  const isPortrait = orientation === 'portrait';
  const heartSlots = Array.from({ length: hud.maxHp }, (_, idx) => {
    if (idx < hud.hp) return 'full' as const;
    if (idx === hud.hp && hud.damageFlash) return 'cracked' as const;
    return 'empty' as const;
  });

  const dashFillPct = hud.dashReady
    ? 100
    : Math.max(
        0,
        Math.min(
          100,
          Math.round(
            (1 - hud.dashCooldown / Math.max(0.1, hud.dashMaxCooldown || 2.8)) * 100,
          ),
        ),
      );

  const challengeTarget = hud.activeChallenge?.targetScore ?? 0;
  const challengePct =
    challengeTarget > 0
      ? Math.max(0, Math.min(100, Math.round((hud.score / challengeTarget) * 100)))
      : 100;
  const isOdyssey = hud.gameMode === 'odyssey' || hud.odysseyStage !== null;
  const showWind =
    hud.windDirection !== 0 && (hud.windTelegraphTimer > 0 || hud.windActiveTimer > 0);
  const ghostSplitRounded =
    hud.ghostSplitMeters !== null ? Math.round(hud.ghostSplitMeters) : null;
  const ghostAhead = ghostSplitRounded !== null && ghostSplitRounded >= 0;

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between safe-area-hud select-none"
      data-testid="game-hud"
    >
      {/* Top HUD cluster: perimeter readout + Boss HP Bar / Banners stay cleanly anchored at top */}
      <div className="flex flex-col w-full">
        {/* Compact top perimeter HUD strip — keeps >= 85% viewport unobstructed */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3 w-full">
          {/* Top-left: Vitality heart sockets + mobile utility buttons */}
          <div className="flex items-start justify-between sm:justify-start gap-2 min-w-0">
            <div className="flex flex-col gap-1 min-w-0">
              <div className="flex items-center gap-1.5" aria-label={`Health ${hud.hp} of ${hud.maxHp}`}>
                {heartSlots.map((slotState, index) => (
                  <HeartSocketIcon key={index} state={slotState} />
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                {isOdyssey ? (
                  <span
                    data-testid="hud-odyssey-stage"
                    className="font-pixel-display text-[10px] sm:text-xs text-[#FFE05C] pixel-text-shadow tracking-wider whitespace-nowrap"
                  >
                    STAGE {hud.odysseyStage ?? hud.level}
                    {hud.odysseyRemix ? '+' : ''}
                  </span>
                ) : (
                  <span className="font-pixel-display text-[10px] sm:text-xs text-[#78F0A8] pixel-text-shadow tracking-wider whitespace-nowrap">
                    LV {hud.level}
                    <span className="font-pixel-ui text-[10px] text-[#FFE89C] ml-1">
                      {hud.dayCycleCount % CYCLES_PER_LEVEL}/{CYCLES_PER_LEVEL}
                    </span>
                  </span>
                )}
                {(hud.weatherRegime !== 'clear' || hud.hydroplaneActive || hud.playerSurface !== 'normal') && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-950/65 border border-sky-400/35 text-[9px] font-bold tracking-wide text-sky-200 whitespace-nowrap">
                    {hud.hydroplaneActive
                      ? '🌊 HYDROPLANE'
                      : hud.playerSurface === 'ice'
                        ? '🧊 ICE GLIDE'
                        : `${hud.weatherRegime.toUpperCase()}`}
                  </span>
                )}

                {isOdyssey && (
                  <span
                    data-testid="hud-star-coins"
                    aria-label={`Star Coins ${hud.runStarCoins} of 3`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#241A08]/85 border border-[#FFE05C] font-pixel-display text-[8px] sm:text-[9px] text-[#FFE05C] whitespace-nowrap"
                  >
                    <StarCoinIcon className="w-3 h-3 shrink-0" />
                    <span>{hud.runStarCoins}/3</span>
                  </span>
                )}

                <span className="font-pixel-ui text-[11px] sm:text-xs text-[#FFF9E8] pixel-text-shadow tracking-wider whitespace-nowrap">
                  {hud.distance}M
                  <span className="hidden md:inline"> · {hud.zoneName}</span>
                </span>

                {/* Compact Air Dash cooldown pip */}
                <span
                  data-testid="hud-dash-pip"
                  aria-label={
                    hud.dashReady
                      ? 'Air Dash ready'
                      : `Air Dash recharging ${hud.dashCooldown.toFixed(1)} seconds`
                  }
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#121324] whitespace-nowrap ${
                    hud.dashReady
                      ? 'bg-[#122C4A]/85 text-[#78F0FF]'
                      : 'bg-[#141830]/75 text-[#8EA2CC]'
                  }`}
                >
                  <DashIcon className={`w-3.5 h-3.5 shrink-0 ${hud.dashReady ? '' : 'opacity-50'}`} />
                  <span className="font-pixel-display text-[8px] sm:text-[9px] tracking-wider">
                    {hud.dashReady ? 'DASH' : `${hud.dashCooldown.toFixed(1)}S`}
                  </span>
                  <span className="w-7 h-1.5 bg-[#0B0E1D] border border-[#2C3A64] overflow-hidden inline-block">
                    <span
                      className="block h-full transition-[width] duration-75"
                      style={{
                        width: `${dashFillPct}%`,
                        backgroundColor: hud.dashReady ? '#78F0FF' : '#4A6FA8',
                      }}
                    />
                  </span>
                </span>

                {/* Live Offline Ghost Split Badge */}
                {hud.activeGhost && ghostSplitRounded !== null && (
                  <span
                    data-testid="hud-ghost-split"
                    aria-label={`Ghost split ${ghostAhead ? 'ahead' : 'behind'} by ${Math.abs(ghostSplitRounded)} meters`}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 border font-pixel-display text-[8px] sm:text-[9px] tracking-wider whitespace-nowrap ${
                      ghostAhead
                        ? 'bg-[#0E2C22]/85 border-[#78F0A8] text-[#78F0A8]'
                        : 'bg-[#361420]/85 border-[#FF7888] text-[#FF8898]'
                    }`}
                  >
                    <GhostIcon className="w-3 h-3 shrink-0" />
                    <span>
                      GHOST {ghostAhead ? `+${ghostSplitRounded}m` : `${ghostSplitRounded}m`}
                      {hud.ghostBeaten ? ' ★' : ''}
                    </span>
                  </span>
                )}

                {/* Directional Wind Gust Warning / Active Badge */}
                {showWind && (
                  <span
                    data-testid="hud-wind-badge"
                    aria-label={hud.windDirection > 0 ? 'Tailwind gust' : 'Headwind gust'}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 border font-pixel-display text-[8px] sm:text-[9px] tracking-wider whitespace-nowrap ${
                      hud.windTelegraphTimer > 0 ? 'animate-pulse' : ''
                    } ${
                      hud.windDirection > 0
                        ? 'bg-[#0E2838]/90 border-[#78F8E0] text-[#78F8E0]'
                        : 'bg-[#321230]/90 border-[#FF88D8] text-[#FF98E0]'
                    }`}
                  >
                    <span>WIND {hud.windDirection > 0 ? '>>>' : '<<<'}</span>
                  </span>
                )}

                {hud.shieldActive && (
                  <span className="inline-flex items-center gap-1 font-pixel-ui text-[11px] sm:text-xs text-[#78E8FF] pixel-text-shadow whitespace-nowrap">
                    <ShieldIcon className="w-4 h-4" />
                    SHIELD
                  </span>
                )}

                {hud.magnetSeconds > 0 && (
                  <span className="inline-flex items-center gap-1 font-pixel-ui text-[11px] sm:text-xs text-[#FF98E0] pixel-text-shadow whitespace-nowrap">
                    <MagnetIcon className="w-4 h-4" />
                    {hud.magnetSeconds}S
                  </span>
                )}

                {hud.doubleScoreSeconds > 0 && (
                  <span className="inline-flex items-center gap-1 font-pixel-display text-[10px] sm:text-xs text-[#FFE05C] pixel-text-shadow whitespace-nowrap">
                    2X {hud.doubleScoreSeconds}S
                  </span>
                )}

                {hud.slowMoSeconds > 0 && (
                  <span className="inline-flex items-center gap-1 font-pixel-display text-[10px] sm:text-xs text-[#78F0FF] pixel-text-shadow whitespace-nowrap">
                    SLOW {hud.slowMoSeconds}S
                  </span>
                )}

                {hud.turboDashSeconds > 0 && (
                  <span className="inline-flex items-center gap-1 font-pixel-display text-[10px] sm:text-xs text-[#FFE848] pixel-text-shadow whitespace-nowrap">
                    ⚡ TURBO {hud.turboDashSeconds}S
                  </span>
                )}
              </div>

              {/* Compact Active Relics pill tray */}
              {hud.activeRelics.length > 0 && (
                <div
                  className="flex flex-wrap items-center gap-1 pt-0.5"
                  data-testid="hud-relic-tray"
                  aria-label={`Active relics: ${hud.activeRelics.length}`}
                >
                  {hud.activeRelics.map((relicId) => {
                    const def = getRelicDef(relicId);
                    return (
                      <span
                        key={relicId}
                        title={`${def.name}: ${def.shortDesc}`}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#101428]/85 border font-pixel-display text-[7px] sm:text-[8px] whitespace-nowrap"
                        style={{ borderColor: def.accentColor, color: def.accentColor }}
                      >
                        <span aria-hidden="true">{def.icon}</span>
                        <span>{def.badge}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Mobile-only compact utility buttons (40x40 touch targets; Restart lives safely inside Pause menu) */}
            <div className="flex sm:hidden items-center gap-2 pointer-events-auto shrink-0">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                className="pixel-icon-btn w-10 h-10 flex items-center justify-center cursor-pointer"
              >
                <SoundIcon muted={muted} />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                aria-label="Pause game (P)"
                className="pixel-icon-btn w-10 h-10 flex items-center justify-center cursor-pointer"
              >
                <PauseIcon />
              </button>
            </div>
          </div>

          {/* Top-right: Tabular arcade score readout + desktop utility icons */}
          <div className="flex items-start justify-between sm:justify-end gap-2.5 md:gap-5 shrink-0">
            <div className="flex items-end justify-between sm:justify-end w-full sm:w-auto gap-3 md:gap-6">
              {/* Coins & live combo */}
              <div className="flex flex-col items-start sm:items-end shrink-0">
                <span className="font-pixel-ui text-[10px] sm:text-[11px] text-[#E6EEFF] pixel-text-shadow tracking-wider">
                  COINS
                </span>
                <div className="flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
                  <CoinIcon className="w-4 h-4 shrink-0" />
                  <span
                    className="font-pixel-display text-sm sm:text-base text-[#FFE05C] pixel-text-shadow"
                    data-testid="hud-coins"
                  >
                    {hud.coins}
                  </span>
                  {hud.combo > 1 && (
                    <span className="font-pixel-display text-xs text-[#78F0A8] pixel-text-shadow">
                      x{hud.combo}
                    </span>
                  )}
                </div>
              </div>

              {/* Primary Score readout */}
              <div className="flex flex-col items-end shrink-0">
                <div className="flex items-center gap-3 font-pixel-ui text-[10px] sm:text-[11px] text-[#E6EEFF] pixel-text-shadow tracking-wider whitespace-nowrap">
                  <span>SCORE</span>
                  <span className="hidden lg:inline text-[#FFE89C]">
                    HI {hud.bestScore.toString().padStart(6, '0')}
                  </span>
                </div>
                <span
                  className="font-pixel-display text-base sm:text-lg md:text-2xl text-[#FFFFFF] pixel-text-shadow-lg leading-tight mt-0.5 whitespace-nowrap"
                  data-testid="hud-score"
                >
                  {hud.score.toString().padStart(6, '0')}
                </span>
              </div>
            </div>

            {/* Desktop / tablet square utility icon buttons */}
            <div className="hidden sm:flex items-center gap-1.5 pointer-events-auto shrink-0">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                title="Audio (M)"
                className="pixel-icon-btn w-10 h-10 flex items-center justify-center cursor-pointer"
              >
                <SoundIcon muted={muted} />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                aria-label="Pause game (P)"
                title="Pause (P)"
                className="pixel-icon-btn w-10 h-10 flex items-center justify-center cursor-pointer"
              >
                <PauseIcon />
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                aria-label="Restart run (R)"
                title="Restart (R)"
                className="pixel-icon-btn hidden md:flex w-10 h-10 items-center justify-center cursor-pointer"
              >
                <RestartIcon />
              </button>
            </div>
          </div>
        </div>

        {/* Active Mini-Boss HP Bar OR transient level/biome banner */}
        {hud.bossName ? (
          <div
            className={`self-center mt-2 flex flex-col items-center gap-1 px-3 py-1.5 bg-[#141224]/85 border-2 ${
              hud.omegaPhase > 0 ? 'border-[#FF88F4]' : 'border-[#FF5874]'
            }`}
            data-testid="boss-hp-bar"
          >
            <span className="font-pixel-display text-[9px] sm:text-[10px] text-[#FFE05C] tracking-wider whitespace-nowrap">
              {hud.omegaPhase > 0 ? '👑' : '🐉'} {hud.bossName} ({hud.bossHp}/{hud.bossMaxHp})
              {hud.omegaPhase > 0 && (
                <span className="ml-1.5 text-[#FF88F4]">P{hud.omegaPhase}/3</span>
              )}
            </span>
            <div className="flex items-center gap-1">
              {Array.from({ length: hud.bossMaxHp }, (_, idx) => (
                <span
                  key={idx}
                  className={`h-2.5 ${
                    hud.bossMaxHp > 6 ? 'w-4 sm:w-6' : 'w-6 sm:w-8'
                  } border border-[#121324] ${
                    idx < hud.bossHp
                      ? hud.omegaPhase === 3
                        ? 'bg-[#FFE858]'
                        : hud.omegaPhase > 0
                          ? 'bg-[#D858F8]'
                          : 'bg-[#FF4858]'
                      : 'bg-[#2A2238]'
                  }`}
                />
              ))}
            </div>
          </div>
        ) : hud.levelBannerTimer > 0 ? (
          <div className="self-center mt-2 text-center px-2">
            <p className="font-pixel-display text-xs sm:text-sm text-[#78F0A8] pixel-text-shadow tracking-widest">
              LEVEL {hud.level} — {LEVEL_NAMES[Math.max(0, hud.level - 1) % LEVEL_NAMES.length]}
            </p>
          </div>
        ) : (
          hud.zoneBannerTimer > 0 && (
            <div className="self-center mt-2 text-center px-2">
              <p className="font-pixel-display text-xs sm:text-sm text-[#FFF4A8] pixel-text-shadow tracking-widest">
                {hud.zoneName}
              </p>
            </div>
          )
        )}

        {/* Challenge Target Progress Bar */}
        {hud.activeChallenge && (
          <div
            className={`self-center mt-1.5 flex items-center gap-2 px-2.5 py-1 border-2 ${
              hud.challengeBeaten
                ? 'bg-[#122C20]/90 border-[#78F0A8] text-[#78F0A8]'
                : 'bg-[#141830]/85 border-[#58E8FF] text-[#E8FCFF]'
            }`}
            data-testid="challenge-target-bar"
          >
            <span className="font-pixel-display text-[8px] sm:text-[9px] tracking-wider whitespace-nowrap">
              {hud.challengeBeaten
                ? '★ CHALLENGE BEATEN! ★'
                : `🎯 TARGET ${challengeTarget.toLocaleString()}`}
            </span>
            {!hud.challengeBeaten && (
              <span className="w-16 sm:w-24 h-2 bg-[#0B0E1D] border border-[#304274] overflow-hidden inline-block">
                <span
                  className="block h-full bg-[#58E8FF] transition-[width] duration-100"
                  style={{ width: `${challengePct}%` }}
                />
              </span>
            )}
          </div>
        )}

        {hud.gameMode !== 'endless' && !hud.bossName && !hud.activeChallenge && (
          <div className="self-center mt-1.5">
            <span className="font-pixel-display text-[8px] px-2 py-0.5 bg-[#141224]/75 border border-[#FFE05C] text-[#FFE05C] tracking-wider">
              {hud.gameMode === 'hardcore'
                ? 'HARDCORE 2X'
                : hud.gameMode === 'bossRush'
                  ? 'BOSS RUSH'
                  : hud.gameMode === 'odyssey'
                    ? `${hud.odysseyRemix ? 'ODYSSEY+ STAGE ' : 'ODYSSEY STAGE '}${hud.odysseyStage ?? hud.level}`
                    : 'DAILY SEED'}
            </span>
          </div>
        )}
      </div>

      {/* Dedicated touch controls: coarse-pointer only, pointer-captured, hideable via Pause menu */}
      <div
        data-testid="touch-controls"
        data-hidden={showTouchControls ? 'false' : 'true'}
        className={`touch-controls-bar pointer-events-auto touch-none select-none ${
          isPortrait
            ? 'items-end justify-between pb-3 gap-2.5'
            : 'items-end justify-end pb-1 gap-2'
        }`}
      >
        <button
          type="button"
          tabIndex={-1}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore synthetic events without active pointer
            }
            onTouchDuckStart(e.pointerId);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onTouchDuckEnd(e.pointerId);
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            onTouchDuckEnd(e.pointerId);
          }}
          aria-label="Duck or Ground Slam"
          className={`pixel-btn-secondary font-pixel-display text-xs cursor-pointer touch-none select-none ${
            isPortrait
              ? 'flex-1 max-w-[130px] py-4 min-h-[58px]'
              : 'px-4 py-3 min-w-[84px] min-h-[46px] opacity-85'
          }`}
        >
          DUCK
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-testid="touch-dash-btn"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onTouchDash();
          }}
          aria-label={hud.dashReady ? 'Air Dash' : `Air Dash recharging ${hud.dashCooldown.toFixed(1)}s`}
          className={`font-pixel-display text-[10px] sm:text-xs border-2 cursor-pointer touch-none select-none flex items-center justify-center gap-1 transition-opacity ${
            hud.dashReady
              ? 'bg-[#123456]/80 border-[#78F0FF] text-[#E8FCFF] shadow-[0_3px_0_#0A0C18] opacity-90 active:translate-y-0.5'
              : 'bg-[#141830]/65 border-[#3A4A78] text-[#8EA2CC] opacity-60'
          } ${
            isPortrait
              ? 'px-3.5 py-4 min-h-[58px] min-w-[82px]'
              : 'px-3.5 py-3 min-w-[78px] min-h-[46px]'
          }`}
        >
          <DashIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{hud.dashReady ? 'DASH' : `${hud.dashCooldown.toFixed(1)}S`}</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore synthetic events without active pointer
            }
            onTouchJumpStart(e.pointerId);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onTouchJumpEnd(e.pointerId);
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            onTouchJumpEnd(e.pointerId);
          }}
          aria-label="Jump"
          className={`pixel-btn-primary font-pixel-display text-xs cursor-pointer touch-none select-none ${
            isPortrait
              ? 'flex-1 max-w-[130px] py-4 min-h-[58px]'
              : 'px-5 py-3 min-w-[92px] min-h-[46px] opacity-85'
          }`}
        >
          JUMP
        </button>
      </div>
    </div>
  );
});
