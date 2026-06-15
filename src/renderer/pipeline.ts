import type { Vec3, Vec4, UV, Vertex, Material } from '../types';
import { mat4 } from '../math';

export interface ClipVertex {
  position: Vec4;
  worldPos: Vec3;
  normal: Vec3;
  tangent: Vec3;
  uv: UV;
  material: Material;
}

export function transformVertex(
  out: ClipVertex,
  vertex: Vertex,
  material: Material,
  modelMatrix: Float32Array,
  viewMatrix: Float32Array,
  projMatrix: Float32Array,
  normalMatrix: Float32Array
): ClipVertex {
  const worldPos = out.worldPos;
  worldPos[0] = vertex.position[0];
  worldPos[1] = vertex.position[1];
  worldPos[2] = vertex.position[2];
  mat4.transformVec3(worldPos, worldPos, modelMatrix);

  const viewPos: Vec3 = [0, 0, 0];
  viewPos[0] = worldPos[0];
  viewPos[1] = worldPos[1];
  viewPos[2] = worldPos[2];
  mat4.transformVec3(viewPos, viewPos, viewMatrix);

  const pos = out.position;
  pos[0] = viewPos[0];
  pos[1] = viewPos[1];
  pos[2] = viewPos[2];
  pos[3] = 1;
  mat4.transformVec4(pos, [pos[0], pos[1], pos[2]], projMatrix, 1);

  const normal = out.normal;
  normal[0] = vertex.normal[0];
  normal[1] = vertex.normal[1];
  normal[2] = vertex.normal[2];
  mat4.transformVec3(normal, normal, normalMatrix);
  const len = Math.sqrt(normal[0] * normal[0] + normal[1] * normal[1] + normal[2] * normal[2]);
  if (len > 0) {
    const inv = 1 / len;
    normal[0] *= inv;
    normal[1] *= inv;
    normal[2] *= inv;
  }

  const tangent = out.tangent;
  tangent[0] = vertex.tangent[0];
  tangent[1] = vertex.tangent[1];
  tangent[2] = vertex.tangent[2];
  mat4.transformVec3(tangent, tangent, normalMatrix);
  const tLen = Math.sqrt(tangent[0] * tangent[0] + tangent[1] * tangent[1] + tangent[2] * tangent[2]);
  if (tLen > 0) {
    const inv = 1 / tLen;
    tangent[0] *= inv;
    tangent[1] *= inv;
    tangent[2] *= inv;
  }

  out.uv[0] = vertex.uv[0];
  out.uv[1] = vertex.uv[1];
  out.material = material;

  return out;
}

export function perspectiveDivide(vertex: ClipVertex): void {
  const invW = 1 / vertex.position[3];
  vertex.position[0] *= invW;
  vertex.position[1] *= invW;
  vertex.position[2] *= invW;
}

export function viewportTransform(
  x: number,
  y: number,
  width: number,
  height: number,
  vertex: ClipVertex
): void {
  const pos = vertex.position;
  pos[0] = (pos[0] * 0.5 + 0.5) * width + x;
  pos[1] = (1 - (pos[1] * 0.5 + 0.5)) * height + y;
}
