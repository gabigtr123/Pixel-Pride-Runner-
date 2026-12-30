import { useEffect, useRef, useState } from 'react';
import type { AchievementDef } from '../game/achievements';
import { JUKEBOX_TRACKS } from '../game/audio';
import { encodeChallengeCode } from '../game/challenge';
import type { ColorOption } from '../game/creator';
import type { DailyMission } from '../game/daily';
import { getRelicDef } from '../game/relics';
import { renderRunCardToCanvas, saveRunCardPng, shareRunCardPng } from '../game/runCard';
import type {
  CapeId,
  CustomCharacterConfig,
  GameMode,
  HatId,
  HudSnapshot,
  MusicTrackId,
  PetId,
} from '../game/types';
import { CoinIcon, StarCoinIcon } from './PixelIcons';
import { useDialogFocus } from './useDialogFocus';

function formatGameModeLabel(mode: GameMode): string {
  switch (mode) {
    case 'hardcore':
      return 'HARDCORE 2X';
    case 'bossRush':
      return 'BOSS RUSH';
    case 'daily':
      return 'DAILY SEED';
    case 'odyssey':
      return 'ODYSSEY';
    case 'endless':
      return 'ENDLESS';
  }
}

function computeRunRank(
  score: number,
  bossesDefeated: number,
  omegaDefeated: boolean,
  isOdysseyCleared: boolean,
): { grade: 'S+' | 'S' | 'A' | 'B' | 'C'; label: string; color: string; bg: string } {
  if (omegaDefeated || score >= 12000 || bossesDefeated >= 3) {
    return {
      grade: 'S+',
      label: 'APEX LEGEND',
      color: '#FFE05C',
      bg: 'rgba(255, 224, 92, 0.16)',
    };
  }
  if (isOdysseyCleared || score >= 6000 || bossesDefeated >= 2) {
    return {
      grade: 'S',
      label: 'STELLAR RUN',
      color: '#FFE878',
      bg: 'rgba(255, 232, 120, 0.14)',
    };
  }
  if (score >= 2800 || bossesDefeated >= 1) {
    return {
      grade: 'A',
      label: 'ACE RUNNER',
      color: '#78F0FF',
      bg: 'rgba(120, 240, 255, 0.14)',
    };
  }
  if (score >= 1000) {
    return {
      grade: 'B',
      label: 'SOLID STRIDE',
      color: '#78F0A8',
      bg: 'rgba(120, 240, 168, 0.14)',
    };
  }
  return {
    grade: 'C',
    label: 'WARM-UP',
    color: '#CBD5E1',
    bg: 'rgba(148, 163, 184, 0.14)',
  };
}

interface StatusModalProps {
  hud: HudSnapshot;
  challengeSeed: number | null;
  recordedGhostCode: string | null;
  jukeboxTrack: MusicTrackId;
  customCharacter: CustomCharacterConfig;
  hatId: HatId;
  capeId: CapeId;
  petId: PetId;
  hasGoldenTouch: boolean;
  showTouchControls: boolean;
  onToggleTouchControls: () => void;
  onSelectJukeboxTrack: (track: MusicTrackId) => void;
  newlyCompletedMissions: DailyMission[];
  newlyUnlockedCosmetics: ColorOption[];
  newlyUnlockedTrophies: AchievementDef[];
  completedMissions: number;
  totalMissions: number;
  runCardOpen: boolean;
  onRunCardOpenChange: (open: boolean) => void;
  onOpenDaily: () => void;
  onOpenTrophy: () => void;
  onOpenWorldMap?: () => void;
  onNextOdysseyStage?: () => void;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function StatusModal({
  hud,
  challengeSeed,
  recordedGhostCode,
  jukeboxTrack,
  customCharacter,
  hatId,
  capeId,
  petId,
  hasGoldenTouch,
  showTouchControls,
  onToggleTouchControls,
  onSelectJukeboxTrack,
  newlyCompletedMissions,
  newlyUnlockedCosmetics,
  newlyUnlockedTrophies,
  completedMissions,
  totalMissions,
  runCardOpen,
  onRunCardOpenChange,
  onOpenDaily,
  onOpenTrophy,
  onOpenWorldMap,
  onNextOdysseyStage,
  onResume,
  onRestart,
  onTitle,
}: StatusModalProps) {
  const showCard = runCardOpen;
  const setShowCard = onRunCardOpenChange;
  const [cardStatus, setCardStatus] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const cardCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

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
    activeRelics: hud.activeRelics,
    challengeBeaten: hud.challengeBeaten,
    odysseyStage: hud.odysseyStage ?? undefined,
    odysseyRemix: hud.odysseyRemix || undefined,
    odysseyCleared: hud.odysseyCleared || undefined,
    odysseyStarsEarned: hud.odysseyStage !== null ? hud.odysseyStarsEarned : undefined,
    runStarCoins: hud.runStarCoins,
    omegaDefeated: hud.omegaDefeated || undefined,
    ghostBeaten: hud.ghostBeaten || undefined,
    ghostCode: recordedGhostCode ?? undefined,
  };

  const shareableChallengeCode =
    summary.challengeCode ??
    encodeChallengeCode({
      seed: challengeSeed ?? hud.activeChallenge?.seed ?? 20261205,
      mode: summary.gameMode,
      startLevel:
        hud.activeChallenge?.startLevel ??
        Math.max(1, Math.min(8, hud.odysseyStage ?? 1)),
      hero: hud.characterId,
      targetScore: Math.max(1, Math.round(summary.score)),
    });

  const shareableGhostCode = summary.ghostCode ?? recordedGhostCode;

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
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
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

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
        statusTimerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const isDialogVisible = hud.phase === 'paused' || hud.phase === 'gameover';
  useDialogFocus(
    isDialogVisible,
    dialogRef,
    isGameOver && showCard
      ? () => setShowCard(false)
      : !isGameOver
        ? onResume
        : undefined,
  );

  if (!isDialogVisible) {
    return null;
  }

  const flashCardStatus = (message: string) => {
    if (!mountedRef.current) return;
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setCardStatus(message);
    statusTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setCardStatus(null);
      statusTimerRef.current = null;
    }, 2400);
  };

  const copyTextToClipboard = async (value: string, label: string) => {
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
        copied = true;
      }
    } catch {
      // Fall back below
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (!mountedRef.current) return;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    setCopyStatus(copied ? `✓ COPIED ${label}: ${value}` : `${label}: ${value}`);
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setCopyStatus(null);
      copyTimerRef.current = null;
    }, 3200);
  };

  const handleCopyChallengeCode = async () => {
    await copyTextToClipboard(shareableChallengeCode, 'CODE');
  };

  const handleCopyGhostCode = async () => {
    if (!shareableGhostCode) return;
    await copyTextToClipboard(shareableGhostCode, 'GHOST');
  };

  const handleSaveCardPng = async () => {
    if (!cardCanvasRef.current || cardBusy) return;
    setCardBusy(true);
    try {
      const result = await saveRunCardPng(cardCanvasRef.current, summary);
      if (mountedRef.current && result.status) flashCardStatus(result.status);
    } finally {
      if (mountedRef.current) setCardBusy(false);
    }
  };

  const handleShareCardPng = async () => {
    if (!cardCanvasRef.current || cardBusy) return;
    setCardBusy(true);
    try {
      const result = await shareRunCardPng(cardCanvasRef.current, summary);
      if (mountedRef.current && result.status) flashCardStatus(result.status);
    } finally {
      if (mountedRef.current) setCardBusy(false);
    }
  };

  if (isGameOver && showCard) {
    return (
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="fixed inset-0 z-30 flex items-center justify-center modal-safe-area bg-[#0B0D1A]/80 outline-none"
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
  const runRelics = summary.activeRelics ?? hud.activeRelics;
  const odysseyStage = summary.odysseyStage ?? hud.odysseyStage ?? null;
  const isOdysseyCleared = Boolean(summary.odysseyCleared ?? hud.odysseyCleared);
  const omegaDefeated = Boolean(summary.omegaDefeated ?? hud.omegaDefeated);
  const ghostBeaten = Boolean(summary.ghostBeaten ?? hud.ghostBeaten);
  const odysseyStarsEarned = Math.max(
    0,
    Math.min(3, Math.round(summary.odysseyStarsEarned ?? hud.odysseyStarsEarned ?? 0)),
  );
  const runStarCoins = summary.runStarCoins ?? hud.runStarCoins;
  const canAdvanceOdyssey =
    isGameOver &&
    isOdysseyCleared &&
    odysseyStage !== null &&
    odysseyStage < 8 &&
    Boolean(onNextOdysseyStage);

  const runRank = computeRunRank(
    summary.score,
    summary.bossesDefeated,
    omegaDefeated,
    isOdysseyCleared,
  );

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-30 flex items-center justify-center modal-safe-area bg-slate-950/70 backdrop-blur-md outline-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
      data-testid={isGameOver ? 'gameover-modal' : 'pause-modal'}
      onClick={(e) => {
        if (!isGameOver && e.target === e.currentTarget) onResume();
      }}
    >
      <div className="v8-glass v8-pop-in w-full max-w-md max-h-full overflow-y-auto rounded-2xl p-5 sm:p-6 flex flex-col items-center text-center gap-4">
        <div className="flex flex-col items-center gap-2 w-full">
          {isGameOver && (
            <div
              data-testid="run-rank-badge"
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-2xl border"
              style={{
                borderColor: `${runRank.color}88`,
                backgroundColor: runRank.bg,
                boxShadow: `0 0 18px ${runRank.color}28`,
              }}
            >
              <span
                className="font-pixel-display text-lg sm:text-xl leading-none"
                style={{ color: runRank.color }}
              >
                {runRank.grade}
              </span>
              <span className="h-4 w-[1px] bg-white/20" aria-hidden="true" />
              <span
                className="font-pixel-display text-[8px] sm:text-[9px] tracking-widest"
                style={{ color: runRank.color }}
              >
                {runRank.label}
              </span>
            </div>
          )}

          <h2
            id="status-modal-title"
            className={`font-pixel-display text-lg sm:text-2xl tracking-wider pixel-text-shadow ${
              !isGameOver
                ? 'text-[#FFE05C]'
                : omegaDefeated
                  ? 'text-[#FFE05C]'
                  : isOdysseyCleared
                    ? 'text-[#78F0A8]'
                    : 'text-[#FF6878]'
            }`}
          >
            {!isGameOver
              ? 'PAUSED'
              : omegaDefeated
                ? 'ODYSSEY VICTORY!'
                : isOdysseyCleared
                  ? 'STAGE CLEARED!'
                  : 'RUN OVER'}
          </h2>

          {isGameOver && omegaDefeated && (
            <div
              data-testid="omega-crown-badge"
              className="w-full rounded-xl bg-amber-950/60 border border-[#FFE05C] px-3 py-1.5 flex flex-col items-center gap-0.5"
            >
              <span className="font-pixel-display text-[9px] sm:text-[10px] text-[#FFE858] tracking-wider">
                👑 ODYSSEY CROWN · OMEGA ECLIPSE VANQUISHED!
              </span>
            </div>
          )}

          {isGameOver && isOdysseyCleared && odysseyStage !== null && (
            <div
              data-testid="odyssey-cleared-banner"
              className="w-full rounded-xl bg-emerald-950/60 border border-[#78F0A8] px-3 py-2 flex flex-col items-center gap-1.5"
            >
              <span className="font-pixel-display text-[9px] sm:text-[10px] text-[#78F0A8] tracking-wider">
                ODYSSEY STAGE {odysseyStage}
                {summary.odysseyRemix ? '+' : ''} CLEARED!
              </span>
              <div
                className="flex items-center justify-center gap-1.5"
                aria-label={`${odysseyStarsEarned} of 3 stars earned`}
              >
                {[0, 1, 2].map((starIdx) => (
                  <StarCoinIcon
                    key={starIdx}
                    filled={starIdx < odysseyStarsEarned}
                    className="w-5 h-5"
                  />
                ))}
                <span className="font-pixel-display text-[10px] text-[#FFE05C] ml-1">
                  {odysseyStarsEarned}/3 ★
                </span>
              </div>
              <span className="font-pixel-ui text-[10px] text-[#C8F8E0]">
                STAR COINS: {runStarCoins}/3
              </span>
            </div>
          )}

          {isGameOver && ghostBeaten && (
            <p
              data-testid="ghost-beaten-badge"
              className="font-pixel-display text-[9px] tracking-wider px-2.5 py-1 rounded-lg bg-cyan-950/70 border border-[#78FFF0] text-[#78FFF0]"
            >
              👻 GHOST BEATEN! ★
            </p>
          )}

          {isGameOver && summary.isNewBest && (
            <p className="font-pixel-display text-[10px] text-[#78F0A8] tracking-widest">
              ★ NEW HIGH SCORE! ★
            </p>
          )}
          {hud.activeChallenge && (
            <p
              className={`font-pixel-display text-[9px] tracking-wider px-2.5 py-1 rounded-lg border ${
                summary.challengeBeaten || hud.challengeBeaten
                  ? 'bg-emerald-950/70 border-[#78F0A8] text-[#78F0A8]'
                  : 'bg-sky-950/70 border-[#58E8FF] text-[#78F0FF]'
              }`}
            >
              {summary.challengeBeaten || hud.challengeBeaten
                ? '★ CHALLENGE TARGET BEATEN! ★'
                : `CHALLENGE TARGET: ${hud.activeChallenge.targetScore.toLocaleString()}`}
            </p>
          )}
          <p className="font-pixel-ui text-[11px] text-slate-300 tracking-wider">
            {odysseyStage !== null
              ? `STAGE ${odysseyStage}${summary.odysseyRemix ? '+' : ''}`
              : `LV ${summary.level}`}{' '}
            · {summary.zoneName}
            {summary.gameMode !== 'endless' ? ` · ${formatGameModeLabel(summary.gameMode)}` : ''}
          </p>
        </div>

        {/* Clean 3-stat tabular readout tiles */}
        <div className="w-full grid grid-cols-3 gap-2">
          <div className="flex flex-col items-center gap-1 min-w-0 rounded-xl bg-slate-950/60 border border-white/10 py-2.5 px-1.5">
            <span className="font-pixel-ui text-[9px] text-slate-400 tracking-widest">SCORE</span>
            <span
              className="font-pixel-display text-[11px] sm:text-sm text-white tabular-nums truncate max-w-full"
              data-testid="modal-score"
            >
              {Math.round(summary.score).toLocaleString()}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1 min-w-0 rounded-xl bg-slate-950/60 border border-amber-300/20 py-2.5 px-1.5">
            <span className="font-pixel-ui text-[9px] text-amber-200/80 tracking-widest">BEST</span>
            <span className="font-pixel-display text-[11px] sm:text-sm text-[#FFE05C] tabular-nums truncate max-w-full">
              {Math.round(summary.bestScore).toLocaleString()}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1 min-w-0 rounded-xl bg-slate-950/60 border border-sky-300/20 py-2.5 px-1.5">
            <span className="font-pixel-ui text-[9px] text-sky-200/80 tracking-widest">DIST</span>
            <span className="font-pixel-display text-[11px] sm:text-sm text-[#78E8FF] tabular-nums truncate max-w-full">
              {Math.round(summary.distance).toLocaleString()}M
            </span>
          </div>
        </div>

        {runRelics.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-1">
            {runRelics.map((relicId) => {
              const def = getRelicDef(relicId);
              return (
                <span
                  key={relicId}
                  title={`${def.name}: ${def.shortDesc}`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#12162E] border font-pixel-display text-[8px]"
                  style={{ borderColor: def.accentColor, color: def.accentColor }}
                >
                  <span>{def.icon}</span>
                  <span>{def.badge}</span>
                </span>
              );
            })}
          </div>
        )}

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

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                data-testid="open-run-card-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowCard(true);
                }}
                className="v8-card-lift px-3 py-2 rounded-xl font-pixel-display text-[8px] sm:text-[9px] bg-sky-500/15 border border-sky-300/60 text-[#E8FCFF] hover:border-[#FFE05C] cursor-pointer"
              >
                🃏 RUN CARD
              </button>
              <button
                type="button"
                data-testid="copy-challenge-code-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  void handleCopyChallengeCode();
                }}
                className="v8-card-lift px-3 py-2 rounded-xl font-pixel-display text-[8px] sm:text-[9px] bg-amber-500/15 border border-amber-300/60 text-[#FFF4A8] hover:bg-amber-500/25 cursor-pointer"
              >
                📋 CHALLENGE CODE
              </button>
              {shareableGhostCode && (
                <button
                  type="button"
                  data-testid="copy-ghost-code-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    void handleCopyGhostCode();
                  }}
                  className="v8-card-lift px-3 py-2 rounded-xl font-pixel-display text-[8px] sm:text-[9px] bg-cyan-500/15 border border-cyan-300/60 text-[#78FFF0] hover:bg-cyan-500/25 cursor-pointer"
                >
                  👻 GHOST CODE
                </button>
              )}
            </div>
            {copyStatus && (
              <span className="font-pixel-ui text-[10px] text-[#78F0A8] break-all">
                {copyStatus}
              </span>
            )}

            {newlyUnlockedTrophies.length > 0 && (
              <div className="w-full rounded-xl bg-amber-950/45 border border-[#FFE05C]/70 p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[9px] text-[#FFE05C]">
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
                  CLAIM IN HEROES &amp; GEAR
                </button>
              </div>
            )}

            {newlyCompletedMissions.length > 0 && (
              <div className="w-full rounded-xl bg-emerald-950/45 border border-emerald-400/60 p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[9px] text-[#78F0A8]">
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
              <div className="w-full rounded-xl bg-indigo-950/60 border border-[#FFE05C]/65 p-2.5 flex flex-col gap-1">
                <span className="font-pixel-display text-[9px] text-[#FFE05C]">
                  HERO STYLE UNLOCKED!
                </span>
                {newlyUnlockedCosmetics.map((c) => (
                  <span key={c.id} className="font-pixel-ui text-[11px] text-[#FFF4A8]">
                    ★ {c.name} (Available in Hero Creator)
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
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
              {odysseyStage !== null && onOpenWorldMap && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenWorldMap();
                  }}
                  className="font-pixel-ui text-[11px] text-[#FF98FF] underline underline-offset-4 cursor-pointer hover:text-[#FFE05C]"
                >
                  🗺️ WORLD MAP
                </button>
              )}
            </div>
          </div>
        )}

        {!isGameOver && (
          <div className="w-full flex flex-col items-center gap-2.5">
            {/* Compact Chiptune Jukebox Track Selector in Pause Menu */}
            <label className="w-full flex items-center justify-between gap-2 rounded-xl bg-slate-950/65 border border-white/15 px-3 py-2">
              <span className="font-pixel-display text-[9px] text-[#FFE05C] whitespace-nowrap">
                ♪ JUKEBOX
              </span>
              <select
                aria-label="Pause Chiptune Jukebox Track"
                data-testid="pause-jukebox-select"
                value={jukeboxTrack}
                onChange={(e) => {
                  e.currentTarget.blur();
                  onSelectJukeboxTrack(e.target.value as MusicTrackId);
                }}
                className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 font-pixel-ui text-[10px] text-[#FFF9E8] focus:border-[#FFE05C] focus:outline-none cursor-pointer"
              >
                {JUKEBOX_TRACKS.map((t) => (
                  <option key={t.id} value={t.id} className="bg-[#0E1328] text-[#FFF9E8]">
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleTouchControls();
                }}
                className="px-3 py-1.5 rounded-xl font-pixel-display text-[8px] bg-white/8 border border-white/15 text-slate-200 hover:border-[#FFE05C] cursor-pointer"
              >
                TOUCH BUTTONS: {showTouchControls ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                data-testid="copy-challenge-code-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  void handleCopyChallengeCode();
                }}
                className="px-3 py-1.5 rounded-xl font-pixel-display text-[8px] bg-amber-500/15 border border-amber-300/60 text-[#FFF4A8] hover:bg-amber-500/25 cursor-pointer"
              >
                📋 COPY CHALLENGE CODE
              </button>
            </div>
            {copyStatus && (
              <span className="font-pixel-ui text-[10px] text-[#78F0A8] break-all">
                {copyStatus}
              </span>
            )}
          </div>
        )}

        <div className="w-full flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {!isGameOver && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="v8-btn-play rounded-xl font-pixel-display text-xs px-6 py-3 cursor-pointer"
            >
              ▶ RESUME
            </button>
          )}

          {canAdvanceOdyssey && (
            <button
              type="button"
              data-testid="modal-next-stage"
              onClick={(e) => {
                e.currentTarget.blur();
                onNextOdysseyStage?.();
              }}
              className="v8-btn-play rounded-xl font-pixel-display text-xs px-5 py-3 cursor-pointer"
            >
              NEXT STAGE ▶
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
              isGameOver && !canAdvanceOdyssey ? 'v8-btn-play' : 'pixel-btn-secondary'
            } rounded-xl font-pixel-display text-xs px-5 py-3 cursor-pointer`}
          >
            {isGameOver ? (isOdysseyCleared ? 'REPLAY' : 'TRY AGAIN') : 'RESTART'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            className="pixel-btn-secondary rounded-xl font-pixel-display text-xs px-5 py-3 cursor-pointer"
          >
            TITLE
          </button>
        </div>
      </div>
    </div>
  );
}
