// Builds one hologram out of many small parts. All parts are merged into two meshes (surfaces and lines),
// so an instrument with hundreds of screws, frets and coils costs the graphics chip only a few draw calls.
import * as THREE from "../../vendor/three/three.module.js";

const attributes = { position: 3, normal: 3, aTone: 1, aId: 1, aMove: 3, aBurst: 3 };

export class Kit {
  constructor() {
    this.fill = Object.fromEntries(Object.keys(attributes).map((name) => [name, []]));
    this.line = Object.fromEntries(Object.keys(attributes).map((name) => [name, []]));
    this.faces = [];
    this.matrix = new THREE.Matrix4();
    this.parts = 0;
  }

  // Everything added inside `build` is placed relative to this frame.
  frame({ at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1] }, build) {
    const outer = this.matrix;
    this.matrix = outer.clone().multiply(place(at, turn, scale));
    build();
    this.matrix = outer;
  }

  // tone: 0 is blue glass, 1 is white. id: which playable part this belongs to (0 for none). move: how it shifts when played.
  // edges: the smallest crease angle, in degrees, that gets a line; false for none.
  add(geometry, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], tone = 0, lineTone = tone, id = 0, move = [0, 0, 0], edges = 24 } = {}) {
    const matrix = this.matrix.clone().multiply(place(at, turn, scale));
    const burst = this.burst(matrix);
    this.push(this.fill, geometry, matrix, tone, id, move, burst);
    if (edges !== false) this.push(this.line, new THREE.EdgesGeometry(geometry, edges), matrix, lineTone, id, move, burst);
  }

  // points: a path of [x, y, z]. loose: pairs of points instead of one connected path.
  wire(points, { tone = 0, id = 0, move = [0, 0, 0], closed = false, loose = false } = {}) {
    const path = closed ? [...points, points[0]] : points;
    const flat = loose ? path.flat() : path.slice(1).flatMap((point, index) => [...path[index], ...point]);
    const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(flat, 3));
    this.push(this.line, geometry, this.matrix, tone, id, move, this.burst(this.matrix));
  }

  // Where a part comes from when the instrument assembles itself: outward from the middle, each a little differently.
  burst(matrix) {
    this.parts += 1;
    const center = new THREE.Vector3().setFromMatrixPosition(matrix);
    const scatter = (this.parts * 0.618) % 1 - 0.5;
    return [center.x * 0.5 + scatter * 0.5, center.y * 0.32, 1.1 + Math.abs(scatter) * 2.6];
  }

  push(target, geometry, matrix, tone, id, move, burst) {
    if (target === this.fill) {
      // Corners shared by neighboring triangles are stored once, so the graphics chip works them out once.
      const first = target.aId.length;
      const count = geometry.index?.count ?? geometry.attributes.position.count;
      for (let index = 0; index < count; index += 1) this.faces.push(first + (geometry.index ? geometry.index.getX(index) : index));
    }
    const { position, normal } = geometry.attributes;
    const normals = new THREE.Matrix3().getNormalMatrix(matrix);
    const point = new THREE.Vector3();
    // Moves are given in the part's own frame, so a tilted key goes down along its own tilt.
    const shift = new THREE.Vector3(...move).applyMatrix3(new THREE.Matrix3().setFromMatrix4(matrix));
    for (let index = 0; index < position.count; index += 1) {
      point.fromBufferAttribute(position, index).applyMatrix4(matrix);
      target.position.push(point.x, point.y, point.z);
      if (normal) point.fromBufferAttribute(normal, index).applyMatrix3(normals).normalize();
      else point.set(0, 0, 1);
      target.normal.push(point.x, point.y, point.z);
      target.aTone.push(tone);
      target.aId.push(id);
      target.aMove.push(shift.x, shift.y, shift.z);
      target.aBurst.push(...burst);
    }
    geometry.dispose();
  }

  build() {
    const finish = (data) => {
      const geometry = new THREE.BufferGeometry();
      for (const [name, size] of Object.entries(attributes)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(data[name], size));
      return geometry;
    };
    const fill = finish(this.fill);
    fill.setIndex(this.faces);
    return { fill, line: finish(this.line) };
  }
}

function place(at, turn, scale) {
  const size = typeof scale === "number" ? [scale, scale, scale] : scale;
  return new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size));
}

// Shapes used by all instruments.
export const box = (width, height, depth) => new THREE.BoxGeometry(width, height, depth);
export const rod = (radius, length, sides = 14, top = radius) => new THREE.CylinderGeometry(top, radius, length, sides);
export const ball = (radius, detail = 14) => new THREE.SphereGeometry(radius, detail, Math.round(detail * 0.7));
export const hoop = (radius, thickness, sides = 56) => new THREE.TorusGeometry(radius, thickness, 6, sides);
export const turned = (profile, sides = 48) => new THREE.LatheGeometry(profile.map(([radius, height]) => new THREE.Vector2(radius, height)), sides);
export const cable = (points, radius = 0.012) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point))), 18, radius, 5);
export const plate = (shape, depth, bevel = 0, detail = 18) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: detail });
export const circle = (radius, z = 0, sides = 56) => Array.from({ length: sides }, (_, index) => [Math.cos(index / sides * Math.PI * 2) * radius, Math.sin(index / sides * Math.PI * 2) * radius, z]);
export function roundedRect(width, height, radius) {
  const [x, y] = [width / 2, height / 2];
  const shape = new THREE.Shape();
  shape.moveTo(-x + radius, -y);
  shape.lineTo(x - radius, -y).quadraticCurveTo(x, -y, x, -y + radius);
  shape.lineTo(x, y - radius).quadraticCurveTo(x, y, x - radius, y);
  shape.lineTo(-x + radius, y).quadraticCurveTo(-x, y, -x, y - radius);
  shape.lineTo(-x, -y + radius).quadraticCurveTo(-x, -y, -x + radius, -y);
  return shape;
}
