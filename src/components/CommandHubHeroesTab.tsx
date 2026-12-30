import { ACHIEVEMENTS_CATALOG, type AchievementsStorageState } from '../game/achievements';
import { buildCustomSpriteSet } from '../game/creator';
import {
  CAPE_CATALOG,
  EXTRA_GADGET_SLOT_PRICE,
  GADGET_CATALOG,
  getHeroPrice,
  HAT_CATALOG,
  PET_CATALOG,
  TRAIL_CATALOG,
  UPGRADE_COSTS,
  type ShopState,
} from '../game/shop';
import { CHARACTER_SPRITES } from '../game/sprites';
import type {
  CapeId,
  CharacterId,
  CustomCharacterConfig,
  GadgetId,
  HatId,
  PetId,
  TrailId,
} from '../game/types';
import { CharacterPreviewIcon, PetPreviewIcon } from './PixelIcons';

const HERO_IDS: CharacterId[] = [
  'stride',
  'lily',
  'knight',
  'ninja',
  'astro',
  'volt',
  'golem',
  'custom',
];

const UPGRADE_ITEMS = [
  { key: 'magnetLevel', name: 'MAGNET DURATION' },
  { key: 'coinValueLevel', name: 'COIN VALUE' },
  { key: 'powerupFreqLevel', name: 'POWER-UP FREQUENCY' },
] as const;

export interface CommandHubHeroesTabProps {
  shop: ShopState;
  activeCharacterId: CharacterId;
  customCharacter?: CustomCharacterConfig;
  onSelectHero: (id: CharacterId) => void;
  onBuyHero: (id: CharacterId) => void;
  onOpenCreator?: () => void;
  onBuyUpgrade: (key: 'magnetLevel' | 'coinValueLevel' | 'powerupFreqLevel') => void;
  onSelectHat: (id: HatId) => void;
  onSelectCape: (id: CapeId) => void;
  onSelectPet: (id: PetId) => void;
  onSelectTrail: (id: TrailId) => void;
  onBuyOrToggleGadget: (id: GadgetId) => void;
  onBuyExtraGadgetSlot?: () => void;
  achievements: AchievementsStorageState;
  onClaimAchievement: (id: string) => void;
  onClose: () => void;
}

export function CommandHubHeroesTab({
  shop,
  activeCharacterId,
  customCharacter,
  onSelectHero,
  onBuyHero,
  onOpenCreator,
  onBuyUpgrade,
  onSelectHat,
  onSelectCape,
  onSelectPet,
  onSelectTrail,
  onBuyOrToggleGadget,
  onBuyExtraGadgetSlot,
  achievements,
  onClaimAchievement,
  onClose,
}: CommandHubHeroesTabProps) {
  return (
    <>
      {/* Heroes Roster with Crisp Pixel Sprites — single source of truth from CHARACTER_SPRITES */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-sky-300">
            Heroes Roster
          </h3>
          {onOpenCreator && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCreator();
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/50 font-pixel-display text-[8px] text-[#FFE05C] cursor-pointer"
            >
              🎨 HERO CREATOR
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {HERO_IDS.map((heroId) => {
            const price = getHeroPrice(heroId);
            const unlocked =
              heroId === 'custom' || price === 0 || shop.unlockedCharacters.includes(heroId);
            const equipped = activeCharacterId === heroId;
            const spriteInfo =
              heroId === 'custom' && customCharacter
                ? buildCustomSpriteSet(customCharacter)
                : heroId === 'custom'
                  ? { name: 'CUSTOM', perk: 'CUSTOM HERO CREATOR' }
                  : (CHARACTER_SPRITES[heroId] ?? CHARACTER_SPRITES.stride);
            return (
              <button
                key={heroId}
                type="button"
                onClick={() => {
                  if (heroId === 'custom' && equipped && onOpenCreator) {
                    onClose();
                    onOpenCreator();
                  } else if (unlocked) {
                    onSelectHero(heroId);
                  } else {
                    onBuyHero(heroId);
                  }
                }}
                className={`v8-card-lift p-2.5 rounded-xl border text-left flex flex-col gap-1.5 cursor-pointer ${
                  equipped
                    ? 'border-[#FFE05C] bg-amber-400/15 shadow-[0_0_14px_rgba(255,224,92,0.2)]'
                    : 'border-white/12 bg-white/5 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="w-9 h-9 rounded-lg bg-slate-950/75 border border-white/10 flex items-center justify-center shrink-0">
                    <CharacterPreviewIcon
                      characterId={heroId}
                      customCharacter={heroId === 'custom' ? customCharacter : undefined}
                      className={`w-6 h-7 ${unlocked ? '' : 'opacity-60'}`}
                    />
                  </div>
                  <span
                    className={`font-pixel-display text-[7px] px-1.5 py-0.5 rounded ${
                      equipped
                        ? 'bg-[#FFE05C] text-slate-950'
                        : unlocked
                          ? 'bg-white/10 text-sky-200'
                          : 'bg-amber-500/20 text-[#FFE05C]'
                    }`}
                  >
                    {equipped ? 'ACTIVE' : unlocked ? 'EQUIP' : `${price}C`}
                  </span>
                </div>
                <div className="font-pixel-display text-[9px] text-white">{spriteInfo.name}</div>
                <div className="font-pixel-ui text-[9px] text-slate-300 leading-tight">
                  {spriteInfo.perk}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Core Upgrades & Gadgets */}
      <section>
        <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-[#FFE05C] mb-2.5">
          Upgrades &amp; Gadgets
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {UPGRADE_ITEMS.map((u) => {
            const level = shop.upgrades[u.key] ?? 0;
            const costs = UPGRADE_COSTS[u.key];
            const maxed = level >= costs.length;
            const cost = costs[level] ?? 0;
            return (
              <button
                key={u.key}
                type="button"
                disabled={maxed}
                onClick={() => onBuyUpgrade(u.key)}
                className="v8-card-lift flex items-center justify-between p-2.5 rounded-xl border border-white/12 bg-white/5 hover:bg-white/10 text-left disabled:opacity-50 cursor-pointer"
              >
                <div>
                  <div className="font-pixel-display text-[9px] text-white">{u.name}</div>
                  <div className="font-pixel-ui text-[10px] text-slate-400 mt-0.5">
                    Lv {level}/{costs.length}
                  </div>
                </div>
                <span className="font-pixel-display text-[9px] text-[#FFE05C]">
                  {maxed ? 'MAX' : `${cost}C`}
                </span>
              </button>
            );
          })}
          {GADGET_CATALOG.map((g) => {
            const owned = shop.unlockedGadgets.includes(g.id);
            const equipped = shop.equippedGadgets.includes(g.id);
            const affordable = owned || shop.coinsBank >= g.price;
            return (
              <button
                key={g.id}
                type="button"
                disabled={!affordable}
                onClick={() => onBuyOrToggleGadget(g.id)}
                className={`v8-card-lift flex items-center justify-between p-2.5 rounded-xl border text-left ${
                  equipped
                    ? 'border-emerald-400 bg-emerald-500/15 cursor-pointer'
                    : affordable
                      ? 'border-white/12 bg-white/5 hover:bg-white/10 cursor-pointer'
                      : 'border-white/8 bg-white/3 opacity-55 cursor-not-allowed'
                }`}
              >
                <div>
                  <div className="font-pixel-display text-[9px] text-white">{g.name}</div>
                  <div className="font-pixel-ui text-[10px] text-slate-300 mt-0.5">{g.desc}</div>
                </div>
                <span className="font-pixel-display text-[8px] text-[#FFE05C] shrink-0 ml-2">
                  {equipped ? 'ON' : owned ? 'EQUIP' : `🔒 ${g.price}C`}
                </span>
              </button>
            );
          })}
          {onBuyExtraGadgetSlot && (
            <button
              type="button"
              disabled={shop.extraGadgetSlot || shop.coinsBank < EXTRA_GADGET_SLOT_PRICE}
              onClick={onBuyExtraGadgetSlot}
              className={`v8-card-lift flex items-center justify-between p-2.5 rounded-xl border text-left ${
                shop.extraGadgetSlot
                  ? 'border-emerald-400/60 bg-emerald-500/10 opacity-75 cursor-default'
                  : shop.coinsBank >= EXTRA_GADGET_SLOT_PRICE
                    ? 'border-amber-400/45 bg-amber-500/10 hover:bg-amber-500/20 cursor-pointer'
                    : 'border-white/8 bg-white/3 opacity-55 cursor-not-allowed'
              }`}
            >
              <div>
                <div className="font-pixel-display text-[9px] text-white">3RD GADGET SLOT</div>
                <div className="font-pixel-ui text-[10px] text-slate-300 mt-0.5">
                  Equip up to 3 gadgets at once
                </div>
              </div>
              <span className="font-pixel-display text-[8px] text-[#FFE05C] shrink-0 ml-2">
                {shop.extraGadgetSlot ? 'OWNED' : `🔒 ${EXTRA_GADGET_SLOT_PRICE}C`}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Quick Style & Pets */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-white/12 bg-white/5 p-3">
          <div className="font-pixel-display text-[8px] uppercase text-slate-300 mb-2">
            Hats &amp; Capes
          </div>
          <div className="flex flex-wrap gap-1.5">
            {HAT_CATALOG.map((hat) => {
              const owned = shop.unlockedHats.includes(hat.id);
              const active = shop.activeHat === hat.id;
              const affordable = owned || shop.coinsBank >= hat.price;
              return (
                <button
                  key={hat.id}
                  type="button"
                  disabled={!affordable}
                  title={owned ? hat.name : `Unlock ${hat.name} for ${hat.price} coins`}
                  onClick={() => onSelectHat(hat.id)}
                  className={`px-2 py-1 rounded-lg font-pixel-ui text-[10px] ${
                    active
                      ? 'bg-sky-400 text-slate-950 font-bold cursor-pointer'
                      : owned
                        ? 'bg-white/10 text-slate-200 hover:bg-white/18 cursor-pointer'
                        : affordable
                          ? 'bg-amber-500/15 border border-amber-400/35 text-amber-100 hover:bg-amber-500/25 cursor-pointer'
                          : 'bg-white/5 text-slate-400 opacity-55 cursor-not-allowed'
                  }`}
                >
                  {hat.name}
                  {!owned && <span className="ml-1 text-[#FFE05C]">🔒{hat.price}C</span>}
                </button>
              );
            })}
            {CAPE_CATALOG.map((cape) => {
              const owned = shop.unlockedCapes.includes(cape.id);
              const active = shop.activeCape === cape.id;
              const affordable = owned || shop.coinsBank >= cape.price;
              return (
                <button
                  key={cape.id}
                  type="button"
                  disabled={!affordable}
                  title={owned ? cape.name : `Unlock ${cape.name} for ${cape.price} coins`}
                  onClick={() => onSelectCape(cape.id)}
                  className={`px-2 py-1 rounded-lg font-pixel-ui text-[10px] ${
                    active
                      ? 'bg-fuchsia-400 text-slate-950 font-bold cursor-pointer'
                      : owned
                        ? 'bg-white/10 text-slate-200 hover:bg-white/18 cursor-pointer'
                        : affordable
                          ? 'bg-amber-500/15 border border-amber-400/35 text-amber-100 hover:bg-amber-500/25 cursor-pointer'
                          : 'bg-white/5 text-slate-400 opacity-55 cursor-not-allowed'
                  }`}
                >
                  {cape.name}
                  {!owned && <span className="ml-1 text-[#FFE05C]">🔒{cape.price}C</span>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="rounded-xl border border-white/12 bg-white/5 p-3">
          <div className="font-pixel-display text-[8px] uppercase text-slate-300 mb-2">
            Pets &amp; Trails
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PET_CATALOG.map((pet) => {
              const owned = shop.unlockedPets.includes(pet.id);
              const active = shop.activePet === pet.id;
              const affordable = owned || shop.coinsBank >= pet.price;
              return (
                <button
                  key={pet.id}
                  type="button"
                  disabled={!affordable}
                  title={
                    owned
                      ? `${pet.name} — ${pet.desc}`
                      : `Unlock ${pet.name} (${pet.desc}) for ${pet.price} coins`
                  }
                  onClick={() => onSelectPet(pet.id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-pixel-ui text-[10px] ${
                    active
                      ? 'bg-emerald-400 text-slate-950 font-bold cursor-pointer'
                      : owned
                        ? 'bg-white/10 text-slate-200 hover:bg-white/18 cursor-pointer'
                        : affordable
                          ? 'bg-amber-500/15 border border-amber-400/35 text-amber-100 hover:bg-amber-500/25 cursor-pointer'
                          : 'bg-white/5 text-slate-400 opacity-55 cursor-not-allowed'
                  }`}
                >
                  {pet.id !== 'none' && (
                    <PetPreviewIcon petId={pet.id} className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{pet.name}</span>
                  {!owned && <span className="text-[#FFE05C]">🔒{pet.price}C</span>}
                </button>
              );
            })}
            {TRAIL_CATALOG.map((tr) => {
              const owned = shop.unlockedTrails.includes(tr.id);
              const active = shop.activeTrail === tr.id;
              const affordable = owned || shop.coinsBank >= tr.price;
              return (
                <button
                  key={tr.id}
                  type="button"
                  disabled={!affordable}
                  title={owned ? tr.name : `Unlock ${tr.name} trail for ${tr.price} coins`}
                  onClick={() => onSelectTrail(tr.id)}
                  className={`px-2 py-1 rounded-lg font-pixel-ui text-[10px] ${
                    active
                      ? 'bg-amber-400 text-slate-950 font-bold cursor-pointer'
                      : owned
                        ? 'bg-white/10 text-slate-200 hover:bg-white/18 cursor-pointer'
                        : affordable
                          ? 'bg-amber-500/15 border border-amber-400/35 text-amber-100 hover:bg-amber-500/25 cursor-pointer'
                          : 'bg-white/5 text-slate-400 opacity-55 cursor-not-allowed'
                  }`}
                >
                  {tr.name}
                  {!owned && <span className="ml-1 text-[#FFE05C]">🔒{tr.price}C</span>}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Trophies */}
      <section>
        <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-[#FFE05C] mb-2">
          Trophies ({achievements.unlockedIds.length}/{ACHIEVEMENTS_CATALOG.length})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
          {ACHIEVEMENTS_CATALOG.map((ach) => {
            const unlocked = achievements.unlockedIds.includes(ach.id);
            const claimed = achievements.claimedIds.includes(ach.id);
            return (
              <div
                key={ach.id}
                className={`flex items-center justify-between p-2.5 rounded-xl border text-xs ${
                  unlocked
                    ? 'border-amber-400/45 bg-amber-500/12'
                    : 'border-white/8 bg-slate-950/45 opacity-60'
                }`}
              >
                <div>
                  <div className="font-pixel-display text-[8px] text-white">{ach.title}</div>
                  <div className="font-pixel-ui text-[10px] text-slate-300 mt-0.5">{ach.desc}</div>
                </div>
                {unlocked && !claimed ? (
                  <button
                    type="button"
                    onClick={() => onClaimAchievement(ach.id)}
                    className="px-2.5 py-1 rounded-lg bg-[#FFE05C] text-slate-950 font-pixel-display text-[8px] cursor-pointer shrink-0"
                  >
                    +{ach.rewardCoins}C
                  </button>
                ) : (
                  <span className="font-pixel-display text-[8px] text-slate-400 shrink-0 ml-2">
                    {claimed ? '✓' : 'LOCKED'}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
