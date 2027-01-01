// The guide hands: a real hand shape, bent at its joints and drawn as projected light with its bones glowing inside.
import * as THREE from "../../vendor/three/three.module.js";
import { faces, joints, jointIndices, jointWeights, positions, span, wire } from "../../vendor/hand/hand-mesh.js";
import { whiteShare } from "../../theme.js";
import { tint } from "./tint.js";

const unpack = (text, Type) => new Type(Uint8Array.from(atob(text), (character) => character.charCodeAt(0)).buffer);
const rest = Float32Array.from(unpack(positions, Int16Array), (value) => value / 32767 * span);
const owners = unpack(jointIndices, Uint8Array);
const shares = Float32Array.from(unpack(jointWeights, Uint8Array), (value) => value / 255);
const faceIndex = unpack(faces, Uint16Array);
const wireIndex = unpack(wire, Uint16Array);
const count = rest.length / 3;

// Joint numbers: 0 wrist, 1-4 thumb, then five per finger from the index to the little finger.
const fingerStarts = [5, 10, 15, 20];
const parentOf = joints.map((_, joint) => joint === 0 || joint === 1 || fingerStarts.includes(joint) ? 0 : joint - 1);
const jointAt = joints.map((point) => new THREE.Vector3(...point));

// Each finger bends around its own axis, which lies across the finger.
const bendAxis = joints.map((_, joint) => {
  const next = Math.min(joint + 1, joints.length - 1);
  const along = jointAt[next].clone().sub(jointAt[joint]).normalize();
  return joint < 5 ? along.cross(new THREE.Vector3(-0.72, -0.1, 0.69)).normalize() : along.cross(new THREE.Vector3(0, 0, 1)).normalize();
});

const restNormals = (() => {
  const shape = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(rest, 3)).setIndex(new THREE.BufferAttribute(faceIndex, 1));
  shape.computeVertexNormals();
  return shape.attributes.normal.array;
})();

// fingers: [knuckle, middle joint, end joint, sideways] for the index to the little finger. thumb: turn around x, y and z, then two bends.
const straight = [[0.06, 0.1, 0.06, -0.03], [0.04, 0.08, 0.05, 0], [0.06, 0.1, 0.06, 0.03], [0.1, 0.14, 0.08, 0.07]];
const folded = [[1.42, 1.72, 0.85, 0], [1.46, 1.72, 0.85, 0], [1.46, 1.7, 0.85, 0], [1.46, 1.62, 0.8, 0]];
const loose = [[0.3, 0.34, 0.2, -0.03], [0.38, 0.4, 0.24, 0], [0.46, 0.46, 0.26, 0.02], [0.52, 0.5, 0.28, 0.05]];
const openThumb = [0, 0.1, -0.1, 0, 0.05];
const foldedThumb = [0.35, -0.75, 0.3, 0.5, 0.7];
const mixed = (...up) => folded.map((finger, index) => up.includes(index) ? straight[index] : finger);
export const poses = {
  open: { fingers: straight, thumb: openThumb },
  loose: { fingers: loose, thumb: [0.1, -0.15, 0.05, 0.15, 0.2] },
  fist: { fingers: folded, thumb: foldedThumb },
  point: { fingers: mixed(0), thumb: foldedThumb },
  two: { fingers: mixed(0, 1), thumb: foldedThumb },
  three: { fingers: mixed(0, 1, 2), thumb: foldedThumb },
  four: { fingers: straight, thumb: [0.35, -0.8, 0.35, 0.45, 0.6] },
  thumb: { fingers: folded, thumb: [-0.1, 0.1, 0.35, -0.1, -0.1] },
  pinch: { fingers: [[0.88, 0.98, 0.46, 0.02], [0.5, 0.55, 0.3, 0], [0.42, 0.5, 0.28, 0.02], [0.36, 0.46, 0.26, 0.05]], thumb: [0.19, -0.72, 0.18, 0.2, 0.3] },
  reach: { fingers: [[0.22, 0.3, 0.16, -0.02], [0.26, 0.34, 0.2, 0], [0.32, 0.38, 0.22, 0.02], [0.34, 0.42, 0.24, 0.05]], thumb: [0.12, -0.3, 0, 0.05, 0.1] },
  fret: { fingers: [[0.6, 1.05, 0.55, -0.05], [0.66, 1.1, 0.55, 0], [0.7, 1.1, 0.55, 0.03], [0.74, 1.05, 0.5, 0.08]], thumb: [0.2, -0.6, 0, 0.1, 0.1] },
};

const between = (from, to, share) => from.map((value, index) => value + (to[index] - value) * share);
export const blend = (from, to, share) => ({
  fingers: from.fingers.map((finger, index) => between(finger, to.fingers[index], share)),
  thumb: between(from.thumb, to.thumb, share),
});

const step = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const swing = new THREE.Quaternion();
// Where every joint moves for a pose. Each joint turns around itself and carries the joints after it.
export function bendJoints(pose, into = joints.map(() => new THREE.Matrix4())) {
  joints.forEach((_, joint) => {
    turn.identity();
    if (joint === 1) turn.setFromEuler(new THREE.Euler(pose.thumb[0], pose.thumb[1], pose.thumb[2]));
    else if (joint === 2 || joint === 3) turn.setFromAxisAngle(bendAxis[joint], pose.thumb[joint + 1]);
    else if (joint > 4) {
      const place = (joint - 5) % 5;
      const finger = pose.fingers[Math.floor((joint - 5) / 5)];
      if (place >= 1 && place <= 3) turn.setFromAxisAngle(bendAxis[joint], finger[place - 1]);
      if (place === 1) turn.premultiply(swing.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -finger[3]));
    }
    const at = jointAt[joint];
    step.makeRotationFromQuaternion(turn);
    step.setPosition(at.clone().sub(at.clone().applyQuaternion(turn)));
    into[joint].multiplyMatrices(parentOf[joint] === joint ? step.clone().identity() : into[parentOf[joint]], step);
  });
  return into;
}
export const jointAfter = (matrices, joint) => jointAt[joint].clone().applyMatrix4(matrices[joint]);

const vertexShader = `
  attribute vec3 aRest; attribute float aTone;
  varying vec3 vNormal, vView, vRest; varying float vTone;
  uniform float uPoint;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vView = view.xyz; vNormal = normalMatrix * normal; vRest = aRest; vTone = aTone;
    gl_Position = projectionMatrix * view;
    gl_PointSize = uPoint * length(modelMatrix[1].xyz) * projectionMatrix[1][1] / gl_Position.w;
  }`;
const common = `
  uniform float uTime, uLevel; uniform vec3 uBlue, uGlow, uWhite;
  varying vec3 vNormal, vView, vRest; varying float vTone;
  float noise(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
  // The projection thins out below the wrist, line by line, instead of ending in a cut.
  float solid() { return smoothstep(-0.6, -0.3, vRest.y + (noise(vec2(vRest.y * 46.0, uTime * 0.004)) - 0.5) * 0.14); }
  float scan() {
    float band = fract(uTime * 0.0002) * 2.2 - 0.8;
    return smoothstep(0.1, 0.0, abs(vRest.y - band));
  }`;
const skinShader = `
  ${common}
  uniform float uContour;
  void main() {
    vec3 normal = normalize(vNormal), eye = normalize(-vView);
    float facing = abs(dot(normal, eye));
    float rim = pow(1.0 - facing, 2.2);
    vec3 side = dot(normal, eye) < 0.0 ? -normal : normal;
    float lit = max(dot(side, normalize(vec3(-0.45, 0.7, 0.55))), 0.0);
    float shine = pow(max(dot(reflect(-normalize(vec3(-0.45, 0.7, 0.55)), side), eye), 0.0), 26.0);
    // Contour lines follow the skin like the slices of a scan.
    float slice = vRest.y * 30.0;
    float width = fwidth(slice);
    float contour = smoothstep(width * 1.3, 0.0, abs(fract(slice) - 0.5)) * smoothstep(0.6, 0.25, width);
    vec3 tint = mix(uBlue, uWhite, vTone);
    vec3 edge = mix(mix(uBlue, uGlow, 0.7), uWhite, clamp(vTone + rim * 0.45, 0.0, 1.0));
    vec3 color = tint * (0.12 + 0.05 * vTone + 0.27 * lit) + edge * rim * 1.15 + mix(edge, uWhite, uContour) * contour * (0.3 + 0.3 * lit) + edge * shine * 0.4;
    color += mix(uGlow, uWhite, vTone) * scan() * (0.35 + rim);
    float seen = solid() * uLevel;
    gl_FragColor = vec4(color * seen, clamp(0.3 + rim * 0.5, 0.0, 1.0) * seen);
  }`;
const wireShader = `
  ${common}
  void main() {
    vec3 color = mix(uGlow * 0.8, uWhite, vTone) * (1.0 + scan() * 2.0);
    gl_FragColor = vec4(color, 1.0) * uLevel * solid();
  }`;
const boneShader = `
  ${common}
  void main() {
    gl_FragColor = vec4(mix(uGlow, uWhite, 0.7) * uLevel, 0.0);
  }`;
const knotShader = `
  ${common}
  void main() {
    float away = length(gl_PointCoord - 0.5) * 2.0;
    float light = smoothstep(1.0, 0.0, away) * 0.35 + smoothstep(0.42, 0.25, away);
    gl_FragColor = vec4(mix(uGlow, uWhite, smoothstep(0.5, 0.2, away)) * light * uLevel, 0.0);
  }`;

// Slices of light under the wrist and two broken rings around it: where the projection comes from. Brightness sits in aTone.
const baseShader = `
  ${common}
  void main() { gl_FragColor = vec4(mix(uGlow, uWhite, 0.8) * vTone * uLevel, 0.0); }`;
function projectionBase() {
  const points = [];
  const strengths = [];
  const [x, z] = [jointAt[0].x + 0.02, jointAt[0].z];
  const ellipse = (y, width, depth, strength, shown = () => true) => {
    for (let index = 0; index < 72; index += 1) {
      if (!shown(index)) continue;
      for (const edge of [index, index + 1]) {
        const angle = edge / 72 * Math.PI * 2;
        points.push(x + Math.cos(angle) * width, y, z + Math.sin(angle) * depth);
        strengths.push(strength);
      }
    }
  };
  for (let slice = 0; slice < 5; slice += 1) ellipse(-0.6 - slice * 0.04, 0.215 - slice * 0.01, 0.135 - slice * 0.007, 0.5 * (1 - slice / 5) ** 1.6);
  ellipse(-0.52, 0.42, 0.42, 0.8, (index) => index % 24 < 17);
  ellipse(-0.52, 0.47, 0.47, 0.45, (index) => index % 6 === 0);
  return new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(points, 3))
    .setAttribute("aTone", new THREE.Float32BufferAttribute(strengths, 1));
}

const smooth = (low, high, value) => { const share = Math.max(0, Math.min(1, (value - low) / (high - low))); return share * share * (3 - 2 * share); };

// White fingers, so the pose is easy to read, and a white cuff. The palm is blue.
const tones = Float32Array.from({ length: count }, (_, index) => {
  let tip = 0;
  for (let slot = 0; slot < 4; slot += 1) {
    const owner = owners[index * 4 + slot];
    if (owner === 2 || owner === 3 || owner === 4 || (owner > 4 && (owner - 5) % 5 > 0)) tip += shares[index * 4 + slot] * (owner > 4 && (owner - 5) % 5 === 1 ? whiteShare.hand.knuckle : 1);
  }
  return Math.max(smooth(0.1, 0.7, tip), 1 - smooth(-0.42, -0.42 + whiteShare.hand.cuff, rest[index * 3 + 1]));
});
const bones = joints.flatMap((_, joint) => joint ? [parentOf[joint], joint] : []);

// light: for hands that are drawn while somebody plays. Without the far side and the fine net, which cost more than half of the work.
export function createHand(mirror = false, { light = false } = {}) {
  const shared = { uTime: { value: 0 }, uBlue: { value: tint.body }, uGlow: { value: tint.glow }, uWhite: { value: tint.white } };
  const position = new THREE.BufferAttribute(new Float32Array(rest), 3).setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.BufferAttribute(new Float32Array(restNormals), 3).setUsage(THREE.DynamicDrawUsage);
  const shape = (index) => {
    const geometry = new THREE.BufferGeometry().setIndex(new THREE.BufferAttribute(index, 1));
    return geometry.setAttribute("position", position).setAttribute("normal", normal).setAttribute("aRest", new THREE.BufferAttribute(rest, 3)).setAttribute("aTone", new THREE.BufferAttribute(tones, 1));
  };
  const skin = shape(faceIndex);
  const mesh = shape(wireIndex);
  const knots = new THREE.BufferAttribute(new Float32Array(joints.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const skeleton = new THREE.BufferGeometry().setIndex(bones).setAttribute("position", knots).setAttribute("aRest", knots);
  const nodes = new THREE.BufferGeometry().setAttribute("position", knots).setAttribute("aRest", knots);

  const base = projectionBase();

  const material = (fragmentShader, level, settings) => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms: { ...shared, uLevel: { value: level }, uPoint: { value: 26 }, uContour: { value: whiteShare.hand.contour } }, transparent: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, ...settings,
  });
  const through = { depthTest: false, blendDst: THREE.OneFactor };
  const offset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 };
  const layers = [
    // The far side of the hand, seen faintly through it.
    new THREE.Mesh(skin, material(skinShader, 0.2, through)),
    new THREE.Mesh(skin, material(skinShader, 1, { colorWrite: false, depthWrite: true, ...offset })),
    new THREE.Mesh(skin, material(skinShader, 1, offset)),
    new THREE.LineSegments(mesh, material(wireShader, 0.13)),
    new THREE.LineSegments(skeleton, material(boneShader, 0.5, through)),
    new THREE.Points(nodes, material(knotShader, 0.75, through)),
    new THREE.LineSegments(base, material(baseShader, 1, { blendDst: THREE.OneFactor })),
  ];
  if (light) for (const index of [0, 3]) layers[index].visible = false;
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.scale.x = mirror ? -1 : 1;
  group.add(body);
  layers.forEach((layer, index) => {
    layer.renderOrder = 10 + index;
    layer.frustumCulled = false;
    body.add(layer);
  });

  const matrices = joints.map(() => new THREE.Matrix4());
  const point = new THREE.Vector3();
  let current = null;
  // Bends the vertices to where the joints are now.
  // This runs for every picture while hands are shown, so it makes no objects.
  const flat = new Float32Array(joints.length * 12);
  function skinTo() {
    const to = position.array;
    const facing = normal.array;
    matrices.forEach(({ elements: m }, joint) => {
      for (let column = 0; column < 4; column += 1) for (let part = 0; part < 3; part += 1) flat[joint * 12 + column * 3 + part] = m[column * 4 + part];
    });
    for (let index = 0, at = 0; index < (bare ? 0 : count); index += 1, at += 3) {
      const x = rest[at], y = rest[at + 1], z = rest[at + 2];
      const nx = restNormals[at], ny = restNormals[at + 1], nz = restNormals[at + 2];
      let px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0;
      for (let slot = index * 4, end = slot + 4; slot < end; slot += 1) {
        const share = shares[slot];
        if (share === 0) continue;
        const m = owners[slot] * 12;
        const ax = flat[m], ay = flat[m + 1], az = flat[m + 2], bx = flat[m + 3], by = flat[m + 4], bz = flat[m + 5], cx = flat[m + 6], cy = flat[m + 7], cz = flat[m + 8];
        px += share * (ax * x + bx * y + cx * z + flat[m + 9]);
        py += share * (ay * x + by * y + cy * z + flat[m + 10]);
        pz += share * (az * x + bz * y + cz * z + flat[m + 11]);
        qx += share * (ax * nx + bx * ny + cx * nz);
        qy += share * (ay * nx + by * ny + cy * nz);
        qz += share * (az * nx + bz * ny + cz * nz);
      }
      to[at] = px; to[at + 1] = py; to[at + 2] = pz;
      facing[at] = qx; facing[at + 1] = qy; facing[at + 2] = qz;
    }
    matrices.forEach((matrix, joint) => point.copy(jointAt[joint]).applyMatrix4(matrix).toArray(knots.array, joint * 3));
    knots.needsUpdate = true;
    if (!bare) position.needsUpdate = normal.needsUpdate = true;
  }
  function setPose(pose) {
    const key = JSON.stringify(pose);
    if (key === current) return;
    current = key;
    bendJoints(pose, matrices);
    skinTo();
  }
  // Follows a real hand. points: the 21 places of a tracked hand (wrist, then four per finger from the thumb), in the group's own space.
  const [spot, toward, turned, face, slant, size] = [0, 0, 0, 0, 0, 0].map(() => new THREE.Vector3());
  const [aim, palmTurn] = [new THREE.Quaternion(), new THREE.Quaternion()];
  const [frame, restFrame, scaled] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
  const palmFrame = (into, wrist, index, little, flip) => {
    const up = index.clone().add(little).multiplyScalar(0.5).sub(wrist).normalize();
    const out = index.clone().sub(wrist).cross(little.clone().sub(wrist)).normalize().multiplyScalar(flip);
    return into.makeBasis(up.clone().cross(out).normalize(), up, out);
  };
  palmFrame(restFrame, jointAt[0], jointAt[6], jointAt[21], 1);
  function track(points) {
    current = null;
    layers.at(-1).visible = false;
    // Joints of the drawn hand and the tracked points that they belong to. The first joint of each finger lies inside the palm.
    const at = (joint) => joint === 0 ? points[0] : joint < 5 ? points[joint] : (joint - 5) % 5 === 0
      ? spot.copy(points[0]).lerp(points[Math.floor((joint - 5) / 5) * 4 + 5], 0.32) : points[Math.floor((joint - 5) / 5) * 4 + 5 + (joint - 6) % 5];
    const scale = points[0].distanceTo(points[9]) / jointAt[0].distanceTo(jointAt[11]);
    palmFrame(frame, points[0], points[5], points[17], 1);
    palmTurn.setFromRotationMatrix(scaled.multiplyMatrices(frame, restFrame.clone().transpose()));
    size.setScalar(scale);
    joints.forEach((_, joint) => {
      aim.copy(palmTurn);
      const last = joint === 4 || joint > 4 && (joint - 5) % 5 === 4;
      const [from, next] = last ? [joint - 1, joint] : [joint, joint + 1];
      if (joint !== 0 && (joint < 5 || (joint - 5) % 5 > 0)) {
        toward.copy(jointAt[next]).sub(jointAt[from]).normalize().applyQuaternion(palmTurn);
        turned.copy(at(next)).sub(face.copy(at(from))).normalize();
        aim.premultiply(swing.setFromUnitVectors(toward, turned));
      }
      slant.copy(jointAt[joint]).negate();
      matrices[joint].compose(face.copy(at(joint)), aim, size).multiply(step.makeTranslation(slant.x, slant.y, slant.z));
    });
    skinTo();
  }
  // For a slow computer: only the bones and joints are drawn, and the skin is not bent any more.
  let bare = false;
  function onlyBones(on = true) {
    if (bare === on) return;
    bare = on;
    layers[0].visible = layers[3].visible = !on && !light;
    layers[1].visible = layers[2].visible = !on;
    // Without the skin the bones have to be seen on their own, also in front of bright drums.
    layers[4].material.uniforms.uLevel.value = on ? 1.5 : 0.5;
    layers[5].material.uniforms.uLevel.value = on ? 1.5 : 0.75;
  }
  setPose(poses.open);
  const dispose = () => {
    for (const geometry of [skin, mesh, skeleton, nodes, base]) geometry.dispose();
    layers.forEach((layer) => layer.material.dispose());
  };
  return { group, values: shared, setPose, track, onlyBones, dispose };
}
