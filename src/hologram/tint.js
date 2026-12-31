// The hologram color as three.js colors. Every shader holds these same objects, so changing them recolors everything at once.
import * as THREE from "../../vendor/three/three.module.js";
import { onColor } from "../colors.js";

export const tint = { body: new THREE.Color(), glow: new THREE.Color(), white: new THREE.Color(), air: new THREE.Vector3(), glowLevel: { value: 1 } };

onColor(({ id, body, glow, white, glowLevel }) => {
  for (const [name, value] of Object.entries({ body, glow, white })) tint[name].setStyle(value, THREE.LinearSRGBColorSpace);
  // The air around a hologram glows in a deeper shade than its edges, as light scattering in haze does.
  const { r, g, b } = tint.glow;
  if (id === "ice") tint.air.set(0.2, 0.62, 1);
  else tint.air.set(r, g, b).divideScalar(Math.max(r, g, b)).set(tint.air.x ** 1.6, tint.air.y ** 1.6, tint.air.z ** 1.6);
  tint.glowLevel.value = glowLevel;
});

// Plain materials copy a color given to them. This gives them the shared one.
export function wear(material, name) {
  material.color = tint[name];
  return material;
}
