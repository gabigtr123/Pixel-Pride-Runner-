import type { RunState } from '../core/types.ts';

/**
 * Calibrated metric dimensions of our 6 articulated painted warrior limb textures
 * extracted from the 512px source illustration (scale: 1 world meter = 188 source px -> ~2.22m tall hero).
 */
export const RIG_PX_PER_M = 188.0;
export const RIG_PART_SIZE_M = 256.0 / RIG_PX_PER_M; // 1.362m for 256x256 limb textures
export const RIG_SWORD_SIZE_M = 448.0 / RIG_PX_PER_M; // 2.383m for 448x448 sword arm texture

// Anatomical joint offsets in world meters (in right-facing local space: +X right, +Y up)
export const RIG_JOINTS = {
  thighLen: 90 / RIG_PX_PER_M, // 0.479m hip -> knee
  neckX: 14 / RIG_PX_PER_M,
  neckY: 126 / RIG_PX_PER_M,
  shFrontX: 38 / RIG_PX_PER_M,
  shFrontY: 102 / RIG_PX_PER_M,
  shBackX: -34 / RIG_PX_PER_M,
  shBackY: 98 / RIG_PX_PER_M,
  hipFrontX: 16 / RIG_PX_PER_M,
  hipFrontY: -8 / RIG_PX_PER_M,
  hipBackX: -16 / RIG_PX_PER_M,
  hipBackY: -8 / RIG_PX_PER_M,
} as const;

/**
 * Right-facing skeletal pose angles in RADIANS (CCW positive in +X right / +Y up coordinates):
 * - Positive limb angle swings limb FORWARD/RIGHT
 * - Negative limb angle swings limb BACKWARD/LEFT
 * - Positive torso angle tilts torso BACKWARD; negative leans FORWARD into sprint/slash
 */
export interface HeroSkeletalPose {
  hipY: number;
  torso: number;
  head: number;
  fThigh: number;
  fKnee: number;
  bThigh: number;
  bKnee: number;
  fArm: number;
  bArm: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes fluid, responsive 60fps skeletal joint angles from live physics state.
 * Shared identically by both the 3D (2.5D WebGL) and 2D (Illustrated Canvas) renderers!
 */
export function computeHeroPose(state: RunState): HeroSkeletalPose {
  const r = state.runner;
  const t = state.time;
  const speedAbs = Math.abs(r.vx);
  const runBlend = Math.min(1, Math.max(0, (speedAbs - 0.5) / 5.5));

  // Base breathing combat idle stance (grounded feet planted solidly at y = 0)
  const breathe = Math.sin(t * 3.0);
  const idle: HeroSkeletalPose = {
    hipY: 1.01 + breathe * 0.018,
    torso: -0.04 + breathe * 0.02,
    head: 0.02 - breathe * 0.015,
    fThigh: 0.40,
    fKnee: -0.34,
    bThigh: -0.38,
    bKnee: -0.10,
    fArm: 0.02 + breathe * 0.05,
    bArm: -0.24 - breathe * 0.04,
  };

  let pose: HeroSkeletalPose;

  if (r.sliding) {
    // Low athletic combat slide / crouch
    pose = {
      hipY: speedAbs > 2.0 ? 0.58 : 0.72,
      torso: speedAbs > 2.0 ? 0.54 : -0.18,
      head: speedAbs > 2.0 ? -0.34 : 0.14,
      fThigh: speedAbs > 2.0 ? 1.32 : 0.85,
      fKnee: speedAbs > 2.0 ? -0.22 : -1.05,
      bThigh: speedAbs > 2.0 ? 0.24 : -0.42,
      bKnee: speedAbs > 2.0 ? -1.68 : -0.65,
      fArm: speedAbs > 2.0 ? -0.78 : -0.12,
      bArm: speedAbs > 2.0 ? 0.42 : -0.32,
    };
  } else if (r.grinding) {
    const sway = Math.sin(t * 9.0) * 0.08;
    pose = {
      hipY: 0.96 + Math.abs(sway) * 0.04,
      torso: -0.22 + sway,
      head: 0.12,
      fThigh: 0.64,
      fKnee: -0.68,
      bThigh: -0.52,
      bKnee: -0.46,
      fArm: 0.36 + sway,
      bArm: -0.52 - sway,
    };
  } else if (!r.grounded) {
    // Airborne: rising leap tuck, gliding wingsuit sweep, or dive-slam plunge
    if (r.diving) {
      pose = {
        hipY: 0.92,
        torso: -0.48,
        head: 0.26,
        fThigh: 0.42,
        fKnee: -0.92,
        bThigh: -0.68,
        bKnee: -0.45,
        fArm: -0.95,
        bArm: -0.72,
      };
    } else if (r.gliding) {
      const flutter = Math.sin(t * 11) * 0.07;
      pose = {
        hipY: 1.02,
        torso: -0.34,
        head: 0.22,
        fThigh: 0.28 + flutter,
        fKnee: -0.62,
        bThigh: -0.55 - flutter,
        bKnee: -0.48,
        fArm: -0.65 + flutter,
        bArm: -0.62 - flutter,
      };
    } else if (r.vy > 1.5) {
      // Ascending athletic jump tuck
      pose = {
        hipY: 1.06,
        torso: -0.18,
        head: 0.10,
        fThigh: 1.08,
        fKnee: -1.42,
        bThigh: -0.46,
        bKnee: -1.18,
        fArm: 0.56,
        bArm: -0.68,
      };
    } else {
      // Descending preparing to land
      pose = {
        hipY: 1.03,
        torso: -0.12,
        head: 0.05,
        fThigh: 0.68,
        fKnee: -0.76,
        bThigh: -0.34,
        bKnee: -0.72,
        fArm: 0.22,
        bArm: -0.48,
      };
    }
  } else if (runBlend > 0.02) {
    // Full opposing 60fps 2-segment sprint cycle blended smoothly from idle!
    const p = r.runPhase;
    const sF = Math.sin(p);
    const cF = Math.cos(p);
    const sB = Math.sin(p + Math.PI);
    const cB = Math.cos(p + Math.PI);

    const runPose: HeroSkeletalPose = {
      hipY: 0.94 + Math.abs(sF) * 0.095,
      torso: -0.25 - Math.min(0.10, speedAbs * 0.004),
      head: 0.14,
      fThigh: sF * 0.92 + 0.06,
      fKnee: -Math.max(0.14, 0.72 - cF * 0.66),
      bThigh: sB * 0.92 + 0.06,
      bKnee: -Math.max(0.14, 0.72 - cB * 0.66),
      fArm: -sF * 0.52 - 0.18,
      bArm: Math.max(-0.74, Math.min(0.46, sF * 0.66 - 0.12)),
    };

    pose = {
      hipY: lerp(idle.hipY, runPose.hipY, runBlend),
      torso: lerp(idle.torso, runPose.torso, runBlend),
      head: lerp(idle.head, runPose.head, runBlend),
      fThigh: lerp(idle.fThigh, runPose.fThigh, runBlend),
      fKnee: lerp(idle.fKnee, runPose.fKnee, runBlend),
      bThigh: lerp(idle.bThigh, runPose.bThigh, runBlend),
      bKnee: lerp(idle.bKnee, runPose.bKnee, runBlend),
      fArm: lerp(idle.fArm, runPose.fArm, runBlend),
      bArm: lerp(idle.bArm, runPose.bArm, runBlend),
    };
  } else {
    pose = idle;
  }

  // Overlay explosive 3-Hit Sunblade Slash & Shadow Dash upper-body swing!
  if (r.slashTimer > 0) {
    const progress = 1 - Math.max(0, Math.min(1, r.slashTimer / 0.24));
    // Fast ease-out whip (snaps through strike zone on frames 1-3, crisp follow-through!)
    const swing = 1 - Math.pow(1 - progress, 3);
    const combo = r.slashCombo || 1;
    if (combo === 1) {
      // Hit 1: Overhead downward cleave (+1.25 -> -1.10)
      pose.fArm = lerp(1.25, -1.12, swing);
      pose.torso = lerp(0.12, -0.38, swing);
      pose.bArm = lerp(0.20, -0.78, swing);
    } else if (combo === 2) {
      // Hit 2: Rising upward slash (-1.15 -> +1.18)
      pose.fArm = lerp(-1.15, 1.18, swing);
      pose.torso = lerp(-0.34, 0.08, swing);
      pose.bArm = lerp(-0.72, 0.24, swing);
    } else {
      // Hit 3: Wide heavy Sunblade finisher (+1.48 -> -1.32)
      pose.fArm = lerp(1.48, -1.32, swing);
      pose.torso = lerp(0.18, -0.46, swing);
      pose.bArm = lerp(0.28, -0.82, swing);
    }
    pose.head = -pose.torso * 0.55;
  } else if (r.dashing) {
    pose.torso = -0.42;
    pose.head = 0.24;
    pose.fArm = -0.82;
    pose.bArm = -0.72;
  }

  return pose;
}
