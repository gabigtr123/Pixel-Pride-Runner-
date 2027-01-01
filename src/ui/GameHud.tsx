import React from 'react';
import type { HudSnapshot } from '../core/types.ts';

export interface ProjectedWhisper {
  id: number;
  text: string;
  xPct: number;
  yPct: number;
  alpha: number;
}

export interface ProjectedDamageNumber {
  id: number;
  value: string;
  crit: boolean;
  xPct: number;
  yPct: number;
  alpha: number;
  scale: number;
}

export interface ActiveControlHints {
  left: boolean;
  right: boolean;
  jump: boolean;
  slash: boolean;
  dash: boolean;
  slide: boolean;
}

interface GameHudProps {
  hud: HudSnapshot;
  whispers: ProjectedWhisper[];
  damageNumbers: ProjectedDamageNumber[];
  muted: boolean;
  showHint: boolean;
  damageFlash: boolean;
  activeKeys: ActiveControlHints;
  onToggleMute: () => void;
  onToggleHint: () => void;
  onPause: () => void;
  onTouchMoveLeftStart: () => void;
  onTouchMoveLeftEnd: () => void;
  onTouchMoveRightStart: () => void;
  onTouchMoveRightEnd: () => void;
  onTouchJumpStart: () => void;
  onTouchJumpEnd: () => void;
  onTouchDash: () => void;
  onTouchSlash: () => void;
  onTouchSlideStart: () => void;
  onTouchSlideEnd: () => void;
}

function getStyleRank(comboMultiplier: number): { rank: string; color: string; glow: string } {
  if (comboMultiplier >= 10) return { rank: 'SSS', color: '#FFF2A6', glow: 'rgba(255,220,105,0.95)' };
  if (comboMultiplier >= 7) return { rank: 'SS', color: '#FFD166', glow: 'rgba(255,196,70,0.85)' };
  if (comboMultiplier >= 5) return { rank: 'S', color: '#FF9F1C', glow: 'rgba(255,159,28,0.80)' };
  if (comboMultiplier >= 4) return { rank: 'A', color: '#6BF0E8', glow: 'rgba(107,240,232,0.75)' };
  if (comboMultiplier >= 3) return { rank: 'B', color: '#9BD5FF', glow: 'rgba(155,213,255,0.65)' };
  return { rank: 'C', color: '#E8DFCA', glow: 'rgba(232,223,202,0.45)' };
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  whispers,
  damageNumbers,
  muted,
  showHint,
  damageFlash,
  activeKeys,
  onToggleMute,
  onToggleHint,
  onPause,
  onTouchMoveLeftStart,
  onTouchMoveLeftEnd,
  onTouchMoveRightStart,
  onTouchMoveRightEnd,
  onTouchJumpStart,
  onTouchJumpEnd,
  onTouchDash,
  onTouchSlash,
  onTouchSlideStart,
  onTouchSlideEnd,
}) => {
  const pct = Math.min(100, Math.max(0, Math.round(hud.progress * 100)));
  const flowPct = Math.min(100, Math.max(6, Math.round(hud.flow * 100)));
  const styleRank = getStyleRank(hud.comboMultiplier);
  const lowHealth = hud.shieldPips === 1;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-6">
      {/* Meta-UI Damage Edge Vignette Flash */}
      {damageFlash && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 transition-opacity duration-300"
          style={{
            boxShadow: 'inset 0 0 110px 24px rgba(220, 38, 60, 0.55)',
          }}
        />
      )}

      {/* World-Projected Combat Whispers & Floating Damage Numbers */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {damageNumbers.map((d) => (
          <div
            key={`dmg-${d.id}`}
            style={{
              left: `${d.xPct}%`,
              top: `${d.yPct}%`,
              opacity: d.alpha,
              transform: `translate(-50%, -50%) scale(${d.scale})`,
            }}
            className={`absolute whitespace-nowrap font-extrabold tracking-[0.06em] tabular-nums ${
              d.crit
                ? 'text-xl text-[#FFE066] [text-shadow:0_2px_8px_rgba(6,8,18,0.98),0_0_16px_rgba(255,190,40,0.85)] sm:text-2xl'
                : 'text-base text-[#FFF8E8] [text-shadow:0_2px_6px_rgba(6,8,18,0.95)] sm:text-lg'
            }`}
          >
            {d.value}
          </div>
        ))}
        {whispers.map((w) => (
          <div
            key={w.id}
            style={{
              left: `${w.xPct}%`,
              top: `${w.yPct}%`,
              opacity: w.alpha,
              transform: 'translate(-50%, -50%)',
            }}
            className="font-display absolute whitespace-nowrap text-lg font-semibold italic tracking-[0.22em] text-[#FFF4CE] [text-shadow:0_2px_10px_rgba(6,8,18,0.98),0_0_18px_rgba(255,190,65,0.45)] sm:text-2xl"
          >
            {w.text}
          </div>
        ))}
      </div>

      {/* TOP HUD BAR: Left Warrior Vitals Frame · Center Stage Compass · Right Score & Controls */}
      <div className="flex items-start justify-between gap-3">
        {/* TOP-LEFT: Sculpted Warrior Crest + Vitality Shards + Solar Overdrive Gauge + Style Rank */}
        <div className="flex items-start gap-3">
          <div
            className={`aaa-plate flex items-center gap-3 rounded-xl px-3.5 py-2.5 transition ${
              lowHealth ? 'border-rose-400/75 shadow-[0_0_24px_rgba(244,63,94,0.35)]' : ''
            }`}
          >
            {/* Sunblade Crest Emblem */}
            <div
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                hud.overdrive
                  ? 'border-[#FFF0A8] bg-gradient-to-b from-[#FFBE0B]/40 to-[#B5651D]/50 animate-pulse-gold'
                  : 'border-[#E6BD73]/45 bg-[#12162A]'
              }`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 2L17 9L12 22L7 9L12 2Z"
                  fill={hud.overdrive ? '#FFF3B0' : '#E8BA66'}
                  fillOpacity="0.92"
                />
                <path d="M12 5V18" stroke="#151018" strokeWidth="1.2" strokeOpacity="0.45" />
              </svg>
            </div>

            {/* Vitals Stack */}
            <div className="flex flex-col gap-1.5">
              {/* Row 1: 3 Vitality Gems + Dash Ready Crystal */}
              <div className="flex items-center justify-between gap-3">
                <div
                  className="flex items-center gap-1.5"
                  aria-label={`Vitality ${hud.shieldPips} of ${hud.maxShieldPips}`}
                >
                  {Array.from({ length: hud.maxShieldPips }).map((_, idx) => {
                    const intact = idx < hud.shieldPips;
                    return (
                      <svg
                        key={idx}
                        width="18"
                        height="20"
                        viewBox="0 0 24 26"
                        className={`transition duration-200 ${
                          intact
                            ? lowHealth
                              ? 'fill-[#FB7185] stroke-[#FFE4E6] drop-shadow-[0_0_8px_rgba(251,113,133,0.9)]'
                              : 'fill-[#6BF0E8] stroke-[#E0FFFD] drop-shadow-[0_0_8px_rgba(107,240,232,0.8)]'
                            : 'fill-[#0C0F1C] stroke-white/20'
                        }`}
                        strokeWidth="1.8"
                      >
                        <path d="M12 2L4 5.5V12c0 5.5 3.4 10.4 8 12 4.6-1.6 8-6.5 8-12V5.5L12 2z" />
                      </svg>
                    );
                  })}
                </div>

                {/* Shadow Dash Charge Crystal */}
                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-block h-2 w-2 rotate-45 transition duration-150 ${
                      hud.dashReady
                        ? 'bg-[#FFE08A] shadow-[0_0_8px_rgba(255,224,138,0.95)] scale-110'
                        : 'bg-white/20 scale-90'
                    }`}
                  />
                  <span
                    className={`text-[9px] font-bold uppercase tracking-[0.18em] ${
                      hud.dashReady ? 'text-[#FFE6A3]' : 'text-white/35'
                    }`}
                  >
                    Dash
                  </span>
                </div>
              </div>

              {/* Row 2: Liquid Solar Flow / Overdrive Gauge */}
              <div className="relative h-2.5 w-32 overflow-hidden rounded-full border border-[#E6BD73]/40 bg-[#070912] sm:w-40">
                <div
                  className={`h-full rounded-full transition-[width] duration-100 ${
                    hud.overdrive
                      ? 'bg-gradient-to-r from-[#FF8C00] via-[#FFF0A8] to-[#FFBE0B] animate-solar-shimmer shadow-[0_0_14px_rgba(255,210,110,0.95)]'
                      : 'bg-gradient-to-r from-[#C67D24] via-[#F2BA54] to-[#FFF0B5]'
                  }`}
                  style={{ width: `${flowPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Hades / DMC Style Rank Medallion (appears cleanly on 2x+ combat chains!) */}
          {hud.comboMultiplier >= 2 && (
            <div className="aaa-plate hidden items-center gap-2.5 rounded-xl px-3.5 py-2 sm:flex animate-fade-in">
              <span
                className="font-display text-3xl font-bold italic leading-none"
                style={{
                  color: styleRank.color,
                  textShadow: `0 0 16px ${styleRank.glow}`,
                }}
              >
                {styleRank.rank}
              </span>
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#FFE08A] tabular-nums">
                  ×{hud.comboMultiplier} Chain
                </span>
                {hud.comboPoints > 0 && (
                  <span className="text-[10px] font-semibold text-[#FBF4E4]/75 tabular-nums">
                    +{hud.comboPoints.toLocaleString()}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* TOP-CENTER: Engraved Stage Journey Compass */}
        <div className="aaa-plate hidden flex-col items-center gap-1.5 rounded-xl px-5 py-2 md:flex">
          <div className="flex items-center gap-2.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#FFF4DC]">
              {hud.stageName}
            </span>
            <span className="text-[10px] font-semibold text-[#FFE08A] tabular-nums">
              {hud.mode === 'stage' ? `${pct}%` : `${hud.distance}m`}
            </span>
          </div>
          {hud.mode === 'stage' && (
            <div className="relative h-1.5 w-44 rounded-full bg-[#070912] border border-[#E6BD73]/25">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#C88830] to-[#FFE6A3] transition-[width] duration-150"
                style={{ width: `${pct}%` }}
              />
              <span
                className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-[#140F17] bg-[#FFF4C2] shadow-[0_0_8px_rgba(255,224,138,0.95)] transition-[left] duration-150"
                style={{ left: `${pct}%` }}
              />
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Score, Shards, Controls Help, Audio & Pause */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="aaa-plate hidden items-center gap-3.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#FFF8E8] tabular-nums sm:flex">
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#E6BD73]/85">
                Score
              </span>
              <span>{hud.score.toLocaleString()}</span>
            </div>
            <span className="h-3.5 w-px bg-[#E6BD73]/25" />
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rotate-45 bg-[#FFE08A] shadow-[0_0_6px_rgba(255,224,138,0.8)]" />
              <span>{hud.shardsCollected}</span>
              {hud.mode === 'stage' && hud.shardGoal > 0 && (
                <span className="text-[10px] text-[#FBF4E4]/50">/ {hud.shardGoal}</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleHint}
            aria-label="Toggle controls guide"
            title="Controls (H)"
            className={`aaa-plate hidden h-9 w-9 items-center justify-center rounded-lg text-xs font-bold transition hover:border-[#FFE08A]/75 cursor-pointer sm:flex ${
              showHint ? 'border-[#FFE08A]/70 text-[#FFE6A3]' : 'text-[#FBF4E4]/70'
            }`}
          >
            ?
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="aaa-plate flex h-9 w-9 items-center justify-center rounded-lg text-[#FCE7B6] transition hover:border-[#FFE08A]/75 cursor-pointer"
          >
            {muted ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause run"
            className="aaa-plate flex h-9 w-9 items-center justify-center rounded-lg text-[#FCE7B6] transition hover:border-[#FFE08A]/75 cursor-pointer"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* STAGE GUARDIAN BOSS HEALTH BAR (appears when approaching a Stage Boss) */}
      {hud.activeBoss && (
        <div className="pointer-events-none mx-auto mb-2 w-full max-w-xl px-4 animate-fade-in">
          <div className="aaa-plate rounded-xl px-4 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.65)]">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    hud.activeBoss.enraged
                      ? 'bg-[#FF3B5C] shadow-[0_0_10px_#FF3B5C] animate-pulse'
                      : 'bg-[#FFE08A] shadow-[0_0_8px_#FFE08A]'
                  }`}
                />
                <span className="font-display text-xs font-bold uppercase tracking-[0.26em] text-[#FCE7B6]">
                  {hud.activeBoss.name}
                </span>
                {hud.activeBoss.enraged && (
                  <span className="rounded bg-[#FF3B5C]/25 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#FF8A9E]">
                    Enraged
                  </span>
                )}
              </div>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#FBF4E4]/80">
                {Math.max(0, Math.ceil(hud.activeBoss.hp))} / {hud.activeBoss.maxHp}
              </span>
            </div>
            <div className="relative h-2.5 w-full overflow-hidden rounded-full border border-[#FFE08A]/35 bg-[#090B14]/90">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${Math.max(2, Math.min(100, (hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp)) * 100))}%`,
                  background: hud.activeBoss.enraged
                    ? 'linear-gradient(90deg, #D91E48 0%, #FF4D6D 60%, #FFD07A 100%)'
                    : 'linear-gradient(90deg, #C83E4D 0%, #F07B3F 60%, #FFE08A 100%)',
                  boxShadow: hud.activeBoss.enraged
                    ? '0 0 14px rgba(255, 59, 92, 0.85)'
                    : '0 0 10px rgba(255, 224, 138, 0.6)',
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM BAR: Live Tactile Keycap Guide (Desktop) & Full Left/Right + Action Controls (Mobile Touch) */}
      <div className="flex items-end justify-between gap-3">
        {/* Mobile Touch Directional Pad (Left / Right) */}
        <div className="pointer-events-auto flex items-center gap-2 sm:hidden">
          <button
            type="button"
            aria-label="Move Left"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchMoveLeftStart();
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onTouchMoveLeftEnd();
            }}
            onPointerCancel={onTouchMoveLeftEnd}
            onPointerLeave={onTouchMoveLeftEnd}
            className={`aaa-plate flex h-14 w-14 items-center justify-center rounded-xl text-lg font-bold transition ${
              activeKeys.left ? 'border-[#FFE08A] bg-[#FFE08A]/25 text-white scale-95' : 'text-[#FCE7B6]'
            }`}
          >
            ◀
          </button>
          <button
            type="button"
            aria-label="Move Right"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchMoveRightStart();
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onTouchMoveRightEnd();
            }}
            onPointerCancel={onTouchMoveRightEnd}
            onPointerLeave={onTouchMoveRightEnd}
            className={`aaa-plate flex h-14 w-14 items-center justify-center rounded-xl text-lg font-bold transition ${
              activeKeys.right ? 'border-[#FFE08A] bg-[#FFE08A]/25 text-white scale-95' : 'text-[#FCE7B6]'
            }`}
          >
            ▶
          </button>
        </div>

        {/* Desktop Interactive Keycap Bar (highlights live as you press keys!) */}
        {showHint ? (
          <div className="aaa-plate mx-auto hidden items-center gap-4 rounded-xl px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FBF4E4]/85 sm:flex animate-fade-in">
            <span className="flex items-center gap-1.5">
              <kbd className={`aaa-keycap ${activeKeys.left ? 'aaa-keycap-active' : ''}`}>A</kbd>
              <kbd className={`aaa-keycap ${activeKeys.right ? 'aaa-keycap-active' : ''}`}>D</kbd>
              <span>Move</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className={`aaa-keycap ${activeKeys.jump ? 'aaa-keycap-active' : ''}`}>SPACE</kbd>
              <span>Jump</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className={`aaa-keycap ${activeKeys.slash ? 'aaa-keycap-active' : ''}`}>J / LMB</kbd>
              <span>Slash & Parry</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className={`aaa-keycap ${activeKeys.dash ? 'aaa-keycap-active' : ''}`}>SHIFT</kbd>
              <span>Dash</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className={`aaa-keycap ${activeKeys.slide ? 'aaa-keycap-active' : ''}`}>S</kbd>
              <span>Slide / Slam</span>
            </span>
          </div>
        ) : (
          <div />
        )}

        {/* Mobile Touch Action Cluster (Slide · Dash · Slash · Jump) */}
        <div className="pointer-events-auto grid grid-cols-2 gap-2 sm:hidden">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchSlideStart();
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onTouchSlideEnd();
            }}
            onPointerCancel={onTouchSlideEnd}
            onPointerLeave={onTouchSlideEnd}
            className="aaa-plate flex h-12 w-14 items-center justify-center rounded-xl text-[10px] font-bold uppercase tracking-[0.14em] text-[#FBF4E4]/90"
          >
            Slide
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchDash();
            }}
            className={`aaa-plate flex h-12 w-14 items-center justify-center rounded-xl text-[10px] font-bold uppercase tracking-[0.14em] transition ${
              hud.dashReady ? 'border-[#6BF0E8]/70 text-[#7FEAE0]' : 'text-white/35'
            }`}
          >
            Dash
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchSlash();
            }}
            className="aaa-btn-primary flex h-13 w-14 items-center justify-center rounded-xl text-[10px] font-extrabold uppercase tracking-[0.14em]"
          >
            Slash
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchJumpStart();
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onTouchJumpEnd();
            }}
            onPointerCancel={onTouchJumpEnd}
            onPointerLeave={onTouchJumpEnd}
            className="aaa-plate flex h-13 w-14 items-center justify-center rounded-xl border-[#FFE08A]/70 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FFE6A3]"
          >
            Jump
          </button>
        </div>
      </div>
    </div>
  );
};
