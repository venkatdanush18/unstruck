// Everything around an instrument that belongs to the projection and not to the instrument: turning measuring rings,
// drifting light particles, fret markers and the synth's live screen.
import * as THREE from "../../vendor/three/three.module.js";
import { palette } from "../../theme.js";
import { circle } from "./kit.js";

const color = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);
const light = (opacity) => ({ transparent: true, opacity, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor });

// An arc from `from` to `to` in turns, as pairs of points.
function arc(radius, from, to) {
  const steps = Math.max(2, Math.round((to - from) * 120));
  const at = (step) => {
    const angle = (from + (to - from) * step / steps) * Math.PI * 2;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0];
  };
  return Array.from({ length: steps }, (_, step) => [...at(step), ...at(step + 1)]).flat();
}
const ticks = (radius, length, count, longEvery = 0) => circle(1, 0, count).flatMap(([x, y], index) => {
  const outer = radius + length * (longEvery && index % longEvery === 0 ? 2.2 : 1);
  return [x * radius, y * radius, 0, x * outer, y * outer, 0];
});

function ringSet(size) {
  const material = new THREE.LineBasicMaterial({ color: color(palette.glow), ...light(0.34) });
  const lines = (points) => new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3)), material);
  const rings = [
    { mesh: lines([...arc(size, 0, 1), ...ticks(size, 0.05, 120, 10)]), speed: 0.00006 },
    { mesh: lines([...arc(size * 1.12, 0.02, 0.3), ...arc(size * 1.12, 0.52, 0.8), ...arc(size * 1.135, 0.02, 0.12), ...arc(size * 1.135, 0.52, 0.62)]), speed: -0.00014 },
    { mesh: lines([...arc(size * 0.86, 0, 0.18), ...arc(size * 0.86, 0.34, 0.5), ...arc(size * 0.86, 0.67, 0.84)]), speed: 0.00022 },
    { mesh: lines(ticks(size * 0.72, 0.03, 72)), speed: -0.0001 },
  ];
  const group = new THREE.Group();
  rings.forEach(({ mesh }) => group.add(mesh));
  return { group, rings, material };
}

function particles(width, height, depth) {
  const count = 110;
  const steps = [0.8191725134, 0.6710436067, 0.5497004779];
  const seeds = Float32Array.from({ length: count * 3 }, (_, index) => (Math.floor(index / 3) * steps[index % 3]) % 1);
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSize: { value: new THREE.Vector3(width, height, depth) }, uColor: { value: color(palette.glow) } },
    vertexShader: `
      uniform float uTime; uniform vec3 uSize; varying float vFade;
      void main() {
        float rise = fract(position.y + uTime * (0.00003 + position.x * 0.00004));
        vec3 place = vec3(position.x - 0.5 + 0.015 * sin(uTime * 0.001 + position.z * 40.0), rise - 0.5, position.z - 0.5) * uSize;
        vFade = sin(rise * 3.14159) * (0.35 + 0.65 * position.z);
        vec4 view = modelViewMatrix * vec4(place, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = 26.0 * (0.6 + position.x * 0.8) / -view.z;
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vFade;
      void main() {
        float soft = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(uColor * soft, soft * vFade * 0.8);
      }`,
    ...light(1),
  });
  const mesh = new THREE.Points(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

export function createStagecraft(kind, { wave, strings } = {}) {
  const group = new THREE.Group();
  const neck = kind === "neck";
  const rings = ringSet(neck ? 1.75 : 2.5);
  // Behind the body of a guitar; under keyboards and drums, lying flat like a projector's floor plate.
  if (neck) rings.group.position.set(0, -0.8, -0.7);
  else {
    rings.group.position.set(0, -1.62, 0.1);
    rings.group.rotation.x = -1.28;
  }
  const dust = particles(neck ? 3 : 5.4, neck ? 6 : 3.6, 1.6);
  dust.position.set(0, neck ? 0.6 : 0, 0.2);
  group.add(rings.group, dust);

  const markers = (strings || []).map(() => {
    const marker = new THREE.Group();
    marker.add(
      new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), new THREE.MeshBasicMaterial({ color: color(palette.white), depthTest: false, transparent: true })),
      new THREE.LineLoop(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(circle(0.095, 0, 28).flat(), 3)), new THREE.LineBasicMaterial({ color: color(palette.white), depthTest: false, ...light(0.9) })),
    );
    marker.children.forEach((part) => { part.renderOrder = 8; });
    marker.visible = false;
    group.add(marker);
    return marker;
  });

  let trace = null;
  if (wave) {
    trace = new THREE.Line(
      new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(128 * 3), 3)),
      new THREE.LineBasicMaterial({ color: color(palette.white), depthTest: false, ...light(1) }),
    );
    trace.position.set(...wave.at);
    trace.rotation.set(...wave.turn);
    trace.renderOrder = 8;
    trace.frustumCulled = false;
    group.add(trace);
  }
  function setWave(samples) {
    if (!trace) return;
    const place = trace.geometry.attributes.position;
    for (let index = 0; index < place.count; index += 1) {
      const sample = samples?.[Math.floor(index * samples.length / place.count)] ?? 0;
      place.setXYZ(index, (index / (place.count - 1) - 0.5) * wave.width, Math.max(-1, Math.min(1, sample * 1.8)) * wave.height / 2, 0);
    }
    place.needsUpdate = true;
  }
  setWave(null);

  let energy = 0;
  return {
    group, setWave,
    pulse(strength) { energy = Math.min(1, energy + strength * 0.6); },
    setFretting(points) {
      markers.forEach((marker, index) => {
        marker.visible = Boolean(points[index]);
        if (points[index]) marker.position.set(...points[index]);
      });
    },
    update(time, build, elapsed) {
      energy *= 2 ** (-elapsed / 140);
      rings.rings.forEach(({ mesh, speed }) => { mesh.rotation.z = time * speed + (1 - build) * speed * 9000; });
      rings.group.scale.setScalar((0.55 + 0.45 * build) * (1 + energy * 0.05));
      rings.material.opacity = 0.34 + 0.5 * energy + (1 - build) * 0.5;
      dust.material.uniforms.uTime.value = time % 1e6;
      markers.forEach((marker, index) => marker.children[1].scale.setScalar(1 + Math.sin(time * 0.007 + index) * 0.14));
    },
  };
}
