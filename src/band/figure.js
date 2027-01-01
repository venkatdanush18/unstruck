// A person of the band: skin, hair and clothes over a skeleton. The files are in vendor/people (public domain, from MakeHuman).
// Arms and legs are worked out from where hands and feet have to be, so a player always touches the real instrument.
import * as THREE from "../../vendor/three/three.module.js";

const folder = new URL("../../vendor/people/", import.meta.url);
const vector = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const reach = 2.2;

const pictures = new Map();
function picture(path, isColor) {
  const name = path.split("/").pop();
  if (!pictures.has(name)) {
    pictures.set(name, new THREE.TextureLoader().loadAsync(new URL(name, folder).href).then((texture) => {
      texture.flipY = false;
      texture.anisotropy = 4;
      if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    }));
  }
  return pictures.get(name);
}

async function surface({ kind, map, bumps, tint, double, rough }) {
  const [color, normalMap] = await Promise.all([map && picture(map, true), bumps && picture(bumps, false)]);
  const material = new THREE.MeshStandardMaterial({ map: color, normalMap: normalMap || null, color: tint, roughness: kind === "body" ? 0.56 : rough, side: double ? THREE.DoubleSide : THREE.FrontSide, envMapIntensity: kind === "hair" ? 0.16 : 0.6 });
  if (kind === "hair") Object.assign(material, { alphaTest: 0.38, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.6 });
  else if (["eyes", "eyebrows", "eyelashes"].includes(kind)) Object.assign(material, { transparent: true, depthWrite: false });
  return material;
}

// Reads one file: four bytes with the length of the description, the description, then the numbers.
export async function loadPerson(voice) {
  const answer = await fetch(new URL(`${voice}.person`, folder));
  if (!answer.ok) throw new Error(`No figure for ${voice}`);
  const bytes = await answer.arrayBuffer();
  const start = 4 + new Uint32Array(bytes, 0, 1)[0];
  const plan = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, start - 4)));
  const materials = await Promise.all(plan.parts.map(surface));
  const parts = plan.parts.map((part, index) => {
    const read = (Kind, name, size, wide = size) => new Kind(bytes, start + part[name], part.count * wide);
    const places = Float32Array.from(read(Int16Array, "position", 3), (value) => value / 32767 * reach);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(places, 3));
    const normals = new THREE.InterleavedBuffer(read(Int8Array, "normal", 4), 4);
    geometry.setAttribute("normal", new THREE.InterleavedBufferAttribute(normals, 3, 0, true));
    geometry.setAttribute("uv", new THREE.BufferAttribute(read(Uint16Array, "uv", 2), 2, true));
    geometry.setAttribute("skinIndex", new THREE.BufferAttribute(read(Uint8Array, "joint", 4), 4));
    geometry.setAttribute("skinWeight", new THREE.BufferAttribute(read(Uint8Array, "weight", 4), 4, true));
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes, start + part.index, part.faces), 1));
    return { geometry, material: materials[index], kind: part.kind };
  });
  return { parts, bones: plan.bones, height: plan.height };
}

// The middle joint of a limb of two parts, bent toward `pole`.
function bendAt(from, to, first, second, pole) {
  const line = to.clone().sub(from);
  const distance = Math.min(line.length(), (first + second) * 0.998);
  line.normalize();
  const along = (first * first - second * second + distance * distance) / (2 * distance);
  const side = pole.clone().addScaledVector(line, -pole.dot(line)).normalize();
  return from.clone().addScaledVector(line, along).addScaledVector(side, Math.sqrt(Math.max(0, first * first - along * along)));
}
// Turns a direction and a second one across it into a rotation.
function frame(main, across) {
  const y = main.clone().normalize();
  const x = across.clone().addScaledVector(y, -across.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
}
const between = (rest, now) => now.multiply(rest.invert());
const turned = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "YXZ"));
// A bindi and gold earrings, placed by looking at the face itself.
function jewelry(parts, head) {
  const all = (kind) => { const { position } = parts.find((part) => part.kind === kind).geometry.attributes; return Array.from({ length: position.count }, (_, index) => vector().fromBufferAttribute(position, index)); };
  const eyes = all("eyes").reduce((sum, point, _, { length }) => sum.addScaledVector(point, 1 / length), vector(0, 0, 0));
  const face = all("body").filter(({ y }) => y > head.y - 0.05);
  const front = face.filter(({ x, y }) => Math.abs(x) < 0.014 && Math.abs(y - eyes.y - 0.03) < 0.014).reduce((best, point) => (point.z > best.z ? point : best));
  const group = new THREE.Group();
  const bindi = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 10, 8).scale(1, 1, 0.35), new THREE.MeshStandardMaterial({ color: "#A30E1E", roughness: 0.4 }));
  bindi.position.set(0, eyes.y + 0.024, front.z + 0.002).sub(head);
  group.add(bindi);
  const gold = new THREE.MeshStandardMaterial({ color: "#D9A441", metalness: 1, roughness: 0.25 });
  for (const side of [-1, 1]) {
    const ear = face.filter(({ y }) => Math.abs(y - eyes.y + 0.045) < 0.012).reduce((best, point) => (point.x * side > best.x * side ? point : best));
    const drop = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.016, 12).translate(0, -0.014, 0), gold);
    drop.position.copy(ear).sub(head);
    group.add(drop);
  }
  return group;
}
const fingers = ["Thumb", "Index", "Middle", "Ring", "Pinky"];

export function createFigure({ parts, bones, height }, { seated = false, stool = 0.5, feet = null, crossed = false, jewels = false } = {}) {
  const group = new THREE.Group();
  const at = Object.fromEntries(bones.map((bone) => [bone.name, vector(...bone.at)]));
  const parent = Object.fromEntries(bones.map((bone) => [bone.name, bones[bone.parent]?.name ?? null]));
  const joints = bones.map(() => { const joint = new THREE.Bone(); joint.matrixAutoUpdate = false; group.add(joint); return joint; });
  const skeleton = new THREE.Skeleton(joints, bones.map((bone) => new THREE.Matrix4().makeTranslation(...bone.at.map((value) => -value))));
  for (const { geometry, material, kind } of parts) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.castShadow = !["eyes", "eyebrows", "eyelashes"].includes(kind);
    mesh.receiveShadow = true;
    mesh.renderOrder = { eyes: 1, eyebrows: 2, eyelashes: 3 }[kind] ?? 0;
    group.add(mesh);
  }

  if (jewels) joints[bones.findIndex(({ name }) => name === "Head")].add(jewelry(parts, at.Head));

  // What the skeleton looks like at rest, measured once.
  const span = (a, b) => at[b].clone().sub(at[a]);
  const rest = {};
  for (const [side, sign] of [["Left", 1], ["Right", -1]]) {
    const upper = span(`${side}Arm`, `${side}ForeArm`);
    const lower = span(`${side}ForeArm`, `${side}Hand`);
    const hinge = upper.clone().cross(lower).normalize();
    const line = span(`${side}Hand`, `${side}HandMiddle1`).normalize();
    const palm = span(`${side}Hand`, `${side}HandIndex1`).cross(span(`${side}Hand`, `${side}HandPinky1`)).normalize();
    if (palm.dot(vector(-sign, -0.6, 0)) < 0) palm.negate();
    const thigh = span(`${side}UpLeg`, `${side}Leg`);
    const shin = span(`${side}Leg`, `${side}Foot`);
    rest[side] = {
      sign, upper: upper.length(), lower: lower.length(), thigh: thigh.length(), shin: shin.length(), palm, line,
      arm: frame(upper, hinge), fore: frame(lower, hinge), hand: frame(line, palm),
      leg: frame(thigh, vector(1, 0, 0)), calf: frame(shin, vector(1, 0, 0)),
      // Each finger bends around its own axis, toward the palm.
      bends: Object.fromEntries(fingers.map((finger) => {
        const along = span(`${side}Hand${finger}1`, `${side}Hand${finger}3`).normalize();
        return [finger, along.clone().cross(palm).normalize()];
      })),
    };
  }

  const turn = Object.fromEntries(bones.map(({ name }) => [name, new THREE.Quaternion()]));
  const spot = Object.fromEntries(bones.map(({ name }) => [name, vector(0, 0, 0)]));
  // A joint sits where its parent carries it.
  const carry = (name) => { const from = parent[name]; return spot[name].copy(at[name]).sub(at[from]).applyQuaternion(turn[from]).add(spot[from]); };
  const small = new THREE.Quaternion();
  const holdLook = { x: 0, y: 0 };
  const sole = at.LeftFoot.y;
  const stand = { Left: feet?.left ?? (seated ? [0.17, 0, 0.4, 0.2] : [0.15, 0, 0.05, 0.22]), Right: feet?.right ?? (seated ? [-0.15, 0, 0.42, -0.1] : [-0.14, 0, -0.03, -0.26]) };

  // Sitting on the floor with crossed legs: the knees fall outward and the feet lie on their sides.
  function crossLeg(side, own, ankle) {
    const hip = spot[`${side}UpLeg`];
    const knee = bendAt(hip, ankle, own.thigh, own.shin, vector(own.sign, 0.12, 0.1));
    const thigh = knee.clone().sub(hip);
    const shin = ankle.clone().sub(knee);
    const hinge = thigh.clone().cross(shin).normalize();
    turn[`${side}UpLeg`].copy(between(own.leg.clone(), frame(thigh, hinge.clone().multiplyScalar(0.75).add(vector(0.4, 0, -own.sign * 0.4)))));
    spot[`${side}Leg`].copy(knee);
    turn[`${side}Leg`].copy(between(own.calf.clone(), frame(shin, hinge)));
    spot[`${side}Foot`].copy(knee).addScaledVector(shin.normalize(), own.shin);
    turn[`${side}Foot`].copy(turn[`${side}Leg`]).multiply(turned(0.75, 0, 0));
    carry(`${side}ToeBase`);
    turn[`${side}ToeBase`].copy(turn[`${side}Foot`]);
  }

  // right, left: { at: wrist, fingers: direction, palm: direction, curl, press }.
  function pose({ right, left, bob = 0, sway = 0, nod = 0, turn: yaw = 0, breath = 0, tap = 0, lean = 0, look = null }, elapsed = 16) {
    spot.Hips.set(sway * 0.9, seated ? stool + 0.115 - bob * (crossed ? 0.002 : 0.006) : at.Hips.y - 0.028 - bob * 0.022, seated ? -0.07 : -sway * 0.2);
    const roll = -sway * (seated ? 0.4 : 1.5);
    turn.Hips.copy(turned(seated ? -0.02 : 0.03, yaw * 0.4, -roll * 0.5));
    const forward = (seated ? 0.1 : 0.05) + lean + nod * 0.03;
    [["Spine", 0.3], ["Spine1", 0.65], ["Spine2", 1]].forEach(([name, share]) => {
      carry(name);
      turn[name].copy(turned(forward * share + breath * 0.004 * share, yaw * (0.4 + 0.6 * share), roll * share));
    });
    const ease = 1 - 2 ** (-elapsed / 260);
    holdLook.x += ((look?.down ?? 0) - holdLook.x) * ease;
    holdLook.y += ((look?.side ?? 0) - holdLook.y) * ease;
    carry("Neck");
    turn.Neck.copy(turned(forward * 0.6 + holdLook.x * 0.4 + nod * 0.06, yaw + holdLook.y * 0.4, roll * 0.6));
    carry("Head");
    turn.Head.copy(turned(holdLook.x + nod * 0.15, yaw * 0.8 + holdLook.y, roll * 0.2 - sway));
    for (const [side, hand] of [["Right", right], ["Left", left]]) {
      const own = rest[side];
      const arm = `${side}Arm`;
      const fore = `${side}ForeArm`;
      const palmAt = `${side}Hand`;
      carry(`${side}Shoulder`);
      turn[`${side}Shoulder`].copy(turn.Spine2);
      carry(arm);
      // A hand that is far away pulls the shoulder with it.
      const far = hand.at.clone().sub(spot[arm]);
      const missing = far.length() - (own.upper + own.lower) * 0.97;
      if (missing > 0) spot[arm].addScaledVector(far.normalize(), Math.min(missing, 0.06));
      const wrist = hand.at.clone();
      const line = wrist.clone().sub(spot[arm]);
      if (line.length() > own.upper + own.lower - 0.002) wrist.copy(spot[arm]).addScaledVector(line.normalize(), own.upper + own.lower - 0.002);
      const elbow = bendAt(spot[arm], wrist, own.upper, own.lower, hand.elbow ?? vector(own.sign * 0.55, -1, -0.5));
      const upper = elbow.clone().sub(spot[arm]);
      const lower = wrist.clone().sub(elbow);
      const hinge = upper.clone().cross(lower).normalize();
      turn[arm].copy(between(own.arm.clone(), frame(upper, hinge)));
      spot[fore].copy(elbow);
      turn[fore].copy(between(own.fore.clone(), frame(lower, hinge)));
      spot[palmAt].copy(wrist);
      turn[palmAt].copy(between(own.hand.clone(), frame(hand.fingers, hand.palm)));
      // The lower arm twists halfway along with the hand, as its two bones do.
      const axis = lower.normalize();
      small.copy(turn[palmAt]).multiply(turn[fore].clone().invert());
      const share = small.x * axis.x + small.y * axis.y + small.z * axis.z;
      let twist = 2 * Math.atan2(share, small.w);
      if (twist > Math.PI) twist -= Math.PI * 2;
      if (twist < -Math.PI) twist += Math.PI * 2;
      turn[fore].premultiply(small.setFromAxisAngle(axis, twist * 0.55));
      fingers.forEach((finger, order) => {
        const pressed = hand.press && hand.press.finger === order ? hand.press.amount * 0.3 : 0;
        const curl = finger === "Thumb" ? (hand.curl ?? 0.3) * 0.45 : (hand.curls?.[order - 1] ?? hand.curl ?? 0.3);
        const bends = finger === "Thumb" ? [curl * 0.5, curl * 0.9, curl] : [curl * 1.15 + pressed, curl * 1.5, curl * 1.05];
        let before = palmAt;
        bends.forEach((bend, index) => {
          const name = `${side}Hand${finger}${index + 1}`;
          carry(name);
          turn[name].copy(turn[before]).multiply(small.setFromAxisAngle(own.bends[finger], bend));
          before = name;
        });
      });
      const hip = `${side}UpLeg`;
      const [x, y, z, out] = stand[side];
      const lift = side === "Right" ? tap : 0;
      const ankle = vector(x, sole + y + (seated ? lift * 0.03 : 0), z);
      carry(hip);
      if (crossed) { crossLeg(side, own, ankle); continue; }
      const knee = bendAt(spot[hip], ankle, own.thigh, own.shin, vector(out * 0.8, seated ? 1 : 0, 1));
      const thigh = knee.clone().sub(spot[hip]);
      const shin = ankle.clone().sub(knee);
      const across = vector(1, 0, -out * 0.8);
      turn[hip].copy(between(own.leg.clone(), frame(thigh, across)));
      spot[`${side}Leg`].copy(knee);
      turn[`${side}Leg`].copy(between(own.calf.clone(), frame(shin, across)));
      spot[`${side}Foot`].copy(knee).addScaledVector(shin.normalize(), own.shin);
      turn[`${side}Foot`].copy(turned(lift * 0.22 + (y ? -0.12 : 0), out, 0));
      carry(`${side}ToeBase`);
      turn[`${side}ToeBase`].copy(turn[`${side}Foot`]);
    }
    const one = vector(1, 1, 1);
    bones.forEach(({ name }, index) => { joints[index].matrix.compose(spot[name], turn[name], one); joints[index].matrixWorldNeedsUpdate = true; });
  }
  return { group, pose, height, rest: at };
}
