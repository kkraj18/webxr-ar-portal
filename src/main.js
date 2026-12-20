import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ARButton } from 'three/examples/jsm/webxr/ARButton.js';

const params = {
  turbulence: 1.0,
  speed: 1.0,
  color: '#ff7b1c',
};

const scene = new THREE.Scene();
scene.background = new THREE.Color('#040407');

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.05,
  100
);
camera.position.set(0, 1.4, 3.2);

// stencil: true is required for AR Portal masking
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  stencil: true,
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const arButton = ARButton.createButton(renderer, {
  requiredFeatures: ['local'],
  optionalFeatures: ['dom-overlay'],
  domOverlay: { root: document.getElementById('hud') },
});
document.body.appendChild(arButton);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enableZoom = true;
controls.zoomSpeed = 2.0;
controls.minDistance = 0.2;
controls.maxDistance = 12;
controls.touches = {
  ONE: THREE.TOUCH.ROTATE,
  TWO: THREE.TOUCH.DOLLY_PAN,
};
controls.target.set(0, 1.2, 0);
controls.update();

const portalGroup = new THREE.Group();
portalGroup.position.set(0, 1.2, 0);
scene.add(portalGroup);

// 1) Seamless GLSL Glowing Portal Ring (no atan seam)
const portalUniforms = {
  uTime: { value: 0 },
  uTurbulence: { value: params.turbulence },
  uColor: { value: new THREE.Color(params.color) },
};

const portalFrameMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  uniforms: portalUniforms,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uTurbulence;
    uniform vec3 uColor;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = vUv * 2.0 - 1.0;
      float r = length(uv);
      float angle = atan(uv.y, uv.x);

      vec2 dir = vec2(cos(angle), sin(angle));
      float swirl = fbm(dir * 2.6 + vec2(uTime * 0.7, -uTime * 0.55) + uv * (1.2 - r));
      float swirl2 = fbm(dir * 4.2 - vec2(uTime * 0.9, uTime * 0.65));
      float combinedSwirl = mix(swirl, swirl2, 0.45);

      float distortedR = r + (combinedSwirl - 0.5) * 0.16 * uTurbulence;

      float ring = exp(-pow((distortedR - 0.68) * 14.0, 2.0));
      float arcs = sin(angle * 16.0 - uTime * 3.0) * 0.5 + 0.5;
      float innerRing = exp(-pow((distortedR - 0.60) * 26.0, 2.0)) * (0.35 + 0.65 * arcs);

      float intensity = ring * 1.8 + innerRing * 0.8;
      float alpha = clamp(intensity, 0.0, 1.0);
      vec3 hotCore = vec3(1.0, 0.95, 0.85);
      vec3 finalColor = mix(uColor, hotCore, clamp(ring * 0.7, 0.0, 1.0)) * intensity;

      gl_FragColor = vec4(finalColor, alpha);
    }
  `,
});

const portalRing = new THREE.Mesh(
  new THREE.PlaneGeometry(2.6, 2.6),
  portalFrameMaterial
);
portalRing.renderOrder = 3;
portalGroup.add(portalRing);

// 2) Stencil Mask Doorway
const maskMaterial = new THREE.MeshBasicMaterial({
  colorWrite: false,
  depthWrite: false,
  side: THREE.DoubleSide,
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.AlwaysStencilFunc,
  stencilZPass: THREE.ReplaceStencilOp,
});

const maskMesh = new THREE.Mesh(new THREE.CircleGeometry(0.86, 64), maskMaterial);
maskMesh.renderOrder = 1;
portalGroup.add(maskMesh);

const insideMaterials = [];
function makePortalMaterial(material) {
  material.stencilWrite = true;
  material.stencilRef = 1;
  material.stencilFunc = THREE.EqualStencilFunc;
  insideMaterials.push(material);
  return material;
}

// 3) ANCIENT FLOATING SANCTUARY WORLD
const worldGroup = new THREE.Group();
worldGroup.renderOrder = 2;
portalGroup.add(worldGroup);

const moods = [
  {
    name: 'Twilight Amber',
    top: '#0c1229',
    mid: '#2a2244',
    horizon: '#c76b30',
    artifact: '#ffd166',
    emissive: '#a85a00',
    light: '#ffcc55',
    ember: '#ffd166',
  },
  {
    name: 'Mystic Teal',
    top: '#051a24',
    mid: '#0e3b4c',
    horizon: '#24c4d8',
    artifact: '#7df9ff',
    emissive: '#007788',
    light: '#44eeff',
    ember: '#7df9ff',
  },
  {
    name: 'Crimson Eclipse',
    top: '#12060d',
    mid: '#3b0f26',
    horizon: '#d92653',
    artifact: '#ff6b8b',
    emissive: '#99002e',
    light: '#ff4477',
    ember: '#ff85a1',
  },
];
let currentMood = 0;

// Gradient Sky Dome Shader
const skyUniforms = {
  uTop: { value: new THREE.Color(moods[0].top) },
  uMid: { value: new THREE.Color(moods[0].mid) },
  uHorizon: { value: new THREE.Color(moods[0].horizon) },
};
const skyMat = makePortalMaterial(
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(vWorldPos.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.32, 0.58, h));
        col = mix(col, uTop, smoothstep(0.55, 0.92, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
);
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(28, 32, 32), skyMat);
skyDome.renderOrder = 2;
worldGroup.add(skyDome);

// Lighting
worldGroup.add(new THREE.HemisphereLight('#ffd2a6', '#1e2749', 0.85));

const rimLight = new THREE.DirectionalLight('#ffb066', 2.4);
rimLight.position.set(-5, 6, -10);
worldGroup.add(rimLight);

const fillLight = new THREE.DirectionalLight('#7ea8ff', 0.8);
fillLight.position.set(6, 4, 3);
worldGroup.add(fillLight);

const artifactLight = new THREE.PointLight('#ffcc55', 6.0, 16, 1.5);
artifactLight.position.set(0, 0.4, -4.5);
worldGroup.add(artifactLight);

// Floating Stone Sanctuary Platform
const stoneMat = makePortalMaterial(
  new THREE.MeshStandardMaterial({
    color: '#6b6560',
    roughness: 0.88,
    metalness: 0.08,
  })
);
const darkStoneMat = makePortalMaterial(
  new THREE.MeshStandardMaterial({
    color: '#46423f',
    roughness: 0.92,
    metalness: 0.05,
  })
);

const daisGroup = new THREE.Group();
daisGroup.position.set(0, -1.35, -4.5);
worldGroup.add(daisGroup);

const baseRock = new THREE.Mesh(new THREE.ConeGeometry(4.2, 3.2, 12), darkStoneMat);
baseRock.rotation.x = Math.PI;
baseRock.position.y = -1.6;
baseRock.renderOrder = 2;
daisGroup.add(baseRock);

const lowerStep = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.1, 0.45, 24), stoneMat);
lowerStep.position.y = 0.0;
lowerStep.renderOrder = 2;
daisGroup.add(lowerStep);

const upperStep = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.35, 24), stoneMat);
upperStep.position.y = 0.35;
upperStep.renderOrder = 2;
daisGroup.add(upperStep);

// Weathered Stone Pillars
const pillarCount = 8;
const pillarRadius = 3.2;
for (let i = 0; i < pillarCount; i++) {
  const a = (i / pillarCount) * Math.PI * 2 + 0.35;
  if (Math.sin(a) > 0.7) continue;

  const isBroken = i % 3 === 0;
  const h = isBroken ? 1.5 + (i % 2) * 0.6 : 3.2;
  const pGroup = new THREE.Group();
  pGroup.position.set(Math.cos(a) * pillarRadius, 0.22, Math.sin(a) * pillarRadius);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.68), darkStoneMat);
  plinth.position.y = 0.14;
  plinth.renderOrder = 2;
  pGroup.add(plinth);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, h, 10), stoneMat);
  shaft.position.y = 0.28 + h / 2;
  shaft.renderOrder = 2;
  pGroup.add(shaft);

  if (!isBroken) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.22, 0.66), darkStoneMat);
    cap.position.y = 0.28 + h + 0.11;
    cap.renderOrder = 2;
    pGroup.add(cap);
  } else {
    shaft.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;
  }

  daisGroup.add(pGroup);
}

// Central Interactive Golden Artifact + Rune Rings
const artifactGroup = new THREE.Group();
artifactGroup.position.set(0, 0.45, -4.5);
worldGroup.add(artifactGroup);

const goldMat = makePortalMaterial(
  new THREE.MeshStandardMaterial({
    color: moods[0].artifact,
    emissive: moods[0].emissive,
    emissiveIntensity: 0.7,
    roughness: 0.18,
    metalness: 0.92,
  })
);

const artifactCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), goldMat);
artifactCore.renderOrder = 2;
artifactGroup.add(artifactCore);

// Invisible hitbox for easy clicking/tapping
const hitSphere = new THREE.Mesh(
  new THREE.SphereGeometry(0.95, 16, 16),
  new THREE.MeshBasicMaterial({ visible: false })
);
artifactGroup.add(hitSphere);

const innerGoldMat = makePortalMaterial(
  new THREE.MeshBasicMaterial({ color: '#ffefb8', wireframe: true })
);
const runeRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.03, 12, 48), goldMat);
runeRing1.renderOrder = 2;
artifactGroup.add(runeRing1);

const runeRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.025, 12, 48), innerGoldMat);
runeRing2.renderOrder = 2;
artifactGroup.add(runeRing2);

// Shockwave Ring
const shockMat = makePortalMaterial(
  new THREE.MeshBasicMaterial({
    color: moods[0].artifact,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
const shockwave = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 64), shockMat);
shockwave.rotation.x = -Math.PI / 2;
shockwave.position.set(0, -0.78, -4.5);
shockwave.renderOrder = 2;
worldGroup.add(shockwave);

// Soft Volumetric-Style Cloud Deck
const cloudUniforms = { uTime: { value: 0 } };
const cloudMat = makePortalMaterial(
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: cloudUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vPos = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vPos;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.0;
          a *= 0.5;
        }
        return v;
      }
      void main() {
        float dist = length(vPos);
        float edgeFade = smoothstep(22.0, 4.0, dist);
        float c = fbm(vPos * 0.16 + vec2(uTime * 0.04, -uTime * 0.02));
        float density = smoothstep(0.32, 0.78, c) * edgeFade * 0.72;
        vec3 col = mix(vec3(0.28, 0.24, 0.38), vec3(0.95, 0.62, 0.36), smoothstep(0.4, 0.85, c));
        gl_FragColor = vec4(col, density);
      }
    `,
  })
);

const cloudGeo = new THREE.PlaneGeometry(46, 46);
cloudGeo.rotateX(-Math.PI / 2);

const cloudLayer1 = new THREE.Mesh(cloudGeo, cloudMat);
cloudLayer1.position.set(0, -2.5, -4.5);
cloudLayer1.renderOrder = 2;
worldGroup.add(cloudLayer1);

const cloudLayer2 = new THREE.Mesh(cloudGeo, cloudMat);
cloudLayer2.position.set(0, -3.6, -4.5);
cloudLayer2.rotation.z = 1.1;
cloudLayer2.renderOrder = 2;
worldGroup.add(cloudLayer2);

// Drifting Firefly Embers
const emberCount = 260;
const emberPos = new Float32Array(emberCount * 3);
const emberSeed = new Float32Array(emberCount);
for (let i = 0; i < emberCount; i++) {
  emberPos[i * 3] = (Math.random() - 0.5) * 10;
  emberPos[i * 3 + 1] = Math.random() * 5 - 1.5;
  emberPos[i * 3 + 2] = -1.5 - Math.random() * 8;
  emberSeed[i] = Math.random() * Math.PI * 2;
}
const emberGeo = new THREE.BufferGeometry();
emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
const emberMat = makePortalMaterial(
  new THREE.PointsMaterial({
    color: moods[0].ember,
    size: 0.085,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
const embers = new THREE.Points(emberGeo, emberMat);
embers.renderOrder = 2;
worldGroup.add(embers);

// --- WEB AUDIO API: Subtle Chime & Pulse ---
let audioCtx = null;

function unlockAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}
window.addEventListener('pointerdown', unlockAudio, { once: true });

function playArtifactSound(moodIndex) {
  try {
    unlockAudio();

    const now = audioCtx.currentTime;
    const chords = [
      [523.25, 659.25, 783.99], // Twilight Amber (C major)
      [587.33, 739.99, 880.0],  // Mystic Teal (D major)
      [440.0, 523.25, 659.25],  // Crimson Eclipse (A minor)
    ];
    const notes = chords[moodIndex % chords.length];

    // 1) Low resonant pulse
    const pulseOsc = audioCtx.createOscillator();
    const pulseGain = audioCtx.createGain();
    pulseOsc.type = 'sine';
    pulseOsc.frequency.setValueAtTime(110, now);
    pulseOsc.frequency.exponentialRampToValueAtTime(42, now + 0.65);

    pulseGain.gain.setValueAtTime(0.001, now);
    pulseGain.gain.linearRampToValueAtTime(0.22, now + 0.04);
    pulseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);

    pulseOsc.connect(pulseGain);
    pulseGain.connect(audioCtx.destination);
    pulseOsc.start(now);
    pulseOsc.stop(now + 0.8);

    // 2) Ethereal crystalline chime chord
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const start = now + i * 0.055;

      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.065 / (i + 1), start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.8);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + 1.85);
    });
  } catch (err) {
    // Ignore if browser blocks audio playback
  }
}

// --- INTERACTION & HINT PILL ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const portalHint = document.getElementById('portal-hint');
let hasInteracted = false;
let surgeEnergy = 0;
let shockProgress = 1;

function triggerArtifactSurge() {
  hasInteracted = true;
  if (portalHint) portalHint.classList.remove('visible');

  currentMood = (currentMood + 1) % moods.length;
  playArtifactSound(currentMood);
  const m = moods[currentMood];

  skyUniforms.uTop.value.set(m.top);
  skyUniforms.uMid.value.set(m.mid);
  skyUniforms.uHorizon.value.set(m.horizon);
  goldMat.color.set(m.artifact);
  goldMat.emissive.set(m.emissive);
  artifactLight.color.set(m.light);
  emberMat.color.set(m.ember);
  shockMat.color.set(m.artifact);

  surgeEnergy = 1.0;
  shockProgress = 0.0;
}

function updatePointer(event) {
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
}

window.addEventListener('pointermove', (event) => {
  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(hitSphere);
  document.body.style.cursor = hits.length > 0 ? 'pointer' : 'default';
});

window.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.target !== renderer.domElement) return;
  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(hitSphere);
  if (hits.length > 0) {
    triggerArtifactSurge();
  }
});

// AR Session Events
renderer.xr.addEventListener('sessionstart', () => {
  scene.background = null;
  portalGroup.position.set(0, 1.3, -2.2);
  controls.enabled = false;
  document.body.classList.add('in-ar');
});
renderer.xr.addEventListener('sessionend', () => {
  scene.background = new THREE.Color('#040407');
  portalGroup.position.set(0, 1.2, 0);
  controls.enabled = true;
  document.body.classList.remove('in-ar');
});

// UI Controls
const bindRange = (id, key, onChange) => {
  const input = document.getElementById(id);
  const label = document.getElementById(`val-${id}`);
  input.addEventListener('input', () => {
    params[key] = parseFloat(input.value);
    label.textContent = params[key].toFixed(2).replace(/\.00$/, '.0');
    if (onChange) onChange(params[key]);
  });
};

bindRange('turbulence', 'turbulence', (v) => {
  portalUniforms.uTurbulence.value = v;
});
bindRange('speed', 'speed');

const tintInput = document.getElementById('tint');
const applyColor = (hex) => {
  params.color = hex;
  tintInput.value = hex;
  portalUniforms.uColor.value.set(hex);
};
tintInput.addEventListener('input', (e) => applyColor(e.target.value));

const presets = {
  eldritch: { color: '#ff7b1c', turbulence: 1.0, speed: 1.0 },
  cyber: { color: '#00d9ff', turbulence: 0.65, speed: 1.35 },
  crimson: { color: '#ff1f5a', turbulence: 1.6, speed: 1.75 },
};

document.querySelectorAll('.preset').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.preset').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const p = presets[btn.dataset.preset];
    applyColor(p.color);
    params.turbulence = p.turbulence;
    params.speed = p.speed;
    portalUniforms.uTurbulence.value = p.turbulence;

    document.getElementById('turbulence').value = p.turbulence;
    document.getElementById('val-turbulence').textContent = p.turbulence.toFixed(2).replace(/\.00$/, '.0');
    document.getElementById('speed').value = p.speed;
    document.getElementById('val-speed').textContent = p.speed.toFixed(2).replace(/\.00$/, '.0');
  });
});

// Mobile Controls Toggle
const toggleBtn = document.getElementById('toggle-panel');
const controlPanel = document.getElementById('control-panel');
if (toggleBtn && controlPanel) {
  toggleBtn.addEventListener('click', () => {
    controlPanel.classList.toggle('open');
    toggleBtn.textContent = controlPanel.classList.contains('open') ? 'Close' : 'Controls';
  });
}

// Reset View / Re-center AR Portal
const resetBtn = document.getElementById('reset-view');
const camWorldPos = new THREE.Vector3();
const forwardVec = new THREE.Vector3();

function resetView() {
  if (renderer.xr.isPresenting) {
    camera.getWorldPosition(camWorldPos);
    camera.getWorldDirection(forwardVec);
    forwardVec.y = 0;
    if (forwardVec.lengthSq() < 0.0001) forwardVec.set(0, 0, -1);
    forwardVec.normalize();

    portalGroup.position.copy(camWorldPos).addScaledVector(forwardVec, 2.2);
    portalGroup.position.y = camWorldPos.y - 0.1;
    portalGroup.lookAt(camWorldPos.x, portalGroup.position.y, camWorldPos.z);
  } else {
    camera.position.set(0, 1.4, 3.2);
    controls.target.set(0, 1.2, 0);
    controls.update();
  }
}

if (resetBtn) {
  resetBtn.addEventListener('click', resetView);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let simTime = 0;

renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.05);
  simTime += delta * params.speed;
  portalUniforms.uTime.value = simTime;
  cloudUniforms.uTime.value = simTime;

  surgeEnergy = Math.max(0, surgeEnergy - delta * 0.9);
  const spinBoost = 1 + surgeEnergy * 4.5;

  artifactCore.rotation.y += delta * 0.7 * spinBoost;
  artifactCore.rotation.x += delta * 0.35 * spinBoost;
  artifactGroup.position.y = 0.45 + Math.sin(simTime * 1.6) * 0.16;

  const ringScale = 1 + surgeEnergy * 0.45;
  runeRing1.scale.setScalar(ringScale);
  runeRing2.scale.setScalar(1 + surgeEnergy * 0.6);
  runeRing1.rotation.x += delta * 0.55 * spinBoost;
  runeRing1.rotation.y += delta * 0.4 * spinBoost;
  runeRing2.rotation.x -= delta * 0.45 * spinBoost;
  runeRing2.rotation.z += delta * 0.65 * spinBoost;

  artifactLight.intensity = 6.0 + surgeEnergy * 12.0;
  goldMat.emissiveIntensity = 0.7 + surgeEnergy * 1.8;

  if (shockProgress < 1) {
    shockProgress = Math.min(1, shockProgress + delta * 1.4);
    const s = 1 + shockProgress * 12.0;
    shockwave.scale.setScalar(s);
    shockMat.opacity = (1 - shockProgress) * 0.9;
  }

  const eAttr = emberGeo.attributes.position;
  for (let i = 0; i < emberCount; i++) {
    let y = eAttr.getY(i) + delta * (0.25 + surgeEnergy * 1.2);
    if (y > 3.5) y = -1.5;
    const x = eAttr.getX(i) + Math.sin(simTime + emberSeed[i]) * delta * 0.12;
    eAttr.setXY(i, x, y);
  }
  eAttr.needsUpdate = true;

  camera.getWorldPosition(camWorldPos);
  const localCam = portalGroup.worldToLocal(camWorldPos.clone());
  const isInside = localCam.z < 0;

  if (portalHint) {
    portalHint.classList.toggle('visible', localCam.z < 0.8 && !hasInteracted);
  }

  insideMaterials.forEach((mat) => {
    mat.stencilFunc = isInside ? THREE.AlwaysStencilFunc : THREE.EqualStencilFunc;
  });

  controls.update();
  renderer.render(scene, camera);
});
