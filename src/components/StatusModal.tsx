import { useEffect, useRef, useState } from 'react';
import type { AchievementDef } from '../game/achievements';
import type { ColorOption } from '../game/creator';
import type { DailyMission } from '../game/daily';
import { renderRunCardToCanvas, saveRunCardPng, shareRunCardPng } from '../game/runCard';
import type { CapeId, CustomCharacterConfig, GameMode, HatId, HudSnapshot, PetId } from '../game/types';
import { CoinIcon } from './PixelIcons';

function formatGameModeLabel(mode: GameMode): string {
  switch (mode) {
    case 'hardcore':
      return 'HARDCORE 2X';
    case 'bossRush':
      return 'BOSS RUSH';
    case 'daily':
      return 'DAILY SEED';
    default:
      return 'ENDLESS';
  }
}

interface StatusModalProps {
  hud: HudSnapshot;
  customCharacter: CustomCharacterConfig;
  hatId: HatId;
  capeId: CapeId;
  petId: PetId;
  hasGoldenTouch: boolean;
  showTouchControls: boolean;
  onToggleTouchControls: () => void;
  newlyCompletedMissions: DailyMission[];
  newlyUnlockedCosmetics: ColorOption[];
  newlyUnlockedTrophies: AchievementDef[];
  completedMissions: number;
  totalMissions: number;
  runCardOpen: boolean;
  onRunCardOpenChange: (open: boolean) => void;
  onOpenDaily: () => void;
  onOpenTrophy: () => void;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function StatusModal({
  hud,
  customCharacter,
  hatId,
  capeId,
  petId,
  hasGoldenTouch,
  showTouchControls,
  onToggleTouchControls,
  newlyCompletedMissions,
  newlyUnlockedCosmetics,
  newlyUnlockedTrophies,
  completedMissions,
  totalMissions,
  runCardOpen,
  onRunCardOpenChange,
  onOpenDaily,
  onOpenTrophy,
  onResume,
  onRestart,
  onTitle,
}: StatusModalProps) {
  const showCard = runCardOpen;
  const setShowCard = onRunCardOpenChange;
  const [cardStatus, setCardStatus] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const cardCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const isGameOver = hud.phase === 'gameover';
  const summary = hud.finalRun ?? {
    score: hud.score,
    bestScore: hud.bestScore,
    distance: hud.distance,
    coins: hud.coins,
    stomps: 0,
    bossesDefeated: 0,
    gameMode: hud.gameMode,
    zoneName: hud.zoneName,
    zoneIndex: hud.zoneIndex,
    level: hud.level,
    isNewBest: false,
  };

  useEffect(() => {
    if (!isGameOver) {
      onRunCardOpenChange(false);
      setCardStatus(null);
      setCardBusy(false);
    }
  }, [isGameOver, onRunCardOpenChange]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!showCard || !cardCanvasRef.current) return;
    let active = true;
    const draw = () => {
      if (!active || !cardCanvasRef.current) return;
      renderRunCardToCanvas(cardCanvasRef.current, {
        summary,
        characterId: hud.characterId,
        customCharacter,
        hatId,
        capeId,
        petId,
      });
    };
    draw();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(draw);
    }
    return () => {
      active = false;
    };
  }, [showCard, summary, hud.characterId, customCharacter, hatId, capeId, petId]);

  if (hud.phase !== 'paused' && hud.phase !== 'gameover') {
    return null;
  }

  const flashCardStatus = (message: string) => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setCardStatus(message);
    statusTimerRef.current = window.setTimeout(() => {
      setCardStatus(null);
      statusTimerRef.current = null;
    }, 2400);
  };

  const handleSaveCardPng = async () => {
    if (!cardCanvasRef.current || cardBusy) return;
    setCardBusy(true);
    try {
      const result = await saveRunCardPng(cardCanvasRef.current, summary);
      if (result.status) flashCardStatus(result.status);
    } finally {
      setCardBusy(false);
    }
  };

  const handleShareCardPng = async () => {
    if (!cardCanvasRef.current || cardBusy) return;
    setCardBusy(true);
    try {
      const result = await shareRunCardPng(cardCanvasRef.current, summary);
      if (result.status) flashCardStatus(result.status);
    } finally {
      setCardBusy(false);
    }
  };

  if (isGameOver && showCard) {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center modal-safe-area bg-[#0B0D1A]/80"
        role="dialog"
        aria-modal="true"
        aria-label="Shareable Run Card"
        data-testid="run-card-modal"
        onClick={(e) => {
          if (e.target === e.currentTarget) setShowCard(false);
        }}
      >
        <div className="pixel-panel w-full max-w-sm max-h-full overflow-hidden p-3 sm:p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <span className="font-pixel-display text-[10px] text-[#FFE05C] tracking-wider">
              RUN CARD
            </span>
            <button
              type="button"
              onClick={() => setShowCard(false)}
              aria-label="Close Run Card"
              className="pixel-icon-btn w-10 h-10 flex items-center justify-center font-pixel-display text-[10px] cursor-pointer shrink-0"
            >
              X
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center gap-2.5">
            <canvas
              ref={cardCanvasRef}
              role="img"
              aria-label={`Pixel Stride Run Card — Score ${Math.round(summary.score).toLocaleString()}, Level ${summary.level}`}
              className="max-h-[56dvh] max-w-full w-auto h-auto border-2 border-[#121324] shadow-[0_6px_0_#0A0C18]"
              style={{ imageRendering: 'pixelated' }}
            />
            {cardStatus && (
              <span className="font-pixel-display text-[9px] text-[#78F0A8] text-center">{cardStatus}</span>
            )}
          </div>
          <div className="w-full flex flex-col items-center gap-2 shrink-0">
            <div className="w-full grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={cardBusy}
                onClick={(e) => {
                  e.currentTarget.blur();
                  void handleShareCardPng();
                }}
                className="pixel-btn-primary py-2.5 px-2 font-pixel-display text-[9px] sm:text-[10px] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                📤 SHARE PNG
              </button>
              <button
                type="button"
                disabled={cardBusy}
                onClick={(e) => {
                  e.currentTarget.blur();
                  void handleSaveCardPng();
                }}
                className="pixel-btn-secondary py-2.5 px-2 font-pixel-display text-[9px] sm:text-[10px] text-[#FFE05C] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                ⬇ SAVE PNG
              </button>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setShowCard(false);
              }}
              className="font-pixel-ui text-[11px] text-[#B8C4E4] underline underline-offset-4 cursor-pointer hover:text-[#FFFFFF]"
            >
              ← BACK TO SUMMARY
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hardcoreMult = summary.gameMode === 'hardcore' ? 2 : 1;
  const goldenMult = hasGoldenTouch ? 1.25 : 1;
  const totalCoinMult = hardcoreMult * goldenMult;
  const bankedCoins = Math.ceil(summary.coins * totalCoinMult);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center modal-safe-area bg-[#0B0D1A]/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
      data-testid={isGameOver ? 'gameover-modal' : 'pause-modal'}
      onClick={(e) => {
        if (!isGameOver && e.target === e.currentTarget) onResume();
      }}
    >
      <div className="pixel-panel w-full max-w-md max-h-full overflow-y-auto p-5 sm:p-7 flex flex-col items-center text-center gap-4 sm:gap-5">
        <div className="flex flex-col items-center gap-2">
          <h2
            id="status-modal-title"
            className={`font-pixel-display text-xl sm:text-2xl tracking-wider pixel-text-shadow ${
              isGameOver ? 'text-[#FF6878]' : 'text-[#FFE05C]'
            }`}
          >
            {isGameOver ? 'RUN OVER' : 'PAUSED'}
          </h2>

          {isGameOver && summary.isNewBest && (
            <p className="font-pixel-ui text-xs text-[#78F0A8] tracking-widest">
              NEW HIGH SCORE!
            </p>
          )}
          <p className="font-pixel-ui text-xs text-[#B8C4E4] tracking-wider">
            LV {summary.level} · {summary.zoneName}
            {summary.gameMode !== 'endless' ? ` · ${formatGameModeLabel(summary.gameMode)}` : ''}
          </p>
        </div>

        {/* Clean 3-stat tabular readout grid */}
        <div className="w-full grid grid-cols-3 gap-2 sm:gap-3 py-3 border-y-2 border-[#303A68]">
          <div className="flex flex-col items-center gap-1 min-w-0">
            <span className="font-pixel-ui text-[10px] text-[#A2B0D8] tracking-widest">SCORE</span>
            <span
              className="font-pixel-display text-[11px] sm:text-sm text-[#FFFFFF] tabular-nums truncate max-w-full"
              data-testid="modal-score"
            >
              {Math.round(summary.score).toLocaleString()}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1 min-w-0">
            <span className="font-pixel-ui text-[10px] text-[#A2B0D8] tracking-widest">BEST</span>
            <span className="font-pixel-display text-[11px] sm:text-sm text-[#FFE05C] tabular-nums truncate max-w-full">
              {Math.round(summary.bestScore).toLocaleString()}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1 min-w-0">
            <span className="font-pixel-ui text-[10px] text-[#A2B0D8] tracking-widest">DIST</span>
            <span className="font-pixel-display text-[11px] sm:text-sm text-[#78E8FF] tabular-nums truncate max-w-full">
              {Math.round(summary.distance).toLocaleString()}M
            </span>
          </div>
        </div>

        {isGameOver && (
          <div className="w-full flex flex-col items-center gap-2.5">
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-pixel-ui text-xs text-[#E4EAF8]">
              <span className="inline-flex items-center gap-1.5">
                <CoinIcon className="w-4 h-4" />
                {summary.coins} COINS
                {totalCoinMult > 1 && bankedCoins > summary.coins && (
                  <span className="text-[#FFE05C]">(+{bankedCoins} BANKED)</span>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span>{summary.stomps} STOMPS</span>
              {summary.bossesDefeated > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#FFE05C]">🐉 {summary.bossesDefeated} BOSS KO</span>
                </>
              )}
            </div>

            <button
              type="button"
              data-testid="open-run-card-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                setShowCard(true);
              }}
              className="px-3.5 py-2 font-pixel-display text-[9px] sm:text-[10px] bg-[#1F2952] border-2 border-[#78E8FF] text-[#E8FCFF] hover:border-[#FFE05C] cursor-pointer"
            >
              🃏 VIEW &amp; SHARE RUN CARD
            </button>

            {newlyUnlockedTrophies.length > 0 && (
              <div className="w-full bg-[#2A1B38] border-2 border-[#FFE05C] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[10px] text-[#FFE05C]">
                  🏆 TROPHY UNLOCKED!
                </span>
                {newlyUnlockedTrophies.map((t) => (
                  <span key={t.id} className="font-pixel-ui text-[11px] text-[#FFF4A8]">
                    {t.icon} {t.title} (+{t.rewardCoins}C)
                  </span>
                ))}
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenTrophy();
                  }}
                  className="mt-1 font-pixel-ui text-[10px] text-[#78F0A8] underline underline-offset-4 cursor-pointer"
                >
                  CLAIM IN TROPHY ROOM
                </button>
              </div>
            )}

            {newlyCompletedMissions.length > 0 && (
              <div className="w-full bg-[#142A26] border-2 border-[#48C878] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[10px] text-[#78F0A8]">
                  MISSION COMPLETE!
                </span>
                {newlyCompletedMissions.map((m) => (
                  <span key={m.id} className="font-pixel-ui text-[11px] text-[#E6FFF0]">
                    ✓ {m.title} (+{m.rewardPoints} PTS)
                  </span>
                ))}
              </div>
            )}

            {newlyUnlockedCosmetics.length > 0 && (
              <div className="w-full bg-[#241F3E] border-2 border-[#FFE05C] p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[10px] text-[#FFE05C]">
                  HERO STYLE UNLOCKED!
                </span>
                {newlyUnlockedCosmetics.map((c) => (
                  <span key={c.id} className="font-pixel-ui text-[11px] text-[#FFF4A8]">
                    ★ {c.name} (Available in Hero Creator)
                  </span>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenDaily();
              }}
              className="font-pixel-ui text-[11px] text-[#FFE05C] underline underline-offset-4 cursor-pointer hover:text-[#FFF4A8]"
            >
              DAILY MISSIONS: {completedMissions}/{totalMissions} — VIEW
            </button>
          </div>
        )}

        {!isGameOver && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTouchControls();
            }}
            className="px-3 py-1.5 font-pixel-display text-[9px] bg-[#141A36] border-2 border-[#4C5C96] text-[#D8E2FA] hover:border-[#FFE05C] cursor-pointer"
          >
            TOUCH BUTTONS: {showTouchControls ? 'ON' : 'OFF'}
          </button>
        )}

        <div className="w-full flex flex-wrap items-center justify-center gap-3 pt-1">
          {!isGameOver && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="pixel-btn-primary font-pixel-display text-xs px-5 py-3 cursor-pointer"
            >
              RESUME
            </button>
          )}

          <button
            type="button"
            data-testid="modal-restart"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className={`${
              isGameOver ? 'pixel-btn-primary' : 'pixel-btn-secondary'
            } font-pixel-display text-xs px-5 py-3 cursor-pointer`}
          >
            {isGameOver ? 'TRY AGAIN' : 'RESTART'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            className="pixel-btn-secondary font-pixel-display text-xs px-5 py-3 cursor-pointer"
          >
            TITLE
          </button>
        </div>
      </div>
    </div>
  );
}
