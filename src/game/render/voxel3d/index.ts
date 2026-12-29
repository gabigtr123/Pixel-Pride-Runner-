import { resolveBackdropId } from '../../artAssets';
import { BIOMES } from '../../constants';
import type { RenderEnvironment } from '../../renderer';
import type { BiomePalette, GameState, OrientationMode } from '../../types';
import {
  CHRISTMAS_BIOME_PALETTE,
  NEON_BIOME_PALETTE,
  PLASTIC_BIOME_PALETTE,
  WINTER_BIOME_PALETTE,
} from '../../weather';
import { sharedBiomeTransition, type VisualBackdropId } from '../biomeTransition';
import { computeCamera3D, type Camera3DFrame, type Camera3DMode } from './math3d';
import { render3DScreenOverlay, renderBatchCanvas2DFallback } from './overlay3dRenderer';
import { buildScene3D } from './scene3dBuilder';
import { VoxelSceneBatch, WebGL3DRenderer } from './webgl3dRenderer';

export type { Camera3DFrame, Camera3DMode } from './math3d';
export { computeCamera3D, projectPointToScreen, worldYFrom2D } from './math3d';
export { buildVoxelSpriteModel, computePixelDepthMap } from './voxelizer';
export {
  emitBoss3DModel,
  emitEnemy3DModel,
  emitHero3DModel,
  emitPet3DModel,
  emitPickup3DModel,
  type Hero3DAnim,
} from './models3d';
export { buildScene3D, computeSky3DParams, getBiomeArchetype } from './scene3dBuilder';
export { VoxelSceneBatch, WebGL3DRenderer } from './webgl3dRenderer';

const sharedBatch = new VoxelSceneBatch();

export interface Render3DResult {
  usedWebGL2: boolean;
  camera: Camera3DFrame;
  boxCount: number;
  pyramidCount: number;
  prismCount: number;
}

/**
 * Top-level entry point for Pixel Stride 3D Mode (Beta).
 * Renders the complete 3D Voxel Diorama via hardware WebGL2 (with 2048x2048 texel-snapped PCF shadows,
 * linear lighting, HDR bloom, subtle tilt-shift DoF & ACES Filmic tonemapping) and composites crisp
 * DPR-scaled 3D-projected overlays onto the 2D overlay canvas.
 */
export function renderGameWorld3D(
  glRenderer: WebGL3DRenderer | null,
  overlayCtx: CanvasRenderingContext2D,
  state: GameState,
  mode: OrientationMode,
  env: RenderEnvironment | undefined,
  viewportW: number,
  viewportH: number,
  cameraMode: Camera3DMode = 'diorama',
  dpr = 1,
): Render3DResult {
  const christmasTheme = Boolean(env?.christmasTheme ?? state.christmasTheme);
  const winterTheme = !christmasTheme && Boolean(env?.winterTheme);
  const neonTheme = !christmasTheme && !winterTheme && Boolean(env?.neonTheme);
  const plasticTheme = !christmasTheme && !winterTheme && !neonTheme && Boolean(env?.plasticTheme);

  const safeZoneIdx = ((state.zoneIndex % BIOMES.length) + BIOMES.length) % BIOMES.length;
  const targetPalette: BiomePalette = christmasTheme
    ? CHRISTMAS_BIOME_PALETTE
    : winterTheme
      ? WINTER_BIOME_PALETTE
      : neonTheme
        ? NEON_BIOME_PALETTE
        : plasticTheme
          ? PLASTIC_BIOME_PALETTE
          : BIOMES[safeZoneIdx];

  const targetId: VisualBackdropId = plasticTheme
    ? 'plastic'
    : resolveBackdropId(state, winterTheme, christmasTheme, neonTheme);

  const allowAnticipation =
    !christmasTheme &&
    !winterTheme &&
    !neonTheme &&
    !plasticTheme &&
    state.gameMode !== 'odyssey';

  const transition = sharedBiomeTransition.update({
    elapsed: state.elapsed,
    targetId,
    targetPalette,
    zoneIndex: state.zoneIndex,
    isTitle: state.phase === 'title',
    distance: state.distance,
    allowAnticipation,
  });

  const nightFactor = typeof env?.nightFactor === 'number' ? env.nightFactor : 0;
  const aspect = viewportW > 0 && viewportH > 0 ? viewportW / viewportH : 16 / 9;
  const camera = computeCamera3D(state, mode, aspect, cameraMode);

  const sky = buildScene3D(sharedBatch, state, transition.palette, {
    winterTheme,
    christmasTheme,
    neonTheme,
    plasticTheme,
    nightFactor,
  });

  const usedWebGL2 = Boolean(glRenderer && !glRenderer.isContextLost());
  const overlayW = overlayCtx.canvas.width || viewportW;
  const overlayH = overlayCtx.canvas.height || viewportH;

  if (usedWebGL2 && glRenderer) {
    glRenderer.render(sharedBatch, camera, sky);
    render3DScreenOverlay(overlayCtx, state, camera, overlayW, overlayH, {
      neonTheme,
      showPhysicsVectors: Boolean(env?.showPhysicsVectors),
      clearCanvas: true,
      dpr,
    });
  } else {
    renderBatchCanvas2DFallback(overlayCtx, sharedBatch, camera, sky, overlayW, overlayH);
    render3DScreenOverlay(overlayCtx, state, camera, overlayW, overlayH, {
      neonTheme,
      showPhysicsVectors: Boolean(env?.showPhysicsVectors),
      clearCanvas: false,
      dpr,
    });
  }

  return {
    usedWebGL2,
    camera,
    boxCount: sharedBatch.boxCount,
    pyramidCount: sharedBatch.pyramidCount,
    prismCount: sharedBatch.prismCount,
  };
}
