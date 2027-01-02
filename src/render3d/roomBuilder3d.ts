import * as THREE from 'three';
import { getTile } from '../core/tilemap.ts';
import type { ParsedRoom } from '../core/types.ts';
import { BIOME_THEMES, createToonMaterial } from './toonMaterials.ts';

export interface BuiltRoom3D {
  group: THREE.Group;
  torchLights: Array<{ light: THREE.PointLight; flame: THREE.Mesh; baseIntensity: number; phase: number }>;
  chestLids: Map<string, { lidPivot: THREE.Group; glow: THREE.PointLight }>;
  shrineCrystal: THREE.Mesh | null;
  dispose: () => void;
}

/**
 * Converts a 2D ParsedRoom tile grid into rich, deep, true 3D cel-shaded Citadel architecture:
 * - Beveled 3D stone masonry blocks with cornice top lips & slight depth variation
 * - 3D timber-and-iron drop-through bridges
 * - 3D iron spike clusters
 * - Recessed 3D arched colonnade back-walls opening onto distant 3D mountain spires & sun/moon
 * - Flickering 3D wall torches with real dynamic PointLights
 * - Interactive 3D Treasure Chests & Sanctuary Shrine bonfire altar
 */
export function buildRoom3D(room: ParsedRoom): BuiltRoom3D {
  const theme = BIOME_THEMES[room.biomeTone];
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const torchLights: BuiltRoom3D['torchLights'] = [];
  const chestLids = new Map<string, { lidPivot: THREE.Group; glow: THREE.PointLight }>();
  let shrineCrystal: THREE.Mesh | null = null;

  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Shared geometries & cel-shaded materials
  const stoneGeo = track(new THREE.BoxGeometry(1.0, 1.0, 2.5));
  const trimLipGeo = track(new THREE.BoxGeometry(1.04, 0.18, 2.66));
  const plankGeo = track(new THREE.BoxGeometry(1.0, 0.24, 1.9));
  const spikeGeo = track(new THREE.ConeGeometry(0.18, 0.72, 4));
  const columnGeo = track(new THREE.BoxGeometry(1.1, room.height, 1.2));

  const stoneMatA = track(createToonMaterial(theme.stonePrimary));
  const stoneMatB = track(createToonMaterial(theme.stoneAlt));
  const trimMat = track(createToonMaterial(theme.stoneTrim));
  const backWallMat = track(createToonMaterial(theme.backWall));
  const woodMat = track(createToonMaterial(theme.woodBridge));
  const ironMat = track(createToonMaterial('#252236'));
  const spikeMat = track(createToonMaterial('#9BA6BD', { emissive: '#591628', emissiveIntensity: 0.35 }));
  const goldMat = track(createToonMaterial('#E8B44C', { emissive: '#7A4C10', emissiveIntensity: 0.25 }));

  // 1. Tile Grid -> 3D Stone Blocks, Cornice Lips, One-Way Bridges & Spikes
  for (let ty = 0; ty < room.height; ty++) {
    for (let tx = 0; tx < room.width; tx++) {
      const tile = getTile(room, tx, ty);
      const wx = tx + 0.5;
      const wy = ty + 0.5;

      if (tile === 'solid') {
        const alt = (tx + ty) % 2 === 0;
        const block = new THREE.Mesh(stoneGeo, alt ? stoneMatA : stoneMatB);
        const zJitter = ((tx * 7 + ty * 13) % 3 - 1) * 0.04;
        block.position.set(wx, wy, zJitter);
        block.castShadow = true;
        block.receiveShadow = true;
        group.add(block);

        // Top cornice sandstone/moss cap lip whenever exposed to open air above!
        if (ty + 1 < room.height && getTile(room, tx, ty + 1) !== 'solid') {
          const lip = new THREE.Mesh(trimLipGeo, trimMat);
          lip.position.set(wx, ty + 0.94, 0.02);
          lip.castShadow = true;
          lip.receiveShadow = true;
          group.add(lip);
        }
      } else if (tile === 'platform') {
        // Sculpted 3D timber-and-iron drop-through bridge plank
        const plank = new THREE.Mesh(plankGeo, woodMat);
        plank.position.set(wx, ty + 0.88, 0);
        plank.castShadow = true;
        plank.receiveShadow = true;
        group.add(plank);

        const rail = new THREE.Mesh(track(new THREE.BoxGeometry(1.0, 0.08, 0.14)), ironMat);
        rail.position.set(wx, ty + 0.72, 0.88);
        group.add(rail);
      } else if (tile === 'spike') {
        // 3D cluster of 3 faceted metallic iron spikes
        for (let s = -1; s <= 1; s++) {
          const sp = new THREE.Mesh(spikeGeo, spikeMat);
          sp.position.set(wx + s * 0.28, ty + 0.36, (s % 2) * 0.18);
          sp.castShadow = true;
          group.add(sp);
        }
      }
    }
  }

  // 2. Recessed 3D Architectural Colonnade Back-Wall & Tall Window Bays (z = -2.2)
  const baySpacing = 6;
  for (let bx = 2; bx < room.width - 1; bx += baySpacing) {
    const col = new THREE.Mesh(columnGeo, backWallMat);
    col.position.set(bx, room.height * 0.5, -2.1);
    col.receiveShadow = true;
    group.add(col);

    // Upper stone arch lintel beam connecting colonnade pillars
    const lintel = new THREE.Mesh(
      track(new THREE.BoxGeometry(baySpacing, 1.4, 1.0)),
      backWallMat
    );
    lintel.position.set(bx + baySpacing * 0.5, room.height - 2.2, -2.1);
    group.add(lintel);
  }
  // Low parapet back-wall along bottom of room for architectural grounding
  const parapet = new THREE.Mesh(
    track(new THREE.BoxGeometry(room.width + 4, 2.8, 0.9)),
    backWallMat
  );
  parapet.position.set(room.width * 0.5, 1.4, -2.2);
  parapet.receiveShadow = true;
  group.add(parapet);

  // 3. Vivid Vertical 3D Sky Gradient Backdrop + Distant Citadel Spires + Glowing Sun/Moon Halo!
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 128;
  const sCtx = skyCanvas.getContext('2d')!;
  const grad = sCtx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(0.58, theme.fogColor);
  grad.addColorStop(1, theme.skyBottom);
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 4, 128);
  const skyTex = track(new THREE.CanvasTexture(skyCanvas));
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyBackdrop = new THREE.Mesh(
    track(new THREE.PlaneGeometry(room.width + 64, 52)),
    track(new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false }))
  );
  skyBackdrop.position.set(room.width * 0.5, room.height * 0.55, -34);
  group.add(skyBackdrop);

  const spireMat = track(createToonMaterial(theme.spireColor));
  for (let i = 0; i < 9; i++) {
    const sx = -8 + i * 7.5;
    const sh = 12 + ((i * 19) % 14);
    const sw = 2.6 + (i % 3) * 1.1;
    const tower = new THREE.Mesh(track(new THREE.BoxGeometry(sw, sh, sw)), spireMat);
    tower.position.set(sx, sh * 0.5 - 2, -16 - (i % 3) * 5);
    group.add(tower);

    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(sw * 0.85, 4.2, 4)), spireMat);
    roof.rotation.y = Math.PI * 0.25;
    roof.position.set(sx, sh - 2 + 2.1, -16 - (i % 3) * 5);
    group.add(roof);
  }

  // Glowing 3D Celestial Sun / Moon Disc + Warm Atmospheric Halo Ring
  const sunPos = new THREE.Vector3(room.width * 0.52, room.height * 0.68, -28);
  const sunHalo = new THREE.Mesh(
    track(new THREE.CircleGeometry(6.8, 28)),
    track(new THREE.MeshBasicMaterial({ color: theme.skyBottom, transparent: true, opacity: 0.28, fog: false }))
  );
  sunHalo.position.copy(sunPos).add(new THREE.Vector3(0, 0, -0.4));
  group.add(sunHalo);

  const sunMesh = new THREE.Mesh(
    track(new THREE.SphereGeometry(3.4, 18, 14)),
    track(new THREE.MeshBasicMaterial({ color: theme.sunDisc, fog: false }))
  );
  sunMesh.position.copy(sunPos);
  group.add(sunMesh);

  // 4. Flickering Dual-Layer 3D Wall Torches with Real Dynamic PointLights
  const sconceGeo = track(new THREE.CylinderGeometry(0.18, 0.09, 0.72, 6));
  const flameOuterGeo = track(new THREE.ConeGeometry(0.24, 0.62, 5));
  const flameInnerGeo = track(new THREE.OctahedronGeometry(0.15, 0));
  const flameOuterMat = track(new THREE.MeshBasicMaterial({ color: theme.torchLight }));
  const flameInnerMat = track(new THREE.MeshBasicMaterial({ color: '#FFF8D6' }));

  for (let i = 0; i < room.torches.length; i++) {
    const t = room.torches[i];
    const sconce = new THREE.Mesh(sconceGeo, ironMat);
    sconce.position.set(t.x, t.y - 0.22, -1.25);
    group.add(sconce);

    const flame = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    flame.position.set(t.x, t.y + 0.36, -1.25);
    const core = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    core.position.set(0, -0.08, 0.04);
    flame.add(core);
    group.add(flame);

    if (i < 5) {
      const light = new THREE.PointLight(theme.torchLight, 6.2, 13.5, 1.45);
      light.position.set(t.x, t.y + 0.5, -0.35);
      group.add(light);
      torchLights.push({ light, flame, baseIntensity: 6.2, phase: i * 1.7 });
    }
  }

  // 5. Interactive 3D Treasure Chests
  for (const chest of room.chests) {
    const chestGroup = new THREE.Group();
    chestGroup.position.set(chest.x, chest.y, 0);

    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.55, 0.68)), woodMat);
    base.position.y = 0.28;
    base.castShadow = true;
    chestGroup.add(base);

    const trimBand = new THREE.Mesh(track(new THREE.BoxGeometry(1.0, 0.12, 0.72)), goldMat);
    trimBand.position.y = 0.52;
    chestGroup.add(trimBand);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.55, -0.34);
    const lid = new THREE.Mesh(track(new THREE.BoxGeometry(0.98, 0.26, 0.70)), goldMat);
    lid.position.set(0, 0.13, 0.34);
    lid.castShadow = true;
    lidPivot.add(lid);
    if (chest.opened) lidPivot.rotation.x = -1.15;
    chestGroup.add(lidPivot);

    const glow = new THREE.PointLight(chest.rewardRelic ? '#5CE6FF' : '#FFE08A', chest.opened ? 0 : 3.2, 5.5);
    glow.position.set(0, 0.9, 0.3);
    chestGroup.add(glow);

    group.add(chestGroup);
    chestLids.set(chest.id, { lidPivot, glow });
  }

  // 6. Monumental 3D Sanctuary Shrine Altar (Checkpoint + Relic Forge)
  if (room.shrine) {
    const sg = new THREE.Group();
    sg.position.set(room.shrine.x, room.shrine.y, 0);

    const plinth = new THREE.Mesh(track(new THREE.CylinderGeometry(1.05, 1.35, 0.55, 8)), trimMat);
    plinth.position.y = 0.28;
    plinth.receiveShadow = true;
    sg.add(plinth);

    const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.65, 1.15, 6)), stoneMatA);
    pillar.position.y = 1.05;
    pillar.castShadow = true;
    sg.add(pillar);

    const crystalMat = track(
      createToonMaterial('#5CF2D6', { emissive: '#38E8D0', emissiveIntensity: 0.9 })
    );
    shrineCrystal = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.55, 0)), crystalMat);
    shrineCrystal.position.y = 2.45;
    sg.add(shrineCrystal);

    const shrineLight = new THREE.PointLight('#5CF2D6', 7.5, 14, 1.4);
    shrineLight.position.set(0, 2.5, 0.8);
    sg.add(shrineLight);

    group.add(sg);
  }

  // 7. Glowing 3D Doorway Beacons at Left/Right Exits
  const beaconMat = track(new THREE.MeshBasicMaterial({ color: '#FFE08A', transparent: true, opacity: 0.55 }));
  for (const exit of room.exits) {
    const bx = exit.side === 'right' ? room.width - 0.35 : 0.35;
    const beacon = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 2.6, 1.6)), beaconMat);
    beacon.position.set(bx, 3.2, 0);
    group.add(beacon);
  }

  return {
    group,
    torchLights,
    chestLids,
    shrineCrystal,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
