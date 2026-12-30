import type { SaveData, StageRecord, WorldId } from './types.ts';

const STORAGE_KEY = 'stride_v9_save_v1';

export function createDefaultSave(): SaveData {
  return {
    dimension: '3d',
    muted: false,
    lastWorldId: 'dunes',
    lastStageId: 'dunes-1',
    stages: {},
    endlessBestDistance: 0,
    endlessBestShards: 0,
  };
}

export function loadSaveData(): SaveData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultSave();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      dimension: parsed.dimension === '2d' ? '2d' : '3d',
      muted: Boolean(parsed.muted),
      lastWorldId:
        parsed.lastWorldId === 'sanctum' || parsed.lastWorldId === 'observatory'
          ? parsed.lastWorldId
          : 'dunes',
      lastStageId: typeof parsed.lastStageId === 'string' ? parsed.lastStageId : 'dunes-1',
      stages: parsed.stages && typeof parsed.stages === 'object' ? parsed.stages : {},
      endlessBestDistance:
        typeof parsed.endlessBestDistance === 'number' ? parsed.endlessBestDistance : 0,
      endlessBestShards:
        typeof parsed.endlessBestShards === 'number' ? parsed.endlessBestShards : 0,
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

export function recordStageCompletion(
  save: SaveData,
  stageId: string,
  shards: number,
  flow: number,
  stars: number
): SaveData {
  const prev: StageRecord | undefined = save.stages[stageId];
  const nextRecord: StageRecord = {
    completed: true,
    bestShards: Math.max(prev?.bestShards ?? 0, shards),
    bestFlow: Math.max(prev?.bestFlow ?? 0, flow),
    stars: Math.max(prev?.stars ?? 0, stars),
  };
  const next: SaveData = {
    ...save,
    stages: {
      ...save.stages,
      [stageId]: nextRecord,
    },
  };
  persistSaveData(next);
  return next;
}

export function recordEndlessRun(
  save: SaveData,
  distance: number,
  shards: number
): SaveData {
  const next: SaveData = {
    ...save,
    endlessBestDistance: Math.max(save.endlessBestDistance, Math.floor(distance)),
    endlessBestShards: Math.max(save.endlessBestShards, shards),
  };
  persistSaveData(next);
  return next;
}

export function countCompletedStagesInWorld(save: SaveData, worldId: WorldId): number {
  let count = 0;
  for (let i = 1; i <= 3; i++) {
    if (save.stages[`${worldId}-${i}`]?.completed) count++;
  }
  return count;
}
