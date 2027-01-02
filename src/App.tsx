import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AmbientSoundscape } from './audio/soundscape.ts';
import { FIXED_DT } from './core/constants.ts';
import {
  createNewGame,
  getHudSnapshot,
  purchaseRelic,
  respawnAtCheckpoint,
  stepGame,
  transitionToRoom,
} from './core/gameState.ts';
import type { GameState, HudSnapshot, InputState, RelicId, RoomId } from './core/types.ts';
import { CitadelSceneRenderer, type ProjectedPopup } from './render3d/sceneRenderer.ts';
import { EndOverlay } from './ui/EndOverlay.tsx';
import { GameHud } from './ui/GameHud.tsx';
import { ShrineModal } from './ui/ShrineModal.tsx';
import { TitleScreen } from './ui/TitleScreen.tsx';
import { ROOM_ORDER } from './world/citadelRooms.ts';

function getInitialRoomParam(): RoomId | null {
  try {
    const raw = new URLSearchParams(window.location.search).get('room');
    if (raw && (ROOM_ORDER as string[]).includes(raw)) {
      return raw as RoomId;
    }
  } catch {
    // Ignore non-browser environments
  }
  return null;
}

export function App(): React.ReactElement {
  const gameRef = useRef<GameState>(createNewGame('title'));
  const [hud, setHud] = useState<HudSnapshot>(() => getHudSnapshot(gameRef.current));
  const [popups, setPopups] = useState<ProjectedPopup[]>([]);
  const [muted, setMuted] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<CitadelSceneRenderer | null>(null);
  const soundRef = useRef<AmbientSoundscape | null>(null);

  const leftHeldRef = useRef(false);
  const rightHeldRef = useRef(false);
  const inputRef = useRef<InputState>({
    moveX: 0,
    downHeld: false,
    jumpHeld: false,
    jumpPressed: false,
    attackPressed: false,
    dodgePressed: false,
    parryPressed: false,
    healPressed: false,
    interactPressed: false,
  });

  const clearInputs = useCallback(() => {
    leftHeldRef.current = false;
    rightHeldRef.current = false;
    inputRef.current.moveX = 0;
    inputRef.current.downHeld = false;
    inputRef.current.jumpHeld = false;
  }, []);

  const syncMoveX = useCallback(() => {
    inputRef.current.moveX = (rightHeldRef.current ? 1 : 0) - (leftHeldRef.current ? 1 : 0);
  }, []);

  // Mount 3D Cel-Shaded WebGL Renderer & Soundscape once
  useEffect(() => {
    soundRef.current = new AmbientSoundscape(false);
    if (canvasRef.current) {
      rendererRef.current = new CitadelSceneRenderer(canvasRef.current);
    }
    const handleResize = (): void => {
      rendererRef.current?.resize(window.innerWidth, window.innerHeight);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('blur', clearInputs);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('blur', clearInputs);
      rendererRef.current?.dispose();
      soundRef.current?.dispose();
    };
  }, [clearInputs]);

  const handleStart = useCallback(() => {
    clearInputs();
    soundRef.current?.unlock();
    const g = createNewGame('playing');
    const roomParam = getInitialRoomParam();
    if (roomParam) {
      transitionToRoom(g, roomParam);
    }
    gameRef.current = g;
    setHud(getHudSnapshot(g));
  }, [clearInputs]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleTogglePause = useCallback(() => {
    clearInputs();
    const g = gameRef.current;
    if (g.phase === 'playing') {
      g.phase = 'paused';
      setHud(getHudSnapshot(g));
    } else if (g.phase === 'paused' || g.phase === 'shrine') {
      g.phase = 'playing';
      setHud(getHudSnapshot(g));
    }
  }, [clearInputs]);

  const handleRespawn = useCallback(() => {
    clearInputs();
    respawnAtCheckpoint(gameRef.current);
    setHud(getHudSnapshot(gameRef.current));
  }, [clearInputs]);

  const handleBuyRelic = useCallback((id: RelicId) => {
    purchaseRelic(gameRef.current, id);
    setHud(getHudSnapshot(gameRef.current));
  }, []);

  // Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const code = e.code;
      if (e.repeat) return;

      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        handleTogglePause();
        return;
      }

      const g = gameRef.current;
      if (g.phase === 'title' && (code === 'Enter' || code === 'Space')) {
        e.preventDefault();
        handleStart();
        return;
      }
      if (g.phase === 'dead' && (code === 'Enter' || code === 'Space' || code === 'KeyR')) {
        e.preventDefault();
        handleRespawn();
        return;
      }
      if (g.phase === 'victory' && (code === 'Enter' || code === 'Space')) {
        e.preventDefault();
        handleStart();
        return;
      }
      if (g.phase !== 'playing') return;

      soundRef.current?.unlock();

      if (code === 'KeyA' || code === 'ArrowLeft') {
        leftHeldRef.current = true;
        syncMoveX();
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        rightHeldRef.current = true;
        syncMoveX();
      } else if (code === 'KeyS' || code === 'ArrowDown') {
        inputRef.current.downHeld = true;
      } else if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        e.preventDefault();
        inputRef.current.jumpHeld = true;
        inputRef.current.jumpPressed = true;
      } else if (code === 'KeyJ' || code === 'KeyZ') {
        inputRef.current.attackPressed = true;
      } else if (code === 'KeyK' || code === 'KeyX') {
        inputRef.current.parryPressed = true;
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyL') {
        inputRef.current.dodgePressed = true;
      } else if (code === 'KeyQ') {
        inputRef.current.healPressed = true;
      } else if (code === 'KeyE' || code === 'KeyF') {
        inputRef.current.interactPressed = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      const code = e.code;
      if (code === 'KeyA' || code === 'ArrowLeft') {
        leftHeldRef.current = false;
        syncMoveX();
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        rightHeldRef.current = false;
        syncMoveX();
      } else if (code === 'KeyS' || code === 'ArrowDown') {
        inputRef.current.downHeld = false;
      } else if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        inputRef.current.jumpHeld = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleRespawn, handleStart, handleTogglePause, syncMoveX]);

  // Fixed-timestep 60Hz Simulation + 3D Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;
    let hudTimer = 0;

    const tick = (now: number): void => {
      const elapsed = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      acc += elapsed;

      const g = gameRef.current;
      const prevPhase = g.phase;

      while (acc >= FIXED_DT) {
        stepGame(g, inputRef.current, FIXED_DT);
        // Consume one-shot edge-triggered inputs
        inputRef.current.jumpPressed = false;
        inputRef.current.attackPressed = false;
        inputRef.current.dodgePressed = false;
        inputRef.current.parryPressed = false;
        inputRef.current.healPressed = false;
        inputRef.current.interactPressed = false;
        acc -= FIXED_DT;
      }

      if (soundRef.current) {
        soundRef.current.setBiome(g.room.biomeTone);
        soundRef.current.setPlaying(g.phase === 'playing');
        soundRef.current.processEvents(g.events);
      }

      const projectedPopups = rendererRef.current?.render(g) ?? [];

      hudTimer += elapsed;
      if (hudTimer >= 0.05 || g.phase !== prevPhase) {
        hudTimer = 0;
        setHud(getHudSnapshot(g));
        setPopups(projectedPopups);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (gameRef.current.phase !== 'playing') return;
    if ((e.target as HTMLElement).closest('button')) return;
    soundRef.current?.unlock();
    if (e.pointerType === 'mouse') {
      if (e.button === 0) inputRef.current.attackPressed = true;
      else if (e.button === 2) inputRef.current.parryPressed = true;
    }
  };

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#120D1E] outline-none"
      onPointerDown={handlePointerDown}
      onContextMenu={(e) => {
        if (gameRef.current.phase === 'playing') e.preventDefault();
      }}
    >
      <canvas ref={canvasRef} id="stride-3d-citadel" className="fixed inset-0 h-full w-full" />

      {hud.phase === 'title' && (
        <TitleScreen muted={muted} onStart={handleStart} onToggleMute={handleToggleMute} />
      )}

      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          popups={popups}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handleTogglePause}
        />
      )}

      {hud.phase === 'shrine' && (
        <ShrineModal hud={hud} onBuyRelic={handleBuyRelic} onClose={handleTogglePause} />
      )}

      {(hud.phase === 'paused' || hud.phase === 'dead' || hud.phase === 'victory') && (
        <EndOverlay
          hud={hud}
          onResume={handleTogglePause}
          onRespawn={handleRespawn}
          onNewRun={handleStart}
        />
      )}
    </div>
  );
}

export default App;
