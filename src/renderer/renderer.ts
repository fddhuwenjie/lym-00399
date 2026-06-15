import type { Mesh, Camera, Light, Texture } from '../types';
import { mat4 } from '../math';
import { createRasterizerState, clearBuffers, drawTriangle, type RasterizerState } from './rasterizer';
import { createPhongState, createPhongFragmentShader, type PhongShaderState } from './phong';
import { type ClipVertex, transformVertex, perspectiveDivide, viewportTransform } from './pipeline';
import { sutherlandHodgmanClip, createClipVertexPool } from './clipper';

export class Renderer {
  width: number;
  height: number;
  private rasterState: RasterizerState;
  private phongState: PhongShaderState;
  private modelMatrix: Float32Array;
  private viewMatrix: Float32Array;
  private projMatrix: Float32Array;
  private normalMatrix: Float32Array;
  private imageData: ImageData;
  private context: CanvasRenderingContext2D | null = null;
  private clipPool: ClipVertex[];
  private clipTempPool: ClipVertex[];
  private clipInput: ClipVertex[];
  private clipOutput: ClipVertex[];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;

    this.phongState = createPhongState();
    const fragShader = createPhongFragmentShader(this.phongState);
    this.rasterState = createRasterizerState(width, height, fragShader);

    this.modelMatrix = mat4.create();
    this.viewMatrix = mat4.create();
    this.projMatrix = mat4.create();
    this.normalMatrix = mat4.create();

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot get 2d context');
    this.context = ctx;
    this.imageData = ctx.createImageData(width, height);

    this.clipPool = createClipVertexPool(256);
    this.clipTempPool = createClipVertexPool(256);
    this.clipInput = [];
    this.clipOutput = [];
  }

  setCanvas(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot get 2d context');
    this.context = ctx;
    if (canvas.width !== this.width || canvas.height !== this.height) {
      this.resize(canvas.width, canvas.height);
    }
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const fragShader = this.rasterState.fragmentShader;
    this.rasterState = createRasterizerState(width, height, fragShader);
    if (this.context) {
      this.imageData = this.context.createImageData(width, height);
    }
  }

  setCamera(camera: Camera): void {
    mat4.lookAt(this.viewMatrix, camera.position, camera.target, camera.up);
    mat4.perspective(this.projMatrix, camera.fov, camera.aspect, camera.near, camera.far);
    this.phongState.viewPosX = camera.position[0];
    this.phongState.viewPosY = camera.position[1];
    this.phongState.viewPosZ = camera.position[2];
  }

  setLights(lights: Light[]): void {
    this.phongState.lights = lights;
  }

  setAmbient(r: number, g: number, b: number): void {
    this.phongState.ambientR = r;
    this.phongState.ambientG = g;
    this.phongState.ambientB = b;
  }

  setZTest(enabled: boolean): void {
    this.rasterState.zTest = enabled;
  }

  setCullFace(enabled: boolean): void {
    this.rasterState.cullFace = enabled;
  }

  addTexture(name: string, texture: Texture): void {
    this.phongState.textures.set(name, texture);
  }

  setModelMatrix(m: Float32Array): void {
    mat4.copy(this.modelMatrix, m);
    mat4.normalMatrix(this.normalMatrix, this.modelMatrix);
  }

  clear(r = 0, g = 0, b = 0): void {
    clearBuffers(this.rasterState, r, g, b);
  }

  drawMesh(mesh: Mesh): void {
    const { vertices, indices, materials, faceMaterials } = mesh;

    const pool = this.clipPool;
    let poolIdx = 0;

    function getClipVertex(): ClipVertex {
      if (poolIdx >= pool.length) {
        pool.push({
          position: [0, 0, 0, 0],
          worldPos: [0, 0, 0],
          normal: [0, 0, 0],
          uv: [0, 0],
          material: null as any,
        });
      }
      return pool[poolIdx++];
    }

    for (let face = 0; face < indices.length / 3; face++) {
      const i0 = indices[face * 3];
      const i1 = indices[face * 3 + 1];
      const i2 = indices[face * 3 + 2];

      const matName = faceMaterials[face] || 'default';
      const material = materials.get(matName) || {
        name: 'default',
        Ka: [0.2, 0.2, 0.2],
        Kd: [0.8, 0.8, 0.8],
        Ks: [1, 1, 1],
        Ns: 32,
        d: 1,
      };

      const v0 = getClipVertex();
      const v1 = getClipVertex();
      const v2 = getClipVertex();

      transformVertex(v0, vertices[i0], material, this.modelMatrix, this.viewMatrix, this.projMatrix, this.normalMatrix);
      transformVertex(v1, vertices[i1], material, this.modelMatrix, this.viewMatrix, this.projMatrix, this.normalMatrix);
      transformVertex(v2, vertices[i2], material, this.modelMatrix, this.viewMatrix, this.projMatrix, this.normalMatrix);

      this.clipInput.length = 0;
      this.clipInput.push(v0, v1, v2);
      this.clipOutput.length = 0;

      const clipped = sutherlandHodgmanClip(this.clipInput, this.clipOutput, this.clipTempPool);

      if (clipped.length < 3) {
        poolIdx = 0;
        continue;
      }

      for (const v of clipped) {
        perspectiveDivide(v);
        viewportTransform(0, 0, this.width, this.height, v);
      }

      for (let i = 1; i < clipped.length - 1; i++) {
        drawTriangle(this.rasterState, clipped[0], clipped[i], clipped[i + 1]);
      }

      poolIdx = 0;
    }
  }

  present(): void {
    if (!this.context) return;
    this.imageData.data.set(this.rasterState.framebuffer);
    this.context.putImageData(this.imageData, 0, 0);
  }

  getImageData(): ImageData {
    const imgData = new ImageData(this.width, this.height);
    imgData.data.set(this.rasterState.framebuffer);
    return imgData;
  }

  async getSHA256(): Promise<string> {
    const data = new Uint8Array(this.rasterState.framebuffer);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  exportPNG(filename = 'render.png'): void {
    if (!this.context) return;
    const canvas = this.context.canvas;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = filename;
    link.href = dataUrl;
    link.click();
  }
}
