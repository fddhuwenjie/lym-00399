import type { Vertex, Vec3, UV, Mesh } from '../types';
import { parseMTL } from './mtl';

interface RawFace {
  vIndices: [number, number, number];
  tIndices: [number, number, number];
  nIndices: [number, number, number];
  material: string;
}

export async function loadOBJ(url: string, baseUrl?: string): Promise<Mesh> {
  const response = await fetch(url);
  const text = await response.text();

  if (baseUrl === undefined) {
    const lastSlash = url.lastIndexOf('/');
    baseUrl = lastSlash >= 0 ? url.substring(0, lastSlash + 1) : '';
  }

  return parseOBJ(text, baseUrl);
}

export async function parseOBJ(source: string, baseUrl: string = ''): Promise<Mesh> {
  const positions: Vec3[] = [];
  const normals: Vec3[] = [];
  const uvs: UV[] = [];
  const rawFaces: RawFace[] = [];
  const materials = new Map<string, import('../types').Material>();
  let currentMaterial = 'default';

  const mtlFilenames: string[] = [];

  const lines = source.split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const spaceIdx = line.search(/\s/);
    const command = spaceIdx === -1 ? line : line.substring(0, spaceIdx);
    const rest = spaceIdx === -1 ? '' : line.substring(spaceIdx).trim();
    const tokens = rest.split(/\s+/);

    switch (command) {
      case 'v':
        positions.push([
          parseFloat(tokens[0]) || 0,
          parseFloat(tokens[1]) || 0,
          parseFloat(tokens[2]) || 0,
        ]);
        break;
      case 'vn':
        normals.push([
          parseFloat(tokens[0]) || 0,
          parseFloat(tokens[1]) || 0,
          parseFloat(tokens[2]) || 0,
        ]);
        break;
      case 'vt':
        uvs.push([
          parseFloat(tokens[0]) || 0,
          parseFloat(tokens[1]) || 0,
        ]);
        break;
      case 'f': {
        const indices = tokens.map(parseFaceVertex);
        if (indices.length < 3) break;
        for (let i = 1; i < indices.length - 1; i++) {
          rawFaces.push({
            vIndices: [indices[0].v, indices[i].v, indices[i + 1].v] as [number, number, number],
            tIndices: [indices[0].t, indices[i].t, indices[i + 1].t] as [number, number, number],
            nIndices: [indices[0].n, indices[i].n, indices[i + 1].n] as [number, number, number],
            material: currentMaterial,
          });
        }
        break;
      }
      case 'usemtl':
        currentMaterial = rest || 'default';
        break;
      case 'mtllib':
        mtlFilenames.push(rest);
        break;
      default:
        break;
    }
  }

  for (const mtlFile of mtlFilenames) {
    try {
      const response = await fetch(baseUrl + mtlFile);
      const mtlText = await response.text();
      const parsed = parseMTL(mtlText);
      for (const [k, v] of parsed) {
        materials.set(k, v);
      }
    } catch (e) {
      console.warn('Failed to load MTL:', mtlFile, e);
    }
  }

  if (materials.size === 0) {
    materials.set('default', {
      name: 'default',
      Ka: [0.2, 0.2, 0.2],
      Kd: [0.8, 0.8, 0.8],
      Ks: [1.0, 1.0, 1.0],
      Ns: 32,
      d: 1,
    });
  }

  const vertices: Vertex[] = [];
  const indices: number[] = [];
  const faceMaterials: string[] = [];
  const vertexCache = new Map<string, number>();

  function getVertex(vIdx: number, tIdx: number, nIdx: number): number {
    const key = `${vIdx}/${tIdx}/${nIdx}`;
    let idx = vertexCache.get(key);
    if (idx !== undefined) return idx;

    const pos = positions[vIdx - 1] || [0, 0, 0];
    const uv = tIdx > 0 ? (uvs[tIdx - 1] || [0, 0]) : [0, 0];
    const normal = nIdx > 0 ? (normals[nIdx - 1] || [0, 0, 0]) : [0, 0, 0];

    idx = vertices.length;
    vertices.push({
      position: [...pos] as Vec3,
      normal: [...normal] as Vec3,
      uv: [...uv] as UV,
      tangent: [1, 0, 0],
    });
    vertexCache.set(key, idx);
    return idx;
  }

  for (const face of rawFaces) {
    const i0 = getVertex(face.vIndices[0], face.tIndices[0], face.nIndices[0]);
    const i1 = getVertex(face.vIndices[1], face.tIndices[1], face.nIndices[1]);
    const i2 = getVertex(face.vIndices[2], face.tIndices[2], face.nIndices[2]);
    indices.push(i0, i1, i2);
    faceMaterials.push(face.material);

    const v0 = vertices[i0], v1 = vertices[i1], v2 = vertices[i2];
    const dx1 = v1.position[0] - v0.position[0];
    const dy1 = v1.position[1] - v0.position[1];
    const dz1 = v1.position[2] - v0.position[2];
    const dx2 = v2.position[0] - v0.position[0];
    const dy2 = v2.position[1] - v0.position[1];
    const dz2 = v2.position[2] - v0.position[2];

    const du1 = v1.uv[0] - v0.uv[0];
    const dv1 = v1.uv[1] - v0.uv[1];
    const du2 = v2.uv[0] - v0.uv[0];
    const dv2 = v2.uv[1] - v0.uv[1];

    const det = du1 * dv2 - dv1 * du2;
    if (Math.abs(det) > 1e-8) {
      const invDet = 1 / det;
      const tx = (dx1 * dv2 - dx2 * dv1) * invDet;
      const ty = (dy1 * dv2 - dy2 * dv1) * invDet;
      const tz = (dz1 * dv2 - dz2 * dv1) * invDet;
      const tLen = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (tLen > 0) {
        const invLen = 1 / tLen;
        v0.tangent[0] += tx * invLen; v0.tangent[1] += ty * invLen; v0.tangent[2] += tz * invLen;
        v1.tangent[0] += tx * invLen; v1.tangent[1] += ty * invLen; v1.tangent[2] += tz * invLen;
        v2.tangent[0] += tx * invLen; v2.tangent[1] += ty * invLen; v2.tangent[2] += tz * invLen;
      }
    }
  }

  for (const v of vertices) {
    const tLen = Math.sqrt(v.tangent[0] * v.tangent[0] + v.tangent[1] * v.tangent[1] + v.tangent[2] * v.tangent[2]);
    if (tLen > 0) {
      v.tangent[0] /= tLen;
      v.tangent[1] /= tLen;
      v.tangent[2] /= tLen;
    }
  }

  return { vertices, indices, materials, faceMaterials };
}

function parseFaceVertex(token: string): { v: number; t: number; n: number } {
  const parts = token.split('/');
  return {
    v: parseInt(parts[0], 10) || 0,
    t: parts.length > 1 && parts[1] ? parseInt(parts[1], 10) : 0,
    n: parts.length > 2 && parts[2] ? parseInt(parts[2], 10) : 0,
  };
}
