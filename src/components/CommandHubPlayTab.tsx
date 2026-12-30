import type { DailyProgressState } from '../game/daily';
import { isStageUnlocked, ODYSSEY_STAGES, type OdysseyProgress } from '../game/odyssey';
import type { GameMode } from '../game/types';

const GAME_MODES: { id: GameMode; label: string; desc: string }[] = [
  { id: 'odyssey', label: 'ODYSSEY', desc: '8-World Campaign · Stars & Omega Boss' },
  { id: 'endless', label: 'ENDLESS', desc: 'Classic Runner · Boss & Relics every 90s' },
  { id: 'daily', label: 'DAILY', desc: 'Shared Daily Seed + PB Ghost' },
  { id: 'hardcore', label: 'HARDCORE', desc: '1 HP · 1.25× Speed · 2× Rewards' },
  { id: 'bossRush', label: 'BOSS RUSH', desc: 'Non-stop Boss & Relic Gauntlet' },
];

export interface CommandHubPlayTabProps {
  gameMode: GameMode;
  onSelectGameMode: (mode: GameMode) => void;
  odysseyProgress: OdysseyProgress;
  odysseyRemix: boolean;
  onToggleOdysseyRemix: (next: boolean) => void;
  onSelectOdysseyStage: (stage: number) => void;
  daily: DailyProgressState;
  onClaimDaily: () => void;
  onClose: () => void;
}

export function CommandHubPlayTab({
  gameMode,
  onSelectGameMode,
  odysseyProgress,
  odysseyRemix,
  onToggleOdysseyRemix,
  onSelectOdysseyStage,
  daily,
  onClaimDaily,
  onClose,
}: CommandHubPlayTabProps) {
  return (
    <>
      {/* Modes */}
      <section>
        <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-sky-300 mb-2.5">
          Game Mode
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {GAME_MODES.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectGameMode(m.id)}
              className={`v8-card-lift text-left p-3 rounded-xl border cursor-pointer ${
                idx === GAME_MODES.length - 1 ? 'sm:col-span-2' : ''
              } ${
                gameMode === m.id
                  ? 'border-sky-400 bg-sky-500/20 shadow-[0_0_14px_rgba(56,189,248,0.2)]'
                  : 'border-white/10 bg-white/5 hover:bg-white/10'
              }`}
            >
              <div className="font-pixel-display text-[10px] text-white">{m.label}</div>
              <div className="font-pixel-ui text-[10px] text-slate-300 mt-1">{m.desc}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Odyssey 8-World Campaign Strip */}
      <section>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-[#FFE05C]">
            Odyssey Campaign · 8 Worlds
          </h3>
          <button
            type="button"
            disabled={!odysseyProgress.odysseyPlusUnlocked}
            title={
              odysseyProgress.odysseyPlusUnlocked
                ? 'Toggle Odyssey+ Remix (1.12× speed, 1.5× score)'
                : 'Clear Stage 8 (Omega Eclipse) to unlock Odyssey+ Remix'
            }
            onClick={() => onToggleOdysseyRemix(!odysseyRemix)}
            className={`px-2.5 py-1 rounded-lg font-pixel-display text-[8px] border ${
              !odysseyProgress.odysseyPlusUnlocked
                ? 'border-white/10 bg-white/5 text-slate-500 opacity-60 cursor-not-allowed'
                : odysseyRemix
                  ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200 cursor-pointer'
                  : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 cursor-pointer'
            }`}
          >
            {!odysseyProgress.odysseyPlusUnlocked
              ? '🔒 REMIX+ (STG 8)'
              : odysseyRemix
                ? '⚡ REMIX+ ON'
                : 'REMIX+ OFF'}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {ODYSSEY_STAGES.map((st) => {
            const unlocked = isStageUnlocked(odysseyProgress, st.stage);
            const stars = odysseyProgress.stars[st.stage - 1] ?? 0;
            return (
              <button
                key={st.stage}
                type="button"
                disabled={!unlocked}
                onClick={() => {
                  onSelectOdysseyStage(st.stage);
                  onClose();
                }}
                className={`v8-card-lift p-2.5 rounded-xl border text-left flex flex-col justify-between min-h-[68px] ${
                  unlocked
                    ? 'border-white/15 bg-white/6 hover:border-sky-400 hover:bg-sky-500/15 cursor-pointer'
                    : 'border-white/5 bg-slate-950/50 opacity-45 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-pixel-display text-[8px] text-sky-300">W{st.stage}</span>
                  <span className="text-[11px] text-[#FFE05C]">
                    {'★'.repeat(stars)}
                    {'☆'.repeat(3 - stars)}
                  </span>
                </div>
                <div className="font-pixel-ui text-[10px] text-white font-bold leading-tight mt-1">
                  {st.name}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Daily Missions with Progress Bars */}
      <section className="rounded-xl border border-white/12 bg-white/5 p-3.5">
        <div className="flex items-center justify-between mb-2.5 gap-2">
          <h3 className="font-pixel-display text-[9px] uppercase tracking-widest text-emerald-300">
            Daily Missions · {daily.streakDays}d Streak
          </h3>
          {!daily.claimedToday && (
            <button
              type="button"
              onClick={onClaimDaily}
              className="v8-btn-play px-3 py-1 rounded-lg font-pixel-display text-[8px] cursor-pointer"
            >
              CLAIM STREAK
            </button>
          )}
        </div>
        <div className="space-y-2">
          {daily.missions.map((m) => {
            const pct = Math.max(
              0,
              Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100)),
            );
            return (
              <div
                key={m.id}
                className="bg-slate-950/55 border border-white/8 rounded-xl px-3 py-2 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-pixel-ui text-[11px] text-slate-100">{m.title}</span>
                  <span
                    className={`font-pixel-display text-[8px] shrink-0 ${
                      m.completed ? 'text-emerald-400' : 'text-slate-300'
                    }`}
                  >
                    {m.completed ? 'DONE ✓' : `${m.progress}/${m.target}`}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-[width] duration-200"
                    style={{
                      width: `${pct}%`,
                      background: m.completed
                        ? '#34D399'
                        : 'linear-gradient(90deg, #38BDF8 0%, #FFE05C 100%)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
