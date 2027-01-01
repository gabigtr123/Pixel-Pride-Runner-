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
  RenderDimension,
  RunState,
  SaveData,
  StageDefinition,
  WorldId,
} from './core/types.ts';
import { Minimalist2DRenderer } from './render/renderer2d.ts';
import { Monument3DRenderer } from './render/renderer3d.ts';
import { getViewportMetrics, worldToScreenX, worldToScreenY } from './render/camera.ts';
import { GameHud, type ProjectedWhisper } from './ui/GameHud.tsx';
import { RunSummary } from './ui/RunSummary.tsx';
import { TitleOverlay } from './ui/TitleOverlay.tsx';
import { WorldSelect } from './ui/WorldSelect.tsx';
import { getNextStage, getStageById, getStagesForWorld } from './world/stages.ts';

export function App(): React.ReactElement {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [dimension, setDimension] = useState<RenderDimension>(() => loadSaveData().dimension);
  const [muted, setMuted] = useState<boolean>(() => loadSaveData().muted);
  const [previewWorldId, setPreviewWorldId] = useState<WorldId>(() => loadSaveData().lastWorldId);
  const [showWorlds, setShowWorlds] = useState<boolean>(false);
  const [webglAvailable, setWebglAvailable] = useState<boolean>(true);

  const runRef = useRef<RunState>(createEndlessRun(save.lastWorldId, true));
  const [hud, setHud] = useState<HudSnapshot>(() => getHudSnapshot(runRef.current));
  const [whispers, setWhispers] = useState<ProjectedWhisper[]>([]);
  const [showHint, setShowHint] = useState<boolean>(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const renderer2dRef = useRef<Minimalist2DRenderer | null>(null);
  const renderer3dRef = useRef<Monument3DRenderer | null>(null);
  const soundRef = useRef<AmbientSoundscape | null>(null);
  const dimensionRef = useRef<RenderDimension>(dimension);
  dimensionRef.current = dimension;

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

  // Track completion/fall recording once per run
  const recordedOutcomeRef = useRef<boolean>(false);

  // Initialize renderers & ambient audio once on mount
  useEffect(() => {
    soundRef.current = new AmbientSoundscape(muted);

    if (canvas2dRef.current) {
      renderer2dRef.current = new Minimalist2DRenderer(canvas2dRef.current);
    }
    if (canvas3dRef.current) {
      try {
        renderer3dRef.current = new Monument3DRenderer(canvas3dRef.current);
      } catch (err) {
        console.warn('[STRIDE 3D fallback]', err);
        setWebglAvailable(false);
        setDimension('2d');
      }
    }

    const handleResize = (): void => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer2dRef.current?.resize(w, h);
      renderer3dRef.current?.resize(w, h);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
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
      focusViewport();
      soundRef.current?.unlock();
      soundRef.current?.setWorld(stage.worldId);
      const savedGhost = save.ghosts[stage.id] ?? null;
      runRef.current = createStageRun(stage, savedGhost);
      recordedOutcomeRef.current = false;
      setPreviewWorldId(stage.worldId);
      setShowWorlds(false);
      setShowHint(stage.id === 'dunes-1');
      setHud(getHudSnapshot(runRef.current));
      syncSave((prev) => ({
        ...prev,
        lastWorldId: stage.worldId,
        lastStageId: stage.id,
      }));
    },
    [focusViewport, save.ghosts, syncSave]
  );

  const startEndless = useCallback(
    (zenMode = false) => {
      focusViewport();
      soundRef.current?.unlock();
      soundRef.current?.setWorld(previewWorldId);
      runRef.current = createEndlessRun(previewWorldId, false, zenMode);
      recordedOutcomeRef.current = false;
      setShowWorlds(false);
      setShowHint(false);
      setHud(getHudSnapshot(runRef.current));
      syncSave((prev) => ({ ...prev, zenMode }));
    },
    [focusViewport, previewWorldId, syncSave]
  );

  const returnToTitle = useCallback(() => {
    focusViewport();
    const wId = runRef.current.worldId;
    runRef.current = createEndlessRun(wId, true);
    recordedOutcomeRef.current = false;
    setPreviewWorldId(wId);
    setShowWorlds(false);
    setShowHint(false);
    setHud(getHudSnapshot(runRef.current));
  }, [focusViewport]);

  const handlePreviewWorld = useCallback((worldId: WorldId) => {
    setPreviewWorldId(worldId);
    soundRef.current?.setWorld(worldId);
    if (runRef.current.isTitleDemo && runRef.current.worldId !== worldId) {
      runRef.current = createEndlessRun(worldId, true);
    }
  }, []);

  const handleToggleDimension = useCallback(() => {
    focusViewport();
    if (!webglAvailable) return;
    setDimension((prev) => {
      const next: RenderDimension = prev === '3d' ? '2d' : '3d';
      syncSave((s) => ({ ...s, dimension: next }));
      return next;
    });
  }, [focusViewport, syncSave, webglAvailable]);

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
    focusViewport();
    const cur = runRef.current;
    if (cur.phase === 'playing') {
      cur.phase = 'paused';
      setHud(getHudSnapshot(cur));
    } else if (cur.phase === 'paused') {
      cur.phase = 'playing';
      setHud(getHudSnapshot(cur));
    }
  }, [focusViewport]);

  // Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.repeat) return;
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
        e.preventDefault();
        e.stopPropagation();
        if (showWorlds) {
          setShowWorlds(false);
        } else {
          handlePauseToggle();
        }
        return;
      }

      if (code === 'KeyV') {
        handleToggleDimension();
        return;
      }

      const cur = runRef.current;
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
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        inputRef.current.diveHeld = true;
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        e.preventDefault();
        leftHeldRef.current = true;
        inputRef.current.moveX = (rightHeldRef.current ? 1 : 0) - 1;
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        e.preventDefault();
        rightHeldRef.current = true;
        inputRef.current.moveX = 1 - (leftHeldRef.current ? 1 : 0);
      } else if (code === 'KeyJ' || code === 'KeyZ' || code === 'KeyF') {
        e.preventDefault();
        soundRef.current?.unlock();
        inputRef.current.slashPressed = true;
      } else if (
        code === 'ShiftLeft' ||
        code === 'ShiftRight' ||
        code === 'KeyK' ||
        code === 'KeyX'
      ) {
        e.preventDefault();
        soundRef.current?.unlock();
        inputRef.current.dashPressed = true;
      } else if (code === 'KeyR') {
        handleRestart();
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      const code = e.code;
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        inputRef.current.jumpHeld = false;
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        inputRef.current.diveHeld = false;
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        leftHeldRef.current = false;
        inputRef.current.moveX = rightHeldRef.current ? 1 : 0;
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        rightHeldRef.current = false;
        inputRef.current.moveX = leftHeldRef.current ? -1 : 0;
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, [handlePauseToggle, handleRestart, handleToggleDimension, showWorlds, startStage]);

  // Fixed-Step 120Hz Simulation + 60–120fps Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let acc = 0;
    let hudTimer = 0;

    const frame = (ts: number): void => {
      const elapsed = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      acc += elapsed;

      const state = runRef.current;

      while (acc >= FIXED_DT) {
        stepRun(state, inputRef.current, FIXED_DT);
        // Edge-triggered presses consume on the first fixed substep
        inputRef.current.jumpPressed = false;
        inputRef.current.dashPressed = false;
        inputRef.current.slashPressed = false;
        acc -= FIXED_DT;
      }

      // Process soundscape events & 124 BPM dynamic groove
      if (soundRef.current) {
        soundRef.current.setPlaying(state.phase === 'playing' && !state.isTitleDemo);
        soundRef.current.setFlow(state.flow, state.overdrive);
        soundRef.current.processEvents(state.events);
      } else {
        state.events.length = 0;
      }

      // Record Stage Complete / Endless Best once when run ends
      if (!recordedOutcomeRef.current && (state.phase === 'complete' || state.phase === 'fallen')) {
        recordedOutcomeRef.current = true;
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

      // Render active dimension (exact 1:1 camera & world state!)
      if (dimensionRef.current === '3d' && renderer3dRef.current) {
        renderer3dRef.current.render(state);
      } else if (renderer2dRef.current) {
        renderer2dRef.current.render(state);
      }

      // Throttle React HUD & Calligraphic Whispers sync to ~18Hz while playing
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
          // Keep at most the 2 freshest whispers and stagger vertically so callouts never overlap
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
          if (state.time > 4.8) {
            setShowHint(false);
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Mouse Left-Click = Sunblade Slash & Parry, Right-Click = Shadow Dash; Touch Tap = Jump/Glide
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
      return;
    }
    inputRef.current.jumpHeld = true;
    inputRef.current.jumpPressed = true;
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.pointerType !== 'mouse') {
      inputRef.current.jumpHeld = false;
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>): void => {
    if (runRef.current.phase === 'playing') {
      e.preventDefault();
    }
  };

  const nextStage = hud.stageId ? getNextStage(hud.stageId) : null;
  const continueStage = getStageById(save.lastStageId);
  const titlePlayStage =
    continueStage.worldId === previewWorldId
      ? continueStage
      : getStagesForWorld(previewWorldId)[0];

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="relative h-full w-full overflow-hidden bg-[#141322] outline-none"
      onPointerDown={handleStagePointerDown}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      onContextMenu={handleContextMenu}
    >
      {/* Unified Dual-Dimension Viewport (Exact 1:1 World & Camera Framing) */}
      <canvas
        ref={canvas2dRef}
        id="stride-canvas-2d"
        className={`fixed inset-0 h-full w-full transition-opacity duration-300 ${
          dimension === '2d' ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      <canvas
        ref={canvas3dRef}
        id="stride-canvas-3d"
        className={`fixed inset-0 h-full w-full transition-opacity duration-300 ${
          dimension === '3d' ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Full-Bleed Live-World Title Screen */}
      {hud.phase === 'title' && !showWorlds && (
        <TitleOverlay
          dimension={dimension}
          muted={muted}
          previewWorldId={previewWorldId}
          save={save}
          onPlayContinue={() => startStage(titlePlayStage)}
          onOpenWorlds={() => setShowWorlds(true)}
          onStartEndless={() => startEndless(false)}
          onSelectPreviewWorld={handlePreviewWorld}
          onToggleDimension={handleToggleDimension}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Whisper-Quiet In-Run HUD */}
      {hud.phase === 'playing' && !showWorlds && (
        <GameHud
          hud={hud}
          whispers={whispers}
          dimension={dimension}
          muted={muted}
          showHint={showHint}
          onToggleDimension={handleToggleDimension}
          onToggleMute={handleToggleMute}
          onPause={handlePauseToggle}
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

      {/* Pause / Stage Complete / Gentle Retry Overlay */}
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

      {/* 3-World / 9-Stage Journey Atlas */}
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
