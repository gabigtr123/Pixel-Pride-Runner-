import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AmbientSoundscape } from './audio/soundscape.ts';
import {
  computeStarsEarned,
  createEndlessRun,
  createStageRun,
  FIXED_DT,
  getHudSnapshot,
  stepRun,
} from './core/physics.ts';
import {
  loadSaveData,
  persistSaveData,
  recordEndlessRun,
  recordStageCompletion,
} from './core/storage.ts';
import type {
  HudSnapshot,
  InputState,
  RunState,
  SaveData,
  StageDefinition,
  WorldId,
} from './core/types.ts';
import { Monument3DRenderer } from './render/renderer3d.ts';
import { getViewportMetrics, worldToScreenX, worldToScreenY } from './render/camera.ts';
import {
  GameHud,
  type ActiveControlHints,
  type ProjectedDamageNumber,
  type ProjectedWhisper,
} from './ui/GameHud.tsx';
import { RunSummary } from './ui/RunSummary.tsx';
import { TitleOverlay } from './ui/TitleOverlay.tsx';
import { WorldSelect } from './ui/WorldSelect.tsx';
import { getNextStage, getStageById, getStagesForWorld } from './world/stages.ts';

const EMPTY_KEYS: ActiveControlHints = {
  left: false,
  right: false,
  jump: false,
  slash: false,
  dash: false,
  slide: false,
};

export function App(): React.ReactElement {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [muted, setMuted] = useState<boolean>(() => loadSaveData().muted);
  const [previewWorldId, setPreviewWorldId] = useState<WorldId>(() => loadSaveData().lastWorldId);
  const [showWorlds, setShowWorlds] = useState<boolean>(false);
  const [webglAvailable, setWebglAvailable] = useState<boolean>(true);

  const runRef = useRef<RunState>(createEndlessRun(save.lastWorldId, true));
  const [hud, setHud] = useState<HudSnapshot>(() => getHudSnapshot(runRef.current));
  const [whispers, setWhispers] = useState<ProjectedWhisper[]>([]);
  const [damageNumbers, setDamageNumbers] = useState<ProjectedDamageNumber[]>([]);
  const [showHint, setShowHint] = useState<boolean>(true);
  const [damageFlash, setDamageFlash] = useState<boolean>(false);
  const [activeKeys, setActiveKeys] = useState<ActiveControlHints>(EMPTY_KEYS);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const renderer3dRef = useRef<Monument3DRenderer | null>(null);
  const soundRef = useRef<AmbientSoundscape | null>(null);

  const inputRef = useRef<InputState>({
    jumpHeld: false,
    jumpPressed: false,
    diveHeld: false,
    dashPressed: false,
    slashPressed: false,
    moveX: 0,
  });
  const leftHeldRef = useRef<boolean>(false);
  const rightHeldRef = useRef<boolean>(false);
  const prevShieldPipsRef = useRef<number>(3);
  const prevPadButtonsRef = useRef<{ jump: boolean; slash: boolean; dash: boolean; slide: boolean; pause: boolean }>({
    jump: false,
    slash: false,
    dash: false,
    slide: false,
    pause: false,
  });

  const recordedOutcomeRef = useRef<boolean>(false);

  const clearHeldInputs = useCallback((): void => {
    leftHeldRef.current = false;
    rightHeldRef.current = false;
    inputRef.current.moveX = 0;
    inputRef.current.jumpHeld = false;
    inputRef.current.diveHeld = false;
    setActiveKeys(EMPTY_KEYS);
  }, []);

  const syncMoveX = useCallback((): void => {
    const l = leftHeldRef.current;
    const r = rightHeldRef.current;
    inputRef.current.moveX = (r ? 1 : 0) - (l ? 1 : 0);
    setActiveKeys((prev) => (prev.left === l && prev.right === r ? prev : { ...prev, left: l, right: r }));
  }, []);

  // Initialize dedicated 2.5D WebGL renderer & ambient audio once on mount
  useEffect(() => {
    soundRef.current = new AmbientSoundscape(muted);

    if (canvas3dRef.current) {
      try {
        renderer3dRef.current = new Monument3DRenderer(canvas3dRef.current);
      } catch (err) {
        console.warn('[STRIDE 2.5D WebGL unavailable]', err);
        setWebglAvailable(false);
      }
    }

    const handleResize = (): void => {
      renderer3dRef.current?.resize(window.innerWidth, window.innerHeight);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('blur', clearHeldInputs);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('blur', clearHeldInputs);
      renderer3dRef.current?.dispose();
      soundRef.current?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSaveData(next);
      return next;
    });
  }, []);

  const focusViewport = useCallback((): void => {
    const el = document.activeElement as HTMLElement | null;
    if (el && el !== rootRef.current && typeof el.blur === 'function') el.blur();
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  const startStage = useCallback(
    (stage: StageDefinition) => {
      clearHeldInputs();
      focusViewport();
      soundRef.current?.unlock();
      soundRef.current?.setWorld(stage.worldId);
      const savedGhost = save.ghosts[stage.id] ?? null;
      runRef.current = createStageRun(stage, savedGhost);
      prevShieldPipsRef.current = runRef.current.runner.shieldPips;
      recordedOutcomeRef.current = false;
      setPreviewWorldId(stage.worldId);
      setShowWorlds(false);
      setShowHint(true);
      setDamageFlash(false);
      setHud(getHudSnapshot(runRef.current));
      syncSave((prev) => ({
        ...prev,
        lastWorldId: stage.worldId,
        lastStageId: stage.id,
      }));
    },
    [clearHeldInputs, focusViewport, save.ghosts, syncSave]
  );

  const startEndless = useCallback(
    (zenMode = false) => {
      clearHeldInputs();
      focusViewport();
      soundRef.current?.unlock();
      soundRef.current?.setWorld(previewWorldId);
      runRef.current = createEndlessRun(previewWorldId, false, zenMode);
      prevShieldPipsRef.current = runRef.current.runner.shieldPips;
      recordedOutcomeRef.current = false;
      setShowWorlds(false);
      setShowHint(true);
      setDamageFlash(false);
      setHud(getHudSnapshot(runRef.current));
      syncSave((prev) => ({ ...prev, zenMode }));
    },
    [clearHeldInputs, focusViewport, previewWorldId, syncSave]
  );

  const returnToTitle = useCallback(() => {
    clearHeldInputs();
    focusViewport();
    const wId = runRef.current.worldId;
    runRef.current = createEndlessRun(wId, true);
    recordedOutcomeRef.current = false;
    setPreviewWorldId(wId);
    setShowWorlds(false);
    setShowHint(false);
    setDamageFlash(false);
    setHud(getHudSnapshot(runRef.current));
  }, [clearHeldInputs, focusViewport]);

  const handlePreviewWorld = useCallback((worldId: WorldId) => {
    setPreviewWorldId(worldId);
    soundRef.current?.setWorld(worldId);
    if (runRef.current.isTitleDemo && runRef.current.worldId !== worldId) {
      runRef.current = createEndlessRun(worldId, true);
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    focusViewport();
    setMuted((prev) => {
      const next = !prev;
      soundRef.current?.setMuted(next);
      syncSave((s) => ({ ...s, muted: next }));
      return next;
    });
  }, [focusViewport, syncSave]);

  const handleRestart = useCallback(() => {
    focusViewport();
    const cur = runRef.current;
    if (cur.mode === 'stage' && cur.stageId) {
      startStage(getStageById(cur.stageId));
    } else {
      startEndless(cur.zenMode);
    }
  }, [focusViewport, startEndless, startStage]);

  const handlePauseToggle = useCallback(() => {
    clearHeldInputs();
    focusViewport();
    const cur = runRef.current;
    if (cur.phase === 'playing') {
      cur.phase = 'paused';
      setHud(getHudSnapshot(cur));
    } else if (cur.phase === 'paused') {
      cur.phase = 'playing';
      setHud(getHudSnapshot(cur));
    }
  }, [clearHeldInputs, focusViewport]);

  const nextStage = hud.stageId ? getNextStage(hud.stageId) : null;
  const continueStage = getStageById(save.lastStageId);
  const titlePlayStage =
    continueStage.worldId === previewWorldId
      ? continueStage
      : getStagesForWorld(previewWorldId)[0];

  // Keyboard Controls (Full Direct Action-Platformer + Menu Shortcuts)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const code = e.code;

      if (
        e.key === 'Escape' ||
        e.key === 'Esc' ||
        code === 'Escape' ||
        e.keyCode === 27 ||
        code === 'KeyP' ||
        e.key === 'p' ||
        e.key === 'P'
      ) {
        if (e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        if (showWorlds) {
          setShowWorlds(false);
        } else {
          handlePauseToggle();
        }
        return;
      }

      if (e.repeat) return;

      if (code === 'KeyH' || e.key === '?') {
        setShowHint((prev) => !prev);
        return;
      }

      const cur = runRef.current;

      // Instant Enter/Space start right from Title Screen
      if (cur.phase === 'title' && !showWorlds && (code === 'Enter' || code === 'Space')) {
        e.preventDefault();
        startStage(titlePlayStage);
        return;
      }

      if (cur.phase === 'paused' && code === 'KeyR') {
        e.preventDefault();
        handleRestart();
        return;
      }

      if (cur.phase === 'fallen' && (code === 'Space' || code === 'Enter' || code === 'KeyR')) {
        e.preventDefault();
        handleRestart();
        return;
      }
      if (cur.phase === 'complete' && (code === 'Space' || code === 'Enter')) {
        e.preventDefault();
        const next = cur.stageId ? getNextStage(cur.stageId) : null;
        if (next) startStage(next);
        else handleRestart();
        return;
      }

      if (cur.phase !== 'playing') return;

      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        soundRef.current?.unlock();
        inputRef.current.jumpHeld = true;
        inputRef.current.jumpPressed = true;
        setActiveKeys((prev) => ({ ...prev, jump: true }));
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        inputRef.current.diveHeld = true;
        setActiveKeys((prev) => ({ ...prev, slide: true }));
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        e.preventDefault();
        soundRef.current?.unlock();
        leftHeldRef.current = true;
        syncMoveX();
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        e.preventDefault();
        soundRef.current?.unlock();
        rightHeldRef.current = true;
        syncMoveX();
      } else if (code === 'KeyJ' || code === 'KeyZ' || code === 'KeyF') {
        e.preventDefault();
        soundRef.current?.unlock();
        inputRef.current.slashPressed = true;
        setActiveKeys((prev) => ({ ...prev, slash: true }));
      } else if (
        code === 'ShiftLeft' ||
        code === 'ShiftRight' ||
        code === 'KeyK' ||
        code === 'KeyX'
      ) {
        e.preventDefault();
        soundRef.current?.unlock();
        inputRef.current.dashPressed = true;
        setActiveKeys((prev) => ({ ...prev, dash: true }));
      } else if (code === 'KeyR') {
        handleRestart();
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      const code = e.code;
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        inputRef.current.jumpHeld = false;
        setActiveKeys((prev) => ({ ...prev, jump: false }));
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        inputRef.current.diveHeld = false;
        setActiveKeys((prev) => ({ ...prev, slide: false }));
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        leftHeldRef.current = false;
        syncMoveX();
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        rightHeldRef.current = false;
        syncMoveX();
      } else if (code === 'KeyJ' || code === 'KeyZ' || code === 'KeyF') {
        setActiveKeys((prev) => ({ ...prev, slash: false }));
      } else if (
        code === 'ShiftLeft' ||
        code === 'ShiftRight' ||
        code === 'KeyK' ||
        code === 'KeyX'
      ) {
        setActiveKeys((prev) => ({ ...prev, dash: false }));
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, [handlePauseToggle, handleRestart, showWorlds, startStage, syncMoveX, titlePlayStage]);

  // Fixed-Step 120Hz Simulation + Gamepad Polling + 60-120fps Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let acc = 0;
    let hudTimer = 0;
    let flashTimeout = 0;

    const frame = (ts: number): void => {
      const elapsed = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      acc += elapsed;

      const state = runRef.current;

      // Optional Gamepad API Support (Stick/D-pad Move, A Jump, X/RB Slash, B/RT Dash, Start Pause)
      if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
        const pads = navigator.getGamepads();
        const pad = pads?.[0];
        if (pad) {
          const ax = pad.axes[0] ?? 0;
          const padLeft = ax < -0.28 || Boolean(pad.buttons[14]?.pressed);
          const padRight = ax > 0.28 || Boolean(pad.buttons[15]?.pressed);
          const padJump = Boolean(pad.buttons[0]?.pressed);
          const padSlash = Boolean(pad.buttons[2]?.pressed || pad.buttons[5]?.pressed);
          const padDash = Boolean(pad.buttons[1]?.pressed || pad.buttons[7]?.pressed);
          const padSlide = Boolean(pad.buttons[13]?.pressed || (pad.axes[1] ?? 0) > 0.5);
          const padPause = Boolean(pad.buttons[9]?.pressed);

          if (padPause && !prevPadButtonsRef.current.pause) {
            handlePauseToggle();
          }
          if (state.phase === 'playing') {
            if (padLeft || padRight || (!leftHeldRef.current && !rightHeldRef.current)) {
              inputRef.current.moveX = (padRight ? 1 : 0) - (padLeft ? 1 : 0);
            }
            if (padJump && !prevPadButtonsRef.current.jump) {
              inputRef.current.jumpPressed = true;
            }
            if (padJump || prevPadButtonsRef.current.jump) {
              inputRef.current.jumpHeld = padJump;
            }
            if (padSlash && !prevPadButtonsRef.current.slash) {
              inputRef.current.slashPressed = true;
            }
            if (padDash && !prevPadButtonsRef.current.dash) {
              inputRef.current.dashPressed = true;
            }
            if (padSlide || prevPadButtonsRef.current.slide) {
              inputRef.current.diveHeld = padSlide;
            }
          }
          prevPadButtonsRef.current = {
            jump: padJump,
            slash: padSlash,
            dash: padDash,
            slide: padSlide,
            pause: padPause,
          };
        }
      }

      while (acc >= FIXED_DT) {
        stepRun(state, inputRef.current, FIXED_DT);
        inputRef.current.jumpPressed = false;
        inputRef.current.dashPressed = false;
        inputRef.current.slashPressed = false;
        acc -= FIXED_DT;
      }

      // Trigger crimson damage vignette pulse whenever shield pips drop
      if (state.phase === 'playing' && state.runner.shieldPips < prevShieldPipsRef.current) {
        setDamageFlash(true);
        window.clearTimeout(flashTimeout);
        flashTimeout = window.setTimeout(() => setDamageFlash(false), 320);
      }
      prevShieldPipsRef.current = state.runner.shieldPips;

      if (soundRef.current) {
        soundRef.current.setPlaying(state.phase === 'playing' && !state.isTitleDemo);
        soundRef.current.setFlow(state.flow, state.overdrive);
        soundRef.current.processEvents(state.events);
      } else {
        state.events.length = 0;
      }

      if (!recordedOutcomeRef.current && (state.phase === 'complete' || state.phase === 'fallen')) {
        recordedOutcomeRef.current = true;
        clearHeldInputs();
        if (state.phase === 'complete' && state.stageId) {
          const stars = computeStarsEarned(state);
          setSave((prev) =>
            recordStageCompletion(
              prev,
              state.stageId!,
              state.shardsCollected,
              state.peakFlow,
              stars,
              state.ghostRecording
            )
          );
        } else if (state.mode === 'endless' && !state.isTitleDemo) {
          setSave((prev) => recordEndlessRun(prev, state.distance, state.shardsCollected));
        }
        setHud(getHudSnapshot(state));
      }

      renderer3dRef.current?.render(state);

      hudTimer += elapsed;
      if (hudTimer >= 0.055) {
        hudTimer = 0;
        if (state.phase === 'playing' || state.phase === 'complete') {
          setHud(getHudSnapshot(state));
          const vw = window.innerWidth || 1280;
          const vh = window.innerHeight || 720;
          const metrics = getViewportMetrics(state.camera, vw, vh);
          const rawWhispers: Array<ProjectedWhisper & { age: number }> = [];
          for (let i = 0; i < state.whispers.length; i++) {
            const w = state.whispers[i];
            if (!w.active) continue;
            const t = w.life / w.maxLife;
            const sx = worldToScreenX(w.x, state.camera, metrics);
            const sy = worldToScreenY(w.y, state.camera, metrics);
            rawWhispers.push({
              id: i,
              text: w.text,
              xPct: Math.max(22, Math.min(82, (sx / vw) * 100)),
              yPct: Math.max(22, Math.min(72, (sy / vh) * 100)),
              alpha: Math.min(1, t * 2.2) * Math.min(1, (1 - t) * 6 + 0.2),
              age: w.maxLife - w.life,
            });
          }
          rawWhispers.sort((a, b) => a.age - b.age);
          const nextWhispers: ProjectedWhisper[] = [];
          for (let i = 0; i < Math.min(2, rawWhispers.length); i++) {
            const cur = rawWhispers[i];
            if (i === 1 && Math.abs(cur.yPct - nextWhispers[0].yPct) < 7.5) {
              cur.yPct = Math.max(20, nextWhispers[0].yPct - 8.5);
            }
            nextWhispers.push({
              id: cur.id,
              text: cur.text,
              xPct: cur.xPct,
              yPct: cur.yPct,
              alpha: cur.alpha,
            });
          }
          setWhispers(nextWhispers);

          const nextDmg: ProjectedDamageNumber[] = [];
          if (state.damageNumbers) {
            for (let i = 0; i < state.damageNumbers.length; i++) {
              const d = state.damageNumbers[i];
              if (!d.active) continue;
              const t = d.life / d.maxLife;
              const sx = worldToScreenX(d.x, state.camera, metrics);
              const sy = worldToScreenY(d.y, state.camera, metrics);
              nextDmg.push({
                id: i,
                value: d.value,
                crit: d.crit,
                xPct: Math.max(8, Math.min(92, (sx / vw) * 100)),
                yPct: Math.max(12, Math.min(82, (sy / vh) * 100)),
                alpha: Math.min(1, t * 2.6),
                scale: d.crit ? 0.95 + Math.pow(t, 2) * 0.45 : 0.9 + Math.pow(t, 2) * 0.28,
              });
            }
          }
          setDamageNumbers(nextDmg);
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(flashTimeout);
    };
  }, [clearHeldInputs, handlePauseToggle]);

  // Desktop Mouse Left-Click = Sunblade Slash & Parry, Right-Click = Shadow Dash
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (runRef.current.phase !== 'playing') return;
    if ((e.target as HTMLElement).closest('button')) return;
    soundRef.current?.unlock();
    if (e.pointerType === 'mouse') {
      if (e.button === 2) {
        inputRef.current.dashPressed = true;
      } else if (e.button === 0) {
        inputRef.current.slashPressed = true;
      }
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>): void => {
    if (runRef.current.phase === 'playing') {
      e.preventDefault();
    }
  };

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="relative h-full w-full overflow-hidden bg-[#0A0C16] outline-none"
      onPointerDown={handleStagePointerDown}
      onContextMenu={handleContextMenu}
    >
      {/* Dedicated 2.5D WebGL Viewport */}
      <canvas
        ref={canvas3dRef}
        id="stride-canvas-3d"
        className="fixed inset-0 h-full w-full"
      />

      {!webglAvailable && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060812]/92 p-6 text-center text-[#FBF4E4]">
          <div className="aaa-panel max-w-md rounded-2xl p-8">
            <h1 className="font-display text-2xl font-semibold tracking-[0.14em] text-[#FFE08A] uppercase">
              WebGL Required
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#FBF4E4]/75">
              STRIDE is a dedicated 2.5D WebGL action-platformer. Please enable hardware acceleration
              or open the game in a WebGL-capable browser.
            </p>
          </div>
        </div>
      )}

      {/* Full-Bleed Live-World AAA Title Screen */}
      {hud.phase === 'title' && !showWorlds && (
        <TitleOverlay
          muted={muted}
          previewWorldId={previewWorldId}
          save={save}
          onPlayContinue={() => startStage(titlePlayStage)}
          onOpenWorlds={() => setShowWorlds(true)}
          onStartEndless={() => startEndless(false)}
          onSelectPreviewWorld={handlePreviewWorld}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* AAA Diegetic-Inspired Combat HUD */}
      {hud.phase === 'playing' && !showWorlds && (
        <GameHud
          hud={hud}
          whispers={whispers}
          damageNumbers={damageNumbers}
          muted={muted}
          showHint={showHint}
          damageFlash={damageFlash}
          activeKeys={activeKeys}
          onToggleMute={handleToggleMute}
          onToggleHint={() => setShowHint((prev) => !prev)}
          onPause={handlePauseToggle}
          onTouchMoveLeftStart={() => {
            soundRef.current?.unlock();
            leftHeldRef.current = true;
            syncMoveX();
          }}
          onTouchMoveLeftEnd={() => {
            leftHeldRef.current = false;
            syncMoveX();
          }}
          onTouchMoveRightStart={() => {
            soundRef.current?.unlock();
            rightHeldRef.current = true;
            syncMoveX();
          }}
          onTouchMoveRightEnd={() => {
            rightHeldRef.current = false;
            syncMoveX();
          }}
          onTouchJumpStart={() => {
            soundRef.current?.unlock();
            inputRef.current.jumpHeld = true;
            inputRef.current.jumpPressed = true;
          }}
          onTouchJumpEnd={() => {
            inputRef.current.jumpHeld = false;
          }}
          onTouchDash={() => {
            soundRef.current?.unlock();
            inputRef.current.dashPressed = true;
          }}
          onTouchSlash={() => {
            soundRef.current?.unlock();
            inputRef.current.slashPressed = true;
          }}
          onTouchSlideStart={() => {
            inputRef.current.diveHeld = true;
          }}
          onTouchSlideEnd={() => {
            inputRef.current.diveHeld = false;
          }}
        />
      )}

      {/* Pause / Victory / Defeat AAA Modal */}
      {!showWorlds && (hud.phase === 'paused' || hud.phase === 'complete' || hud.phase === 'fallen') && (
        <RunSummary
          hud={hud}
          nextStage={nextStage}
          endlessBest={save.endlessBestDistance}
          onResume={handlePauseToggle}
          onRestart={handleRestart}
          onNextStage={() => nextStage && startStage(nextStage)}
          onOpenWorlds={() => setShowWorlds(true)}
          onReturnTitle={returnToTitle}
        />
      )}

      {/* 3-Realm / 9-Stage Illustrated World Atlas */}
      {showWorlds && (
        <WorldSelect
          save={save}
          activeWorldId={previewWorldId}
          onPreviewWorld={handlePreviewWorld}
          onSelectStage={startStage}
          onStartEndless={startEndless}
          onClose={() => setShowWorlds(false)}
        />
      )}
    </div>
  );
}

export default App;
