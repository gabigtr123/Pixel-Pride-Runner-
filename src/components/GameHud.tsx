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
  physicsLabOpen: boolean;
  render3D: boolean;
  onToggle3D: () => void;
  onTogglePhysicsLab: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onTouchJumpStart: (pointerId: number) => void;
  onTouchJumpEnd: (pointerId: number) => void;
  onTouchDuckStart: (pointerId: number) => void;
  onTouchDuckEnd: (pointerId: number) => void;
  onTouchDash: () => void;
}

function getWeatherBadge(hud: HudSnapshot): { label: string; color: string } | null {
  if (hud.boostRingActive) return { label: '⚡ RING SURGE', color: 'border-amber-300/80 text-amber-100 bg-amber-950/65' };
  if (hud.hydroplaneActive) return { label: '🌊 HYDRO', color: 'border-cyan-300/60 text-cyan-200 bg-cyan-950/55' };
  if (hud.vaultActive) return { label: '💨 VAULT', color: 'border-sky-300/65 text-sky-100 bg-sky-950/55' };
  if (hud.playerSurface === 'ice') return { label: '🧊 ICE', color: 'border-sky-300/50 text-sky-100 bg-slate-950/50' };
  if (hud.weatherRegime === 'clear') return null;
  const emoji =
    hud.weatherRegime === 'rain'
      ? '🌧️'
      : hud.weatherRegime === 'storm'
        ? '⛈️'
        : hud.weatherRegime === 'snow'
          ? '❄️'
          : hud.weatherRegime === 'fog'
            ? '🌫️'
            : '🔥';
  return {
    label: `${emoji} ${hud.weatherRegime.toUpperCase()}`,
    color: 'border-white/15 text-sky-100 bg-slate-950/45',
  };
}

export const GameHud = memo(function GameHud({
  hud,
  muted,
  orientation,
  showTouchControls,
  physicsLabOpen,
  render3D,
  onToggle3D,
  onTogglePhysicsLab,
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

  const flowPct = Math.max(0, Math.min(100, Math.round(hud.flowMeter)));
  const weatherBadge = getWeatherBadge(hud);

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
      {/* Featherlight single-tier top perimeter HUD — keeps >= 90% of the HD-2D biome completely unobstructed! */}
      <div className="flex flex-col w-full">
        <div className="flex items-start justify-between gap-2 w-full">
          {/* Top-Left: Borderless Hearts + Level/Dist + Ultra-Slim Flow & Dash Micro-Meters */}
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-0.5" aria-label={`Health ${hud.hp} of ${hud.maxHp}`}>
                {heartSlots.map((slotState, index) => (
                  <HeartSocketIcon key={index} state={slotState} />
                ))}
              </div>
              {isOdyssey ? (
                <span
                  data-testid="hud-odyssey-stage"
                  className="font-pixel-display text-[9px] sm:text-[10px] text-[#FFE05C] pixel-text-shadow tracking-wider whitespace-nowrap"
                >
                  STG {hud.odysseyStage ?? hud.level}
                  {hud.odysseyRemix ? '+' : ''}
                </span>
              ) : (
                <span className="font-pixel-display text-[9px] sm:text-[10px] text-[#78F0A8] pixel-text-shadow tracking-wider whitespace-nowrap">
                  LV {hud.level}
                  <span className="font-pixel-ui text-[9px] text-[#FFE89C] ml-1">
                    {hud.dayCycleCount % CYCLES_PER_LEVEL}/{CYCLES_PER_LEVEL}
                  </span>
                </span>
              )}
              <span className="font-pixel-ui text-[10px] sm:text-[11px] text-white pixel-text-shadow tracking-wider whitespace-nowrap">
                {hud.distance}M
                <span className="hidden md:inline text-[#DCEBFF]"> · {hud.zoneName}</span>
              </span>
            </div>

            {/* Ultra-slim Flow + Dash + Active Status Micro-Row */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div
                data-testid="hud-flow-meter"
                aria-label={
                  hud.flowOverdriveActive
                    ? `Apex Flow Overdrive active, ${hud.flowOverdriveSeconds} seconds remaining`
                    : `Flow meter ${flowPct} percent`
                }
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-full border backdrop-blur-sm ${
                  hud.flowOverdriveActive
                    ? 'v8-flow-glow bg-amber-500/30 border-[#FFE05C] text-[#FFF4A8]'
                    : 'bg-slate-950/40 border-white/15 text-sky-100'
                }`}
              >
                <span className="font-pixel-display text-[7px] tracking-wider whitespace-nowrap">
                  {hud.flowOverdriveActive
                    ? `⚡ 1.5X ${hud.flowOverdriveSeconds}S`
                    : 'FLOW'}
                </span>
                <span className="w-11 sm:w-16 h-1.5 rounded-full bg-slate-950/80 overflow-hidden inline-block">
                  <span
                    className="block h-full rounded-full transition-[width] duration-100"
                    style={{
                      width: `${flowPct}%`,
                      background: hud.flowOverdriveActive
                        ? 'linear-gradient(90deg, #FFE05C 0%, #FF9820 100%)'
                        : 'linear-gradient(90deg, #38BDF8 0%, #FFE05C 100%)',
                    }}
                  />
                </span>
              </div>

              {hud.trickChain >= 2 && (
                <span
                  data-testid="hud-trick-chain"
                  className={`font-pixel-display text-[7px] px-1.5 py-0.5 rounded-full border backdrop-blur-sm whitespace-nowrap ${
                    hud.trickChain >= 7
                      ? 'bg-fuchsia-600/45 border-fuchsia-300 text-amber-200 v8-flow-glow'
                      : hud.trickChain >= 5
                        ? 'bg-amber-500/35 border-[#FFE05C] text-[#FFF4A8]'
                        : 'bg-cyan-500/30 border-cyan-300/70 text-cyan-100'
                  }`}
                >
                  {hud.trickChain >= 7
                    ? `🔥 OMG x${hud.trickChain}`
                    : hud.trickChain >= 5
                      ? `★ S-RANK x${hud.trickChain}`
                      : `✦ STYLE x${hud.trickChain}`}
                  {hud.lastTrickLabel ? ` · ${hud.lastTrickLabel}` : ''}
                </span>
              )}

              <span
                data-testid="hud-dash-pip"
                aria-label={
                  hud.dashReady
                    ? 'Air Dash ready'
                    : `Air Dash recharging ${hud.dashCooldown.toFixed(1)} seconds`
                }
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border backdrop-blur-sm whitespace-nowrap ${
                  hud.dashReady
                    ? 'bg-sky-500/25 border-sky-300/50 text-[#78F0FF]'
                    : 'bg-slate-950/40 border-white/12 text-slate-300'
                }`}
              >
                <DashIcon className={`w-2.5 h-2.5 shrink-0 ${hud.dashReady ? '' : 'opacity-45'}`} />
                <span className="font-pixel-display text-[7px] tracking-wider">
                  {hud.dashReady ? 'DASH' : `${hud.dashCooldown.toFixed(1)}S`}
                </span>
                <span className="w-5 h-1.5 rounded-full bg-slate-950/80 overflow-hidden inline-block">
                  <span
                    className="block h-full transition-[width] duration-75"
                    style={{
                      width: `${dashFillPct}%`,
                      backgroundColor: hud.dashReady ? '#78F0FF' : '#4A6FA8',
                    }}
                  />
                </span>
              </span>

              {weatherBadge && (
                <span
                  className={`px-1.5 py-0.5 rounded-full border backdrop-blur-sm font-pixel-display text-[7px] tracking-wider whitespace-nowrap ${weatherBadge.color}`}
                >
                  {weatherBadge.label}
                </span>
              )}

              {isOdyssey && (
                <span
                  data-testid="hud-star-coins"
                  aria-label={`Star Coins ${hud.runStarCoins} of 3`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-950/60 border border-[#FFE05C]/65 font-pixel-display text-[7px] text-[#FFE05C] whitespace-nowrap"
                >
                  <StarCoinIcon className="w-2.5 h-2.5 shrink-0" />
                  <span>{hud.runStarCoins}/3</span>
                </span>
              )}

              {hud.activeGhost && ghostSplitRounded !== null && (
                <span
                  data-testid="hud-ghost-split"
                  aria-label={`Ghost split ${ghostAhead ? 'ahead' : 'behind'} by ${Math.abs(ghostSplitRounded)} meters`}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border font-pixel-display text-[7px] tracking-wider whitespace-nowrap ${
                    ghostAhead
                      ? 'bg-emerald-950/70 border-[#78F0A8] text-[#78F0A8]'
                      : 'bg-rose-950/70 border-[#FF7888] text-[#FF8898]'
                  }`}
                >
                  <GhostIcon className="w-2.5 h-2.5 shrink-0" />
                  <span>
                    {ghostAhead ? `+${ghostSplitRounded}m` : `${ghostSplitRounded}m`}
                    {hud.ghostBeaten ? ' ★' : ''}
                  </span>
                </span>
              )}

              {showWind && (
                <span
                  data-testid="hud-wind-badge"
                  aria-label={hud.windDirection > 0 ? 'Tailwind gust' : 'Headwind gust'}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border font-pixel-display text-[7px] tracking-wider whitespace-nowrap ${
                    hud.windTelegraphTimer > 0 ? 'animate-pulse' : ''
                  } ${
                    hud.windDirection > 0
                      ? 'bg-cyan-950/75 border-[#78F8E0] text-[#78F8E0]'
                      : 'bg-fuchsia-950/75 border-[#FF88D8] text-[#FF98E0]'
                  }`}
                >
                  <span>WIND {hud.windDirection > 0 ? '>>>' : '<<<'}</span>
                </span>
              )}

              {hud.shieldActive && (
                <span className="inline-flex items-center gap-0.5 font-pixel-ui text-[10px] text-[#78E8FF] pixel-text-shadow whitespace-nowrap">
                  <ShieldIcon className="w-3.5 h-3.5" />
                </span>
              )}
              {hud.magnetSeconds > 0 && (
                <span className="inline-flex items-center gap-0.5 font-pixel-ui text-[10px] text-[#FF98E0] pixel-text-shadow whitespace-nowrap">
                  <MagnetIcon className="w-3.5 h-3.5" />
                  {hud.magnetSeconds}S
                </span>
              )}
              {hud.doubleScoreSeconds > 0 && (
                <span className="font-pixel-display text-[8px] text-[#FFE05C] pixel-text-shadow whitespace-nowrap">
                  2X {hud.doubleScoreSeconds}S
                </span>
              )}
              {hud.slowMoSeconds > 0 && (
                <span className="font-pixel-display text-[8px] text-[#78F0FF] pixel-text-shadow whitespace-nowrap">
                  SLOW {hud.slowMoSeconds}S
                </span>
              )}
              {hud.turboDashSeconds > 0 && (
                <span className="font-pixel-display text-[8px] text-[#FFE848] pixel-text-shadow whitespace-nowrap">
                  ⚡{hud.turboDashSeconds}S
                </span>
              )}
            </div>

            {/* Compact Active Relics pill tray */}
            {hud.activeRelics.length > 0 && (
              <div
                className="flex flex-wrap items-center gap-1"
                data-testid="hud-relic-tray"
                aria-label={`Active relics: ${hud.activeRelics.length}`}
              >
                {hud.activeRelics.map((relicId) => {
                  const def = getRelicDef(relicId);
                  return (
                    <span
                      key={relicId}
                      title={`${def.name}: ${def.shortDesc}`}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-950/60 border font-pixel-display text-[7px] whitespace-nowrap"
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

          {/* Top-Right: Borderless Tabular Score & Coins + Sleek Circular Utility Buttons (single row on BOTH Desktop & Mobile!) */}
          <div className="flex items-start gap-2 shrink-0">
            <div className="flex flex-col items-end shrink-0">
              <div className="flex items-baseline gap-2">
                <span className="hidden lg:inline font-pixel-ui text-[10px] text-[#FFE89C] pixel-text-shadow whitespace-nowrap">
                  HI {hud.bestScore.toString().padStart(6, '0')}
                </span>
                <span
                  className="font-pixel-display text-sm sm:text-lg text-white pixel-text-shadow-lg leading-none whitespace-nowrap"
                  data-testid="hud-score"
                >
                  {hud.score.toString().padStart(6, '0')}
                </span>
              </div>
              <div className="flex items-center gap-1 mt-1 whitespace-nowrap">
                <CoinIcon className="w-3.5 h-3.5 shrink-0" />
                <span
                  className="font-pixel-display text-[10px] sm:text-xs text-[#FFE05C] pixel-text-shadow"
                  data-testid="hud-coins"
                >
                  {hud.coins}
                </span>
                {hud.combo > 1 && (
                  <span className="px-1 py-0.2 rounded bg-emerald-500/30 border border-emerald-300/60 font-pixel-display text-[8px] text-[#78F0A8]">
                    x{hud.combo}
                  </span>
                )}
              </div>
            </div>

            {/* Compact circular utility buttons */}
            <div className="flex items-center gap-1 pointer-events-auto shrink-0">
              <button
                type="button"
                data-testid="hud-3d-toggle"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggle3D();
                }}
                aria-label={render3D ? 'Switch to 2D Mode (Key 3)' : 'Switch to 3D Mode Beta (Key 3)'}
                title="Toggle 3D Mode (3)"
                className={`v8-pill h-9 px-2 rounded-full flex items-center justify-center cursor-pointer font-pixel-display text-[8px] ${
                  render3D
                    ? 'border-[#58F0FF] bg-cyan-500/30 text-[#78FAFF] shadow-[0_0_12px_rgba(88,240,255,0.4)]'
                    : 'text-[#FFE89C]'
                }`}
              >
                3D
              </button>
              <button
                type="button"
                data-testid="hud-physics-lab-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePhysicsLab();
                }}
                aria-label="Toggle Physics Science Lab Telemetry & Vectors (V)"
                title="Physics Lab (V)"
                className={`v8-pill w-9 h-9 rounded-full flex items-center justify-center cursor-pointer text-sm ${
                  physicsLabOpen
                    ? 'border-[#58F0FF] bg-cyan-500/30 text-[#78F8FF]'
                    : ''
                }`}
              >
                🧪
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                title="Audio (M)"
                className="v8-pill w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
              >
                <SoundIcon muted={muted} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                aria-label="Pause game (P)"
                title="Pause (P)"
                className="v8-pill w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
              >
                <PauseIcon />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                aria-label="Restart run (R)"
                title="Restart (R)"
                className="v8-pill hidden md:flex w-9 h-9 rounded-full items-center justify-center cursor-pointer"
              >
                <RestartIcon />
              </button>
            </div>
          </div>
        </div>

        {/* Scientific Physics Lab Real-Time SI Telemetry Strip (toggleable via 🧪 or V key) */}
        {physicsLabOpen && (
          <div
            data-testid="hud-physics-lab-panel"
            className="self-start mt-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/72 border border-cyan-300/45 backdrop-blur-md text-[9px] font-mono text-cyan-100 shadow-lg flex flex-wrap items-center gap-x-3 gap-y-0.5 max-w-full"
          >
            <span className="font-pixel-display text-[7px] text-[#58F0FF] tracking-wider">
              🧪 {hud.physics.atmosphereLabel.toUpperCase()}
            </span>
            <span>
              v=<strong className="text-white">{hud.physics.speedMs.toFixed(1)}</strong>m/s
            </span>
            <span>
              E<sub>k</sub>=<strong className="text-[#FFE05C]">{hud.physics.kineticEnergyJ}</strong>J
            </span>
            <span>
              E<sub>p</sub>=<strong className="text-[#78F0A8]">{hud.physics.potentialEnergyJ}</strong>J
            </span>
            <span>
              F<sub>d</sub>=<strong className="text-[#FF7888]">{hud.physics.dragForceN.toFixed(1)}</strong>N
            </span>
            <span>
              a=<strong className="text-[#FFE05C]">{hud.physics.gForce.toFixed(2)}</strong>G
            </span>
            <span>
              μ=<strong className="text-sky-200">{hud.physics.frictionCoeff.toFixed(2)}</strong>
            </span>
            <span>
              ρ=<strong className="text-sky-200">{hud.physics.airDensityKgM3.toFixed(2)}</strong>kg/m³
            </span>
            <span className="hidden sm:inline">
              Re=<strong className="text-violet-200">{(hud.physics.reynoldsNumber / 1e5).toFixed(1)}e5</strong>
            </span>
          </div>
        )}

        {/* Active Mini-Boss HP Bar OR Cinematic Borderless Biome / Level Title Card */}
        {hud.bossName ? (
          <div
            className={`v8-glass v8-slide-down self-center mt-2 flex flex-col items-center gap-1 px-4 py-1.5 rounded-xl border ${
              hud.omegaPhase > 0 ? 'border-[#FF88F4]/80' : 'border-[#FF5874]/80'
            }`}
            data-testid="boss-hp-bar"
          >
            <span className="font-pixel-display text-[9px] text-[#FFE05C] tracking-wider whitespace-nowrap">
              {hud.omegaPhase > 0 ? '👑' : '🐉'} {hud.bossName} ({hud.bossHp}/{hud.bossMaxHp})
              {hud.omegaPhase > 0 && (
                <span className="ml-1.5 text-[#FF88F4]">P{hud.omegaPhase}/3</span>
              )}
            </span>
            <div className="flex items-center gap-1">
              {Array.from({ length: hud.bossMaxHp }, (_, idx) => (
                <span
                  key={idx}
                  className={`h-2 rounded-sm ${
                    hud.bossMaxHp > 6 ? 'w-4 sm:w-5' : 'w-5 sm:w-7'
                  } border border-black/60 ${
                    idx < hud.bossHp
                      ? hud.omegaPhase === 3
                        ? 'bg-[#FFE858]'
                        : hud.omegaPhase > 0
                          ? 'bg-[#D858F8]'
                          : 'bg-[#FF4858]'
                      : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>
        ) : hud.levelBannerTimer > 0 ? (
          <div className="v8-slide-down self-center mt-2 flex flex-col items-center gap-0.5">
            <span className="font-pixel-ui text-[9px] text-emerald-300 pixel-text-shadow tracking-[0.24em]">
              LEVEL {hud.level}
            </span>
            <p className="font-pixel-display text-xs sm:text-sm text-white pixel-text-shadow-lg tracking-widest">
              {LEVEL_NAMES[Math.max(0, hud.level - 1) % LEVEL_NAMES.length]}
            </p>
          </div>
        ) : (
          hud.zoneBannerTimer > 0 && (
            <div className="v8-slide-down self-center mt-2 flex items-center gap-2.5">
              <span className="w-6 h-[1.5px] bg-gradient-to-r from-transparent to-[#FFE05C]" />
              <p className="font-pixel-display text-[10px] sm:text-xs text-[#FFF4A8] pixel-text-shadow-lg tracking-[0.2em]">
                {hud.zoneName}
              </p>
              <span className="w-6 h-[1.5px] bg-gradient-to-l from-transparent to-[#FFE05C]" />
            </div>
          )
        )}

        {/* Challenge Target Progress Bar */}
        {hud.activeChallenge && (
          <div
            className={`v8-pill self-center mt-1.5 flex items-center gap-2 px-3 py-1 rounded-full ${
              hud.challengeBeaten
                ? 'border-[#78F0A8]/80 text-[#78F0A8]'
                : 'border-[#58E8FF]/60 text-[#E8FCFF]'
            }`}
            data-testid="challenge-target-bar"
          >
            <span className="font-pixel-display text-[8px] tracking-wider whitespace-nowrap">
              {hud.challengeBeaten
                ? '★ CHALLENGE BEATEN! ★'
                : `🎯 TARGET ${challengeTarget.toLocaleString()}`}
            </span>
            {!hud.challengeBeaten && (
              <span className="w-16 sm:w-24 h-1.5 rounded-full bg-slate-900 overflow-hidden inline-block">
                <span
                  className="block h-full bg-[#58E8FF] transition-[width] duration-100"
                  style={{ width: `${challengePct}%` }}
                />
              </span>
            )}
          </div>
        )}

        {hud.gameMode !== 'endless' && !hud.bossName && !hud.activeChallenge && (
          <div className="self-center mt-1">
            <span className="font-pixel-display text-[8px] text-[#FFE05C] pixel-text-shadow tracking-widest">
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
        className={`touch-controls-bar pointer-events-none touch-none select-none ${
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
          onLostPointerCapture={(e) => {
            e.stopPropagation();
            onTouchDuckEnd(e.pointerId);
          }}
          aria-label="Duck, Slide, Drop, or Ground Slam"
          className={`pointer-events-auto pixel-btn-secondary rounded-2xl font-pixel-display text-xs cursor-pointer touch-none select-none ${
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
          className={`pointer-events-auto rounded-2xl font-pixel-display text-[10px] sm:text-xs border-2 cursor-pointer touch-none select-none flex items-center justify-center gap-1 transition-opacity ${
            hud.dashReady
              ? 'bg-sky-900/80 border-[#78F0FF] text-[#E8FCFF] shadow-[0_3px_0_#0A0C18] opacity-90 active:translate-y-0.5'
              : 'bg-slate-900/65 border-slate-600 text-slate-400 opacity-60'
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
          onLostPointerCapture={(e) => {
            e.stopPropagation();
            onTouchJumpEnd(e.pointerId);
          }}
          aria-label="Jump or Slide-Vault"
          className={`pointer-events-auto v8-btn-play rounded-2xl font-pixel-display text-xs cursor-pointer touch-none select-none ${
            isPortrait
              ? 'flex-1 max-w-[130px] py-4 min-h-[58px]'
              : 'px-5 py-3 min-w-[92px] min-h-[46px] opacity-90'
          }`}
        >
          JUMP
        </button>
      </div>
    </div>
  );
});
