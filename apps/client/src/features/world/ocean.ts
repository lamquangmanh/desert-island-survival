import { Effect, MeshBuilder, Scene, ShaderMaterial, Vector2, Vector3 } from "@babylonjs/core";
import { ISLAND_RADIUS_X, ISLAND_RADIUS_Z } from "../../shared/game-data/world-layout";

Effect.ShadersStore.islandOceanVertexShader = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 world;
  uniform mat4 worldViewProjection;
  uniform float time;
  varying vec3 vWorldPosition;

  void main(void) {
    vec3 displaced = position;
    displaced.y += 0.035 * sin(position.x * 0.11 + position.z * 0.08 + time * 0.8);
    displaced.y += 0.025 * sin(position.x * 0.06 - position.z * 0.14 + time * 0.6);
    vWorldPosition = (world * vec4(displaced, 1.0)).xyz;
    gl_Position = worldViewProjection * vec4(displaced, 1.0);
  }
`;

Effect.ShadersStore.islandOceanFragmentShader = `
  precision highp float;
  varying vec3 vWorldPosition;
  uniform float time;
  uniform vec3 cameraPosition;
  uniform vec3 fogColor;
  uniform float fogDensity;
  uniform vec2 islandRadii;

  float cove(float angle, float center, float plateau, float fade, float outer) {
    float delta = abs(atan(sin(angle - center), cos(angle - center)));
    return 1.04 + (outer - 1.04) * smoothstep(plateau, plateau + fade, delta);
  }

  void main(void) {
    vec2 p = vWorldPosition.xz;
    vec2 normalized = p / islandRadii;
    float angle = atan(normalized.y, normalized.x);
    float outer = 2.32 + 0.18 * sin(3.0 * angle + 1.0)
      + 0.12 * sin(5.0 * angle - 1.6) + 0.12 * cos(2.0 * angle + 0.5);
    float coast = outer;
    coast = min(coast, cove(angle, 0.31, 0.5, 0.1, outer));
    coast = min(coast, cove(angle, 1.570796327, 0.035, 0.23, outer));
    coast = min(coast, cove(angle, 3.141592654, 0.04, 0.16, outer));
    coast = min(coast, cove(angle, -1.570796327, 0.045, 0.27, outer));
    float shoreDistance = (length(normalized) - coast * 0.974) * 75.0;
    float depth = smoothstep(0.0, 24.0, shoreDistance);
    vec3 shallow = vec3(0.22, 0.65, 0.62);
    vec3 deep = vec3(0.04, 0.28, 0.39);
    vec3 color = mix(shallow, deep, depth);
    float ripple = sin(p.x * 0.18 + p.y * 0.12 + time * 0.8)
      * sin(p.x * 0.07 - p.y * 0.21 - time * 0.55);
    color += ripple * 0.025;
    float wave = fract(shoreDistance * 0.22 + time * 0.16 + sin(angle * 11.0) * 0.08);
    float crest = smoothstep(0.82, 0.88, wave) * (1.0 - smoothstep(0.93, 0.98, wave));
    float breaks = smoothstep(-0.45, 0.35, sin(angle * 47.0 + time * 0.35) + 0.3 * sin(angle * 103.0));
    float foam = crest * breaks * smoothstep(0.0, 0.8, shoreDistance)
      * (1.0 - smoothstep(4.0, 10.0, shoreDistance));
    color = mix(color, vec3(0.9, 0.97, 0.94), foam * 0.6);
    float distanceToCamera = length(cameraPosition - vWorldPosition);
    float fog = 1.0 - exp(-pow(distanceToCamera * fogDensity, 2.0));
    gl_FragColor = vec4(mix(color, fogColor, clamp(fog, 0.0, 1.0)), 1.0);
  }
`;

export function createOcean(scene: Scene): (time: number, cameraPosition: Vector3) => void {
  const ocean = MeshBuilder.CreateGround(
    "ocean",
    { width: 700, height: 600, subdivisions: 128 },
    scene,
  );
  const material = new ShaderMaterial("ocean-material", scene, "islandOcean", {
    attributes: ["position"],
    uniforms: ["world", "worldViewProjection", "time", "cameraPosition", "fogColor", "fogDensity", "islandRadii"],
  });
  material.setVector2("islandRadii", new Vector2(ISLAND_RADIUS_X, ISLAND_RADIUS_Z));
  ocean.material = material;
  ocean.isPickable = false;

  return (time, cameraPosition) => {
    material.setFloat("time", time);
    material.setVector3("cameraPosition", cameraPosition);
    material.setColor3("fogColor", scene.fogColor);
    material.setFloat("fogDensity", scene.fogDensity);
  };
}
