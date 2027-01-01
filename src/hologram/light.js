// How holograms are lit. Surfaces are glass with a bright rim, fine measuring lines and moving scan light. Parts inside
// shine faintly through them. A bloom pass then lets bright edges glow into the air around them.
import * as THREE from "../../vendor/three/three.module.js";
import { tint } from "./tint.js";

export const playableParts = 48;

const vertexShader = `
  attribute float aTone; attribute float aId; attribute vec3 aMove; attribute vec3 aBurst;
  uniform float uTime, uBuild; uniform vec2 uString;
  uniform float uEnergy[${playableParts}]; uniform float uPress[${playableParts}];
  varying vec3 vNormal, vView, vPart, vPartNormal; varying float vTone, vEnergy;
  void main() {
    int id = int(aId + 0.5);
    vec3 place = position;
    vEnergy = id > 0 ? uEnergy[id] : 0.0;
    if (id > 0) {
      if (uString.x > uString.y) {
        float along = clamp((place.y - uString.y) / (uString.x - uString.y), 0.0, 1.0);
        place += aMove * vEnergy * sin(along * 3.14159) * sin(uTime * 0.075 + along * 9.0);
      } else place += aMove * uPress[id];
    }
    vPart = place;
    vPartNormal = normal;
    float late = fract(aBurst.z * 7.3) * 0.35;
    float apart = pow(1.0 - clamp((uBuild - late) / (1.0 - late), 0.0, 1.0), 3.0);
    place += aBurst * apart;
    vec4 view = modelViewMatrix * vec4(place, 1.0);
    vView = view.xyz;
    vNormal = normalMatrix * normal;
    vTone = aTone;
    gl_Position = projectionMatrix * view;
  }`;

const common = `
  uniform float uTime, uBuild, uLevel, uFade; uniform vec2 uSpan;
  uniform vec3 uBlue, uGlow, uWhite;
  varying vec3 vNormal, vView, vPart, vPartNormal; varying float vTone, vEnergy;
  // While the instrument assembles, a sheet of light sweeps up and leaves the finished part behind it.
  float reveal() {
    float edge = mix(uSpan.x - 0.3, uSpan.y + 0.3, clamp(uBuild * 1.25, 0.0, 1.0));
    if (vPart.y > edge) discard;
    return uBuild >= 1.0 ? 0.0 : smoothstep(0.35, 0.0, edge - vPart.y);
  }
  // A brighter band travels through every few seconds, and thin scan lines run all the time.
  float scanLight() {
    float height = (vPart.y - uSpan.x) / (uSpan.y - uSpan.x);
    float band = fract(uTime * 0.00016) * 1.5 - 0.2;
    return 0.9 + 0.1 * sin(vPart.y * 150.0 - uTime * 0.006) + 0.45 * smoothstep(0.09, 0.0, abs(height - band));
  }`;

const surfaceShader = `
  ${common}
  void main() {
    float fresh = reveal();
    vec3 normal = normalize(vNormal);
    vec3 eye = normalize(-vView);
    if (dot(normal, eye) < 0.0) normal = -normal;
    float rim = pow(1.0 - dot(normal, eye), 2.4);
    vec3 lamp = normalize(vec3(-0.5, 0.75, 0.62));
    float lit = max(dot(normal, lamp), 0.0);
    float shine = pow(max(dot(reflect(-lamp, normal), eye), 0.0), 34.0);
    vec3 grid = abs(fract(vPart * 7.0) - 0.5);
    vec3 width = fwidth(vPart * 7.0);
    vec3 lines = smoothstep(width * 1.1, vec3(0.0), 0.5 - grid) * (1.0 - smoothstep(0.7, 0.95, abs(vPartNormal))) * step(width, vec3(0.3));
    float grain = max(lines.x, max(lines.y, lines.z));
    // Thin blue glass, clear enough to see the inside, whose edges burn almost white.
    vec3 blueGlass = uBlue * (0.13 + 0.42 * lit) + mix(uGlow, uWhite, rim) * rim * 1.05 + uGlow * shine * 0.6 + uBlue * grain * 0.5;
    vec3 whiteGlass = uWhite * (0.34 + 0.42 * lit + rim * 0.5 + shine * 0.5 + grain * 0.2) + uBlue * 0.05;
    vec3 color = mix(blueGlass, whiteGlass, vTone) * scanLight();
    color += mix(uGlow, uWhite, 0.55) * (vEnergy * 0.75 + fresh * 1.1);
    float body = (0.42 + 0.3 * vTone + 0.5 * rim) * uLevel;
    gl_FragColor = vec4(color * uLevel, min(1.0, body)) * uFade;
  }`;

const lineShader = `
  ${common}
  void main() {
    float fresh = reveal();
    vec3 color = mix(uGlow * 0.92, uWhite, vTone) * scanLight();
    color += uWhite * (vEnergy * 0.8 + fresh);
    gl_FragColor = vec4(color * uLevel, uLevel * 0.8) * uFade;
  }`;

// One finished instrument: a group to place in the scene and the values that animate it.
export function lightUp({ fill, line }, { string = [0, 0], inside = 0.3 } = {}) {
  fill.computeBoundingBox();
  const { min, max } = fill.boundingBox;
  const shared = {
    uTime: { value: 0 }, uBuild: { value: 1 }, uFade: { value: 1 }, uString: { value: new THREE.Vector2(...string) },
    uSpan: { value: new THREE.Vector2(min.y, max.y) },
    uEnergy: { value: new Float32Array(playableParts) }, uPress: { value: new Float32Array(playableParts) },
    uBlue: { value: tint.body }, uGlow: { value: tint.glow }, uWhite: { value: tint.white },
  };
  const material = (fragmentShader, level, settings) => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms: { ...shared, uLevel: { value: level } }, transparent: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...settings,
  });
  const through = { depthTest: false, depthWrite: false, blendDst: THREE.OneFactor };
  const layers = [
    // What is hidden inside, seen faintly through the glass.
    new THREE.LineSegments(line, material(lineShader, inside, through)),
    // Depth only, so the outer surface hides what lies behind it before it is drawn.
    new THREE.Mesh(fill, material(surfaceShader, 1, { colorWrite: false, depthWrite: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })),
    new THREE.Mesh(fill, material(surfaceShader, 0.86, { depthWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })),
    new THREE.LineSegments(line, material(lineShader, 1, { depthWrite: false })),
  ];
  const group = new THREE.Group();
  layers.forEach((layer, index) => {
    layer.renderOrder = index;
    layer.frustumCulled = false;
    group.add(layer);
  });
  // three.js frees the graphics memory; the shapes themselves can be used again.
  const dispose = () => {
    fill.dispose();
    line.dispose();
    layers.forEach((layer) => layer.material.dispose());
  };
  return { group, values: shared, dispose };
}

const screenVertex = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

// Draws the scene, then adds the glow of its bright parts. Transparent where there is no hologram, so the camera shows behind.
// air and glow: the color and strength of the light in the air, when they are not the player's own.
export function createProjector(renderer, { air = tint.air, glow = tint.glowLevel } = {}) {
  const target = (samples = 0) => new THREE.WebGLRenderTarget(1, 1, { samples, depthBuffer: samples > 0, type: THREE.UnsignedByteType });
  const sharp = target(4);
  const [near, nearSwap, far, farSwap] = [target(), target(), target(), target()];
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  screen.frustumCulled = false;
  const stage = new THREE.Scene().add(screen);
  const lens = new THREE.Camera();
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: screenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const blur = pass(`
    varying vec2 vUv; uniform sampler2D uImage; uniform vec2 uStep;
    void main() {
      vec4 sum = texture2D(uImage, vUv) * 0.227;
      sum += (texture2D(uImage, vUv + uStep * 1.385) + texture2D(uImage, vUv - uStep * 1.385)) * 0.316;
      sum += (texture2D(uImage, vUv + uStep * 3.231) + texture2D(uImage, vUv - uStep * 3.231)) * 0.0703;
      gl_FragColor = sum;
    }`, { uImage: { value: null }, uStep: { value: new THREE.Vector2() } });
  const combine = pass(`
    varying vec2 vUv; uniform sampler2D uSharp, uNear, uFar; uniform float uTime, uGlowLevel; uniform vec3 uAir;
    void main() {
      vec4 sharp = texture2D(uSharp, vUv);
      vec3 glow = texture2D(uNear, vUv).rgb * 0.36 + texture2D(uFar, vUv).rgb * 0.4;
      // The air around a hologram has one color whatever the color of the part, as light scattering in haze does.
      glow *= uAir * uGlowLevel * (1.0 - 0.8 * sharp.a);
      float flicker = 0.985 + 0.015 * sin(uTime * 0.021) * sin(uTime * 0.0073);
      vec3 light = (sharp.rgb + glow) * flicker;
      float strongest = max(light.r, max(light.g, light.b));
      gl_FragColor = vec4(min(light, 1.0), clamp(max(strongest, sharp.a * 0.72), 0.0, 1.0));
    }`, { uSharp: { value: sharp.texture }, uNear: { value: near.texture }, uFar: { value: far.texture }, uTime: { value: 0 }, uGlowLevel: glow, uAir: { value: air } });

  const draw = (material, into) => {
    screen.material = material;
    renderer.setRenderTarget(into);
    renderer.render(stage, lens);
  };
  const soften = (from, swap, into, spread) => {
    blur.uniforms.uImage.value = from.texture;
    blur.uniforms.uStep.value.set(spread / into.width, 0);
    draw(blur, swap);
    blur.uniforms.uImage.value = swap.texture;
    blur.uniforms.uStep.value.set(0, spread / into.height);
    draw(blur, into);
  };
  return {
    // How often each edge is looked at. The most costly step, so slow graphics chips do less of it.
    smooth(samples) {
      sharp.samples = samples;
      sharp.dispose();
    },
    resize(width, height) {
      sharp.setSize(width, height);
      for (const [image, share] of [[near, 3], [nearSwap, 3], [far, 9], [farSwap, 9]]) image.setSize(Math.max(1, Math.round(width / share)), Math.max(1, Math.round(height / share)));
    },
    render(scene, camera, time) {
      renderer.setRenderTarget(sharp);
      renderer.clear();
      renderer.render(scene, camera);
      soften(sharp, nearSwap, near, 1.1);
      soften(near, farSwap, far, 1.4);
      combine.uniforms.uTime.value = time;
      draw(combine, null);
    },
    dispose() {
      for (const image of [sharp, near, nearSwap, far, farSwap]) image.dispose();
      blur.dispose();
      combine.dispose();
      screen.geometry.dispose();
    },
  };
}
