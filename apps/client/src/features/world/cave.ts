import { Color3, Light, Mesh, MeshBuilder, PointLight, Scene, StandardMaterial, Vector3, VertexBuffer, VertexData } from "@babylonjs/core";
import { CAVE_ENTRANCE, CAVE_WALLS, type Point } from "../../shared/game-data/world-layout";
import { terrainHeight } from "./terrain";

interface CaveRoom {
  x: number;
  z: number;
  width: number;
  depth: number;
}

const ROOMS: readonly CaveRoom[] = [
  { x: -118, z: -39, width: 22, depth: 12 },
  { x: -114, z: -29.5, width: 6, depth: 7 },
  { x: -114, z: -19.5, width: 14, depth: 13 },
];

function material(scene: Scene, name: string, color: string): StandardMaterial {
  const result = new StandardMaterial(name, scene);
  result.diffuseColor = Color3.FromHexString(color);
  result.specularColor = Color3.Black();
  return result;
}

function intersectsRoom(from: Point, to: Point, room: CaveRoom): boolean {
  let lower = 0;
  let upper = 1;
  for (const [start, end, center, size] of [
    [from.x, to.x, room.x, room.width],
    [from.z, to.z, room.z, room.depth],
  ]) {
    const delta = end - start;
    const min = center - size / 2;
    const max = center + size / 2;
    if (Math.abs(delta) < 1e-8) {
      if (start < min || start > max) return false;
      continue;
    }
    const a = (min - start) / delta;
    const b = (max - start) / delta;
    lower = Math.max(lower, Math.min(a, b));
    upper = Math.min(upper, Math.max(a, b));
    if (lower > upper) return false;
  }
  return true;
}

function crossesWall(from: Point, to: Point, a: Point, b: Point): boolean {
  const cross = (x: number, z: number, y: number, w: number) => x * w - z * y;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const wx = b.x - a.x;
  const wz = b.z - a.z;
  const determinant = cross(dx, dz, wx, wz);
  if (Math.abs(determinant) < 1e-8) return false;
  const t = cross(a.x - from.x, a.z - from.z, wx, wz) / determinant;
  const u = cross(a.x - from.x, a.z - from.z, dx, dz) / determinant;
  return t > 0 && t < 1 && u >= 0 && u <= 1;
}

function wallMesh(scene: Scene, index: number, a: Point, b: Point, stone: StandardMaterial): Mesh {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const dx = (b.x - a.x) / length;
  const dz = (b.z - a.z) / length;
  const nx = -dz * 0.48;
  const nz = dx * 0.48;
  const sections = Math.ceil(length / 1.8);
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];

  const addFace = (vertices: Vector3[], shade: number) => {
    const start = positions.length / 3;
    for (const vertex of vertices) {
      positions.push(vertex.x, vertex.y, vertex.z);
      colors.push(shade, shade, shade, 1);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const addTriangle = (vertices: Vector3[], shade: number) => {
    const start = positions.length / 3;
    for (const vertex of vertices) {
      positions.push(vertex.x, vertex.y, vertex.z);
      colors.push(shade, shade, shade, 1);
    }
    indices.push(start, start + 1, start + 2);
  };
  const vertex = (distance: number, side: number, top: boolean, step: number) => {
    const x = a.x + dx * distance + nx * side;
    const z = a.z + dz * distance + nz * side;
    const elevation = terrainHeight(x, z);
    const height = 3.7 + 0.55 * Math.sin(index * 2.1 + step * 1.8);
    return new Vector3(x, elevation + (top ? height : -0.15), z);
  };
  for (let step = 0; step < sections; step += 1) {
    const left = length * step / sections;
    const right = length * (step + 1) / sections;
    const shade = 0.76 + 0.16 * (0.5 + 0.5 * Math.sin(index * 8 + step * 5));
    const lf = vertex(left, 1, false, step);
    const rf = vertex(right, 1, false, step + 1);
    const lt = vertex(left, 1, true, step);
    const rt = vertex(right, 1, true, step + 1);
    const lb = vertex(left, -1, false, step);
    const rb = vertex(right, -1, false, step + 1);
    const ltb = vertex(left, -1, true, step);
    const rtb = vertex(right, -1, true, step + 1);
    const middle = Vector3.Center(lf, rt);
    middle.y += 0.2 * Math.sin(index + step * 3);
    const backMiddle = Vector3.Center(rb, ltb);
    backMiddle.y += 0.2 * Math.cos(index + step * 3);
    addTriangle([lf, lt, middle], shade * 0.9);
    addTriangle([lt, rt, middle], shade * 1.05);
    addTriangle([rt, rf, middle], shade * 0.96);
    addTriangle([rf, lf, middle], shade * 0.8);
    addTriangle([rb, rtb, backMiddle], shade * 0.84);
    addTriangle([rtb, ltb, backMiddle], shade);
    addTriangle([ltb, lb, backMiddle], shade * 0.9);
    addTriangle([lb, rb, backMiddle], shade * 0.78);
    addFace([lt, ltb, rtb, rt], shade * 1.05);
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  data.colors = colors;
  const mesh = new Mesh(`cave-wall-${index}`, scene);
  data.applyToMesh(mesh);
  mesh.material = stone;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  return mesh;
}

function roofMesh(scene: Scene, room: CaveRoom, index: number, stone: StandardMaterial): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];
  const segments = 16;
  const rings = 4;
  const base = terrainHeight(room.x, room.z) + 3.8;
  for (let ring = 0; ring <= rings; ring += 1) {
    const radius = ring / rings;
    for (let step = 0; step < segments; step += 1) {
      const angle = step * 2 * Math.PI / segments;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const variation = 1 + 0.045 * Math.sin(step * 2.8 + index * 3);
      const x = Math.sign(cos) * Math.abs(cos) ** 0.7 * room.width * 0.53 * radius * variation;
      const z = Math.sign(sin) * Math.abs(sin) ** 0.7 * room.depth * 0.53 * radius * variation;
      const height = base + (1 - radius * radius) * 3 +
        radius * 0.3 * Math.sin(step * 2.1 + ring * 3 + index);
      positions.push(room.x + x, height, room.z + z);
      const shade = 0.78 + 0.12 * (0.5 + 0.5 * Math.sin(step * 4 + ring));
      colors.push(shade, shade, shade, 1);
      if (ring > 0) {
        const current = ring * segments + step;
        const next = ring * segments + (step + 1) % segments;
        const previous = current - segments;
        const previousNext = next - segments;
        indices.push(previous, current, next, previous, next, previousNext);
      }
    }
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  data.colors = colors;
  const mesh = new Mesh(`cave-roof-${index}`, scene);
  data.applyToMesh(mesh);
  mesh.material = stone;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  return mesh;
}

function entranceArch(scene: Scene, stone: StandardMaterial): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const height = terrainHeight(CAVE_ENTRANCE.x, CAVE_ENTRANCE.z) + 2.2;
  const addFace = (vertices: Vector3[]) => {
    const start = positions.length / 3;
    vertices.forEach((v) => positions.push(v.x, v.y, v.z));
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const point = (angle: number, outer: boolean, side: number) => new Vector3(
    -107 + side * 0.55,
    height + Math.sin(angle) * (outer ? 2.7 + 0.32 * Math.sin(angle * 5 + 0.7) : 1.9 + 0.14 * Math.sin(angle * 4)),
    -39.5 + Math.cos(angle) * (outer ? 3.2 + 0.2 * Math.sin(angle * 6) : 2.45 + 0.12 * Math.sin(angle * 5)),
  );
  for (let step = 0; step < 8; step += 1) {
    const a = step * Math.PI / 8;
    const b = (step + 1) * Math.PI / 8;
    addFace([point(a, false, 1), point(a, true, 1), point(b, true, 1), point(b, false, 1)]);
    addFace([point(b, false, -1), point(b, true, -1), point(a, true, -1), point(a, false, -1)]);
    addFace([point(a, false, -1), point(a, false, 1), point(b, false, 1), point(b, false, -1)]);
    addFace([point(a, true, 1), point(a, true, -1), point(b, true, -1), point(b, true, 1)]);
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const data = new VertexData();
  data.positions = positions;
  data.indices = indices;
  data.normals = normals;
  const mesh = new Mesh("cave-entry-arch", scene);
  data.applyToMesh(mesh);
  mesh.material = stone;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();
  return mesh;
}

/** Builds a cutaway around the same wall segments used by navigation and the server. */
export function createCave(scene: Scene, daylight: readonly Light[]): { update: (player: Point, camera: Point, focus: Point | null) => void } {
  const wallMaterial = material(scene, "cave-stone", "#6a6258");
  wallMaterial.backFaceCulling = false;
  const floorMaterial = material(scene, "cave-floor", "#777263");
  floorMaterial.emissiveColor = Color3.FromHexString("#191a18");
  const roofMaterial = material(scene, "cave-roof", "#4d473f");
  roofMaterial.backFaceCulling = false;
  const walls = CAVE_WALLS.map(([a, b], index) => wallMesh(scene, index, a, b, wallMaterial));
  const stalactites = CAVE_WALLS.map(([a, b], index) => {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const nx = -(b.z - a.z) / length;
    const nz = (b.x - a.x) / length;
    const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const isInterior = (side: number) => ROOMS.some((room) =>
      intersectsRoom({ x: middle.x + nx * side, z: middle.z + nz * side },
        { x: middle.x + nx * side, z: middle.z + nz * side }, room));
    const side = isInterior(1) ? 1 : isInterior(-1) ? -1 : 0;
    if (!side) return null;
    const pieces = Array.from({ length: Math.max(1, Math.floor(length / 4)) }, (_, part) => {
      const progress = (part + 0.5) / Math.max(1, Math.floor(length / 4));
      const x = a.x + (b.x - a.x) * progress + nx * side * 0.4;
      const z = a.z + (b.z - a.z) * progress + nz * side * 0.4;
      const spike = MeshBuilder.CreateCylinder(`cave-stalactite-${index}-${part}`, {
        height: 1.1 + 0.25 * Math.sin(index + part), diameterTop: 0.75, diameterBottom: 0, tessellation: 5,
      }, scene);
      spike.position.set(x, terrainHeight(x, z) + 3.5, z);
      spike.material = wallMaterial;
      spike.isPickable = false;
      return spike;
    });
    const merged = Mesh.MergeMeshes(pieces, true, true);
    if (!merged) throw new Error("Could not build cave formations.");
    merged.name = `cave-stalactites-${index}`;
    merged.isPickable = false;
    merged.freezeWorldMatrix();
    return merged;
  });
  const roofs = ROOMS.map((room, index) => {
    const floor = MeshBuilder.CreateGround(`cave-floor-${index}`, {
      width: room.width, height: room.depth, subdivisions: 12, updatable: true,
    }, scene);
    const data = floor.getVerticesData(VertexBuffer.PositionKind);
    if (!data) throw new Error("Could not build cave floor.");
    const colors: number[] = [];
    for (let i = 0; i < data.length; i += 3) {
      data[i + 1] = terrainHeight(room.x + data[i], room.z + data[i + 2]) + 0.04;
      const shade = 0.82 + 0.06 * Math.sin((room.x + data[i]) * 1.7) * Math.sin((room.z + data[i + 2]) * 2.3);
      colors.push(shade, shade, shade, 1);
    }
    floor.updateVerticesData(VertexBuffer.PositionKind, data);
    floor.setVerticesData(VertexBuffer.ColorKind, colors);
    floor.position.set(room.x, 0, room.z);
    floor.material = floorMaterial;
    floor.isPickable = false;
    floor.freezeWorldMatrix();
    for (const light of daylight) light.excludedMeshes.push(floor);
    const ambient = new PointLight(`cave-floor-light-${index}`, new Vector3(
      room.x, terrainHeight(room.x, room.z) + 4, room.z,
    ), scene);
    ambient.diffuse = Color3.FromHexString("#9da8a0");
    ambient.intensity = 0.8;
    ambient.range = Math.max(room.width, room.depth);
    ambient.includedOnlyMeshes = [floor];

    return roofMesh(scene, room, index, roofMaterial);
  });

  const arch = entranceArch(scene, wallMaterial);

  return {
    update(player, camera, focus) {
      const inside = ROOMS.some((room) => intersectsRoom(player, player, room));
      roofs.forEach((roof, index) => roof.setEnabled(!inside && !intersectsRoom(camera, player, ROOMS[index])));
      const visibleFocus = focus && Math.hypot(focus.x - player.x, focus.z - player.z) <= 18 &&
        !CAVE_WALLS.some(([a, b]) => crossesWall(player, focus, a, b)) ? focus : null;
      walls.forEach((wall, index) => {
        const [a, b] = CAVE_WALLS[index];
        const obscuresFocus = visibleFocus && [
          visibleFocus,
          { x: visibleFocus.x - 1, z: visibleFocus.z },
          { x: visibleFocus.x + 1, z: visibleFocus.z },
        ].some((point) => crossesWall(camera, point, a, b));
        wall.visibility = crossesWall(camera, player, a, b) ||
          obscuresFocus ? 0.16 : 1;
        const formation = stalactites[index];
        if (formation) formation.visibility = wall.visibility;
      });
      arch.visibility = crossesWall(camera, player, { x: -107, z: -42 }, { x: -107, z: -37 }) ? 0.16 : 1;
    },
  };
}
