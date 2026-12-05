import { useEffect, useState } from 'react';
import {
  BOOSTER_CATALOG,
  CAPE_CATALOG,
  EXTRA_GADGET_SLOT_PRICE,
  GADGET_CATALOG,
  getMaxGadgetSlots,
  HAT_CATALOG,
  HERO_CATALOG,
  isHeroUnlocked,
  PET_CATALOG,
  TRAIL_CATALOG,
  UPGRADE_COSTS,
  type ShopState,
} from '../game/shop';
import { CHARACTER_SPRITES } from '../game/sprites';
import type {
  BoosterId,
  CapeId,
  CharacterId,
  CustomCharacterConfig,
  GadgetId,
  HatId,
  PetId,
  PlayableHeroId,
  TrailId,
} from '../game/types';
import { CharacterPreviewIcon, CoinIcon, PetPreviewIcon } from './PixelIcons';

export type ShopTab = 'gear' | 'wardrobe' | 'gadgets' | 'scores';

interface ShopModalProps {
  open: boolean;
  initialTab?: ShopTab;
  shop: ShopState;
  customCharacter: CustomCharacterConfig;
  activeCharacterId: CharacterId;
  onBuyHero: (id: PlayableHeroId) => void;
  onEquipHero: (id: PlayableHeroId) => void;
  onBuyUpgrade: (key: keyof ShopState['upgrades']) => void;
  onSelectTrail: (id: TrailId) => void;
  onSelectHat: (id: HatId) => void;
  onSelectCape: (id: CapeId) => void;
  onSelectPet: (id: PetId) => void;
  onBuyOrToggleGadget: (id: GadgetId) => void;
  onBuyExtraGadgetSlot: () => void;
  onBuyBooster: (id: BoosterId) => void;
  onToggleArmBooster: (id: BoosterId) => void;
  onClose: () => void;
}

const UPGRADE_META: {
  key: keyof ShopState['upgrades'];
  title: string;
  desc: string;
}[] = [
  { key: 'magnetLevel', title: 'MAGNET TIME', desc: '+1.5s duration per level' },
  { key: 'coinValueLevel', title: 'GOLD VALUE', desc: '+15 base pts per coin' },
  { key: 'powerupFreqLevel', title: 'LUCKY DROPS', desc: 'Faster power-up spawns' },
];

export function ShopModal({
  open,
  initialTab = 'gear',
  shop,
  customCharacter,
  activeCharacterId,
  onBuyHero,
  onEquipHero,
  onBuyUpgrade,
  onSelectTrail,
  onSelectHat,
  onSelectCape,
  onSelectPet,
  onBuyOrToggleGadget,
  onBuyExtraGadgetSlot,
  onBuyBooster,
  onToggleArmBooster,
  onClose,
}: ShopModalProps) {
  const [tab, setTab] = useState<ShopTab>(initialTab);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const unlockableHeroes = HERO_CATALOG.filter((hero) => hero.price > 0);
  const maxGadgetSlots = getMaxGadgetSlots(shop);
  const gadgetSlotsFull = shop.equippedGadgets.length >= maxGadgetSlots;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center modal-safe-area bg-[#0B0D1A]/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shop-modal-title"
      data-testid="shop-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pixel-panel w-full max-w-lg max-h-full overflow-hidden p-4 sm:p-5 flex flex-col gap-3">
        {/* Pinned Header */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#303A68] pb-2.5 shrink-0">
          <div className="flex flex-col gap-1 min-w-0">
            <h2
              id="shop-modal-title"
              className="font-pixel-display text-sm sm:text-base text-[#FFE05C] pixel-text-shadow tracking-wider"
            >
              PIXEL SHOP
            </h2>
            <div className="inline-flex items-center gap-1.5 font-pixel-display text-xs text-[#FFF4A8]">
              <CoinIcon className="w-4 h-4 shrink-0" />
              <span data-testid="shop-coins">{shop.coinsBank.toLocaleString()}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Shop"
            className="pixel-icon-btn w-10 h-10 flex items-center justify-center font-pixel-display text-[10px] cursor-pointer shrink-0"
          >
            X
          </button>
        </div>

        {/* Pinned 4-Tab Bar */}
        <div className="grid grid-cols-4 gap-1.5 shrink-0" role="tablist" aria-label="Shop categories">
          {(
            [
              { id: 'gear', label: 'GEAR' },
              { id: 'wardrobe', label: 'STYLE' },
              { id: 'gadgets', label: 'GADGETS' },
              { id: 'scores', label: 'TOP 5' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`py-2 px-1 font-pixel-display text-[8px] sm:text-[9px] border-2 cursor-pointer truncate ${
                tab === t.id
                  ? 'bg-[#293568] border-[#FFE05C] text-[#FFF4A8]'
                  : 'bg-[#141830] border-[#3A467A] text-[#B4C2E8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Tab Content */}
        <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
          {tab === 'gear' && (
            <div className="flex flex-col gap-3">
              {/* Unlockable Heroes: Sir Pixel, Volt Spark, Terra Golem */}
              <div className="flex flex-col gap-2">
                <span className="font-pixel-display text-[10px] text-[#78E8FF]">UNLOCKABLE HEROES</span>
                {unlockableHeroes.map((hero) => {
                  const unlocked = isHeroUnlocked(shop, hero.id);
                  const equipped = activeCharacterId === hero.id;
                  const canAfford = shop.coinsBank >= hero.price;
                  return (
                    <div
                      key={hero.id}
                      data-testid={`shop-hero-${hero.id}`}
                      className="bg-[#12162D] border-2 border-[#3A467A] p-2.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CharacterPreviewIcon characterId={hero.id} className="w-8 h-9 shrink-0" />
                        <div className="flex flex-col min-w-0">
                          <span
                            className="font-pixel-display text-[10px] sm:text-[11px] truncate"
                            style={{ color: hero.accentColor }}
                          >
                            {hero.name}
                          </span>
                          <span className="font-pixel-ui text-[10px] text-[#B8C4E4]">
                            {hero.perk} · {hero.maxHp} HP
                          </span>
                        </div>
                      </div>

                      {unlocked ? (
                        equipped ? (
                          <span className="font-pixel-display text-[9px] text-[#78F0A8] px-2.5 py-1.5 bg-[#142A26] border border-[#48C878] shrink-0 whitespace-nowrap">
                            EQUIPPED ✓
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onEquipHero(hero.id)}
                            className="pixel-btn-secondary px-3 py-2 font-pixel-display text-[9px] cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            EQUIP
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuyHero(hero.id)}
                          className={`px-3 py-2 font-pixel-display text-[10px] inline-flex items-center gap-1 shrink-0 ${
                            canAfford
                              ? 'pixel-btn-primary cursor-pointer'
                              : 'bg-[#1C213D] border-2 border-[#38426E] text-[#8E9CC6] cursor-not-allowed'
                          }`}
                        >
                          <CoinIcon className="w-3.5 h-3.5" />
                          {hero.price}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Permanent Upgrades */}
              <div className="flex flex-col gap-2">
                <span className="font-pixel-display text-[10px] text-[#E4EAF8]">UPGRADES</span>
                {UPGRADE_META.map((u) => {
                  const lvl = shop.upgrades[u.key];
                  const costs = UPGRADE_COSTS[u.key];
                  const maxed = lvl >= costs.length;
                  const cost = maxed ? 0 : costs[lvl];
                  const canAfford = !maxed && shop.coinsBank >= cost;
                  return (
                    <div
                      key={u.key}
                      className="bg-[#12162D] border-2 border-[#303A68] p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="font-pixel-display text-[10px] text-[#F8F6EE]">
                          {u.title}{' '}
                          <span className="text-[#FFE05C]">LV {lvl}/{costs.length}</span>
                        </span>
                        <span className="font-pixel-ui text-[10px] text-[#B4C2E8]">{u.desc}</span>
                      </div>

                      {maxed ? (
                        <span className="font-pixel-display text-[9px] text-[#78F0A8] shrink-0">
                          MAX ✓
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuyUpgrade(u.key)}
                          className={`px-2.5 py-1.5 font-pixel-display text-[10px] inline-flex items-center gap-1 shrink-0 ${
                            canAfford
                              ? 'pixel-btn-primary cursor-pointer'
                              : 'bg-[#1C213D] border-2 border-[#38426E] text-[#8E9CC6] cursor-not-allowed'
                          }`}
                        >
                          <CoinIcon className="w-3 h-3" />
                          {cost}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Cosmetic Trails */}
              <div className="flex flex-col gap-2">
                <span className="font-pixel-display text-[10px] text-[#E4EAF8]">RUNNER TRAILS</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {TRAIL_CATALOG.map((t) => {
                    const unlocked = shop.unlockedTrails.includes(t.id);
                    const equipped = shop.activeTrail === t.id;
                    const canAfford = shop.coinsBank >= t.price;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={!unlocked && !canAfford}
                        onClick={() => onSelectTrail(t.id)}
                        className={`p-2.5 border-2 flex items-center justify-between gap-2 ${
                          equipped
                            ? 'bg-[#1F2952] border-[#FFE05C] text-[#FFF4A8] cursor-pointer'
                            : unlocked
                              ? 'bg-[#12162D] border-[#4C5C96] text-[#E4EAF8] hover:border-[#F8F6EE] cursor-pointer'
                              : canAfford
                                ? 'bg-[#12162D] border-[#3A467A] text-[#FFE05C] hover:border-[#FFE05C] cursor-pointer'
                                : 'bg-[#12162D] border-[#262E52] text-[#8E9CC6] cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="inline-flex gap-0.5 shrink-0">
                            {t.colors.slice(0, 3).map((c) => (
                              <span
                                key={c}
                                className="w-2 h-2 inline-block"
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </span>
                          <span className="font-pixel-display text-[9px] truncate">{t.name}</span>
                        </div>
                        <span className="font-pixel-ui text-[10px] shrink-0 whitespace-nowrap">
                          {equipped ? 'ON ✓' : unlocked ? 'USE' : `${t.price}C`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'wardrobe' && (
            <div className="flex flex-col gap-3">
              <p className="font-pixel-ui text-[10px] text-[#B8C4E4]">
                Equips onto ANY of the 8 heroes live in-game!
              </p>

              {/* Hats / Headgear */}
              <div className="flex flex-col gap-2">
                <span className="font-pixel-display text-[10px] text-[#FFE05C]">HATS &amp; HEADGEAR</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {HAT_CATALOG.map((h) => {
                    const unlocked = shop.unlockedHats.includes(h.id);
                    const equipped = shop.activeHat === h.id;
                    const canAfford = shop.coinsBank >= h.price;
                    return (
                      <button
                        key={h.id}
                        type="button"
                        disabled={!unlocked && !canAfford}
                        onClick={() => onSelectHat(h.id)}
                        className={`p-2.5 border-2 flex items-center justify-between gap-2 ${
                          equipped
                            ? 'bg-[#1F2952] border-[#FFE05C] text-[#FFF4A8] cursor-pointer'
                            : unlocked
                              ? 'bg-[#12162D] border-[#4C5C96] text-[#E4EAF8] hover:border-[#F8F6EE] cursor-pointer'
                              : canAfford
                                ? 'bg-[#12162D] border-[#3A467A] text-[#FFE05C] hover:border-[#FFE05C] cursor-pointer'
                                : 'bg-[#12162D] border-[#262E52] text-[#8E9CC6] cursor-not-allowed'
                        }`}
                      >
                        <span className="font-pixel-display text-[9px] truncate min-w-0">
                          {h.icon} {h.name}
                        </span>
                        <span className="font-pixel-ui text-[10px] shrink-0 whitespace-nowrap">
                          {equipped ? 'ON ✓' : unlocked ? 'USE' : `${h.price}C`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Capes / Jetpack / Wings */}
              <div className="flex flex-col gap-2">
                <span className="font-pixel-display text-[10px] text-[#FFE05C]">CAPES, JETPACK &amp; WINGS</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CAPE_CATALOG.map((c) => {
                    const unlocked = shop.unlockedCapes.includes(c.id);
                    const equipped = shop.activeCape === c.id;
                    const canAfford = shop.coinsBank >= c.price;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={!unlocked && !canAfford}
                        onClick={() => onSelectCape(c.id)}
                        className={`p-2.5 border-2 flex items-center justify-between gap-2 ${
                          equipped
                            ? 'bg-[#1F2952] border-[#FFE05C] text-[#FFF4A8] cursor-pointer'
                            : unlocked
                              ? 'bg-[#12162D] border-[#4C5C96] text-[#E4EAF8] hover:border-[#F8F6EE] cursor-pointer'
                              : canAfford
                                ? 'bg-[#12162D] border-[#3A467A] text-[#FFE05C] hover:border-[#FFE05C] cursor-pointer'
                                : 'bg-[#12162D] border-[#262E52] text-[#8E9CC6] cursor-not-allowed'
                        }`}
                      >
                        <span className="font-pixel-display text-[9px] truncate min-w-0">
                          {c.icon} {c.name}
                        </span>
                        <span className="font-pixel-ui text-[10px] shrink-0 whitespace-nowrap">
                          {equipped ? 'ON ✓' : unlocked ? 'USE' : `${c.price}C`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pet Companions (all 6 pets + solo) */}
              <div className="flex flex-col gap-2">
                <span className="font-pixel-display text-[10px] text-[#78F0A8]">PET COMPANIONS</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PET_CATALOG.map((pet) => {
                    const unlocked = shop.unlockedPets.includes(pet.id);
                    const equipped = shop.activePet === pet.id;
                    const canAfford = shop.coinsBank >= pet.price;
                    return (
                      <button
                        key={pet.id}
                        type="button"
                        data-testid={`shop-pet-${pet.id}`}
                        disabled={!unlocked && !canAfford}
                        onClick={() => onSelectPet(pet.id)}
                        className={`p-2.5 border-2 flex items-center justify-between gap-2 text-left ${
                          equipped
                            ? 'bg-[#1F2952] border-[#78F0A8] text-[#E8FFF2] cursor-pointer'
                            : unlocked
                              ? 'bg-[#12162D] border-[#4C5C96] text-[#E4EAF8] hover:border-[#F8F6EE] cursor-pointer'
                              : canAfford
                                ? 'bg-[#12162D] border-[#3A467A] text-[#FFE05C] hover:border-[#FFE05C] cursor-pointer'
                                : 'bg-[#12162D] border-[#262E52] text-[#8E9CC6] cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {pet.id !== 'none' ? (
                            <PetPreviewIcon petId={pet.id} className="w-6 h-6 shrink-0" />
                          ) : (
                            <span className="w-6 text-center text-xs shrink-0" aria-hidden="true">
                              {pet.icon}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="font-pixel-display text-[9px] truncate">
                              {pet.name}
                            </div>
                            <div className="font-pixel-ui text-[9px] text-[#B4C2E8] truncate">
                              {pet.desc}
                            </div>
                          </div>
                        </div>
                        <span className="font-pixel-ui text-[10px] shrink-0 whitespace-nowrap">
                          {equipped ? 'ON ✓' : unlocked ? 'USE' : `${pet.price}C`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'gadgets' && (
            <div className="flex flex-col gap-3">
              {/* Permanent Gadgets Header + Extra Slot Unlock */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-pixel-display text-[10px] text-[#78E8FF]">
                  GADGETS ({shop.equippedGadgets.length}/{maxGadgetSlots} ACTIVE)
                </span>
                {!shop.extraGadgetSlot && (
                  <button
                    type="button"
                    disabled={shop.coinsBank < EXTRA_GADGET_SLOT_PRICE}
                    onClick={onBuyExtraGadgetSlot}
                    className={`px-2 py-1 font-pixel-display text-[8px] inline-flex items-center gap-1 ${
                      shop.coinsBank >= EXTRA_GADGET_SLOT_PRICE
                        ? 'pixel-btn-primary cursor-pointer'
                        : 'bg-[#1C213D] border border-[#38426E] text-[#8E9CC6] cursor-not-allowed'
                    }`}
                  >
                    +SLOT #3 ({EXTRA_GADGET_SLOT_PRICE}C)
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                {GADGET_CATALOG.map((g) => {
                  const unlocked = shop.unlockedGadgets.includes(g.id);
                  const equipped = shop.equippedGadgets.includes(g.id);
                  const canAfford = shop.coinsBank >= g.price;
                  return (
                    <div
                      key={g.id}
                      className={`p-2.5 border-2 flex items-center justify-between gap-2 ${
                        equipped
                          ? 'bg-[#1B2A4A] border-[#78F0A8]'
                          : 'bg-[#12162D] border-[#303A68]'
                      }`}
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="font-pixel-display text-[9px] sm:text-[10px] text-[#F8F6EE]">
                          {g.icon} {g.name}
                        </span>
                        <span className="font-pixel-ui text-[10px] text-[#B4C2E8]">{g.desc}</span>
                      </div>

                      {unlocked ? (
                        <button
                          type="button"
                          onClick={() => onBuyOrToggleGadget(g.id)}
                          className={`px-2.5 py-1.5 font-pixel-display text-[9px] border-2 cursor-pointer shrink-0 whitespace-nowrap ${
                            equipped
                              ? 'bg-[#142A26] border-[#48C878] text-[#78F0A8]'
                              : 'bg-[#1E2548] border-[#586AA8] text-[#E4EAF8] hover:border-[#FFE05C]'
                          }`}
                        >
                          {equipped ? 'ON ✓' : gadgetSlotsFull ? 'SWAP' : 'EQUIP'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuyOrToggleGadget(g.id)}
                          className={`px-2.5 py-1.5 font-pixel-display text-[9px] inline-flex items-center gap-1 shrink-0 ${
                            canAfford
                              ? 'pixel-btn-primary cursor-pointer'
                              : 'bg-[#1C213D] border-2 border-[#38426E] text-[#8E9CC6] cursor-not-allowed'
                          }`}
                        >
                          <CoinIcon className="w-3 h-3" />
                          {g.price}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Consumable Pre-Run Boosters */}
              <div className="flex flex-col gap-1.5 pt-1 border-t-2 border-[#303A68]">
                <span className="font-pixel-display text-[10px] text-[#FFE05C]">
                  PRE-RUN BOOSTERS (CONSUMABLE)
                </span>
                {BOOSTER_CATALOG.map((b) => {
                  const count = shop.boosters[b.id] ?? 0;
                  const armed = shop.armedBoosters.includes(b.id) && count > 0;
                  const canAfford = shop.coinsBank >= b.price;
                  return (
                    <div
                      key={b.id}
                      className={`p-2 border-2 flex items-center justify-between gap-2 ${
                        armed ? 'bg-[#262044] border-[#FFE05C]' : 'bg-[#12162D] border-[#303A68]'
                      }`}
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="font-pixel-display text-[9px] text-[#F8F6EE]">
                          {b.icon} {b.name}{' '}
                          <span className="text-[#78E8FF]">x{count}</span>
                        </span>
                        <span className="font-pixel-ui text-[10px] text-[#B4C2E8]">{b.desc}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {count > 0 && (
                          <button
                            type="button"
                            onClick={() => onToggleArmBooster(b.id)}
                            className={`px-2 py-1.5 font-pixel-display text-[8px] border-2 cursor-pointer ${
                              armed
                                ? 'bg-[#FFE05C] border-[#FFF8C8] text-[#141220]'
                                : 'bg-[#1E2548] border-[#586AA8] text-[#E4EAF8]'
                            }`}
                          >
                            {armed ? 'ARMED' : 'USE'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuyBooster(b.id)}
                          aria-label={`Buy ${b.name} for ${b.price} coins`}
                          className={`px-2 py-1.5 font-pixel-display text-[9px] inline-flex items-center gap-1 ${
                            canAfford
                              ? 'pixel-btn-primary cursor-pointer'
                              : 'bg-[#1C213D] border-2 border-[#38426E] text-[#8E9CC6] cursor-not-allowed'
                          }`}
                        >
                          <CoinIcon className="w-3 h-3" />
                          {b.price}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'scores' && (
            /* Local Top-5 Leaderboard */
            <div className="flex flex-col gap-2">
              {shop.leaderboard.length === 0 ? (
                <p className="font-pixel-ui text-xs text-[#B4C2E8] text-center py-6">
                  Finish a run to record your Top 5 high scores!
                </p>
              ) : (
                shop.leaderboard.map((entry, idx) => (
                  <div
                    key={`${entry.score}-${entry.distance}-${idx}`}
                    className="bg-[#12162D] border-2 border-[#303A68] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="font-pixel-display text-xs text-[#FFE05C] w-5 shrink-0">
                        #{idx + 1}
                      </span>
                      <CharacterPreviewIcon
                        characterId={entry.characterId}
                        customCharacter={entry.characterId === 'custom' ? customCharacter : undefined}
                        className="w-6 h-7 shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="font-pixel-display text-xs text-[#FFFFFF] truncate">
                          {Math.round(entry.score).toLocaleString()}
                        </span>
                        <span className="font-pixel-ui text-[10px] text-[#B4C2E8] truncate">
                          {Math.round(entry.distance).toLocaleString()}M ·{' '}
                          {entry.characterId === 'custom'
                            ? customCharacter.name
                            : (CHARACTER_SPRITES[entry.characterId]?.name ??
                              entry.characterId.toUpperCase())}
                        </span>
                      </div>
                    </div>
                    <span className="font-pixel-ui text-[10px] text-[#9AA8D0] shrink-0 whitespace-nowrap">
                      {entry.dateKey}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
