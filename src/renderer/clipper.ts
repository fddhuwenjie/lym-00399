import type { ClipVertex } from './pipeline';
import { vec3 } from '../math';

type ClipPlane = 'left' | 'right' | 'bottom' | 'top' | 'near' | 'far';

function inside(plane: ClipPlane, v: ClipVertex): boolean {
  const p = v.position;
  switch (plane) {
    case 'left': return p[0] >= -p[3];
    case 'right': return p[0] <= p[3];
    case 'bottom': return p[1] >= -p[3];
    case 'top': return p[1] <= p[3];
    case 'near': return p[2] >= -p[3];
    case 'far': return p[2] <= p[3];
  }
}

function intersect(
  plane: ClipPlane,
  a: ClipVertex,
  b: ClipVertex,
  out: ClipVertex
): ClipVertex {
  const pa = a.position;
  const pb = b.position;

  let t: number;
  switch (plane) {
    case 'left':
      t = (pa[0] + pa[3]) / ((pa[0] + pa[3]) - (pb[0] + pb[3]));
      break;
    case 'right':
      t = (pa[0] - pa[3]) / ((pa[0] - pa[3]) - (pb[0] - pb[3]));
      break;
    case 'bottom':
      t = (pa[1] + pa[3]) / ((pa[1] + pa[3]) - (pb[1] + pb[3]));
      break;
    case 'top':
      t = (pa[1] - pa[3]) / ((pa[1] - pa[3]) - (pb[1] - pb[3]));
      break;
    case 'near':
      t = (pa[2] + pa[3]) / ((pa[2] + pa[3]) - (pb[2] + pb[3]));
      break;
    case 'far':
      t = (pa[2] - pa[3]) / ((pa[2] - pa[3]) - (pb[2] - pb[3]));
      break;
  }

  t = Math.max(0, Math.min(1, t));

  out.position[0] = pa[0] + (pb[0] - pa[0]) * t;
  out.position[1] = pa[1] + (pb[1] - pa[1]) * t;
  out.position[2] = pa[2] + (pb[2] - pa[2]) * t;
  out.position[3] = pa[3] + (pb[3] - pa[3]) * t;

  vec3.lerp(out.worldPos, a.worldPos, b.worldPos, t);
  vec3.lerp(out.normal, a.normal, b.normal, t);
  const len = Math.sqrt(
    out.normal[0] * out.normal[0] +
    out.normal[1] * out.normal[1] +
    out.normal[2] * out.normal[2]
  );
  if (len > 0) {
    const inv = 1 / len;
    out.normal[0] *= inv;
    out.normal[1] *= inv;
    out.normal[2] *= inv;
  }

  vec3.lerp(out.tangent, a.tangent, b.tangent, t);
  const tLen = Math.sqrt(
    out.tangent[0] * out.tangent[0] +
    out.tangent[1] * out.tangent[1] +
    out.tangent[2] * out.tangent[2]
  );
  if (tLen > 0) {
    const inv = 1 / tLen;
    out.tangent[0] *= inv;
    out.tangent[1] *= inv;
    out.tangent[2] *= inv;
  }

  out.uv[0] = a.uv[0] + (b.uv[0] - a.uv[0]) * t;
  out.uv[1] = a.uv[1] + (b.uv[1] - a.uv[1]) * t;

  out.material = a.material;

  return out;
}

const PLANES: ClipPlane[] = ['left', 'right', 'bottom', 'top', 'near', 'far'];

export function sutherlandHodgmanClip(
  input: ClipVertex[],
  output: ClipVertex[],
  tempPool: ClipVertex[]
): ClipVertex[] {
  let inList = input;
  let outList = output;
  let poolIdx = 0;

  for (const plane of PLANES) {
    if (inList.length === 0) break;

    outList.length = 0;

    for (let i = 0; i < inList.length; i++) {
      const cur = inList[i];
      const prev = inList[(i - 1 + inList.length) % inList.length];

      if (inside(plane, cur)) {
        if (!inside(plane, prev)) {
          if (poolIdx >= tempPool.length) {
            tempPool.push(createClipVertex());
          }
          const outVert = tempPool[poolIdx++];
          intersect(plane, prev, cur, outVert);
          outList.push(outVert);
        }
        outList.push(cur);
      } else if (inside(plane, prev)) {
        if (poolIdx >= tempPool.length) {
          tempPool.push(createClipVertex());
        }
        const outVert = tempPool[poolIdx++];
        intersect(plane, prev, cur, outVert);
        outList.push(outVert);
      }
    }

    const tmp = inList;
    inList = outList;
    outList = tmp;
  }

  return inList;
}

export function createClipVertex(): ClipVertex {
  return {
    position: [0, 0, 0, 0],
    worldPos: [0, 0, 0],
    normal: [0, 0, 0],
    tangent: [0, 0, 0],
    uv: [0, 0],
    material: null as any,
  };
}

export function createClipVertexPool(size: number): ClipVertex[] {
  const pool: ClipVertex[] = [];
  for (let i = 0; i < size; i++) {
    pool.push(createClipVertex());
  }
  return pool;
}
