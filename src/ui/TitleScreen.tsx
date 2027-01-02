import React from 'react';

interface TitleScreenProps {
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ muted, onStart, onToggleMute }) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-60 bg-gradient-to-b from-[#080612]/80 via-[#080612]/30 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 h-56 bg-gradient-to-t from-[#080612]/85 via-[#080612]/40 to-transparent"
      />

      {/* Top Row */}
      <div className="flex items-center justify-between">
        <div className="aaa-plate px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.26em] text-[#FFE08A]">
          Stylized 3D Action-Platformer · 6 Interconnected Rooms
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto aaa-plate flex h-10 w-10 items-center justify-center text-[#FCE7B6] hover:border-[#FFE08A] cursor-pointer"
        >
          {muted ? '✕' : '♪'}
        </button>
      </div>

      {/* Center Emblem */}
      <div className="mb-auto mt-6 flex flex-col items-center text-center">
        <h1 className="font-display pl-[0.34em] text-6xl font-semibold tracking-[0.34em] text-transparent bg-clip-text bg-gradient-to-b from-[#FFFDF5] via-[#FCE6B2] to-[#CFA052] drop-shadow-[0_6px_26px_rgba(5,7,16,0.92)] sm:text-8xl">
          STRIDE
        </h1>
        <div className="mt-2 flex items-center gap-3">
          <span className="h-px w-14 bg-gradient-to-r from-transparent to-[#E6BD73]/80" />
          <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-[#FFF3D6]">
            Citadel of the Sun-King
          </p>
          <span className="h-px w-14 bg-gradient-to-l from-transparent to-[#E6BD73]/80" />
        </div>
      </div>

      {/* Bottom CTA & Controls */}
      <div className="flex flex-col items-center gap-5">
        <button
          type="button"
          onClick={onStart}
          className="pointer-events-auto aaa-btn-primary flex items-center gap-3.5 px-9 py-4 text-xs font-extrabold uppercase tracking-[0.24em] cursor-pointer"
        >
          <span>Enter Citadel</span>
          <span className="aaa-keycap-dark">ENTER</span>
        </button>

        <div className="aaa-plate hidden items-center gap-4 px-5 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FBF4E4]/85 sm:flex">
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
            <span>Slash & Pogo</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="aaa-keycap">K / RMB</kbd>
            <span>Parry</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="aaa-keycap">SHIFT</kbd>
            <span>Dodge Roll</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="aaa-keycap">Q</kbd>
            <span>Flask</span>
          </span>
        </div>
      </div>
    </div>
  );
};
