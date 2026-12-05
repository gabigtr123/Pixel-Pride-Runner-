import { useEffect, useRef } from 'react';
import { getRelicDef, type RelicId } from '../game/relics';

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
  const firstCardRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (choices.length === 0) return;
    firstCardRef.current?.focus();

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
      className="fixed inset-0 z-40 flex items-center justify-center modal-safe-area bg-[#0B0D1A]/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="perk-draft-title"
      aria-describedby="perk-draft-subtitle"
      data-testid="perk-draft-modal"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="pixel-panel w-full max-w-2xl max-h-full overflow-y-auto p-4 sm:p-6 flex flex-col items-center gap-3.5 sm:gap-4 text-[#F8F6EE]">
        {/* Header */}
        <div className="flex flex-col items-center text-center gap-1.5 w-full border-b-2 border-[#303A68] pb-3">
          <span className="font-pixel-display text-[9px] sm:text-[10px] text-[#78F0A8] tracking-widest">
            ★ BOSS DEFEATED · RELIC DRAFT ★
          </span>
          <h2
            id="perk-draft-title"
            className="font-pixel-display text-sm sm:text-lg text-[#FFE05C] pixel-text-shadow tracking-wider"
          >
            CHOOSE A RELIC
          </h2>
          <p
            id="perk-draft-subtitle"
            className="font-pixel-ui text-[10px] sm:text-xs text-[#C4D2F2] tracking-wide"
          >
            TAP A CARD OR PRESS [1] [2] [3]
            {activeRelics.length > 0 ? ` · ${activeRelics.length} EQUIPPED` : ''}
          </p>
        </div>

        {/* 3-Card Retro Relic Draft Grid */}
        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 w-full"
          role="group"
          aria-label="Relic choices"
        >
          {choices.map((relicId, index) => {
            const def = getRelicDef(relicId);
            const shortcut = index + 1;
            return (
              <button
                key={relicId}
                ref={index === 0 ? firstCardRef : undefined}
                type="button"
                data-testid={`relic-choice-${index}`}
                aria-label={`Option ${shortcut}: ${def.name}. ${def.shortDesc}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelect(index);
                }}
                className="group relative flex flex-col items-center justify-between gap-2.5 p-3 sm:p-4 bg-[#12162E] border-[3px] text-center cursor-pointer transition-transform duration-75 hover:-translate-y-0.5 active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFF4A8]"
                style={{
                  borderColor: def.accentColor,
                  boxShadow: `inset 0 3px 0 ${def.accentColor}44, 0 4px 0 #0A0C18`,
                }}
              >
                {/* Top shortcut + badge row */}
                <div className="w-full flex items-center justify-between gap-1">
                  <span className="px-1.5 py-0.5 bg-[#0B0E1D] border border-[#5868A4] font-pixel-display text-[8px] text-[#FFE05C]">
                    [{shortcut}]
                  </span>
                  <span
                    className="px-1.5 py-0.5 border font-pixel-display text-[8px] tracking-wider"
                    style={{
                      borderColor: def.accentColor,
                      color: def.accentColor,
                      backgroundColor: '#0E1226',
                    }}
                  >
                    {def.badge}
                  </span>
                </div>

                {/* Relic Icon + Title + Description */}
                <div className="flex flex-col items-center gap-2 my-0.5">
                  <div
                    className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center border-2 bg-[#1A2040] text-2xl sm:text-3xl leading-none"
                    style={{ borderColor: def.accentColor }}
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
                  <span className="font-pixel-ui text-[10px] sm:text-[11px] leading-relaxed text-[#E4ECF8]">
                    {def.shortDesc}
                  </span>
                </div>

                {/* Pick CTA strip */}
                <span
                  className="w-full py-1.5 font-pixel-display text-[9px] text-[#111324] tracking-wider group-hover:brightness-110"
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
