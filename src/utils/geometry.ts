import type { Mesh, Vertex, Material, Vec3, UV, Texture } from '../types';

function createDefaultMaterials(): Map<string, Material> {
  const mats = new Map<string, Material>();
  mats.set('default', {
    name: 'default',
    Ka: [0.2, 0.2, 0.2],
    Kd: [0.8, 0.5, 0.3],
    Ks: [1.0, 1.0, 1.0],
    Ns: 32,
    d: 1,
  });
  return mats;
}

export function createCube(size = 1): Mesh {
  const s = size * 0.5;
  const vertices: Vertex[] = [];
  const indices: number[] = [];
  const faceMaterials: string[] = [];

  const faces: Array<[Vec3, Vec3, Vec3, UV[], Vec3, Vec3]> = [
    [
      [-s, s, s], [s, s, s], [s, -s, s],
      [[0, 0], [1, 0], [1, 1]],
      [0, 0, 1],
      [1, 0, 0],
    ],
    [
      [s, s, -s], [-s, s, -s], [-s, -s, -s],
      [[0, 0], [1, 0], [1, 1]],
      [0, 0, -1],
      [-1, 0, 0],
    ],
    [
      [-s, s, -s], [-s, s, s], [-s, -s, s],
      [[0, 0], [1, 0], [1, 1]],
      [-1, 0, 0],
      [0, 0, 1],
    ],
    [
      [s, s, s], [s, s, -s], [s, -s, -s],
      [[0, 0], [1, 0], [1, 1]],
      [1, 0, 0],
      [0, 0, -1],
    ],
    [
      [-s, s, -s], [s, s, -s], [s, s, s],
      [[0, 0], [1, 0], [1, 1]],
      [0, 1, 0],
      [1, 0, 0],
    ],
    [
      [-s, -s, s], [s, -s, s], [s, -s, -s],
      [[0, 0], [1, 0], [1, 1]],
      [0, -1, 0],
      [1, 0, 0],
    ],
  ];

  for (const [v0, v1, v2, uvs, normal, tangent] of faces) {
    const i0 = vertices.length;
    vertices.push({ position: [...v0] as Vec3, normal: [...normal] as Vec3, uv: [...uvs[0]] as UV, tangent: [...tangent] as Vec3 });
    vertices.push({ position: [...v1] as Vec3, normal: [...normal] as Vec3, uv: [...uvs[1]] as UV, tangent: [...tangent] as Vec3 });
    vertices.push({ position: [...v2] as Vec3, normal: [...normal] as Vec3, uv: [...uvs[2]] as UV, tangent: [...tangent] as Vec3 });

    const v3: Vec3 = [v0[0], v2[1], v0[2]];
    vertices.push({ position: [...v3] as Vec3, normal: [...normal] as Vec3, uv: [uvs[0][0], uvs[2][1]], tangent: [...tangent] as Vec3 });

    indices.push(i0, i0 + 1, i0 + 2);
    indices.push(i0, i0 + 2, i0 + 3);
    faceMaterials.push('default', 'default');
  }

  return {
    vertices,
    indices,
    materials: createDefaultMaterials(),
    faceMaterials,
  };
}

export function createPlane(width = 2, height = 2): Mesh {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const vertices: Vertex[] = [
    { position: [-hw, 0, -hh], normal: [0, 1, 0], uv: [0, 0], tangent: [1, 0, 0] },
    { position: [hw, 0, -hh], normal: [0, 1, 0], uv: [1, 0], tangent: [1, 0, 0] },
    { position: [hw, 0, hh], normal: [0, 1, 0], uv: [1, 1], tangent: [1, 0, 0] },
    { position: [-hw, 0, hh], normal: [0, 1, 0], uv: [0, 1], tangent: [1, 0, 0] },
  ];
  const indices = [0, 2, 1, 0, 3, 2];
  const faceMaterials = ['default', 'default'];

  return {
    vertices,
    indices,
    materials: createDefaultMaterials(),
    faceMaterials,
  };
}

export function createSphere(radius = 1, segments = 32, rings = 16): Mesh {
  const vertices: Vertex[] = [];
  const indices: number[] = [];
  const faceMaterials: string[] = [];

  for (let r = 0; r <= rings; r++) {
    const theta = (r / rings) * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    for (let s = 0; s <= segments; s++) {
      const phi = (s / segments) * Math.PI * 2;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);

      const x = cosP * sinT;
      const y = cosT;
      const z = sinP * sinT;

      let tx = -sinP;
      let tz = cosP;
      const tLen = Math.sqrt(tx * tx + tz * tz);
      if (tLen > 0) {
        tx /= tLen;
        tz /= tLen;
      }

      vertices.push({
        position: [x * radius, y * radius, z * radius],
        normal: [x, y, z],
        uv: [s / segments, r / rings],
        tangent: [tx, 0, tz],
      });
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const i0 = r * (segments + 1) + s;
      const i1 = i0 + 1;
      const i2 = i0 + segments + 1;
      const i3 = i2 + 1;

      indices.push(i0, i1, i2);
      indices.push(i1, i3, i2);
      faceMaterials.push('default', 'default');
    }
  }

  return {
    vertices,
    indices,
    materials: createDefaultMaterials(),
    faceMaterials,
  };
}

export function createCheckerTexture(size = 256, tileSize = 32, color1 = [1, 1, 1], color2 = [0.3, 0.3, 0.3]): Texture {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const tileX = Math.floor(x / tileSize);
      const tileY = Math.floor(y / tileSize);
      const isDark = (tileX + tileY) % 2 === 0;
      const c = isDark ? color2 : color1;
      data[idx] = Math.floor(c[0] * 255);
      data[idx + 1] = Math.floor(c[1] * 255);
      data[idx + 2] = Math.floor(c[2] * 255);
      data[idx + 3] = 255;
    }
  }
  return { width: size, height: size, data };
}

export function createNormalMap(size = 256, gridSize = 32): Texture {
  const data = new Uint8ClampedArray(size * size * 4);
  const heightMap = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = (x % gridSize) - gridSize / 2;
      const cy = (y % gridSize) - gridSize / 2;
      const r = Math.sqrt(cx * cx + cy * cy);
      const bumpRadius = gridSize * 0.3;
      heightMap[y * size + x] = r < bumpRadius ? (1 - r / bumpRadius) : 0;
    }
  }

  const strength = 2.0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = heightMap[y * size + Math.max(0, x - 1)];
      const ri = heightMap[y * size + Math.min(size - 1, x + 1)];
      const t = heightMap[Math.max(0, y - 1) * size + x];
      const b = heightMap[Math.min(size - 1, y + 1) * size + x];

      let nx = (l - ri) * strength;
      let ny = (t - b) * strength;
      let nz = 1;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= len; ny /= len; nz /= len;

      const idx = (y * size + x) * 4;
      data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  return { width: size, height: size, data };
}
