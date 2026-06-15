import type { Light, Material, Texture } from '../types';
import type { FragmentOutput } from './rasterizer';

export interface PhongShaderState {
  lights: Light[];
  ambientR: number;
  ambientG: number;
  ambientB: number;
  viewPosX: number;
  viewPosY: number;
  viewPosZ: number;
  textures: Map<string, Texture>;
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

export function createPhongFragmentShader(state: PhongShaderState) {
  return function phongFragmentShader(
    worldPosX: number,
    worldPosY: number,
    worldPosZ: number,
    normalX: number,
    normalY: number,
    normalZ: number,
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

    const ambientR = state.ambientR * material.Ka[0] * diffR;
    const ambientG = state.ambientG * material.Ka[1] * diffG;
    const ambientB = state.ambientB * material.Ka[2] * diffB;

    let diffuseR = 0;
    let diffuseG = 0;
    let diffuseB = 0;
    let specularR = 0;
    let specularG = 0;
    let specularB = 0;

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

      const diffFactor = Math.max(0, normalX * lnx + normalY * lny + normalZ * lnz);

      const dot = normalX * lnx + normalY * lny + normalZ * lnz;
      const rx = 2 * dot * normalX - lnx;
      const ry = 2 * dot * normalY - lny;
      const rz = 2 * dot * normalZ - lnz;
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
