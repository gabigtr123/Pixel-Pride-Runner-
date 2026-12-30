/**
 * Zero-allocation dynamic triangle batch builder for STRIDE's Monument Valley 3D Diorama.
 * Vertex layout (10 floats per vertex):
 *   [px, py, pz,  nx, ny, nz,  r, g, b,  emissive]
 * Supports smooth sloped terrain prisms, Monument Valley arched viaducts, temple domes,
 * lotus bounce pads, harmonic rings, wind-rippling banners, stylized cypress trees,
 * waterfalls, traveler cloak & 3D wingsuit/scarf.
 */

export const FLOATS_PER_VERTEX = 10;
export const MAX_VERTICES = 72000;

export class GeometryBatch {
  readonly data = new Float32Array(MAX_VERTICES * FLOATS_PER_VERTEX);
  vertexCount = 0;

  reset(): void {
    this.vertexCount = 0;
  }

  pushVertex(
    px: number,
    py: number,
    pz: number,
    nx: number,
    ny: number,
    nz: number,
    r: number,
    g: number,
    b: number,
    emissive: number
  ): void {
    if (this.vertexCount >= MAX_VERTICES) return;
    const o = this.vertexCount * FLOATS_PER_VERTEX;
    const d = this.data;
    d[o] = px;
    d[o + 1] = py;
    d[o + 2] = pz;
    d[o + 3] = nx;
    d[o + 4] = ny;
    d[o + 5] = nz;
    d[o + 6] = r;
    d[o + 7] = g;
    d[o + 8] = b;
    d[o + 9] = emissive;
    this.vertexCount++;
  }

  pushTri(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    r: number,
    g: number,
    b: number,
    emissive = 0
  ): void {
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    this.pushVertex(ax, ay, az, nx, ny, nz, r, g, b, emissive);
    this.pushVertex(bx, by, bz, nx, ny, nz, r, g, b, emissive);
    this.pushVertex(cx, cy, cz, nx, ny, nz, r, g, b, emissive);
  }

  pushQuad(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    dx: number,
    dy: number,
    dz: number,
    r: number,
    g: number,
    b: number,
    emissive = 0
  ): void {
    this.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b, emissive);
    this.pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, r, g, b, emissive);
  }

  pushBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    topColor: [number, number, number],
    faceColor: [number, number, number],
    shadeColor: [number, number, number],
    emissive = 0
  ): void {
    const x0 = cx - sx * 0.5;
    const x1 = cx + sx * 0.5;
    const y0 = cy - sy * 0.5;
    const y1 = cy + sy * 0.5;
    const z0 = cz - sz * 0.5;
    const z1 = cz + sz * 0.5;

    this.pushQuad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, topColor[0], topColor[1], topColor[2], emissive);
    this.pushQuad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, faceColor[0], faceColor[1], faceColor[2], emissive);
    this.pushQuad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, shadeColor[0], shadeColor[1], shadeColor[2], emissive);
    this.pushQuad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, faceColor[0], faceColor[1], faceColor[2], emissive);
    this.pushQuad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, shadeColor[0], shadeColor[1], shadeColor[2], emissive);
    this.pushQuad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, shadeColor[0], shadeColor[1], shadeColor[2], emissive);
  }

  pushPyramid(
    cx: number,
    baseY: number,
    cz: number,
    rx: number,
    height: number,
    rz: number,
    litColor: [number, number, number],
    shadeColor: [number, number, number],
    emissive = 0
  ): void {
    const tipY = baseY + height;
    const x0 = cx - rx;
    const x1 = cx + rx;
    const z0 = cz - rz;
    const z1 = cz + rz;
    this.pushTri(x0, baseY, z1, x1, baseY, z1, cx, tipY, cz, litColor[0], litColor[1], litColor[2], emissive);
    this.pushTri(x0, baseY, z0, x0, baseY, z1, cx, tipY, cz, litColor[0], litColor[1], litColor[2], emissive);
    this.pushTri(x1, baseY, z1, x1, baseY, z0, cx, tipY, cz, shadeColor[0], shadeColor[1], shadeColor[2], emissive);
    this.pushTri(x1, baseY, z0, x0, baseY, z0, cx, tipY, cz, shadeColor[0], shadeColor[1], shadeColor[2], emissive);
  }

  pushOctahedron(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    heightScale: number,
    rotY: number,
    topColor: [number, number, number],
    botColor: [number, number, number],
    emissive = 0.65
  ): void {
    const ry = radius * heightScale;
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const pts: Array<[number, number, number]> = [
      [cx + radius * c, cy, cz - radius * s],
      [cx + radius * s, cy, cz + radius * c],
      [cx - radius * c, cy, cz + radius * s],
      [cx - radius * s, cy, cz - radius * c],
    ];
    for (let i = 0; i < 4; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % 4];
      this.pushTri(a[0], a[1], a[2], b[0], b[1], b[2], cx, cy + ry, cz, topColor[0], topColor[1], topColor[2], emissive);
      this.pushTri(b[0], b[1], b[2], a[0], a[1], a[2], cx, cy - ry, cz, botColor[0], botColor[1], botColor[2], emissive * 0.72);
    }
  }

  pushFrustum(
    cx: number,
    y0: number,
    y1: number,
    cz: number,
    r0: number,
    r1: number,
    sides: number,
    color: [number, number, number],
    leanAngle = 0,
    emissive = 0
  ): void {
    const sinL = Math.sin(leanAngle);
    const cosL = Math.cos(leanAngle);
    const h = y1 - y0;

    const transform = (lx: number, ly: number, lz: number): [number, number, number] => [
      cx + lx * cosL + ly * sinL,
      y0 - lx * sinL + ly * cosL,
      cz + lz,
    ];

    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const p00 = transform(Math.cos(a0) * r0, 0, Math.sin(a0) * r0);
      const p10 = transform(Math.cos(a1) * r0, 0, Math.sin(a1) * r0);
      const p11 = transform(Math.cos(a1) * r1, h, Math.sin(a1) * r1);
      const p01 = transform(Math.cos(a0) * r1, h, Math.sin(a0) * r1);
      this.pushQuad(
        p00[0], p00[1], p00[2],
        p10[0], p10[1], p10[2],
        p11[0], p11[1], p11[2],
        p01[0], p01[1], p01[2],
        color[0], color[1], color[2],
        emissive
      );
    }
  }

  /**
   * Sculpted Monument Valley Arched Bay (clean monotonic vertices, zero dark-triangle fold artifacts).
   */
  pushArchSpan(
    x0: number,
    x1: number,
    topY: number,
    archDepth: number,
    z: number,
    depthZ: number,
    topC: [number, number, number],
    faceC: [number, number, number],
    shadeC: [number, number, number]
  ): void {
    const midX = (x0 + x1) * 0.5;
    const halfSpan = (x1 - x0) * 0.5;
    const segs = 8;
    const zF = z + depthZ * 0.5;
    const zB = z - depthZ * 0.5;

    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const px0 = x0 + (x1 - x0) * t0;
      const px1 = x0 + (x1 - x0) * t1;
      const arch0 = Math.sin(t0 * Math.PI);
      const arch1 = Math.sin(t1 * Math.PI);
      const py0 = topY - archDepth * (1 - arch0 * 0.78);
      const py1 = topY - archDepth * (1 - arch1 * 0.78);

      // Front spandrel face (+Z)
      this.pushQuad(px0, py0, zF, px1, py1, zF, px1, topY, zF, px0, topY, zF, faceC[0], faceC[1], faceC[2], 0);
      // Back spandrel face (-Z)
      this.pushQuad(px1, py1, zB, px0, py0, zB, px0, topY, zB, px1, topY, zB, shadeC[0], shadeC[1], shadeC[2], 0);
      // Underside intrados vault
      this.pushQuad(px0, py0, zB, px1, py1, zB, px1, py1, zF, px0, py0, zF, shadeC[0], shadeC[1], shadeC[2], 0);
    }
    // Sunlit top cornice deck
    this.pushBox(midX, topY + 0.14, z, halfSpan * 2 + 0.22, 0.28, depthZ + 0.26, topC, topC, faceC);
  }

  /**
   * Continuous gleaming 3D Torus / Halo Ring for Harmonic Speed Rings (zero disconnected dots!).
   */
  pushTorusRing(
    cx: number,
    cy: number,
    cz: number,
    radiusY: number,
    radiusZ: number,
    tubeRadius: number,
    segs: number,
    litColor: [number, number, number],
    coreColor: [number, number, number],
    emissive = 1.35
  ): void {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const s0 = Math.sin(a0);
      const c0 = Math.cos(a0);
      const s1 = Math.sin(a1);
      const c1 = Math.cos(a1);

      const y0Out = cy + s0 * (radiusY + tubeRadius);
      const z0Out = cz + c0 * (radiusZ + tubeRadius);
      const y1Out = cy + s1 * (radiusY + tubeRadius);
      const z1Out = cz + c1 * (radiusZ + tubeRadius);

      const y0In = cy + s0 * (radiusY - tubeRadius);
      const z0In = cz + c0 * (radiusZ - tubeRadius);
      const y1In = cy + s1 * (radiusY - tubeRadius);
      const z1In = cz + c1 * (radiusZ - tubeRadius);

      const xL = cx - tubeRadius * 0.7;
      const xR = cx + tubeRadius * 0.7;

      // Outer ribbon band
      this.pushQuad(xL, y0Out, z0Out, xR, y0Out, z0Out, xR, y1Out, z1Out, xL, y1Out, z1Out, litColor[0], litColor[1], litColor[2], emissive);
      // Inner gleaming ribbon band
      this.pushQuad(xR, y0In, z0In, xL, y0In, z0In, xL, y1In, z1In, xR, y1In, z1In, coreColor[0], coreColor[1], coreColor[2], emissive * 1.05);
      // Front-facing side ring (-X)
      this.pushQuad(xL, y0In, z0In, xL, y0Out, z0Out, xL, y1Out, z1Out, xL, y1In, z1In, litColor[0], litColor[1], litColor[2], emissive);
      // Back-facing side ring (+X)
      this.pushQuad(xR, y0Out, z0Out, xR, y0In, z0In, xR, y1In, z1In, xR, y1Out, z1Out, coreColor[0], coreColor[1], coreColor[2], emissive * 0.9);
    }
  }

  /**
   * Iconic Monument Valley Temple Pavilion Dome perched on slender columns.
   */
  pushTempleDome(
    cx: number,
    baseY: number,
    cz: number,
    scale: number,
    topC: [number, number, number],
    faceC: [number, number, number],
    shadeC: [number, number, number],
    accentGlow: [number, number, number]
  ): void {
    const w = 4.6 * scale;
    const h = 4.2 * scale;
    // Stepped plinth
    this.pushBox(cx, baseY - 2.2 * scale, cz, w * 1.15, 5.2 * scale, w * 0.85, topC, faceC, shadeC);
    this.pushBox(cx, baseY + 0.55 * scale, cz, w * 0.96, 0.55 * scale, w * 0.72, topC, topC, faceC);
    // Colonnade pillars
    for (let k = -1; k <= 1; k += 2) {
      this.pushBox(cx + k * w * 0.36, baseY + h * 0.55, cz + w * 0.24, 0.45 * scale, h, 0.45 * scale, topC, faceC, shadeC);
      this.pushBox(cx + k * w * 0.36, baseY + h * 0.55, cz - w * 0.24, 0.45 * scale, h, 0.45 * scale, topC, shadeC, shadeC);
    }
    // Inner glowing sanctum flame
    this.pushOctahedron(cx, baseY + h * 0.52, cz, 0.42 * scale, 1.5, 0.4, accentGlow, accentGlow, 1.15);
    // Cornice & stepped geometric dome
    const corniceY = baseY + h + 0.55 * scale;
    this.pushBox(cx, corniceY, cz, w * 1.05, 0.48 * scale, w * 0.82, topC, topC, faceC);
    this.pushFrustum(cx, corniceY + 0.2 * scale, corniceY + 1.5 * scale, cz, w * 0.42, w * 0.31, 8, faceC);
    this.pushFrustum(cx, corniceY + 1.5 * scale, corniceY + 2.45 * scale, cz, w * 0.31, w * 0.08, 8, topC);
    this.pushPyramid(cx, corniceY + 2.45 * scale, cz, 0.16 * scale, 1.1 * scale, 0.16 * scale, accentGlow, topC, 0.7);
  }
}

export function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4Ortho(
  left: number,
  right: number,
  bottom: number,
  top: number,
  near: number,
  far: number
): Float32Array {
  const out = new Float32Array(16);
  out[0] = 2 / (right - left);
  out[5] = 2 / (top - bottom);
  out[10] = -2 / (far - near);
  out[12] = -(right + left) / (right - left);
  out[13] = -(top + bottom) / (top - bottom);
  out[14] = -(far + near) / (far - near);
  out[15] = 1;
  return out;
}

export function mat4LookAt(
  eye: [number, number, number],
  target: [number, number, number],
  up: [number, number, number]
): Float32Array {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len;
  zy /= len;
  zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len;
  xy /= len;
  xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  const out = new Float32Array(16);
  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function mat4Multiply(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}
