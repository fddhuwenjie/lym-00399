import type { Light, Material, Texture } from '../types';
import type { FragmentOutput, FragmentShader } from './rasterizer';

export interface PhongShaderState {
  lights: Light[];
  ambientR: number;
  ambientG: number;
  ambientB: number;
  viewPosX: number;
  viewPosY: number;
  viewPosZ: number;
  textures: Map<string, Texture>;
  shadowMap: Float32Array | null;
  shadowMapWidth: number;
  shadowMapHeight: number;
  lightVP: Float32Array;
  shadowEnabled: boolean;
  shadowBias: number;
  normalMapEnabled: boolean;
}

export function createPhongState(): PhongShaderState {
  return {
    lights: [],
    ambientR: 0.1,
    ambientG: 0.1,
    ambientB: 0.1,
    viewPosX: 0,
    viewPosY: 0,
    viewPosZ: 0,
    textures: new Map(),
    shadowMap: null,
    shadowMapWidth: 0,
    shadowMapHeight: 0,
    lightVP: new Float32Array(16),
    shadowEnabled: false,
    shadowBias: 0.005,
    normalMapEnabled: false,
  };
}

function sampleTextureLinear(
  tex: Texture,
  u: number,
  v: number
): { r: number; g: number; b: number } {
  const { width, height, data } = tex;

  let fu = ((u % 1) + 1) % 1;
  let fv = 1 - (((v % 1) + 1) % 1);

  const x = fu * (width - 1);
  const y = fv * (height - 1);

  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1 < width ? x0 + 1 : x0;
  const y1 = y0 + 1 < height ? y0 + 1 : y0;

  const tx = x - x0;
  const ty = y - y0;
  const invTx = 1 - tx;
  const invTy = 1 - ty;

  const idx00 = (y0 * width + x0) * 4;
  const idx10 = (y0 * width + x1) * 4;
  const idx01 = (y1 * width + x0) * 4;
  const idx11 = (y1 * width + x1) * 4;

  const r00 = data[idx00] / 255;
  const g00 = data[idx00 + 1] / 255;
  const b00 = data[idx00 + 2] / 255;

  const r10 = data[idx10] / 255;
  const g10 = data[idx10 + 1] / 255;
  const b10 = data[idx10 + 2] / 255;

  const r01 = data[idx01] / 255;
  const g01 = data[idx01 + 1] / 255;
  const b01 = data[idx01 + 2] / 255;

  const r11 = data[idx11] / 255;
  const g11 = data[idx11 + 1] / 255;
  const b11 = data[idx11 + 2] / 255;

  const r0 = r00 * invTx + r10 * tx;
  const g0 = g00 * invTx + g10 * tx;
  const b0 = b00 * invTx + b10 * tx;

  const r1 = r01 * invTx + r11 * tx;
  const g1 = g01 * invTx + g11 * tx;
  const b1 = b01 * invTx + b11 * tx;

  return {
    r: r0 * invTy + r1 * ty,
    g: g0 * invTy + g1 * ty,
    b: b0 * invTy + b1 * ty,
  };
}

function sampleShadowMap(
  shadowMap: Float32Array,
  smWidth: number,
  smHeight: number,
  u: number,
  v: number
): number {
  const fu = ((u % 1) + 1) % 1;
  const fv = ((v % 1) + 1) % 1;

  const x = fu * (smWidth - 1);
  const y = fv * (smHeight - 1);

  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1 < smWidth ? x0 + 1 : x0;
  const y1 = y0 + 1 < smHeight ? y0 + 1 : y0;

  const tx = x - x0;
  const ty = y - y0;

  const d00 = shadowMap[y0 * smWidth + x0];
  const d10 = shadowMap[y0 * smWidth + x1];
  const d01 = shadowMap[y1 * smWidth + x0];
  const d11 = shadowMap[y1 * smWidth + x1];

  const d0 = d00 * (1 - tx) + d10 * tx;
  const d1 = d01 * (1 - tx) + d11 * tx;

  return d0 * (1 - ty) + d1 * ty;
}

function isInShadow(
  state: PhongShaderState,
  worldPosX: number,
  worldPosY: number,
  worldPosZ: number
): boolean {
  if (!state.shadowEnabled || !state.shadowMap) return false;

  const m = state.lightVP;
  const x = worldPosX, y = worldPosY, z = worldPosZ;

  const clipX = m[0] * x + m[4] * y + m[8] * z + m[12];
  const clipY = m[1] * x + m[5] * y + m[9] * z + m[13];
  const clipZ = m[2] * x + m[6] * y + m[10] * z + m[14];
  const clipW = m[3] * x + m[7] * y + m[11] * z + m[15];

  if (clipW === 0) return false;
  const invW = 1 / clipW;
  const ndcX = clipX * invW;
  const ndcY = clipY * invW;
  const ndcZ = clipZ * invW;

  if (ndcX < -1 || ndcX > 1 || ndcY < -1 || ndcY > 1 || ndcZ < -1 || ndcZ > 1) return false;

  const shadowU = ndcX * 0.5 + 0.5;
  const shadowV = ndcY * 0.5 + 0.5;
  const shadowDepth = ndcZ * 0.5 + 0.5;

  const storedDepth = sampleShadowMap(
    state.shadowMap,
    state.shadowMapWidth,
    state.shadowMapHeight,
    shadowU,
    shadowV
  );

  return shadowDepth > storedDepth + state.shadowBias;
}

export function createPhongFragmentShader(state: PhongShaderState) {
  return function phongFragmentShader(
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
    material: Material,
    out: FragmentOutput
  ): void {
    let diffR: number, diffG: number, diffB: number;
    if (material.mapKd && state.textures.has(material.mapKd)) {
      const tex = state.textures.get(material.mapKd)!;
      const c = sampleTextureLinear(tex, uvU, uvV);
      diffR = c.r;
      diffG = c.g;
      diffB = c.b;
    } else {
      diffR = material.Kd[0];
      diffG = material.Kd[1];
      diffB = material.Kd[2];
    }

    let nxx = normalX;
    let nyy = normalY;
    let nzz = normalZ;

    if (state.normalMapEnabled && material.mapNorm && state.textures.has(material.mapNorm)) {
      const tex = state.textures.get(material.mapNorm)!;
      const c = sampleTextureLinear(tex, uvU, uvV);

      let tnx = c.r * 2 - 1;
      let tny = c.g * 2 - 1;
      let tnz = c.b * 2 - 1;
      const tnLen = Math.sqrt(tnx * tnx + tny * tny + tnz * tnz);
      if (tnLen > 0) {
        const inv = 1 / tnLen;
        tnx *= inv;
        tny *= inv;
        tnz *= inv;
      }

      let txx = tangentX;
      let tyy = tangentY;
      let tzz = tangentZ;
      const dotNT = nxx * txx + nyy * tyy + nzz * tzz;
      txx = txx - dotNT * nxx;
      tyy = tyy - dotNT * nyy;
      tzz = tzz - dotNT * nzz;
      const tLen = Math.sqrt(txx * txx + tyy * tyy + tzz * tzz);
      if (tLen > 0) {
        const inv = 1 / tLen;
        txx *= inv;
        tyy *= inv;
        tzz *= inv;
      }

      const bxx = nyy * tzz - nzz * tyy;
      const byy = nzz * txx - nxx * tzz;
      const bzz = nxx * tyy - nyy * txx;

      nxx = txx * tnx + bxx * tny + nxx * tnz;
      nyy = tyy * tnx + byy * tny + nyy * tnz;
      nzz = tzz * tnx + bzz * tny + nzz * tnz;
      const nLen = Math.sqrt(nxx * nxx + nyy * nyy + nzz * nzz);
      if (nLen > 0) {
        const inv = 1 / nLen;
        nxx *= inv;
        nyy *= inv;
        nzz *= inv;
      }
    }

    const ambientR = state.ambientR * material.Ka[0] * diffR;
    const ambientG = state.ambientG * material.Ka[1] * diffG;
    const ambientB = state.ambientB * material.Ka[2] * diffB;

    const inShadow = isInShadow(state, worldPosX, worldPosY, worldPosZ);

    let diffuseR = 0;
    let diffuseG = 0;
    let diffuseB = 0;
    let specularR = 0;
    let specularG = 0;
    let specularB = 0;

    if (!inShadow) {
      const vdx = state.viewPosX - worldPosX;
      const vdy = state.viewPosY - worldPosY;
      const vdz = state.viewPosZ - worldPosZ;
      const vLen = Math.sqrt(vdx * vdx + vdy * vdy + vdz * vdz);
      const invVLen = vLen > 0 ? 1 / vLen : 0;
      const vnx = vdx * invVLen;
      const vny = vdy * invVLen;
      const vnz = vdz * invVLen;

      const lights = state.lights;
      for (let i = 0; i < lights.length; i++) {
        const light = lights[i];
        let attenuation = 1;
        let lnx: number, lny: number, lnz: number;

        if (light.type === 'point') {
          const ldx = light.position[0] - worldPosX;
          const ldy = light.position[1] - worldPosY;
          const ldz = light.position[2] - worldPosZ;
          const dist = Math.sqrt(ldx * ldx + ldy * ldy + ldz * ldz);
          const invDist = dist > 0 ? 1 / dist : 0;
          lnx = ldx * invDist;
          lny = ldy * invDist;
          lnz = ldz * invDist;
          attenuation = 1 / (1 + 0.09 * dist + 0.032 * dist * dist);
        } else {
          lnx = -light.direction[0];
          lny = -light.direction[1];
          lnz = -light.direction[2];
          const lLen = Math.sqrt(lnx * lnx + lny * lny + lnz * lnz);
          if (lLen > 0) {
            const inv = 1 / lLen;
            lnx *= inv;
            lny *= inv;
            lnz *= inv;
          }
        }

        const diffFactor = Math.max(0, nxx * lnx + nyy * lny + nzz * lnz);

        const dot = nxx * lnx + nyy * lny + nzz * lnz;
        const rx = 2 * dot * nxx - lnx;
        const ry = 2 * dot * nyy - lny;
        const rz = 2 * dot * nzz - lnz;
        const rLen = Math.sqrt(rx * rx + ry * ry + rz * rz);
        const invRLen = rLen > 0 ? 1 / rLen : 0;
        const rnx = rx * invRLen;
        const rny = ry * invRLen;
        const rnz = rz * invRLen;

        const specDot = Math.max(0, vnx * rnx + vny * rny + vnz * rnz);
        const specFactor = Math.pow(specDot, material.Ns);

        const lir = light.color[0] * light.intensity * attenuation;
        const lig = light.color[1] * light.intensity * attenuation;
        const lib = light.color[2] * light.intensity * attenuation;

        diffuseR += lir * diffFactor * diffR;
        diffuseG += lig * diffFactor * diffG;
        diffuseB += lib * diffFactor * diffB;

        specularR += lir * specFactor * material.Ks[0];
        specularG += lig * specFactor * material.Ks[1];
        specularB += lib * specFactor * material.Ks[2];
      }
    }

    let r = ambientR + diffuseR + specularR;
    let g = ambientG + diffuseG + specularG;
    let b = ambientB + diffuseB + specularB;

    r = r < 0 ? 0 : r > 1 ? 1 : r;
    g = g < 0 ? 0 : g > 1 ? 1 : g;
    b = b < 0 ? 0 : b > 1 ? 1 : b;

    out.r = r;
    out.g = g;
    out.b = b;
    out.a = material.d;
  };
}

export function createShadowFragmentShader(): FragmentShader {
  return function shadowFragmentShader(
    _worldPosX: number,
    _worldPosY: number,
    _worldPosZ: number,
    _normalX: number,
    _normalY: number,
    _normalZ: number,
    _tangentX: number,
    _tangentY: number,
    _tangentZ: number,
    _uvU: number,
    _uvV: number,
    _material: any,
    out: FragmentOutput
  ): void {
    out.r = 0;
    out.g = 0;
    out.b = 0;
    out.a = 1;
  };
}
