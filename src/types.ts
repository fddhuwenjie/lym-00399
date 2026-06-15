export type Vec3 = [number, number, number];
export type Vec4 = [number, number, number, number];
export type Mat4 = Float32Array;
export type Quat = [number, number, number, number];
export type UV = [number, number];

export interface Vertex {
  position: Vec3;
  normal: Vec3;
  uv: UV;
  tangent: Vec3;
}

export interface Face {
  vertices: [Vertex, Vertex, Vertex];
  materialName: string;
}

export interface Material {
  name: string;
  Ka: Vec3;
  Kd: Vec3;
  Ks: Vec3;
  Ns: number;
  d: number;
  mapKd?: string;
  mapNorm?: string;
}

export interface Mesh {
  vertices: Vertex[];
  indices: number[];
  materials: Map<string, Material>;
  faceMaterials: string[];
}

export type LightType = 'point' | 'directional';

export interface Light {
  type: LightType;
  position: Vec3;
  direction: Vec3;
  color: Vec3;
  intensity: number;
}

export interface Camera {
  position: Vec3;
  target: Vec3;
  up: Vec3;
  fov: number;
  aspect: number;
  near: number;
  far: number;
}

export interface Texture {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface FragmentInput {
  position: Vec3;
  normal: Vec3;
  uv: UV;
  material: Material;
}
