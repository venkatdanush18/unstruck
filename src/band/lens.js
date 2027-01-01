// The camera that films the stage: bright light may be brighter than the screen, blooms a little, and is developed like film.
import * as THREE from "../../vendor/three/three.module.js";

const screenVertex = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

export function createLens(renderer) {
  const target = (samples = 0) => new THREE.WebGLRenderTarget(1, 1, { samples, depthBuffer: samples > 0, type: THREE.HalfFloatType });
  const sharp = target(4);
  const [near, nearSwap, far, farSwap] = [target(), target(), target(), target()];
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  screen.frustumCulled = false;
  const stage = new THREE.Scene().add(screen);
  const eye = new THREE.Camera();
  const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: screenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
  const blur = pass(`
    varying vec2 vUv; uniform sampler2D uImage; uniform vec2 uStep; uniform float uFloor;
    vec3 at(vec2 shift) { vec3 light = min(texture2D(uImage, vUv + shift).rgb, vec3(12.0)); return max(light - uFloor, 0.0); }
    void main() {
      vec3 sum = at(vec2(0.0)) * 0.227 + (at(uStep * 1.385) + at(-uStep * 1.385)) * 0.316 + (at(uStep * 3.231) + at(-uStep * 3.231)) * 0.0703;
      gl_FragColor = vec4(sum, 1.0);
    }`, { uImage: { value: null }, uStep: { value: new THREE.Vector2() }, uFloor: { value: 0 } });
  const develop = pass(`
    varying vec2 vUv; uniform sampler2D uSharp, uNear, uFar; uniform float uTime;
    vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() {
      vec3 light = texture2D(uSharp, vUv).rgb + texture2D(uNear, vUv).rgb * 0.28 + texture2D(uFar, vUv).rgb * 0.34;
      vec2 off = vUv - 0.5;
      light *= 1.0 - dot(off, off) * 0.55;
      vec3 shown = pow(film(light * 0.85), vec3(1.0 / 2.2));
      float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime * 0.001) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      gl_FragColor = vec4(shown + grain * 0.016, 1.0);
    }`, { uSharp: { value: sharp.texture }, uNear: { value: near.texture }, uFar: { value: far.texture }, uTime: { value: 0 } });
  const draw = (material, into) => {
    screen.material = material;
    renderer.setRenderTarget(into);
    renderer.render(stage, eye);
  };
  const soften = (from, swap, into, spread, floor) => {
    blur.uniforms.uImage.value = from.texture;
    blur.uniforms.uFloor.value = floor;
    blur.uniforms.uStep.value.set(spread / into.width, 0);
    draw(blur, swap);
    blur.uniforms.uImage.value = swap.texture;
    blur.uniforms.uFloor.value = 0;
    blur.uniforms.uStep.value.set(0, spread / into.height);
    draw(blur, into);
  };
  return {
    // Everything the first picture needs, made a little at a time while the page keeps moving. All at once it is a second of standstill.
    async prepare(scene, camera, lit = scene) {
      const pause = () => new Promise((resolve) => { window.setTimeout(resolve, 0); });
      renderer.debug.checkShaderErrors = false;
      renderer.setRenderTarget(sharp);
      const compiled = renderer.compileAsync(scene, camera, lit);
      renderer.setRenderTarget(null);
      // A driver that never answers must not keep the band off the stage.
      await Promise.race([compiled, new Promise((resolve) => { window.setTimeout(resolve, 8000); })]);
      const textures = new Set();
      scene.traverse(({ material }) => { for (const one of [material].flat()) for (const value of Object.values(one ?? {})) if (value?.isTexture && value.image) textures.add(value); });
      let since = performance.now();
      for (const texture of textures) {
        renderer.initTexture(texture);
        if (performance.now() - since > 10) { await pause(); since = performance.now(); }
      }
    },
    // How often each edge is looked at. Fewer behind a player, where the stage is dimmed.
    smooth(samples) { if (sharp.samples === samples) return; sharp.samples = samples; sharp.dispose(); },
    resize(width, height) {
      sharp.setSize(width, height);
      for (const [image, share] of [[near, 4], [nearSwap, 4], [far, 14], [farSwap, 14]]) image.setSize(Math.max(1, Math.round(width / share)), Math.max(1, Math.round(height / share)));
    },
    render(scene, camera, time) {
      renderer.setRenderTarget(sharp);
      renderer.clear();
      renderer.render(scene, camera);
      soften(sharp, nearSwap, near, 1.2, 0.9);
      soften(near, farSwap, far, 1.5, 0);
      develop.uniforms.uTime.value = time;
      draw(develop, null);
    },
  };
}
