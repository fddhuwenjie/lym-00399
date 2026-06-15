import type { Material, Vec3 } from '../types';

function parseVec3(tokens: string[]): Vec3 {
  return [
    parseFloat(tokens[0]) || 0,
    parseFloat(tokens[1]) || 0,
    parseFloat(tokens[2]) || 0,
  ];
}

export function parseMTL(source: string): Map<string, Material> {
  const materials = new Map<string, Material>();
  let current: Material | null = null;

  const lines = source.split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const spaceIdx = line.search(/\s/);
    const command = spaceIdx === -1 ? line : line.substring(0, spaceIdx);
    const rest = spaceIdx === -1 ? '' : line.substring(spaceIdx).trim();
    const tokens = rest.split(/\s+/);

    switch (command) {
      case 'newmtl':
        current = {
          name: rest,
          Ka: [0.2, 0.2, 0.2],
          Kd: [0.8, 0.8, 0.8],
          Ks: [1.0, 1.0, 1.0],
          Ns: 32.0,
          d: 1.0,
        };
        materials.set(current.name, current);
        break;
      case 'Ka':
        if (current) current.Ka = parseVec3(tokens);
        break;
      case 'Kd':
        if (current) current.Kd = parseVec3(tokens);
        break;
      case 'Ks':
        if (current) current.Ks = parseVec3(tokens);
        break;
      case 'Ns':
        if (current) current.Ns = parseFloat(tokens[0]) || 32;
        break;
      case 'd':
        if (current) current.d = parseFloat(tokens[0]) || 1;
        break;
      case 'map_Kd':
        if (current) current.mapKd = rest;
        break;
      default:
        break;
    }
  }

  return materials;
}
