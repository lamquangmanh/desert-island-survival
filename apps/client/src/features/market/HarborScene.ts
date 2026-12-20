import {
  ArcRotateCamera,
  Color3,
  Color4,
  DynamicTexture,
  Engine,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { HARBOR_HALF_DEPTH, HARBOR_HALF_WIDTH, HARBOR_MOVE_SPEED } from "../../shared/game-data/harbor-layout";

export interface HarborPoint { x: number; z: number; revision: number }
export interface HarborAvatar extends HarborPoint { accountId: string; characterName: string }
export interface HarborSceneController {
  setSelf: (position: HarborPoint, force?: boolean) => void;
  setPlayers: (players: HarborAvatar[]) => void;
  dispose: () => void;
}

interface Actor {
  root: TransformNode;
  target: Vector3;
  labelTexture: DynamicTexture;
  labelMaterial: StandardMaterial;
}

export function createHarborScene(
  canvas: HTMLCanvasElement,
  initial: HarborPoint,
  ownName: string,
  onMove: (position: { x: number; z: number }) => void,
  onContextLost: () => void,
): HarborSceneController {
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  try {
    scene.clearColor = new Color4(0.52, 0.75, 0.83, 1);
    new ArcRotateCamera("harbor-camera", -Math.PI / 2, 0.85, 25, new Vector3(0, 0, 0), scene);
    new HemisphericLight("harbor-light", new Vector3(0, 1, 0), scene).intensity = 1.1;
    const material = (name: string, color: string) => {
      const result = new StandardMaterial(name, scene);
      result.diffuseColor = Color3.FromHexString(color);
      result.specularColor = Color3.Black();
      return result;
    };
    const sea = material("harbor-water", "#367f8e");
    const wood = material("harbor-wood", "#9d704d");
    const rail = material("harbor-rail", "#624333");
    const selfColor = material("harbor-self", "#e7ae54");
    const otherColor = material("harbor-other", "#5a9fab");
    const skin = material("harbor-skin", "#d9ae8c");
    const water = MeshBuilder.CreateGround("harbor-water", { width: 30, height: 24 }, scene);
    water.material = sea;
    const dock = MeshBuilder.CreateBox("harbor-dock", { width: HARBOR_HALF_WIDTH * 2 + 1, depth: HARBOR_HALF_DEPTH * 2 + 1, height: 0.3 }, scene);
    dock.position.y = 0.15;
    dock.material = wood;
    for (const z of [-HARBOR_HALF_DEPTH - 0.35, HARBOR_HALF_DEPTH + 0.35]) {
      const beam = MeshBuilder.CreateBox("dock-rail", { width: HARBOR_HALF_WIDTH * 2 + 1, depth: 0.15, height: 0.45 }, scene);
      beam.position.set(0, 0.48, z);
      beam.material = rail;
    }

    const makeActor = (id: string, name: string, color: StandardMaterial, point: HarborPoint): Actor => {
      const root = new TransformNode(`harbor-player-${id}`, scene);
      root.position.set(point.x, 0.3, point.z);
      const body = MeshBuilder.CreateCapsule(`body-${id}`, { height: 1.25, radius: 0.28 }, scene);
      body.parent = root;
      body.position.y = 0.7;
      body.material = color;
      const head = MeshBuilder.CreateSphere(`head-${id}`, { diameter: 0.48, segments: 8 }, scene);
      head.parent = root;
      head.position.y = 1.5;
      head.material = skin;
      const texture = new DynamicTexture(`name-${id}`, { width: 512, height: 96 }, scene, false);
      texture.hasAlpha = true;
      texture.drawText(name.slice(0, 32), null, 65, "bold 40px sans-serif", "white", "transparent", true);
      const labelMaterial = new StandardMaterial(`label-${id}`, scene);
      labelMaterial.diffuseTexture = texture;
      labelMaterial.useAlphaFromDiffuseTexture = true;
      labelMaterial.emissiveColor = Color3.White();
      labelMaterial.disableLighting = true;
      labelMaterial.backFaceCulling = false;
      const label = MeshBuilder.CreatePlane(`label-${id}`, { width: 3.2, height: 0.6 }, scene);
      label.parent = root;
      label.position.y = 2.15;
      label.billboardMode = Mesh.BILLBOARDMODE_ALL;
      label.material = labelMaterial;
      return { root, target: root.position.clone(), labelTexture: texture, labelMaterial };
    };
    const own = makeActor("self", ownName, selfColor, initial);
    const others = new Map<string, Actor>();
    const keys = new Set<string>();
    let dirty = false;
    let sinceSend = 0;
    const keyName = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key === "w" || key === "arrowup") return "north";
      if (key === "s" || key === "arrowdown") return "south";
      if (key === "a" || key === "arrowleft") return "west";
      if (key === "d" || key === "arrowright") return "east";
      return undefined;
    };
    const flush = () => {
      if (!dirty) return;
      dirty = false;
      sinceSend = 0;
      onMove({ x: own.root.position.x, z: own.root.position.z });
    };
    const keydown = (event: KeyboardEvent) => {
      const key = keyName(event);
      if (!key) return;
      event.preventDefault();
      event.stopPropagation();
      keys.add(key);
    };
    const keyup = (event: KeyboardEvent) => {
      const key = keyName(event);
      if (!key) return;
      event.preventDefault();
      keys.delete(key);
      if (keys.size === 0) flush();
    };
    const blur = () => { keys.clear(); flush(); };
    canvas.addEventListener("keydown", keydown);
    canvas.addEventListener("keyup", keyup);
    canvas.addEventListener("blur", blur);
    const resize = () => engine.resize();
    window.addEventListener("resize", resize);
    engine.onContextLostObservable.add(onContextLost);
    engine.runRenderLoop(() => {
      const delta = Math.min(0.05, engine.getDeltaTime() / 1000);
      const dx = Number(keys.has("east")) - Number(keys.has("west"));
      const dz = Number(keys.has("north")) - Number(keys.has("south"));
      const length = Math.hypot(dx, dz);
      if (length > 0) {
        const x = Math.max(-HARBOR_HALF_WIDTH, Math.min(HARBOR_HALF_WIDTH, own.root.position.x + dx / length * HARBOR_MOVE_SPEED * delta));
        const z = Math.max(-HARBOR_HALF_DEPTH, Math.min(HARBOR_HALF_DEPTH, own.root.position.z + dz / length * HARBOR_MOVE_SPEED * delta));
        if (x !== own.root.position.x || z !== own.root.position.z) {
          own.root.position.x = x;
          own.root.position.z = z;
          dirty = true;
          sinceSend += delta;
          if (sinceSend >= 0.2) flush();
        }
      }
      for (const actor of others.values()) {
        Vector3.LerpToRef(actor.root.position, actor.target, Math.min(1, delta * 10), actor.root.position);
      }
      scene.render();
    });
    return {
      setSelf(point, force = false) {
        if (!force && keys.size > 0) return;
        own.root.position.set(point.x, 0.3, point.z);
      },
      setPlayers(players) {
        const next = new Set(players.map((player) => player.accountId));
        for (const [id, actor] of others) {
          if (next.has(id)) continue;
          actor.root.dispose();
          actor.labelMaterial.dispose();
          actor.labelTexture.dispose();
          others.delete(id);
        }
        for (const player of players) {
          let actor = others.get(player.accountId);
          if (!actor) {
            actor = makeActor(player.accountId, player.characterName, otherColor, player);
            others.set(player.accountId, actor);
          }
          actor.target.set(player.x, 0.3, player.z);
        }
      },
      dispose() {
        canvas.removeEventListener("keydown", keydown);
        canvas.removeEventListener("keyup", keyup);
        canvas.removeEventListener("blur", blur);
        window.removeEventListener("resize", resize);
        engine.onContextLostObservable.removeCallback(onContextLost);
        engine.stopRenderLoop();
        scene.dispose();
        engine.dispose();
      },
    };
  } catch (error) {
    scene.dispose();
    engine.dispose();
    throw error;
  }
}
