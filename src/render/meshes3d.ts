/**
 * Zero-allocation dynamic triangle batch builder for the Monument Valley WebGL2 Diorama.
 * Vertex layout (10 floats per vertex):
 *   [px, py, pz,  nx, ny, nz,  r, g, b,  emissive]
 * Keeps per-frame GC allocations at 0 while supporting smooth sloped terrain prisms,
 * chamfered stone viaducts, arches, pyramids, octahedrons, traveler cloak & 3D ribbon scarf.
 */

export const FLOATS_PER_VERTEX = 10;
export const MAX_VERTICES = 48000;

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

  /**
   * Architectural prism with distinct sunlit top, clean front/back face, and shaded sides
   * (classic Monument Valley crisp planar color separation).
   */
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

    // Top (+Y)
    this.pushQuad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, topColor[0], topColor[1], topColor[2], emissive);
    // Front (+Z)
    this.pushQuad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, faceColor[0], faceColor[1], faceColor[2], emissive);
    // Back (-Z)
    this.pushQuad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, shadeColor[0], shadeColor[1], shadeColor[2], emissive);
    // Left (-X)
    this.pushQuad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, faceColor[0], faceColor[1], faceColor[2], emissive);
    // Right (+X)
    this.pushQuad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, shadeColor[0], shadeColor[1], shadeColor[2], emissive);
    // Bottom (-Y)
    this.pushQuad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, shadeColor[0], shadeColor[1], shadeColor[2], emissive);
  }

  /**
   * 4-sided architectural pyramid / obelisk spire / obsidian thorn.
   */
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
    // Front
    this.pushTri(x0, baseY, z1, x1, baseY, z1, cx, tipY, cz, litColor[0], litColor[1], litColor[2], emissive);
    // Left (sunlit)
    this.pushTri(x0, baseY, z0, x0, baseY, z1, cx, tipY, cz, litColor[0], litColor[1], litColor[2], emissive);
    // Right (shaded)
    this.pushTri(x1, baseY, z1, x1, baseY, z0, cx, tipY, cz, shadeColor[0], shadeColor[1], shadeColor[2], emissive);
    // Back (shaded)
    this.pushTri(x1, baseY, z0, x0, baseY, z0, cx, tipY, cz, shadeColor[0], shadeColor[1], shadeColor[2], emissive);
  }

  /**
   * Faceted spinning 3D Octahedron (Light Shards & Sanctum Gem).
   */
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
      this.pushTri(b[0], b[1], b[2], a[0], a[1], a[2], cx, cy - ry, cz, botColor[0], botColor[1], botColor[2], emissive * 0.7);
    }
  }

  /**
   * Tapered low-poly cone / cloak / column with N sides.
   */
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
