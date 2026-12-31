// The Secret riff picture: six strings of light in a tunnel of sound, and a hand that plucks them.
// It only draws and sounds. login.js decides what a plucked note means.
import * as THREE from "../../vendor/three/three.module.js";
import { bendJoints, blend, createHand, jointAfter, poses } from "../hologram/hand.js";
import { createProjector } from "../hologram/light.js";

const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const soft = (share) => (share < 0.5 ? 4 * share ** 3 : 1 - (-2 * share + 2) ** 3 / 2);
const landing = (share) => 1 - (1 - share) ** 3;
const color = (hex) => new THREE.Vector3(...[1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255));
// The lights of the concert stage, from rose to blue: deep and light shade of each string.
export const stringColors = [["#FF1F78", "#FF80B4"], ["#C42BE0", "#E79BFF"], ["#6A35FF", "#A98BFF"], ["#6A35FF", "#A98BFF"], ["#2F62FF", "#7FB4FF"], ["#1E6BFF", "#5CB8FF"]];
const light = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide };
const [ringCount, gap, sides, spacing] = [40, 1.35, 190, 0.98];

// Plucked strings, made from noise (Karplus-Strong).
const pitches = [164.81, 196, 246.94, 293.66, 329.63, 392];
function createSound() {
  let audio = null;
  let room = null;
  const buffers = new Map();
  return {
    open() {
      if (!audio) {
        audio = new AudioContext();
        const out = audio.createDynamicsCompressor();
        out.connect(audio.destination);
        room = audio.createGain();
        room.connect(out);
        const size = Math.round(audio.sampleRate * 2.2);
        const echo = audio.createBuffer(2, size, audio.sampleRate);
        for (let side = 0; side < 2; side += 1) { const data = echo.getChannelData(side); for (let i = 0; i < size; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 3.2; }
        const hall = new ConvolverNode(audio, { buffer: echo });
        room.connect(hall).connect(new GainNode(audio, { gain: 0.22 })).connect(out);
      }
      audio.resume();
    },
    play(index, level = 0.5, muted = false) {
      if (audio?.state !== "running") return;
      const name = `${index}${muted}`;
      if (!buffers.has(name)) {
        const rate = audio.sampleRate;
        const size = Math.round(rate / pitches[index]);
        const buffer = audio.createBuffer(1, rate * (muted ? 0.3 : 2.6), rate);
        const data = buffer.getChannelData(0);
        for (let i = 0, last = 0; i < size; i += 1) { last = last * 0.45 + (Math.random() * 2 - 1) * 0.55; data[i] = last; }
        const kept = muted ? 0.93 : 0.9975;
        for (let i = size + 1; i < data.length; i += 1) data[i] = (data[i - size] + data[i - size - 1]) * 0.5 * kept;
        for (let i = 0; i < data.length; i += 1) data[i] *= Math.min(1, (data.length - i) / 2000);
        buffers.set(name, buffer);
      }
      const source = new AudioBufferSourceNode(audio, { buffer: buffers.get(name) });
      source.connect(new GainNode(audio, { gain: level })).connect(room);
      source.start();
    },
    rest() { audio?.suspend(); },
  };
}

// host: the element the picture fills. pegs: six buttons to keep on their strings. under: the element the strings begin below.
export function createRiffView({ canvas, host, pegs, under }) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sound = createSound();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0, 0);
  renderer.autoClear = false;
  const projector = createProjector(renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

  // One clock drives everything, and it stands still while the picture is closed.
  let clock = 0;
  let waits = [];
  const tweens = new Map();
  const wait = (ms) => new Promise((done) => { waits.push({ at: clock + ms, done }); });
  const move = (name, set, from, to, ms, ease = soft) => tweens.set(name, { set, from, to, start: clock, ms: calm ? 1 : ms, ease });
  const world = { spread: 0, dim: 0, fly: 0, speed: 0, dull: 0, top: 0 };
  const glide = (name, to, ms) => move(name, (value) => { world[name] = value; }, world[name], to, ms);

  // A tunnel of sound: contour lines that flow slowly past. Every plucked note sends a wave down it.
  const tunnel = { uTime: { value: 0 }, uFly: { value: 0 }, uLevel: { value: 1 }, uWaves: { value: Array.from({ length: 4 }, () => new THREE.Vector2(-99, 0)) }, uDeep: { value: color("#4A22C8") }, uLight: { value: color("#B08BFF") } };
  {
    const ring = [];
    for (let i = 0; i < ringCount; i += 1) for (let j = 0; j < sides; j += 1) for (const end of [j, j + 1]) ring.push((end / sides) * Math.PI * 2, i);
    const shape = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(ring.length * 1.5), 3)).setAttribute("aRing", new THREE.Float32BufferAttribute(ring, 2));
    const lines = new THREE.LineSegments(shape, new THREE.ShaderMaterial({ ...light, uniforms: tunnel,
      vertexShader: `attribute vec2 aRing; uniform float uTime, uFly; uniform vec2 uWaves[4]; varying float vLight, vHot;
      void main(){ float total = ${(ringCount * gap).toFixed(2)}; float at = mod(aRing.y * ${gap.toFixed(2)} + uFly, total); float z = 5.0 - total + at;
        float id = aRing.y; float a = aRing.x;
        float r = 5.5 + 0.42 * sin(a * 3.0 + z * 0.23 + uTime * 0.00022) + 0.24 * sin(a * 7.0 - z * 0.41 + uTime * 0.0003);
        float hot = 0.0;
        for (int i = 0; i < 4; i++) { float d = (z - uWaves[i].x) / 2.2; float w = uWaves[i].y * exp(-d * d); r += w * 0.42 * sin(a * 11.0 + uTime * 0.012); hot += w; }
        float far = clamp((5.0 - z) / total, 0.0, 1.0);
        vLight = (0.75 * (1.0 - far) + 0.05) * smoothstep(0.0, 0.05, far) * smoothstep(1.0, 0.75, far) * (mod(id, 5.0) < 0.5 ? 1.0 : 0.42); vHot = hot;
        gl_Position = projectionMatrix * viewMatrix * vec4(cos(a) * r * 1.38, sin(a) * r, z, 1.0); }`,
      fragmentShader: `uniform float uLevel; uniform vec3 uDeep, uLight; varying float vLight, vHot;
      void main(){ gl_FragColor = vec4(mix(uDeep, uLight, clamp(vLight + vHot * 0.6, 0.0, 1.0)) * (vLight + vHot * 0.6 * vLight + vHot * 0.12) * uLevel, 0.0); }` }));
    lines.frustumCulled = false;
    scene.add(lines);
  }

  // Six strings. Each is a strip of light: a bright core, and the blur of a string that swings.
  const stringX = (i) => (i - 2.5) * spacing + (i < 3 ? -1 : 1) * world.spread * (3.3 - 0.25 * Math.abs(i - 2.5));
  const cords = stringColors.map(([deep, shade], i) => {
    const u = { uTime: { value: 0 }, uSwing: { value: 0 }, uPull: { value: 0 }, uPullAt: { value: 0 }, uHot: { value: 0 }, uLevel: { value: 1 }, uTop: { value: 1 }, uDull: { value: 0 }, uLight: { value: color(shade) }, uDeep: { value: color(deep) }, uWhite: { value: new THREE.Vector3(1, 0.98, 1) }, uThick: { value: 0.024 - i * 0.0022 }, uTurns: { value: 3 + (i % 3) } };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 12), new THREE.ShaderMaterial({ ...light, uniforms: u,
      vertexShader: "varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 p; uniform float uTime, uSwing, uPull, uPullAt, uHot, uLevel, uTop, uDull, uThick, uTurns; uniform vec3 uLight, uDeep, uWhite;
      void main(){ float s = (p.y + 6.0) / 12.0; float wave = sin(s * 3.14159) * sin(s * 3.14159 * uTurns * 2.0);
        float bend = uPull * (p.y < uPullAt ? (p.y + 6.0) / (uPullAt + 6.0) : (6.0 - p.y) / (6.0 - uPullAt));
        float reach = abs(uSwing * wave); float x = p.x - bend;
        float mid = x - uSwing * wave * sin(uTime * 0.055);
        float px = fwidth(p.x); float core = smoothstep(uThick + px, uThick * 0.35, abs(mid));
        float other = smoothstep(uThick + px, 0.0, abs(x + uSwing * wave * sin(uTime * 0.055))) * smoothstep(0.012, 0.05, reach);
        float veil = smoothstep(reach + 0.02, reach * 0.55, abs(x)) * 0.13 * smoothstep(0.012, 0.05, reach);
        float air = exp(-abs(mid) * 26.0) * (0.10 + 0.35 * uHot);
        float up = mix(1.0, uTop, smoothstep(1.05, 1.5, p.y));
        vec3 body = mix(mix(uDeep, uLight, 0.62), uWhite, clamp(uHot, 0.0, 1.0));
        vec3 c = body * (core * (0.72 + uHot * 0.5) + other * 0.35 + veil) + uLight * air;
        c = mix(c, vec3(dot(c, vec3(0.33))) * 0.75, uDull);
        gl_FragColor = vec4(c * uLevel * up * smoothstep(6.0, 5.0, abs(p.y)), 0.0); }` }));
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, u, plucked: -1e9, force: 0 };
  });

  // Sparks that leave a plucked string.
  const sparkMax = 220;
  const sparks = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["aBorn", 1], ["aGo", 3]]) sparks.setAttribute(name, new THREE.BufferAttribute(new Float32Array(sparkMax * size).fill(name === "aBorn" ? -1e6 : 0), size));
  const sparkValues = { uTime: { value: 0 }, uSize: { value: 1 } };
  const dots = new THREE.Points(sparks, new THREE.ShaderMaterial({ ...light, uniforms: sparkValues,
    vertexShader: `attribute float aBorn; attribute vec3 aGo; uniform float uTime, uSize; varying float v; void main(){ float t = (uTime - aBorn) / 1100.0; v = t < 0.0 || t > 1.0 ? 0.0 : 1.0 - t; vec3 q = position + aGo * (1.0 - pow(1.0 - clamp(t, 0.0, 1.0), 3.0)); vec4 e = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = v > 0.0 ? uSize * (2.0 + 5.0 * v) : 0.0; }`,
    fragmentShader: "varying float v; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.6, 0.8) * smoothstep(1.0, 0.0, d) * v * 1.6, 0.0); }" }));
  dots.frustumCulled = false;
  dots.renderOrder = 6;
  scene.add(dots);
  let nextSpark = 0;
  function burst(x, y, count = 16) {
    for (let k = 0; k < count; k += 1) {
      nextSpark = (nextSpark + 1) % sparkMax;
      const angle = Math.random() * Math.PI * 2;
      const reach = 0.2 + Math.random() * 0.7;
      sparks.attributes.position.setXYZ(nextSpark, x, y, 0.1);
      sparks.attributes.aGo.setXYZ(nextSpark, Math.cos(angle) * reach, Math.sin(angle) * reach * 0.8 + 0.15, Math.random() * 0.5);
      sparks.attributes.aBorn.setX(nextSpark, clock);
    }
    for (const name of ["position", "aBorn", "aGo"]) sparks.attributes[name].needsUpdate = true;
  }

  // The hand is placed by its fingertip, so the tip is always exactly on the string.
  const hand = createHand(true);
  const levels = [];
  hand.group.traverse((part) => { if (part.material) { part.renderOrder += 20; levels.push([part.material.uniforms.uLevel, part.material.uniforms.uLevel.value]); } });
  scene.add(hand.group);
  const ready = blend(poses.point, poses.loose, 0.22);
  const flick = blend(ready, { ...poses.point, fingers: poses.point.fingers.map((finger, i) => (i ? finger : [0.62, 0.72, 0.4, -0.03])) }, 1);
  const joints = bendJoints(ready);
  const hero = { x: 1.3, y: -3, toX: 1.3, toY: -1, show: 0, toShow: 0, curl: 0, lean: 0 };
  const tip = new THREE.Vector3();
  let handSize = 1.5;
  function placeHand(dt) {
    const share = 1 - Math.exp(-dt / 85);
    const before = hero.x;
    hero.x += (hero.toX - hero.x) * share;
    hero.y += (hero.toY - hero.y) * share;
    hero.show += (hero.toShow - hero.show) * (1 - Math.exp(-dt / 130));
    hero.lean += (clamp((hero.x - before) / Math.max(dt, 1) * 55, -0.3, 0.3) - hero.lean) * 0.12;
    hand.group.visible = hero.show > 0.01;
    if (!hand.group.visible) return;
    const pose = blend(ready, flick, hero.curl);
    hand.setPose(pose);
    bendJoints(pose, joints);
    hand.group.scale.setScalar(handSize);
    hand.group.rotation.set(-0.12, -0.14, 0.13 - hero.lean);
    tip.copy(jointAfter(joints, 9));
    tip.x *= -1;
    tip.multiplyScalar(handSize).applyEuler(hand.group.rotation);
    hand.group.position.set(hero.x - tip.x, hero.y + (calm ? 0 : Math.sin(clock * 0.0016) * 0.025) - tip.y, 0.5 - tip.z);
    hand.values.uTime.value = clock;
    for (const [value, full] of levels) value.value = full * hero.show;
  }

  let [half, wide, quality] = [3.7, 6.6, 1];
  function resize() {
    const [width, height] = [host.clientWidth, host.clientHeight];
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.4e6 / (width * height))) * quality;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    projector.resize(Math.round(width * ratio), Math.round(height * ratio));
    camera.aspect = width / height;
    const slope = Math.tan(Math.PI / 9);
    camera.position.z = Math.max(10.2, 2.95 / (slope * camera.aspect));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    half = slope * camera.position.z;
    wide = half * camera.aspect;
    handSize = clamp(Math.min(half * 0.4, wide * 0.42), 1, 1.75);
    sparkValues.uSize.value = ratio;
  }
  const spot = new THREE.Vector3();
  const toScreen = (x, y) => { spot.set(x, y, 0).project(camera); return [(spot.x + 1) / 2 * host.clientWidth, (1 - spot.y) / 2 * host.clientHeight]; };
  const toWorld = (x, y) => [(x / host.clientWidth * 2 - 1) * wide, (1 - y / host.clientHeight * 2) * half];
  const pegY = () => toWorld(0, under.getBoundingClientRect().bottom - host.getBoundingClientRect().top + host.clientHeight * 0.07)[1];
  const playY = () => pegY() - half * 0.36;

  let running = false;
  let last = 0;
  let slow = 0;
  function draw(now) {
    if (!running) return;
    requestAnimationFrame(draw);
    const dt = Math.min(60, now - last || 16);
    last = now;
    // A slow computer gets fewer pixels, not fewer pictures.
    slow = dt > 34 ? slow + 1 : 0;
    if (slow > 20 && quality > 0.5) { quality -= 0.25; slow = 0; projector.simplify(); resize(); }
    clock += dt;
    for (const [name, tween] of [...tweens]) {
      const share = clamp((clock - tween.start) / tween.ms);
      tween.set(tween.from + (tween.to - tween.from) * tween.ease(share));
      if (share >= 1 && tweens.get(name) === tween) tweens.delete(name);
    }
    const due = waits.filter(({ at }) => at <= clock);
    waits = waits.filter(({ at }) => at > clock);
    due.forEach(({ done }) => done());
    world.fly += dt * (calm ? 0 : 0.00035 + world.speed * 0.028);
    tunnel.uTime.value = sparkValues.uTime.value = clock;
    tunnel.uFly.value = world.fly;
    tunnel.uLevel.value = 0.8 * (1 - world.dim * 0.45);
    for (const wave of tunnel.uWaves.value) { wave.x -= dt * 0.02; wave.y *= Math.exp(-dt / 1100); }
    const y = pegY();
    cords.forEach(({ mesh, u, plucked, force }, i) => {
      const age = (clock - plucked) / 1000;
      mesh.position.set(stringX(i), y - 1.28, 0);
      u.uTime.value = clock;
      u.uSwing.value = force * 0.2 * Math.exp(-age * 1.9) * (calm ? 0.3 : 1);
      u.uHot.value = force * Math.exp(-age * 2.6);
      u.uTop.value = 0.16 + world.top * 0.84;
      u.uLevel.value = 1 - world.dim * 0.72;
      u.uDull.value = world.dull;
      const [left, top] = toScreen(stringX(i), y);
      pegs[i].style.translate = `calc(${left.toFixed(1)}px - 50%) calc(${top.toFixed(1)}px - 50%)`;
      pegs[i].classList.toggle("is-hit", age < 0.45 && !world.dull);
    });
    placeHand(dt);
    projector.render(scene, camera, clock);
  }
  const ring = (i, force = 1) => { cords[i].plucked = clock; cords[i].force = force; cords[i].u.uPull.value = 0; };

  return {
    wait, resize, hear: sound.open,
    open() { if (running) return; running = true; last = performance.now(); resize(); requestAnimationFrame(draw); },
    close() {
      running = false;
      waits.forEach(({ done }) => done());
      waits = [];
      tweens.clear();
      Object.assign(world, { spread: 0, dim: 0, speed: 0, dull: 0, top: 0 });
      Object.assign(hero, { show: 0, toShow: 0, curl: 0, x: 1.3, y: -half });
      sound.rest();
    },
    // form: words in front, strings quiet behind. Otherwise the strings are there to be played.
    scene(form) {
      tweens.delete("speed");
      world.speed = 0;
      for (const [name, to, ms] of [["spread", 0, 900], ["dim", form ? 1 : 0, 600], ["dull", 0, 200], ["top", 0, 600]]) glide(name, to, ms);
      hero.toShow = form ? 0 : 1;
      hero.toY = playY();
    },
    // Where the player points, in pixels of the host. Returns the string there, or null between and beside the strings.
    point(x, y, seen = true) {
      const [at, up] = toWorld(x, y);
      hero.toShow = seen ? 1 : 0;
      hero.toX = clamp(at, -wide, wide);
      hero.toY = clamp(up, -half * 0.6, pegY() - 0.3);
      const nearest = Math.round(clamp(at / spacing + 2.5, 0, 5));
      return Math.abs(stringX(nearest) - at) < spacing * 0.5 ? nearest : null;
    },
    // Pulls a string aside and lets it go. Resolves with the place in pixels where it was plucked.
    async pluck(i, at = null) {
      const x = stringX(i);
      const y = at === null ? playY() : clamp(toWorld(0, at)[1], -half * 0.5, pegY() - 0.45);
      const { u, mesh } = cords[i];
      hero.toShow = 1;
      hero.toY = y;
      hero.x += (x - hero.x) * 0.75;
      hero.y += (y - hero.y) * 0.75;
      u.uPullAt.value = clamp(y - mesh.position.y, -4, 4);
      move("pull", (share) => { u.uPull.value = share * 0.2; hero.toX = x + share * 0.2; hero.curl = share * 0.55; }, 0, 1, 70, landing);
      await wait(70);
      ring(i);
      sound.play(i);
      burst(x, y);
      move("pull", (share) => { hero.toX = x + 0.2 + 0.16 * Math.sin(share * Math.PI); hero.curl = (1 - share) * 0.55 + Math.sin(share * Math.PI) * 0.5; }, 0, 1, 260);
      const waves = tunnel.uWaves.value;
      waves.unshift(waves.pop());
      waves[0].set(3, 1);
      return toScreen(x, y);
    },
    // The right riff: its notes answer as one chord.
    chord(notes) { notes.forEach((i, k) => wait(k * 75).then(() => { ring(i); sound.play(i, 0.36); burst(stringX(i), -0.6, 8); })); },
    async wrong() {
      sound.play(0, 0.5, true);
      sound.play(1, 0.4, true);
      glide("dull", 1, 120);
      for (const cord of cords) { cord.plucked = clock; cord.force = 0.22; }
      await wait(1300);
      glide("dull", 0, 500);
    },
    // The strings part like a curtain, and you fly through.
    async flyIn() {
      hero.toShow = 0;
      glide("dim", 0, 300);
      glide("spread", 1, 1300);
      glide("top", 1, 900);
      if (!calm) tweens.set("speed", { set: (share) => { world.speed = Math.sin(share * Math.PI); }, from: 0, to: 1, start: clock, ms: 1700, ease: (share) => share });
      await wait(calm ? 50 : 1050);
    },
  };
}
