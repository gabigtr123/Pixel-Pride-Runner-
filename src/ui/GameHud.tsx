import React from 'react';
import { RELICS } from '../core/constants.ts';
import type { HudSnapshot } from '../core/types.ts';
import type { ProjectedPopup } from '../render3d/sceneRenderer.ts';
import { ROOM_ORDER } from '../world/citadelRooms.ts';

interface GameHudProps {
  hud: HudSnapshot;
  popups: ProjectedPopup[];
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  popups,
  muted,
  onToggleMute,
  onPause,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* 3D-Projected Floating Damage, Parry, Riposte & Backstab Popups */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {popups.map((pp) => (
          <div
            key={pp.id}
            style={{
              left: `${pp.xPct}%`,
              top: `${pp.yPct}%`,
              opacity: pp.alpha,
              color: pp.color,
              transform: `translate(-50%, -50%) scale(${pp.crit ? 1.18 : 0.96})`,
            }}
            className={`absolute font-mono font-extrabold tracking-wider whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
              pp.crit ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'
            }`}
          >
            {pp.text}
          </div>
        ))}
      </div>

      {/* TOP BAR: Vitality + Flasks + Dodge (Left) | Room Banner (Center) | Mini-Map + Shards + Controls (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Left: Vitality Pips, Light Flasks, Dodge Bar & Equipped Relics */}
        <div className="flex flex-col gap-2">
          <div className="aaa-plate flex flex-col gap-2 px-3.5 py-2.5">
            <div className="flex items-center gap-3">
              {/* Vitality Hearts/Pips */}
              <div className="flex items-center gap-1.5" aria-label={`Vitality ${hud.hp} of ${hud.maxHp}`}>
                {Array.from({ length: hud.maxHp }).map((_, idx) => {
                  const full = idx < hud.hp;
                  return (
                    <span
                      key={idx}
                      className={`inline-block h-3 w-3 rotate-45 border transition-all duration-150 ${
                        full
                          ? 'border-[#FFB3C1] bg-[#FF3B5C] shadow-[0_0_8px_rgba(255,59,92,0.75)]'
                          : 'border-white/20 bg-white/5'
                      }`}
                    />
                  );
                })}
              </div>

              <span className="h-4 w-px bg-[#E6BD73]/25" />

              {/* Light Flasks (Q to Heal) */}
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5CF2B8] tabular-nums">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#5CF2B8] shadow-[0_0_8px_rgba(92,242,184,0.8)]" />
                <span>
                  {hud.flasks}/{hud.maxFlasks}
                </span>
                <kbd className="aaa-keycap ml-0.5 text-[9px]">Q</kbd>
              </div>
            </div>

            {/* Shadow-Roll Cooldown + Soul Shards */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-24 overflow-hidden bg-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-[#5CE6FF] to-[#FFE08A] transition-all duration-75"
                    style={{ width: `${Math.round(hud.dodgeReadyRatio * 100)}%` }}
                  />
                </div>
                <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#FBF4E4]/75">
                  Roll
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-bold text-[#FFE08A] tabular-nums">
                <span className="inline-block h-2 w-2 rotate-45 bg-[#FFE08A]" />
                <span>{hud.soulShards}</span>
              </div>
            </div>
          </div>

          {/* Equipped Relics Strip */}
          {hud.relics.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {hud.relics.map((id) => (
                <span
                  key={id}
                  className="aaa-plate px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em]"
                  style={{ color: RELICS[id].accent }}
                >
                  {RELICS[id].name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Center: Room Name Entry Banner */}
        <div
          style={{ opacity: hud.roomBannerAlpha }}
          className="hidden flex-col items-center text-center transition-opacity duration-300 sm:flex"
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#FFE08A]/85">
            {hud.roomSubtitle}
          </span>
          <h2 className="font-display text-2xl font-semibold uppercase tracking-[0.22em] text-[#FFF8E8] drop-shadow-[0_3px_12px_rgba(0,0,0,0.9)]">
            {hud.roomName}
          </h2>
        </div>

        {/* Right: 6-Room Citadel Mini-Map + Audio & Pause */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="aaa-plate hidden items-center gap-1.5 px-3 py-2 sm:flex" aria-label="Citadel Mini-Map">
            {ROOM_ORDER.map((rId, idx) => {
              const isCurrent = hud.roomId === rId;
              const visited = hud.visitedRooms.includes(rId);
              const isShrine = rId === 'shrine';
              const isBoss = rId === 'throne';
              return (
                <React.Fragment key={rId}>
                  <span
                    title={rId}
                    className={`inline-block h-3 w-4 border transition-all ${
                      isCurrent
                        ? 'border-[#FFE08A] bg-[#FFE08A] shadow-[0_0_8px_rgba(255,224,138,0.9)]'
                        : isBoss
                          ? visited
                            ? 'border-[#FF4D6D] bg-[#FF4D6D]/50'
                            : 'border-[#FF4D6D]/45 bg-[#FF4D6D]/15'
                          : isShrine
                            ? visited
                              ? 'border-[#5CF2D6] bg-[#5CF2D6]/50'
                              : 'border-[#5CF2D6]/40 bg-[#5CF2D6]/10'
                            : visited
                              ? 'border-[#E6BD73]/70 bg-[#E6BD73]/25'
                              : 'border-white/15 bg-white/5'
                    }`}
                  />
                  {idx < ROOM_ORDER.length - 1 && <span className="h-0.5 w-1.5 bg-white/20" />}
                </React.Fragment>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="aaa-plate flex h-9 w-9 items-center justify-center text-[#FCE7B6] hover:border-[#FFE08A] cursor-pointer"
          >
            {muted ? '✕' : '♪'}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause"
            className="aaa-plate flex h-9 w-9 items-center justify-center text-xs font-bold text-[#FCE7B6] hover:border-[#FFE08A] cursor-pointer"
          >
            II
          </button>
        </div>
      </div>

      {/* BOTTOM AREA: Interact Hint, Monumental Boss Health Bar, & Control Keycap Strip */}
      <div className="flex flex-col items-center gap-2.5">
        {hud.interactHint && (
          <div className="aaa-plate px-4 py-1.5 text-xs font-bold uppercase tracking-[0.2em] text-[#FFE08A] animate-pulse">
            {hud.interactHint}
          </div>
        )}

        {hud.activeBoss && (
          <div className="w-full max-w-xl px-2">
            <div className="aaa-plate px-4 py-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      hud.activeBoss.phase2
                        ? 'bg-[#FF3B5C] shadow-[0_0_10px_#FF3B5C] animate-pulse'
                        : 'bg-[#FFE08A] shadow-[0_0_8px_#FFE08A]'
                    }`}
                  />
                  <span className="font-display text-xs font-bold uppercase tracking-[0.26em] text-[#FCE7B6]">
                    {hud.activeBoss.name}
                  </span>
                  {hud.activeBoss.phase2 && (
                    <span className="bg-[#FF3B5C]/25 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-[#FF8A9E]">
                      Phase II · Enraged
                    </span>
                  )}
                </div>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#FBF4E4]/80">
                  {Math.max(0, Math.ceil(hud.activeBoss.hp))} / {hud.activeBoss.maxHp}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden border border-[#FFE08A]/35 bg-[#090B14]/90">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.max(2, Math.min(100, (hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp)) * 100))}%`,
                    background: hud.activeBoss.phase2
                      ? 'linear-gradient(90deg, #D91E48 0%, #FF4D6D 60%, #FFD07A 100%)'
                      : 'linear-gradient(90deg, #C83E4D 0%, #F07B3F 60%, #FFE08A 100%)',
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Desktop Compact Keycap Legend */}
        <div className="aaa-plate hidden items-center gap-4 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#FBF4E4]/85 sm:flex">
          <span className="flex items-center gap-1">
            <kbd className="aaa-keycap">A</kbd>
            <kbd className="aaa-keycap">D</kbd>
            <span>Move</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="aaa-keycap">SPACE</kbd>
            <span>Jump / Wall-Jump</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="aaa-keycap">J / LMB</kbd>
            <span>3-Hit Combo</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="aaa-keycap">K / RMB</kbd>
            <span>Parry</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="aaa-keycap">SHIFT</kbd>
            <span>Roll</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="aaa-keycap">E</kbd>
            <span>Interact</span>
          </span>
        </div>
      </div>
    </div>
  );
};
