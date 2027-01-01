// A real concert stage: a dark floor that mirrors light, truss with lamps, amplifiers, monitors, haze and a crowd.
import * as THREE from "../../vendor/three/three.module.js";
import { Bench, material } from "./gear.js";

const { PI } = Math;
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
export const stageRadius = 5.3;
let seed = 5;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

// What polished metal and lacquer mirror: rows of lamps in a dark hall.
export function hallLight(renderer) {
  const hall = new THREE.Scene();
  hall.background = new THREE.Color(0.012, 0.011, 0.02);
  const panel = (at, size, hex, power) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(power), side: THREE.DoubleSide }));
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    hall.add(mesh);
  };
  for (let index = 0; index < 5; index += 1) panel([(index - 2) * 3, 6, 5], [1.2, 0.8], "#FFE9CF", 9);
  for (let index = 0; index < 6; index += 1) panel([(index - 2.5) * 3, 5, -7], [0.9, 0.9], ["#FF2F8F", "#6A45FF", "#3C7BFF"][index % 3], 9);
  panel([-9, 2, 1], [1, 5], "#5A48FF", 2.4);
  panel([9, 2, 1], [1, 5], "#FF3C88", 2.4);
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(hall, 0.02);
  maker.dispose();
  return texture;
}

function boards() {
  const size = 512;
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  const paint = canvas.getContext("2d");
  paint.fillStyle = "#8a8a8a";
  paint.fillRect(0, 0, size, size);
  for (let row = 0; row < 8; row += 1) {
    const shade = 118 + random() * 40;
    paint.fillStyle = `rgb(${shade},${shade},${shade})`;
    paint.fillRect(0, row * 64, size, 62);
    for (let line = 0; line < 60; line += 1) { paint.fillStyle = `rgba(${random() > 0.5 ? "255,255,255" : "0,0,0"},${random() * 0.09})`; paint.fillRect(random() * size, row * 64 + random() * 62, 40 + random() * 220, 1); }
    paint.fillStyle = "#e8e8e8";
    paint.fillRect(0, row * 64 + 62, size, 2);
  }
  // Scuffs of a floor that has been played on.
  for (let mark = 0; mark < 70; mark += 1) { paint.strokeStyle = `rgba(255,255,255,${random() * 0.2})`; paint.beginPath(); const [x, y] = [random() * size, random() * size]; paint.moveTo(x, y); paint.lineTo(x + random() * 40 - 20, y + random() * 40 - 20); paint.stroke(); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export function createFloor(riser) {
  const group = new THREE.Group();
  const grain = boards();
  const wood = new THREE.MeshStandardMaterial({ color: 0x17151a, roughness: 0.62, roughnessMap: grain, map: grain, envMapIntensity: 0.5 });
  const disk = (radius, y) => {
    const geometry = new THREE.CircleGeometry(radius, 96).rotateX(-PI / 2);
    const { position, uv } = geometry.attributes;
    for (let index = 0; index < uv.count; index += 1) uv.setXY(index, position.getX(index) / 1.6, position.getZ(index) / 1.6);
    const mesh = new THREE.Mesh(geometry, wood);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  disk(stageRadius, 0);
  const side = new THREE.Mesh(new THREE.CylinderGeometry(stageRadius, stageRadius, 1.1, 96, 1, true).translate(0, -0.55, 0), material("cloth"));
  group.add(side);
  const strip = (radius, y, at = [0, 0], home = group) => {
    const line = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.012, 6, 128).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.7, 1.5) }));
    line.position.set(at[0], y, at[1]);
    home.add(line);
    return line.material;
  };
  let raised = null;
  const strips = [strip(stageRadius + 0.005, -0.03)];
  if (riser) {
    const { x, z, height, radius } = riser;
    raised = new THREE.Group();
    const block = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 72), [material("cloth"), wood, wood]);
    block.position.set(x, height / 2, z);
    block.receiveShadow = true;
    raised.add(block);
    strips.push(strip(radius + 0.003, height - 0.03, [x, z], raised));
  }
  return { group, strips, raised };
}

// Amplifiers and cables of the players who need them.
export function createStacks(seats) {
  const bench = new Bench();
  const stack = (seat) => {
    const away = vector(seat.at.x, 0, seat.at.z - 0.4).normalize();
    const at = [seat.at.x + away.x * 1.0, 0, seat.at.z + away.z * 1.0];
    bench.within({ at, turn: [0, seat.facing, 0] }, () => {
      for (const y of [0.38, 1.1]) {
        bench.add("cloth", new THREE.BoxGeometry(0.76, 0.7, 0.34), { at: [0, y, 0] });
        bench.add("weave", new THREE.BoxGeometry(0.69, 0.63, 0.004), { at: [0, y, 0.172] });
        for (const [x, dy] of [[-0.17, -0.15], [0.17, -0.15], [-0.17, 0.15], [0.17, 0.15]]) bench.add("rubber", new THREE.CylinderGeometry(0.145, 0.145, 0.006, 32), { at: [x, y + dy, 0.175], turn: [PI / 2, 0, 0] });
        for (const x of [-0.375, 0.375]) for (const dy of [-0.345, 0.345]) bench.add("chrome", new THREE.SphereGeometry(0.02, 10, 8), { at: [x, y + dy, 0.165] });
      }
      bench.add("cloth", new THREE.BoxGeometry(0.72, 0.25, 0.26), { at: [0, 1.6, 0] });
      bench.add("brass", new THREE.BoxGeometry(0.6, 0.07, 0.004), { at: [0, 1.55, 0.132] });
      for (let index = 0; index < 8; index += 1) bench.add("pearl", new THREE.CylinderGeometry(0.012, 0.012, 0.018, 14), { at: [-0.25 + index * 0.065, 1.55, 0.142], turn: [PI / 2, 0, 0] });
    });
  };
  seats.filter(({ voice }) => ["guitar", "metal", "bass"].includes(voice)).forEach(stack);
  const group = bench.build();
  const cable = material("rubber");
  for (const seat of seats) {
    if (!["guitar", "metal", "bass", "synth"].includes(seat.voice)) continue;
    const from = seat.at;
    const out = vector(from.x, 0, from.z - 0.4).normalize();
    const points = [0, 0.3, 0.6, 1].map((share, index) => vector(from.x + out.x * share + (index % 2 ? 0.22 : -0.1), 0.008, from.z + out.z * share + (index % 2 ? -0.14 : 0.16)));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 30, 0.006, 5), cable));
  }
  return group;
}

// Monitors along the front edge, and the truss.
export function createRig() {
  const bench = new Bench();
  // Wedge monitors along the front edge.
  for (const angle of [-0.62, -0.2, 0.2, 0.62]) {
    const [x, z] = [Math.sin(angle) * (stageRadius - 0.45), Math.cos(angle) * (stageRadius - 0.45)];
    // Seen from the side a wedge is a box with one slanted face: the grille, turned up to the players.
    const outline = new THREE.Shape([[-0.17, 0], [0.17, 0], [0.17, 0.09], [-0.03, 0.3], [-0.17, 0.3]].map(([a, b]) => new THREE.Vector2(a, b)));
    bench.within({ at: [x, 0, z], turn: [0, angle + PI, 0] }, () => {
      bench.add("cloth", new THREE.ExtrudeGeometry(outline, { depth: 0.5, bevelEnabled: false }).translate(0, 0, -0.25).rotateY(-PI / 2));
      bench.add("steel", new THREE.BoxGeometry(0.46, 0.27, 0.004), { at: [0, 0.197, 0.072], turn: [-0.76, 0, 0] });
    });
  }
  // The truss: four tubes with braces, carried around the back of the stage.
  const arc = (radius, height, angle) => [Math.sin(angle) * radius, height, -Math.cos(angle) * radius * 0.86 + 0.4];
  const steps = 26;
  for (let step = 0; step < steps; step += 1) {
    const [a, b] = [-1.75 + step / steps * 3.5, -1.75 + (step + 1) / steps * 3.5];
    for (const [radius, height] of [[6.3, 5.2], [6.3, 5.5], [6.6, 5.2], [6.6, 5.5]]) bench.rod("steel", arc(radius, height, a), arc(radius, height, b), 0.024, undefined, 6);
    bench.rod("steel", arc(6.3, 5.2, a), arc(6.3, 5.5, b), 0.011, undefined, 5).rod("steel", arc(6.3, 5.5, a), arc(6.6, 5.5, b), 0.011, undefined, 5).rod("steel", arc(6.3, 5.2, a), arc(6.6, 5.2, b), 0.011, undefined, 5);
  }
  for (const angle of [-1.72, -0.72, 0.72, 1.72]) for (const [dx, dz] of [[0, 0], [0.26, 0], [0, 0.26], [0.26, 0.26]]) {
    const [x, , z] = arc(6.35, 0, angle);
    bench.rod("steel", [x + dx, -1, z + dz], [x + dx, 5.3, z + dz], 0.022, undefined, 6);
  }
  return bench.build();
}

const tints = ["#FF2F8F", "#6A45FF", "#3C7BFF"];
export function createLamps() {
  const group = new THREE.Group();
  const length = 9;
  const cone = new THREE.CylinderGeometry(0.07, 0.95, length, 36, 1, true).translate(0, -length / 2, 0);
  const lamps = Array.from({ length: 9 }, (_, index) => {
    const angle = -1.55 + index / 8 * 3.1;
    const tint = new THREE.Color(tints[index % 3]);
    const beam = new THREE.ShaderMaterial({
      ...additive, side: THREE.DoubleSide, uniforms: { uColor: { value: tint }, uPower: { value: 0.3 }, uTime: { value: 0 } },
      vertexShader: `varying float vFade; varying vec3 vNormal, vView, vWorld; void main() { vFade = 1.0 + position.y / ${length.toFixed(1)}; vec4 world = modelMatrix * vec4(position, 1.0); vWorld = world.xyz; vec4 view = viewMatrix * world; vView = view.xyz; vNormal = normalMatrix * normal; gl_Position = projectionMatrix * view; }`,
      // Haze drifts through the beam, so it is never an even cone.
      fragmentShader: `uniform vec3 uColor; uniform float uPower, uTime; varying float vFade; varying vec3 vNormal, vView, vWorld;
        void main() {
          float edge = abs(dot(normalize(vNormal), normalize(vView)));
          vec3 at = vWorld * 1.3 + vec3(uTime * 0.00012, -uTime * 0.00005, 0.0);
          float haze = 0.72 + 0.28 * sin(at.x * 2.1 + sin(at.y * 1.7)) * sin(at.y * 1.3 + sin(at.z * 2.3) * 1.4);
          gl_FragColor = vec4(uColor * uPower * haze * pow(max(vFade, 0.0), 2.0) * pow(edge, 2.4), 1.0);
        }`,
    });
    const lamp = new THREE.Group();
    const light = new THREE.Mesh(cone, beam);
    light.frustumCulled = false;
    light.renderOrder = 5;
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.34, 20).translate(0, 0.1, 0), material("black"));
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.115, 24).rotateX(PI / 2).translate(0, -0.075, 0), new THREE.MeshBasicMaterial({ color: tint.clone().lerp(new THREE.Color(1, 1, 1), 0.45).multiplyScalar(5) }));
    lamp.add(light, housing, glass);
    lamp.position.set(Math.sin(angle) * 6.4, 5.05, -Math.cos(angle) * 5.5 + 0.4);
    group.add(lamp);
    return { lamp, material: beam, index, aim: vector(Math.sin(angle) * (index % 2 ? 1.2 : 3.6), -1, -Math.cos(angle) * (index % 2 ? 1 : 2.6)) };
  });
  return { group, lamps };
}

// The light that falls on people and instruments: warm white from the front, color from behind.
export function createSpots() {
  const group = new THREE.Group();
  const spot = (hex, power, at, to, angle, shadow = 0) => {
    const light = new THREE.SpotLight(hex, power, 0, angle, 0.7, 1.4);
    light.position.set(...at);
    light.target.position.set(...to);
    if (shadow) {
      light.castShadow = true;
      light.shadow.mapSize.set(shadow, shadow);
      light.shadow.camera.near = 2;
      light.shadow.camera.far = 18;
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = 0.04;
      light.shadow.radius = 4;
    }
    group.add(light, light.target);
    light.userData.power = power;
    return light;
  };
  const lights = {
    key: spot("#FFE6CB", 105, [2.4, 6.4, 8.6], [0, 0.8, -0.4], 0.62, 2048),
    fill: spot("#D3D6FF", 34, [-5.5, 4.2, 7.4], [0, 0.8, -0.4], 0.7),
    left: spot("#FF3E93", 60, [-5.6, 5.2, -4.2], [0.6, 0.9, 0], 0.75),
    right: spot("#4C6BFF", 70, [5.6, 5.2, -4.2], [-0.6, 0.9, 0], 0.75),
    back: spot("#A070FF", 46, [0, 5.3, -5.6], [0, 0.9, 0.6], 0.8),
    follow: spot("#FFF3E2", 0, [0, 6.6, 8.2], [0, 1, 0], 0.13),
  };
  group.add(new THREE.HemisphereLight(0x6a5cff, 0x140a18, 0.22));
  return { group, lights };
}

// People in the dark, seen by the light on their hair, shoulders and raised hands.
export function createCrowd() {
  const [at, kind] = [[], []];
  for (let index = 0; index < 2400; index += 1) {
    const angle = random() * PI * 2;
    const far = 7.8 + random() ** 0.85 * 19;
    at.push(Math.cos(angle) * far, -1.0 + (far - 7.8) * 0.1 + random() * 0.16, Math.sin(angle) * far);
    kind.push(random(), random(), random());
  }
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 3));
  const values = { uTime: { value: 0 }, uBeat: { value: 0 }, uScale: { value: 500 }, uParty: { value: 0.2 }, uOpen: { value: 1 } };
  const people = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: values,
    vertexShader: `
      attribute vec3 aKind; uniform float uTime, uBeat, uScale, uParty, uOpen; varying vec3 vKind; varying float vFar;
      void main() {
        vKind = aKind;
        vec3 place = position;
        place.y += abs(sin(uTime * 0.0052 + aKind.x * 1.2)) * 0.05 * (0.3 + uParty * aKind.y * 2.0);
        place.x += sin(uTime * 0.0011 + aKind.y * 6.3) * 0.04;
        vec4 view = modelViewMatrix * vec4(place, 1.0);
        vFar = clamp(1.2 + view.z / 30.0, 0.1, 1.0) * smoothstep(1.5, 4.0, -view.z);
        float open = uOpen * step(4.6, position.z) * step(abs(position.x), 8.5);
        gl_PointSize = open > 0.5 ? 0.0 : min(uScale * 1.35 / -view.z, 260.0);
        gl_Position = open > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
      }`,
    fragmentShader: `
      varying vec3 vKind; varying float vFar; uniform float uTime, uParty;
      float ball(vec2 at, vec2 center, vec2 size) { return (length((at - center) / size) - 1.0) * min(size.x, size.y); }
      float bar(vec2 at, vec2 from, vec2 to, float width) { vec2 a = at - from, b = to - from; return length(a - b * clamp(dot(a, b) / dot(b, b), 0.0, 1.0)) - width; }
      float join(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
      vec2 hand(float side, float seed) { return vec2(side * (0.15 + 0.05 * sin(uTime * 0.0035 + seed * 6.0)), 0.3 + 0.03 * sin(uTime * 0.0052 + seed * 9.0)); }
      float person(vec2 at) {
        float slim = 0.9 + 0.2 * fract(vKind.z * 5.0);
        float body = ball(at, vec2(0.0, 0.03), vec2(0.056, 0.074));
        if (vKind.z > 0.55) body = join(body, ball(at, vec2(0.0, 0.0), vec2(0.07, 0.1)), 0.02);
        else if (vKind.z > 0.45) body = min(body, ball(at, vec2(0.0, 0.11), vec2(0.03)));
        else if (vKind.z < 0.12) body = min(body, max(ball(at, vec2(0.0, 0.055), vec2(0.066, 0.062)), -(at.y - 0.05)));
        body = join(body, bar(at, vec2(0.0, -0.09), vec2(0.0, 0.0), 0.027), 0.02);
        body = join(body, bar(at, vec2(-0.105 * slim, -0.155), vec2(0.105 * slim, -0.155), 0.042), 0.05);
        body = join(body, bar(at, vec2(0.0, -0.2), vec2(0.0, -0.6), 0.115 * slim), 0.05);
        if (vKind.y > 0.66) { vec2 h = hand(1.0, vKind.x); vec2 e = vec2(0.19, 0.05); body = join(body, min(bar(at, vec2(0.125, -0.15), e, 0.029), min(bar(at, e, h, 0.022), ball(at, h + vec2(0.0, 0.025), vec2(0.022, 0.034)))), 0.015); }
        if (vKind.y > 0.84) { vec2 h = hand(-1.0, vKind.x + 0.3); vec2 e = vec2(-0.19, 0.05); body = join(body, min(bar(at, vec2(-0.125, -0.15), e, 0.029), min(bar(at, e, h, 0.022), ball(at, h + vec2(0.0, 0.025), vec2(0.022, 0.034)))), 0.015); }
        return body;
      }
      void main() {
        vec2 at = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y);
        if (vKind.x > 0.5) at.x = -at.x;
        float body = person(at);
        if (body > 0.0) discard;
        vec2 slope = normalize(vec2(person(at + vec2(0.006, 0.0)) - body, person(at + vec2(0.0, 0.006)) - body) + 1e-5);
        float rim = smoothstep(-0.028, 0.0, body);
        vec3 tint = mix(vec3(0.3, 0.22, 1.0), vec3(1.0, 0.2, 0.5), step(0.5, fract(vKind.x * 7.0)));
        float lamp = pow(max(dot(slope, normalize(vec2(0.45, 0.9))), 0.0), 1.6);
        vec3 light = vec3(0.012, 0.009, 0.02) + tint * rim * rim * lamp * 0.75;
        if (vKind.y > 0.95) { vec2 phone = abs(at - hand(1.0, vKind.x) - vec2(0.0, 0.05)); if (phone.x < 0.021 && phone.y < 0.036) light = vec3(1.1, 1.25, 1.5); }
        gl_FragColor = vec4(light * vFar, 1.0);
      }`,
  }));
  people.frustumCulled = false;
  return { people, values };
}

// The dark hall behind everything, with haze that takes the color of the lamps.
export function createHall() {
  const hall = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: "varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 vAt; void main() { vec3 way = normalize(vAt); float low = exp(-abs(way.y - 0.06) * 5.0); vec3 tint = mix(vec3(0.05, 0.03, 0.16), vec3(0.13, 0.025, 0.09), 0.5 + 0.5 * sin(way.x * 3.0)); gl_FragColor = vec4(vec3(0.003, 0.0025, 0.006) + tint * low * 0.5, 1.0); }",
  }));
  hall.renderOrder = -10;
  return hall;
}
