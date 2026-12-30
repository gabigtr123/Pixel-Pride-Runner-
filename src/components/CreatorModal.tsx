import { useRef, useState } from 'react';
import {
  EMOTE_OPTIONS,
  HAIR_OPTIONS,
  HERO_PERK_OPTIONS,
  isOptionUnlocked,
  OUTFIT_OPTIONS,
  PRESET_NAMES,
  SCARF_OPTIONS,
  SKIN_OPTIONS,
  type CareerStats,
  type ColorOption,
} from '../game/creator';
import { getHeroPrice, isHeroUnlocked, type ShopState } from '../game/shop';
import type { CharacterGender, CustomCharacterConfig } from '../game/types';
import { CharacterPreviewIcon } from './PixelIcons';
import { useDialogFocus } from './useDialogFocus';

interface CreatorModalProps {
  open: boolean;
  config: CustomCharacterConfig;
  stats: CareerStats;
  shop: ShopState;
  onChange: (next: CustomCharacterConfig) => void;
  onSaveAndUse: () => void;
  onClose: () => void;
}

function SwatchSection({
  title,
  options,
  selectedId,
  stats,
  onSelect,
  onLockedTap,
}: {
  title: string;
  options: ColorOption[];
  selectedId: string;
  stats: CareerStats;
  onSelect: (id: string) => void;
  onLockedTap: (hint: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-pixel-display text-[9px] text-[#E4EAF8] tracking-wider">{title}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const unlocked = isOptionUnlocked(opt, stats);
          const selected = selectedId === opt.id;
          const progressText = opt.unlock
            ? `${Math.min(stats[opt.unlock.stat], opt.unlock.target)}/${opt.unlock.target}`
            : '';
          return (
            <button
              key={opt.id}
              type="button"
              aria-disabled={!unlocked}
              title={unlocked ? opt.name : `Locked: ${opt.unlock?.label} (${progressText})`}
              onClick={() => {
                if (unlocked) {
                  onSelect(opt.id);
                } else if (opt.unlock) {
                  onLockedTap(`🔒 ${opt.name}: ${opt.unlock.label} (${progressText})`);
                }
              }}
              className={`px-2 py-1.5 border-2 flex items-center gap-1.5 text-left ${
                selected
                  ? 'bg-[#293568] border-[#FFE05C] text-[#FFF4A8] cursor-pointer'
                  : unlocked
                    ? 'bg-[#12162D] border-[#3A467A] text-[#D8E2FA] hover:border-[#F8F6EE] cursor-pointer'
                    : 'bg-[#0F1224] border-[#2C355C] text-[#98A6CE] cursor-not-allowed'
              }`}
            >
              <span
                className="w-3.5 h-3.5 border border-[#0B0D1A] shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${opt.primary} 55%, ${opt.secondary} 55%)`,
                  opacity: unlocked ? 1 : 0.45,
                }}
              />
              <span className="font-pixel-ui text-[10px] whitespace-nowrap">
                {unlocked ? opt.name : `🔒 ${opt.name}`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CreatorModal({
  open,
  config,
  stats,
  shop,
  onChange,
  onSaveAndUse,
  onClose,
}: CreatorModalProps) {
  const [lockedHint, setLockedHint] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(open, dialogRef, onClose);

  if (!open) return null;

  const unlockableCosmetics = [...HAIR_OPTIONS, ...SCARF_OPTIONS, ...OUTFIT_OPTIONS].filter(
    (opt) => Boolean(opt.unlock),
  );
  const lockedItems = unlockableCosmetics.filter((opt) => !isOptionUnlocked(opt, stats));
  const activePerkId = config.perkHeroId ?? 'stride';
  const activePerk =
    HERO_PERK_OPTIONS.find((p) => p.id === activePerkId) ?? HERO_PERK_OPTIONS[0];
  const activeEmoteId = config.emote ?? 'salute';

  const handleGenderChange = (gender: CharacterGender) => {
    const currentIsPreset =
      PRESET_NAMES.male.includes(config.name) || PRESET_NAMES.female.includes(config.name);
    onChange({
      ...config,
      gender,
      name: currentIsPreset ? PRESET_NAMES[gender][0] : config.name,
    });
  };

  const handleSave = () => {
    const normalized = (config.name.trim() || PRESET_NAMES[config.gender][0]).slice(0, 12).toUpperCase();
    if (normalized !== config.name) {
      onChange({ ...config, name: normalized });
    }
    onSaveAndUse();
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-[60] flex items-center justify-center modal-safe-area bg-[#0B0D1A]/75 outline-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="creator-modal-title"
      data-testid="creator-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pixel-panel w-full max-w-lg max-h-full overflow-hidden p-4 sm:p-5 flex flex-col gap-3">
        {/* Pinned Header */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#303A68] pb-2.5 shrink-0">
          <div className="min-w-0">
            <h2
              id="creator-modal-title"
              className="font-pixel-display text-sm sm:text-base text-[#FFE05C] pixel-text-shadow"
            >
              HERO CREATOR
            </h2>
            <p className="font-pixel-ui text-[10px] text-[#78F0A8] mt-0.5 truncate">
              PERK: {activePerk.perk} ({activePerk.name})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Hero Creator"
            className="pixel-icon-btn w-10 h-10 flex items-center justify-center font-pixel-display text-[10px] cursor-pointer shrink-0"
          >
            X
          </button>
        </div>

        {/* Pinned Live Preview + Style & Name so changes stay visible while scrolling swatches */}
        <div className="flex items-center gap-3 bg-[#12162D] border-2 border-[#3A467A] p-2.5 sm:p-3 shrink-0">
          <div className="w-20 h-20 sm:w-24 sm:h-24 bg-[#1D2852] border-2 border-[#5870B8] flex flex-col items-center justify-center shrink-0">
            <CharacterPreviewIcon
              characterId="custom"
              customCharacter={config}
              className="w-14 h-16 sm:w-16 sm:h-18"
            />
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-1.5 sm:gap-2">
            {/* Gender / Style Toggle */}
            <div className="grid grid-cols-2 gap-1.5">
              {(['male', 'female'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={config.gender === g}
                  onClick={() => handleGenderChange(g)}
                  className={`py-1.5 font-pixel-display text-[9px] sm:text-[10px] border-2 cursor-pointer ${
                    config.gender === g
                      ? 'bg-[#293568] border-[#FFE05C] text-[#FFF4A8]'
                      : 'bg-[#141830] border-[#3A467A] text-[#B4C2E8]'
                  }`}
                >
                  {g === 'male' ? 'MALE' : 'FEMALE'}
                </button>
              ))}
            </div>

            {/* Name Input (CSS uppercase avoids caret jump on mid-string edits) */}
            <input
              type="text"
              maxLength={12}
              value={config.name}
              onChange={(e) => onChange({ ...config, name: e.target.value })}
              onBlur={() => {
                const normalized = (config.name.trim() || PRESET_NAMES[config.gender][0])
                  .slice(0, 12)
                  .toUpperCase();
                if (normalized !== config.name) {
                  onChange({ ...config, name: normalized });
                }
              }}
              placeholder="HERO NAME"
              aria-label="Hero Name"
              className="w-full min-w-0 bg-[#0B0E1D] border-2 border-[#4C5C96] px-2.5 py-1.5 font-pixel-display text-xs uppercase text-[#FFFFFF] focus:border-[#FFE05C] focus:outline-none"
            />

            {/* Predefined Names */}
            <div className="flex flex-wrap gap-1">
              {PRESET_NAMES[config.gender].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChange({ ...config, name: preset })}
                  className={`px-1.5 py-0.5 font-pixel-ui text-[9px] sm:text-[10px] border cursor-pointer ${
                    config.name.toUpperCase() === preset
                      ? 'bg-[#293568] border-[#FFE05C] text-[#FFF4A8]'
                      : 'bg-[#171C38] border-[#303A68] text-[#B8C4E4] hover:border-[#F8F6EE]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        {lockedHint && (
          <div className="bg-[#241F3E] border border-[#FFE05C] px-2.5 py-1.5 font-pixel-ui text-[10px] text-[#FFF4A8] shrink-0">
            {lockedHint}
          </div>
        )}

        {/* Scrollable Swatches, Passive Perk, Victory Emote & Unlocks */}
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 pr-0.5">
          {/* Inherited Passive Perk (Hero Creator v2) */}
          <div className="flex flex-col gap-1.5" data-testid="creator-perk-section">
            <span className="font-pixel-display text-[9px] text-[#78F0A8] tracking-wider">
              PASSIVE PERK (INHERIT FROM UNLOCKED HERO)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {HERO_PERK_OPTIONS.map((opt) => {
                const unlocked = isHeroUnlocked(shop, opt.id);
                const selected = activePerkId === opt.id;
                const price = getHeroPrice(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    aria-disabled={!unlocked}
                    data-testid={`creator-perk-${opt.id}`}
                    onClick={() => {
                      if (unlocked) {
                        setLockedHint(null);
                        onChange({ ...config, perkHeroId: opt.id });
                      } else {
                        setLockedHint(
                          `🔒 Unlock ${opt.name} in Pixel Shop (${price}C) to inherit ${opt.perk}`,
                        );
                      }
                    }}
                    className={`px-2 py-1.5 border-2 flex flex-col items-start text-left ${
                      selected
                        ? 'bg-[#1B3444] border-[#78F0A8] text-[#E8FFF2] cursor-pointer'
                        : unlocked
                          ? 'bg-[#12162D] border-[#3A467A] text-[#D8E2FA] hover:border-[#F8F6EE] cursor-pointer'
                          : 'bg-[#0F1224] border-[#2C355C] text-[#98A6CE] cursor-not-allowed'
                    }`}
                  >
                    <span className="font-pixel-display text-[8px] whitespace-nowrap">
                      {unlocked ? opt.perk : `🔒 ${opt.perk}`}
                    </span>
                    <span className="font-pixel-ui text-[9px] text-[#A2B4DC] whitespace-nowrap">
                      {opt.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Victory Emote (Hero Creator v2) */}
          <div className="flex flex-col gap-1.5" data-testid="creator-emote-section">
            <span className="font-pixel-display text-[9px] text-[#78E8FF] tracking-wider">
              VICTORY EMOTE (PLAYS ON BOSS KO)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {EMOTE_OPTIONS.map((em) => {
                const selected = activeEmoteId === em.id;
                return (
                  <button
                    key={em.id}
                    type="button"
                    aria-pressed={selected}
                    data-testid={`creator-emote-${em.id}`}
                    onClick={() => {
                      setLockedHint(null);
                      onChange({ ...config, emote: em.id });
                    }}
                    className={`px-2 py-1.5 border-2 flex items-center justify-center gap-1 cursor-pointer ${
                      selected
                        ? 'bg-[#293568] border-[#FFE05C] text-[#FFF4A8]'
                        : 'bg-[#12162D] border-[#3A467A] text-[#D8E2FA] hover:border-[#F8F6EE]'
                    }`}
                  >
                    <span aria-hidden="true">{em.icon}</span>
                    <span className="font-pixel-ui text-[9px] whitespace-nowrap">{em.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <SwatchSection
            title="SKIN TONE"
            options={SKIN_OPTIONS}
            selectedId={config.skinId}
            stats={stats}
            onSelect={(skinId) => {
              setLockedHint(null);
              onChange({ ...config, skinId });
            }}
            onLockedTap={setLockedHint}
          />
          <SwatchSection
            title="HAIR / CAP"
            options={HAIR_OPTIONS}
            selectedId={config.hairId}
            stats={stats}
            onSelect={(hairId) => {
              setLockedHint(null);
              onChange({ ...config, hairId });
            }}
            onLockedTap={setLockedHint}
          />
          <SwatchSection
            title="SCARF / RIBBON"
            options={SCARF_OPTIONS}
            selectedId={config.scarfId}
            stats={stats}
            onSelect={(scarfId) => {
              setLockedHint(null);
              onChange({ ...config, scarfId });
            }}
            onLockedTap={setLockedHint}
          />
          <SwatchSection
            title="OUTFIT"
            options={OUTFIT_OPTIONS}
            selectedId={config.outfitId}
            stats={stats}
            onSelect={(outfitId) => {
              setLockedHint(null);
              onChange({ ...config, outfitId });
            }}
            onLockedTap={setLockedHint}
          />

          {/* Mission Unlocks Checklist */}
          {lockedItems.length > 0 && (
            <div className="bg-[#12162D] border-2 border-[#303A68] p-2.5 flex flex-col gap-1.5">
              <span className="font-pixel-display text-[9px] text-[#FFE05C]">
                MISSION UNLOCKS ({unlockableCosmetics.length - lockedItems.length}/
                {unlockableCosmetics.length})
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {lockedItems.map((item) => {
                  const rule = item.unlock!;
                  const current = Math.min(stats[rule.stat], rule.target);
                  return (
                    <div
                      key={item.id}
                      className="font-pixel-ui text-[10px] text-[#C4D0EE] flex items-center justify-between gap-2 bg-[#0E1226] px-2 py-1 border border-[#242C50]"
                    >
                      <span className="min-w-0">
                        🔒 <strong className="text-[#F8F6EE]">{item.name}</strong>: {rule.label}
                      </span>
                      <span className="text-[#78E8FF] shrink-0">
                        {current}/{rule.target}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Pinned Save & Equip CTA */}
        <button
          type="button"
          data-testid="save-custom-hero-btn"
          onClick={handleSave}
          className="pixel-btn-primary w-full font-pixel-display text-xs py-3 cursor-pointer shrink-0"
        >
          PLAY AS {(config.name.trim() || 'HERO').slice(0, 12).toUpperCase()}
        </button>
      </div>
    </div>
  );
}
