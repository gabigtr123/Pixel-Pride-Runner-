import { useEffect, useRef } from 'react';
import { getRelicDef, type RelicId } from '../game/relics';
import { useDialogFocus } from './useDialogFocus';

interface PerkDraftModalProps {
  choices: RelicId[];
  activeRelics: RelicId[];
  onSelect: (index: number) => void;
}

export function PerkDraftModal({
  choices,
  activeRelics,
  onSelect,
}: PerkDraftModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(choices.length > 0, dialogRef);

  useEffect(() => {
    if (choices.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      let idx = -1;
      if (e.code === 'Digit1' || e.code === 'Numpad1') idx = 0;
      else if (e.code === 'Digit2' || e.code === 'Numpad2') idx = 1;
      else if (e.code === 'Digit3' || e.code === 'Numpad3') idx = 2;

      if (idx >= 0 && idx < choices.length) {
        e.preventDefault();
        e.stopPropagation();
        onSelect(idx);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [choices, onSelect]);

  if (choices.length === 0) return null;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-40 flex items-center justify-center modal-safe-area bg-slate-950/75 backdrop-blur-md outline-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="perk-draft-title"
      aria-describedby="perk-draft-subtitle"
      data-testid="perk-draft-modal"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="v8-glass v8-pop-in w-full max-w-2xl max-h-full overflow-y-auto rounded-2xl p-4 sm:p-6 flex flex-col items-center gap-4 text-[#F8F6EE]">
        {/* Header */}
        <div className="flex flex-col items-center text-center gap-1.5 w-full border-b border-white/10 pb-3.5">
          <span className="px-3 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-300/40 font-pixel-display text-[8px] sm:text-[9px] text-[#78F0A8] tracking-widest">
            ★ BOSS DEFEATED · RELIC DRAFT ★
          </span>
          <h2
            id="perk-draft-title"
            className="font-pixel-display text-sm sm:text-lg text-[#FFE05C] pixel-text-shadow tracking-wider mt-0.5"
          >
            CHOOSE A RELIC
          </h2>
          <p
            id="perk-draft-subtitle"
            className="font-pixel-ui text-[10px] sm:text-xs text-slate-300 tracking-wide"
          >
            TAP A CARD OR PRESS [1] [2] [3]
            {activeRelics.length > 0 ? ` · ${activeRelics.length} EQUIPPED` : ''}
          </p>
        </div>

        {/* 3-Card Foil-Accent Relic Draft Grid */}
        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full"
          role="group"
          aria-label="Relic choices"
        >
          {choices.map((relicId, index) => {
            const def = getRelicDef(relicId);
            const shortcut = index + 1;
            return (
              <button
                key={relicId}
                type="button"
                data-testid={`relic-choice-${index}`}
                aria-label={`Option ${shortcut}: ${def.name}. ${def.shortDesc}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelect(index);
                }}
                className="v8-card-lift group relative overflow-hidden flex flex-col items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-slate-950/75 border-2 text-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF4A8]"
                style={{
                  borderColor: def.accentColor,
                  boxShadow: `inset 0 2px 18px ${def.accentColor}26, 0 8px 22px rgba(4, 6, 18, 0.55)`,
                }}
              >
                {/* Top subtle foil sheen wash */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-16 opacity-25 group-hover:opacity-40 transition-opacity"
                  style={{
                    background: `radial-gradient(ellipse at top, ${def.accentColor}, transparent 75%)`,
                  }}
                />

                {/* Top shortcut + badge row */}
                <div className="relative w-full flex items-center justify-between gap-1">
                  <span className="px-2 py-0.5 rounded-md bg-slate-900/90 border border-white/20 font-pixel-display text-[8px] text-[#FFE05C]">
                    [{shortcut}]
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-md border font-pixel-display text-[8px] tracking-wider"
                    style={{
                      borderColor: `${def.accentColor}99`,
                      color: def.accentColor,
                      backgroundColor: 'rgba(10, 14, 30, 0.85)',
                    }}
                  >
                    {def.badge}
                  </span>
                </div>

                {/* Relic Icon + Title + Description */}
                <div className="relative flex flex-col items-center gap-2 my-1">
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center border-2 bg-slate-900/90 text-3xl leading-none shadow-inner"
                    style={{
                      borderColor: def.accentColor,
                      boxShadow: `0 0 18px ${def.accentColor}30`,
                    }}
                    aria-hidden="true"
                  >
                    {def.icon}
                  </div>
                  <span
                    className="font-pixel-display text-[10px] sm:text-[11px] leading-snug tracking-wide"
                    style={{ color: def.accentColor }}
                  >
                    {def.name}
                  </span>
                  <span className="font-pixel-ui text-[10px] sm:text-[11px] leading-relaxed text-slate-200">
                    {def.shortDesc}
                  </span>
                </div>

                {/* Pick CTA strip */}
                <span
                  className="relative w-full py-2 rounded-xl font-pixel-display text-[9px] text-[#0E101E] tracking-wider group-hover:brightness-110 transition-all"
                  style={{ backgroundColor: def.accentColor }}
                >
                  EQUIP [{shortcut}]
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
