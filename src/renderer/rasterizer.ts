import type { ClipVertex } from './pipeline';

export interface FragmentOutput {
  r: number;
  g: number;
  b: number;
  a: number;
}

export type FragmentShader = (
  worldPosX: number,
  worldPosY: number,
  worldPosZ: number,
  normalX: number,
  normalY: number,
  normalZ: number,
  tangentX: number,
  tangentY: number,
  tangentZ: number,
  uvU: number,
  uvV: number,
  material: any,
  out: FragmentOutput
) => void;

export interface RasterizerState {
  width: number;
  height: number;
  framebuffer: Uint8ClampedArray;
  zbuffer: Float32Array;
  zTest: boolean;
  cullFace: boolean;
  fragmentShader: FragmentShader;
}

function edgeCross(x1: number, y1: number, x2: number, y2: number, x: number, y: number): number {
  return (x - x1) * (y2 - y1) - (y - y1) * (x2 - x1);
}

export function drawTriangle(
  state: RasterizerState,
  v0: ClipVertex,
  v1: ClipVertex,
  v2: ClipVertex
): void {
  const { framebuffer, zbuffer, width, height, zTest, cullFace, fragmentShader } = state;

  const p0x = v0.position[0], p0y = v0.position[1], p0z = v0.position[2], p0w = v0.position[3];
  const p1x = v1.position[0], p1y = v1.position[1], p1z = v1.position[2], p1w = v1.position[3];
  const p2x = v2.position[0], p2y = v2.position[1], p2z = v2.position[2], p2w = v2.position[3];

  const area = edgeCross(p0x, p0y, p1x, p1y, p2x, p2y);
  if (area === 0) return;

  if (cullFace && area < 0) return;

  const invArea = 1 / area;

  let minY = Math.min(p0y, p1y, p2y);
  let maxY = Math.max(p0y, p1y, p2y);

  const startY = Math.max(0, Math.floor(minY));
  const endY = Math.min(height - 1, Math.ceil(maxY));

  if (startY > endY) return;

  const w0Recip = 1 / p0w;
  const w1Recip = 1 / p1w;
  const w2Recip = 1 / p2w;

  const wx0 = v0.worldPos[0] * w0Recip;
  const wy0 = v0.worldPos[1] * w0Recip;
  const wz0 = v0.worldPos[2] * w0Recip;
  const wx1 = v1.worldPos[0] * w1Recip;
  const wy1 = v1.worldPos[1] * w1Recip;
  const wz1 = v1.worldPos[2] * w1Recip;
  const wx2 = v2.worldPos[0] * w2Recip;
  const wy2 = v2.worldPos[1] * w2Recip;
  const wz2 = v2.worldPos[2] * w2Recip;

  const nx0 = v0.normal[0] * w0Recip;
  const ny0 = v0.normal[1] * w0Recip;
  const nz0 = v0.normal[2] * w0Recip;
  const nx1 = v1.normal[0] * w1Recip;
  const ny1 = v1.normal[1] * w1Recip;
  const nz1 = v1.normal[2] * w1Recip;
  const nx2 = v2.normal[0] * w2Recip;
  const ny2 = v2.normal[1] * w2Recip;
  const nz2 = v2.normal[2] * w2Recip;

  const tx0 = v0.tangent[0] * w0Recip;
  const ty0 = v0.tangent[1] * w0Recip;
  const tz0 = v0.tangent[2] * w0Recip;
  const tx1 = v1.tangent[0] * w1Recip;
  const ty1 = v1.tangent[1] * w1Recip;
  const tz1 = v1.tangent[2] * w1Recip;
  const tx2 = v2.tangent[0] * w2Recip;
  const ty2 = v2.tangent[1] * w2Recip;
  const tz2 = v2.tangent[2] * w2Recip;

  const u0 = v0.uv[0] * w0Recip;
  const v0uv = v0.uv[1] * w0Recip;
  const u1 = v1.uv[0] * w1Recip;
  const v1uv = v1.uv[1] * w1Recip;
  const u2 = v2.uv[0] * w2Recip;
  const v2uv = v2.uv[1] * w2Recip;

  const z0Ndc = p0z * w0Recip;
  const z1Ndc = p1z * w1Recip;
  const z2Ndc = p2z * w2Recip;

  const material = v0.material;

  const fragOut: FragmentOutput = { r: 0, g: 0, b: 0, a: 1 };

  for (let y = startY; y <= endY; y++) {
    const py = y + 0.5;

    let xLeft = width;
    let xRight = -1;

    function edgeIntersect(ax: number, ay: number, bx: number, by: number): number | null {
      if ((ay - py) * (by - py) >= 0) return null;
      if (by === ay) return null;
      const t = (py - ay) / (by - ay);
      return ax + t * (bx - ax);
    }

    const x01 = edgeIntersect(p0x, p0y, p1x, p1y);
    const x12 = edgeIntersect(p1x, p1y, p2x, p2y);
    const x20 = edgeIntersect(p2x, p2y, p0x, p0y);

    if (x01 !== null) {
      xLeft = Math.min(xLeft, x01);
      xRight = Math.max(xRight, x01);
    }
    if (x12 !== null) {
      xLeft = Math.min(xLeft, x12);
      xRight = Math.max(xRight, x12);
    }
    if (x20 !== null) {
      xLeft = Math.min(xLeft, x20);
      xRight = Math.max(xRight, x20);
    }

    if (xLeft > xRight) continue;

    const startX = Math.max(0, Math.floor(xLeft));
    const endX = Math.min(width - 1, Math.ceil(xRight));

    if (startX > endX) continue;

    const pxStart = startX + 0.5;

    const w0Start = edgeCross(p1x, p1y, p2x, p2y, pxStart, py) * invArea;
    const w1Start = edgeCross(p2x, p2y, p0x, p0y, pxStart, py) * invArea;
    const w2Start = edgeCross(p0x, p0y, p1x, p1y, pxStart, py) * invArea;

    const w0Step = (p2y - p1y) * invArea;
    const w1Step = (p0y - p2y) * invArea;
    const w2Step = (p1y - p0y) * invArea;

    let w0 = w0Start;
    let w1 = w1Start;
    let w2 = w2Start;

    let zIdx = y * width + startX;

    for (let x = startX; x <= endX; x++) {
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
        const zNdc = w0 * z0Ndc + w1 * z1Ndc + w2 * z2Ndc;
        const depth = (zNdc + 1) * 0.5;

        if (!zTest || depth < zbuffer[zIdx]) {
          const w0w = w0 * w0Recip;
          const w1w = w1 * w1Recip;
          const w2w = w2 * w2Recip;
          const wSum = w0w + w1w + w2w;
          const invWSum = 1 / wSum;

          const wpx = (w0 * wx0 + w1 * wx1 + w2 * wx2) * invWSum;
          const wpy = (w0 * wy0 + w1 * wy1 + w2 * wy2) * invWSum;
          const wpz = (w0 * wz0 + w1 * wz1 + w2 * wz2) * invWSum;

          let npx = (w0 * nx0 + w1 * nx1 + w2 * nx2) * invWSum;
          let npy = (w0 * ny0 + w1 * ny1 + w2 * ny2) * invWSum;
          let npz = (w0 * nz0 + w1 * nz1 + w2 * nz2) * invWSum;
          const nLen = Math.sqrt(npx * npx + npy * npy + npz * npz);
          if (nLen > 0) {
            const invN = 1 / nLen;
            npx *= invN;
            npy *= invN;
            npz *= invN;
          }

          let tpx = (w0 * tx0 + w1 * tx1 + w2 * tx2) * invWSum;
          let tpy = (w0 * ty0 + w1 * ty1 + w2 * ty2) * invWSum;
          let tpz = (w0 * tz0 + w1 * tz1 + w2 * tz2) * invWSum;
          const tLen = Math.sqrt(tpx * tpx + tpy * tpy + tpz * tpz);
          if (tLen > 0) {
            const invT = 1 / tLen;
            tpx *= invT;
            tpy *= invT;
            tpz *= invT;
          }

          const uvU = (w0 * u0 + w1 * u1 + w2 * u2) * invWSum;
          const uvV = (w0 * v0uv + w1 * v1uv + w2 * v2uv) * invWSum;

          fragmentShader(wpx, wpy, wpz, npx, npy, npz, tpx, tpy, tpz, uvU, uvV, material, fragOut);

          const fbIdx = zIdx * 4;
          framebuffer[fbIdx] = Math.max(0, Math.min(255, Math.floor(fragOut.r * 255)));
          framebuffer[fbIdx + 1] = Math.max(0, Math.min(255, Math.floor(fragOut.g * 255)));
          framebuffer[fbIdx + 2] = Math.max(0, Math.min(255, Math.floor(fragOut.b * 255)));
          framebuffer[fbIdx + 3] = 255;

          zbuffer[zIdx] = depth;
        }
      }

      w0 += w0Step;
      w1 += w1Step;
      w2 += w2Step;
      zIdx++;
    }
  }
}

export function clearBuffers(state: RasterizerState, r = 0, g = 0, b = 0): void {
  const { framebuffer, zbuffer, width, height } = state;
  const size = width * height;

  const rByte = Math.max(0, Math.min(255, Math.floor(r * 255)));
  const gByte = Math.max(0, Math.min(255, Math.floor(g * 255)));
  const bByte = Math.max(0, Math.min(255, Math.floor(b * 255)));

  for (let i = 0; i < size; i++) {
    const idx = i * 4;
    framebuffer[idx] = rByte;
    framebuffer[idx + 1] = gByte;
    framebuffer[idx + 2] = bByte;
    framebuffer[idx + 3] = 255;
    zbuffer[i] = 1;
  }
}

export function createRasterizerState(
  width: number,
  height: number,
  fragmentShader: FragmentShader
): RasterizerState {
  return {
    width,
    height,
    framebuffer: new Uint8ClampedArray(width * height * 4),
    zbuffer: new Float32Array(width * height),
    zTest: true,
    cullFace: false,
    fragmentShader,
  };
}
