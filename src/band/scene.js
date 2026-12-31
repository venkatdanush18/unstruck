// The stage: a round platform, lights, a crowd, and a band in a horseshoe, so that every place in it sees the others and the crowd.
// It is the start screen, and the view around the player while the band plays.
import * as THREE from "../../vendor/three/three.module.js";
import { hologramColors } from "../colors.js";
import { createFigure, loadPerson } from "./figure.js";
import { createLens } from "./lens.js";
import { members } from "./members.js";
import { createPlayer } from "./player.js";
import { Pulse } from "./playing.js";
import { createCrowd, createFloor, createHall, createLamps, createRig, createSpots, hallLight } from "./stage.js";

const { clamp, lerp } = THREE.MathUtils;
const color = (hex) => new THREE.Color(hex);
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (share) => share * share * (3 - 2 * share);
const toward = (elapsed, half) => 1 - 2 ** (-elapsed / half);
const focus = vector(0, 0, 2.6);

export async function createBandScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const lens = createLens(renderer);
  const scene = new THREE.Scene();
  scene.environment = hallLight(renderer);
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 120);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const people = await Promise.all(members.map(({ voice }) => loadPerson(voice)));
  const band = members.map((member, index) => {
    const paint = hologramColors.find(({ id }) => id === member.color);
    const glow = color(paint.glow);
    const angle = THREE.MathUtils.degToRad(member.seat);
    const at = vector(Math.sin(angle) * 3.75, member.riser ?? 0, -Math.cos(angle) * 2.9 + 0.4 + (member.ahead ?? 0));
    const facing = member.facing ?? Math.atan2(focus.x - at.x, focus.z - at.z) * 0.86;
    const figure = createFigure(people[index], member);
    const player = createPlayer(member, figure, glow);
    player.group.position.copy(at);
    player.group.rotation.y = facing;
    scene.add(player.group);
    return { ...member, at, facing, player, glow };
  });
  const byVoice = new Map(band.map((member) => [member.voice, member]));
  const drummer = byVoice.get("drums");
  const pulse = new Pulse();
  let beat = 0;

  const floor = createFloor({ x: drummer.at.x, z: drummer.at.z + 0.42, height: drummer.riser, radius: 1.25 });
  const crowd = createCrowd();
  const lamps = createLamps();
  const { group: spotGroup, lights } = createSpots();
  scene.add(createHall(), floor.group, crowd.people, lamps.group, spotGroup, createRig(band));
  scene.traverse((item) => { if (item.isMesh && item.castShadow === undefined) item.castShadow = false; });

  let quality = 1;
  let limit = 2.2e6;
  function resize() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(limit / (width * height))) * quality);
    renderer.setSize(width, height, false);
    lens.resize(canvas.width, canvas.height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    crowd.values.uScale.value = canvas.height;
  }

  // Where the camera is: the whole band from the front, or the eyes of one member.
  const outside = () => {
    // As close as the whole band fits.
    const away = clamp(4.55 / (Math.tan(THREE.MathUtils.degToRad(15)) * camera.aspect), 7.4, 14);
    return { from: vector(0, 1.85, 0.5 + away), to: vector(0, 1.05, 0), fov: 30 };
  };
  const others = (voice) => band.filter((member) => member.voice !== voice);
  function eyesOf(voice) {
    const me = byVoice.get(voice);
    const middle = others(voice).reduce((sum, { at }) => sum.add(at), vector(0, 0, 0)).divideScalar(band.length - 1);
    const ahead = me.at.clone().add(vector(Math.sin(me.facing), 0, Math.cos(me.facing)).multiplyScalar(4));
    const to = middle.lerp(ahead, voice === "drums" ? 0.7 : 0.08).setY(1.0);
    const back = me.at.clone().sub(to).setY(0).normalize();
    // A little behind and above the real eyes, so the bandmates stand clear of the instrument.
    return { from: me.at.clone().addScaledVector(back, voice === "drums" ? 1.7 : 0.9).setY((me.riser ?? 0) + 2.1), to, fov: 58 };
  }
  let view = outside();
  let flight = null;
  let seat = null;
  let highlighted = null;
  let playing = false;

  function aim({ from, to, fov }) {
    camera.position.copy(from);
    camera.lookAt(to);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  // Flies into a member's place, or back out with null. Resolves on arrival.
  function flyTo(voice, { quick = false } = {}) {
    flight?.arrive();
    const goal = voice ? eyesOf(voice) : outside();
    const start = view;
    const leaving = seat;
    seat = voice;
    if (quick || calm) { view = goal; return Promise.resolve(); }
    const me = byVoice.get(voice ?? leaving);
    // Past the member's shoulder, not through their head.
    const over = start.from.clone().lerp(goal.from, 0.62).add(vector(me.at.x > 0 ? 0.9 : -0.9, 0.9, 0.4));
    return new Promise((resolve) => {
      flight = { start, goal, over, at: null, time: voice ? 1700 : 1200, arrive() { view = goal; flight = null; resolve(); } };
    });
  }

  function follow(time) {
    if (!flight) {
      if (!seat) view = outside();
      return;
    }
    flight.at ??= time;
    const share = clamp((time - flight.at) / flight.time, 0, 1);
    const eased = smooth(smooth(share) * 0.6 + share * 0.4);
    const { start, goal, over } = flight;
    const from = start.from.clone().multiplyScalar((1 - eased) ** 2).addScaledVector(over, 2 * eased * (1 - eased)).addScaledVector(goal.from, eased ** 2);
    view = { from, to: start.to.clone().lerp(goal.to, eased), fov: lerp(start.fov, goal.fov, eased) + Math.sin(share * Math.PI) * 9 };
    if (share >= 1) flight.arrive();
  }

  // One note of one member. id: a drum, a chord number or a midi number. `at` can lie ahead: then the player gets ready for it and lands on time.
  function play(voice, id, velocity = 0.8, at = performance.now()) {
    byVoice.get(voice)?.player.cue(id, velocity, at);
  }

  function move(time, elapsed) {
    for (const { player } of band) for (const id of player.move(time, elapsed, pulse, calm)) {
      if (id === "kick") beat = 1;
      if (id === "snare") pulse.snare(time);
      if (id === "cymbal") crowd.values.uParty.value = 1;
    }
  }

  // Shadows move slowly. Drawing them with every second or third picture saves a whole pass over the stage, and nobody can tell.
  renderer.shadowMap.autoUpdate = false;
  let pictures = 0;
  let drawnAt = 0;
  function render(time) {
    const elapsed = clamp(time - drawnAt, 0, 100);
    drawnAt = time;
    follow(time);
    const drift = calm || seat || flight ? 0 : Math.sin(time * 0.00022) * 0.55;
    aim(drift ? { ...view, from: view.from.clone().add(vector(drift, 0, 0)) } : view);
    beat *= 2 ** (-elapsed / 130);
    const arriving = flight ? clamp((time - (flight.at ?? time)) / flight.time, 0, 1) : 1;
    // Whose eyes these are cannot be seen from inside.
    for (const member of band) member.player.group.visible = member.voice !== seat || arriving < 0.72;
    move(time, elapsed);
    crowd.values.uParty.value += ((playing ? 0.55 : 0.15) - crowd.values.uParty.value) * toward(elapsed, 700);
    crowd.values.uTime.value = calm ? 0 : time % 1e6;
    for (const { lamp, material, index, aim: to } of lamps.lamps) {
      const swing = calm ? 0 : Math.sin(time * 0.00042 + index * 1.7) * 1.5;
      lamp.quaternion.setFromUnitVectors(vector(0, -1, 0), vector(to.x + swing - lamp.position.x, to.y - lamp.position.y, to.z - lamp.position.z).normalize());
      material.uniforms.uPower.value = 0.34 + beat * 0.2;
      material.uniforms.uTime.value = time % 1e6;
    }
    crowd.values.uOpen.value += ((seat ? 0 : 1) - crowd.values.uOpen.value) * (flight || !elapsed ? toward(elapsed, 260) : 1);
    // The follow spot goes to the chosen member while the rest of the stage gets darker.
    const lit = highlighted && !seat ? byVoice.get(highlighted) : null;
    const { follow: spot } = lights;
    if (lit) spot.target.position.lerp(vector(lit.at.x, lit.at.y + (lit.seated ? 0.8 : 1), lit.at.z + 0.25), toward(elapsed, 110));
    spot.intensity += ((lit ? 330 : 0) - spot.intensity) * toward(elapsed, 140);
    for (const [name, share] of [["key", lit ? 0.5 : 1], ["fill", lit ? 0.6 : 1], ["left", 1 + beat * 0.5], ["right", 1 + beat * 0.5], ["back", 1 + beat * 0.7]]) lights[name].intensity += (lights[name].userData.power * share - lights[name].intensity) * toward(elapsed, 60);
    for (const strip of floor.strips) strip.color.setRGB(1.5, 0.35, 0.9).multiplyScalar(1 + beat * 1.4);
    renderer.shadowMap.needsUpdate = pictures % (playing ? 3 : 2) === 0;
    pictures += 1;
    lens.render(scene, camera, time % 1e6);
  }

  // Page position of a member: the head and the feet.
  function whereIs(voice) {
    const { at, seated, riser = 0 } = byVoice.get(voice);
    const box = canvas.getBoundingClientRect();
    const spot = (y) => {
      const point = vector(at.x, y, at.z).project(camera);
      return { x: box.left + (point.x + 1) * box.width / 2, y: box.top + (1 - point.y) * box.height / 2 };
    };
    return { head: spot(riser + (seated ? 1.5 : 1.86)), feet: spot(0), near: 1 / camera.position.distanceTo(at) };
  }

  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  resize();
  aim(view);
  return {
    render, play, flyTo, whereIs, resize,
    fret(voice, chord) { byVoice.get(voice)?.player.fret(chord); },
    highlight(voice) { highlighted = voice; },
    setPlaying(on) { playing = on; limit = on ? 0.85e6 : 2.2e6; lens.smooth(on ? 2 : 4); if (!on) quality = 1; resize(); },
    lowerResolution() { if (quality > 0.5) { lens.simplify(); lights.key.castShadow = false; quality -= 0.25; resize(); } },
    seat: () => seat,
    // For checks: moves without drawing, and films one member from close by.
    move, film(from, to, fov) { view = { from, to, fov }; seat = "test"; }, band,
  };
}
