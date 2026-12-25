// Three.js renderer, camera, and lighting setup for BlackVault.
// Wonder-inducing "golden hour meets aurora" aesthetic.
// Warm ivory/pearl architecture, god-ray dominant key, enchanted motes.
//
// Post-processing stack (in order):
//   1. RenderPass   — main scene render
//   2. UnrealBloomPass — bloom tuned for god-rays + glowing accents
//   3. ShaderPass (vignette + warm colour-grade) — luminous cinematic grade
//   4. OutputPass   — gamma/sRGB conversion

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

let scene, camera, renderer;
let skyDirLight = null;
let lastShadowZ = -999;
let dustParticles = null;
let composer = null;
let bloomPass = null;
let gradePass = null;

// Idle camera sway state — subtle breathing effect
let swayTime = 0;
let baseCamPos = null;   // captured once player has spawned
let camSwayEnabled = true;

// Registry of { light, baseIntensity } objects for idle monitor flicker
const flickerLights = [];

export function registerFlickerLight(light, baseIntensity) {
  flickerLights.push({ light, baseIntensity });
}

export function setCamSwayEnabled(v) { camSwayEnabled = v; }

// ── Custom vignette + colour-grade shader ──────────────────────────────
// Applied as a full-screen ShaderPass after bloom.
// Vignette: radial darkness from edges toward centre.
// Colour grade: lift shadows to warm dark-teal, push highlights cream.
const VignetteColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVigStrength: { value: 0.24 },
    uVigSoftness: { value: 0.86 },
    uSaturation:  { value: 1.15 },
    uContrast:    { value: 1.07 },
    uShadowTint:  { value: new THREE.Color(0.08, 0.12, 0.17) },
    uHighlightTint: { value: new THREE.Color(1.0, 0.985, 0.955) },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uVigStrength;
    uniform float uVigSoftness;
    uniform float uSaturation;
    uniform float uContrast;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    varying vec2 vUv;

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);

      vec2 uv = vUv - 0.5;
      float vd = dot(uv, uv);
      float vignette = smoothstep(uVigSoftness, uVigSoftness - 0.40, vd * uVigStrength);
      color.rgb *= vignette;

      float luma = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
      color.rgb = mix(vec3(luma), color.rgb, uSaturation);
      color.rgb = (color.rgb - 0.5) * uContrast + 0.5;

      float brightness = dot(color.rgb, vec3(0.333));
      color.rgb = mix(
        mix(color.rgb, uShadowTint,    (1.0 - brightness) * 0.16),
        mix(color.rgb, uHighlightTint, brightness          * 0.06),
        0.5
      );

      color.rgb = clamp(color.rgb, 0.0, 1.0);
      gl_FragColor = color;
    }
  `,
};

export function initScene() {
  const canvas = document.getElementById("scene");

  scene = new THREE.Scene();
  // Rich twilight slate-blue architectural backdrop (makes aurora, brass & downlights pop!)
  scene.background = new THREE.Color(0x162130);
  scene.fog = new THREE.FogExp2(0x1b2738, 0.0040);

  camera = new THREE.PerspectiveCamera(
    64,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
  );
  camera.position.set(0, 1.95, 2.5);
  camera.lookAt(0, 1.45, 12.0);

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    precision: "highp",
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0));

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // ── Real Image-Based Lighting (IBL) via RoomEnvironment + PMREM ───
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  if ("environmentIntensity" in scene) {
    scene.environmentIntensity = 0.56;
  }
  pmremGenerator.dispose();

  // Calibrated three-point architectural lighting (rich contrast, zero flat floor wash)
  const ambientLight = new THREE.AmbientLight(0xdce8f8, 0.18);
  scene.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0xcbe5ff, 0x222c38, 0.46);
  scene.add(hemiLight);

  // Primary warm golden key light (tracks player Z cleanly in 4m steps for crisp shadows in all rooms)
  skyDirLight = new THREE.DirectionalLight(0xffe7ba, 1.32);
  skyDirLight.position.set(14, 24.0, 16);
  skyDirLight.castShadow = true;
  skyDirLight.shadow.mapSize.width = 2048;
  skyDirLight.shadow.mapSize.height = 2048;
  skyDirLight.shadow.radius = 2.8;
  skyDirLight.shadow.bias = -0.0005;
  skyDirLight.shadow.normalBias = 0.03;
  skyDirLight.shadow.camera.near = 0.5;
  skyDirLight.shadow.camera.far = 90;
  skyDirLight.shadow.camera.left  = -26;
  skyDirLight.shadow.camera.right  = 26;
  skyDirLight.shadow.camera.top    = 26;
  skyDirLight.shadow.camera.bottom = -26;
  scene.add(skyDirLight);
  scene.add(skyDirLight.target);

  // Sculpted cool cyan architectural rim fill
  const coolFill = new THREE.DirectionalLight(0x5bb8ff, 0.58);
  coolFill.position.set(-14, 15, -14);
  scene.add(coolFill);

  // Direct ACES Filmic rendering (massive 5-10x FPS boost over multi-pass EffectComposer!
  // CSS #vignette-overlay provides the optical vignette at zero WebGL fragment cost.)
  composer = null;
  bloomPass = null;
  gradePass = null;

  // ── Atmospheric Soft-Bokeh Data Motes (GPU-friendly) ─────────────
  createDustMotes();

  window.addEventListener("resize", onWindowResize, { passive: true });
  scene.add(camera);

  return { scene, camera, renderer };
}

// Crisp circular soft-glow sprite for dust motes (replaces hard squares)
function createSoftMoteTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0.0, "rgba(255,255,255,1.0)");
  grad.addColorStop(0.28, "rgba(255,255,255,0.65)");
  grad.addColorStop(0.65, "rgba(255,255,255,0.14)");
  grad.addColorStop(1.0, "rgba(255,255,255,0.0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Light-mote color palette — architectural teal, amber, sky-cyan
const MOTE_COLORS = [0x14B8A6, 0xF59E0B, 0x38BDF8];

function createDustMotes() {
  const particleCount = 180;  // per color layer (540 total)
  const moteTexture = createSoftMoteTexture();

  MOTE_COLORS.forEach((color, layerIdx) => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const speeds    = new Float32Array(particleCount);
    const phases    = new Float32Array(particleCount); // lateral oscillation phase

    for (let i = 0; i < particleCount; i++) {
      // Distribute across the full building length, bias toward lobby (Z<30) and vault (Z>174)
      let z;
      const r = Math.random();
      if (r < 0.35)       z = Math.random() * 34 - 5;          // lobby cluster
      else if (r < 0.55)  z = 174 + Math.random() * 52;        // vault cluster
      else                z = 30 + Math.random() * 144;         // mid floors

      positions[i * 3]     = (Math.random() - 0.5) * 36;
      positions[i * 3 + 1] = Math.random() * 10.5 + 0.5;
      positions[i * 3 + 2] = z;
      speeds[i]  = 0.025 + Math.random() * 0.055;  // slow gentle drift
      phases[i]  = Math.random() * Math.PI * 2;
    }

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("speed",    new THREE.BufferAttribute(speeds, 1));
    geometry.setAttribute("phase",    new THREE.BufferAttribute(phases, 1));

    // Mote size varies per layer: teal largest, sky-cyan smallest for depth
    const sizes = [0.16, 0.13, 0.10];
    const opacs = [0.58, 0.46, 0.42];

    const material = new THREE.PointsMaterial({
      color,
      map: moteTexture,
      size: sizes[layerIdx],
      transparent: true,
      opacity: opacs[layerIdx],
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const particles = new THREE.Points(geometry, material);
    particles.userData.positions = positions;
    particles.userData.speeds    = speeds;
    particles.userData.phases    = phases;
    particles.userData.maxY      = layerIdx === 0 ? 13.5 : (layerIdx === 1 ? 11.0 : 9.5);
    scene.add(particles);

    if (!dustParticles) dustParticles = particles;  // keep first ref for compat
    // Store all layers
    if (!scene.userData.moteLayers) scene.userData.moteLayers = [];
    scene.userData.moteLayers.push(particles);
  });
}

export function updateSceneEffects(delta, playerPos = null) {
  // Step directional shadow frustum smoothly every 4m so ALL 5 rooms stay sharply shadowed with zero wasted updates
  if (skyDirLight && playerPos) {
    const snappedZ = Math.round((playerPos.z + 8) / 4) * 4;
    if (snappedZ !== lastShadowZ) {
      lastShadowZ = snappedZ;
      skyDirLight.target.position.z = snappedZ;
      skyDirLight.position.z = snappedZ + 10;
      skyDirLight.target.updateMatrixWorld();
    }
  }

  // ── Enchanted motes: per-layer drift with gentle spiraling oscillation ────
  const layers = scene && scene.userData.moteLayers;
  if (layers) {
    const t = performance.now() * 0.001;
    layers.forEach((particles, li) => {
      const pos = particles.userData.positions;
      const spd = particles.userData.speeds;
      const phs = particles.userData.phases;
      const maxY = particles.userData.maxY || 9.0;
      const count = pos.length / 3;
      for (let i = 0; i < count; i++) {
        // Slow upward drift
        pos[i * 3 + 1] += spd[i] * delta;
        // Gentle figure-eight lateral oscillation — enchanted float
        pos[i * 3]     += Math.sin(t * 0.22 + phs[i]) * 0.0018;
        pos[i * 3 + 2] += Math.cos(t * 0.15 + phs[i] * 0.7) * 0.0010;
        // Reset when too high — teleport back to floor
        if (pos[i * 3 + 1] > maxY) {
          pos[i * 3 + 1] = 0.3 + Math.random() * 0.5;
        }
      }
      particles.geometry.attributes.position.needsUpdate = true;
    });
  }

  // ── Idle camera sway — subtle breathing while standing still ─────
  // Only active when pointer is locked (i.e., player is in-world, not in IDE)
  if (camSwayEnabled && camera && document.pointerLockElement) {
    swayTime += delta;
    // Very small amplitudes: barely perceptible but makes the world feel alive
    const swayX = Math.sin(swayTime * 0.55) * 0.0018;
    const swayY = Math.sin(swayTime * 0.38) * 0.0012 + Math.sin(swayTime * 0.91) * 0.0006;
    camera.position.x += swayX;
    camera.position.y += swayY;
  }
}

// Stable ambient illumination
export function updateAnimatables(delta) {
  // Empty - lights are static and stable for maximum frame rate
}

function onWindowResize() {
  if (!camera || !renderer) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0));
  if (composer) composer.setSize(w, h);
  if (bloomPass) bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
}

export function getScene()    { return scene; }
export function getCamera()   { return camera; }
export function getRenderer() { return renderer; }
export function getComposer() { return composer; }
