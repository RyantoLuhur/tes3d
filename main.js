import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// --- DOM Elements ---
const container = document.getElementById('canvas-container');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingProgress = document.getElementById('loading-progress');
const statusPill = document.getElementById('status-pill');
const statusText = document.getElementById('status-text');
const modeButtons = document.querySelectorAll('.mode-btn');
const timeSlider = document.getElementById('slider-time');
const timeVal = document.getElementById('val-time');
const shaderButtons = document.querySelectorAll('.shader-btn');
const intensitySlider = document.getElementById('slider-intensity');
const intensityVal = document.getElementById('val-intensity');
const sunSlider = document.getElementById('slider-sun');
const sunVal = document.getElementById('val-sun');
const camButtons = document.querySelectorAll('[data-cam]');
const resetCamBtn = document.getElementById('btn-reset-cam');
const autoRotateToggle = document.getElementById('toggle-rotate');
const controlsHint = document.getElementById('controls-hint');
const fpsCrosshair = document.getElementById('fps-crosshair');

// --- Scene, Camera, Renderer ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xFDBA74);
scene.fog = new THREE.FogExp2(0xFDBA74, 0.0085);

const camera = new THREE.PerspectiveCamera(
  45,
  container.clientWidth / container.clientHeight,
  0.1,
  300
);
camera.position.set(16, 11, 18);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI / 2 - 0.03;
controls.minDistance = 4;
controls.maxDistance = 65;
controls.target.set(0, 2, 0);

const fpsControls = new PointerLockControls(camera, renderer.domElement);

// --- 3D Character Avatar (scaled to human size relative to pavilion) ---
const HUMAN_SCALE = 0.35;
const EYE_HEIGHT = 1.65 * HUMAN_SCALE; // ~0.58m in normalized plaza units
const characterGroup = new THREE.Group();
characterGroup.position.set(0, 0, 5.5);
characterGroup.scale.setScalar(HUMAN_SCALE);

const bodyGeo = new THREE.CapsuleGeometry(0.32, 0.85, 8, 16);
const bodyMat = new THREE.MeshStandardMaterial({
  color: 0x3730A3,
  roughness: 0.35,
  metalness: 0.15,
});
const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
bodyMesh.position.y = 0.78;
bodyMesh.castShadow = true;
characterGroup.add(bodyMesh);

const visorGeo = new THREE.BoxGeometry(0.36, 0.16, 0.24);
const visorMat = new THREE.MeshStandardMaterial({
  color: 0x059669,
  emissive: 0x059669,
  emissiveIntensity: 0.35,
  roughness: 0.2,
});
const visorMesh = new THREE.Mesh(visorGeo, visorMat);
visorMesh.position.set(0, 1.15, -0.24);
characterGroup.add(visorMesh);

const ringGeo = new THREE.RingGeometry(0.45, 0.58, 32);
const ringMat = new THREE.MeshBasicMaterial({
  color: 0x3730A3,
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.55,
});
const ringMesh = new THREE.Mesh(ringGeo, ringMat);
ringMesh.rotation.x = -Math.PI / 2;
ringMesh.position.y = 0.02;
characterGroup.add(ringMesh);

characterGroup.visible = false;
scene.add(characterGroup);

// --- Exploration State & WASD + Jump Input ---
let exploreMode = 'orbit'; // 'orbit' | 'fps' | 'top'
const keys = { w: false, a: false, s: false, d: false, shift: false };
let velocityY = 0;
let isGrounded = true;
const GRAVITY = -14.0;
const JUMP_FORCE = 4.6;

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || e.key === 'ArrowUp') keys.w = true;
  if (k === 's' || e.key === 'ArrowDown') keys.s = true;
  if (k === 'a' || e.key === 'ArrowLeft') keys.a = true;
  if (k === 'd' || e.key === 'ArrowRight') keys.d = true;
  if (e.key === 'Shift') keys.shift = true;
  if (e.code === 'Space' && (exploreMode === 'fps' || exploreMode === 'top') && isGrounded) {
    e.preventDefault();
    velocityY = JUMP_FORCE;
    isGrounded = false;
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || e.key === 'ArrowUp') keys.w = false;
  if (k === 's' || e.key === 'ArrowDown') keys.s = false;
  if (k === 'a' || e.key === 'ArrowLeft') keys.a = false;
  if (k === 'd' || e.key === 'ArrowRight') keys.d = false;
  if (e.key === 'Shift') keys.shift = false;
});

renderer.domElement.addEventListener('click', () => {
  if (exploreMode === 'fps' && !fpsControls.isLocked) {
    fpsControls.lock();
  }
});

// --- Lighting (Warm Sunset / Senja) ---
const hemiLight = new THREE.HemisphereLight(0xFDE68A, 0x475569, 1.0);
hemiLight.position.set(0, 30, 0);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xFFEDD5, 2.6);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 80;
const d = 22;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

const fillLight = new THREE.DirectionalLight(0xe0e7ff, 0.7);
fillLight.position.set(-14, 10, -12);
scene.add(fillLight);

function updateSunPosition(elevationDeg) {
  const rad = THREE.MathUtils.degToRad(elevationDeg);
  const azimuth = THREE.MathUtils.degToRad(38);
  const radius = 32;
  sunLight.position.set(
    radius * Math.cos(rad) * Math.sin(azimuth),
    radius * Math.sin(rad),
    radius * Math.cos(rad) * Math.cos(azimuth)
  );
  if (fresnelMaterial) {
    fresnelMaterial.uniforms.uSunDir.value.copy(sunLight.position).normalize();
  }
  if (typeof skyMaterial !== 'undefined') {
    skyMaterial.uniforms.uSunDir.value.copy(sunLight.position).normalize();
  }
}

// --- Custom GLSL Shader 0: Atmospheric Sky Dome with Sun Halo & Drifting Clouds ---
const skyGeo = new THREE.SphereGeometry(140, 32, 24);
const skyMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(1, 1, 1).normalize() },
    uZenithColor: { value: new THREE.Color(0x312E81) },  // Deep Twilight Indigo
    uMidColor: { value: new THREE.Color(0xFB7185) },     // Sunset Coral Rose
    uHorizonColor: { value: new THREE.Color(0xFDBA74) }, // Golden Amber Horizon
    uSunColor: { value: new THREE.Color(0xFEF08A) },     // Warm Sunset Glow
    uIsNight: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec3 vWorldDir;
    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldDir = normalize(worldPos.xyz);
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vWorldDir;
    uniform float uTime;
    uniform vec3 uSunDir;
    uniform vec3 uZenithColor;
    uniform vec3 uMidColor;
    uniform vec3 uHorizonColor;
    uniform vec3 uSunColor;
    uniform float uIsNight;

    // Simple 2D hash noise for soft drifting clouds
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    void main() {
      vec3 dir = normalize(vWorldDir);
      float h = clamp(dir.y, 0.0, 1.0);

      // Sunset 3-stop sky gradient
      vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
      col = mix(col, uZenithColor, smoothstep(0.22, 0.85, h));

      // Sun / Moon disc & atmospheric halo
      float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
      col += uSunColor * pow(sunAmt, mix(8.0, 24.0, uIsNight)) * mix(0.55, 0.35, uIsNight);
      col += vec3(1.0, 0.96, 0.88) * smoothstep(0.995, 0.9992, sunAmt) * mix(0.95, 0.85, uIsNight);

      // Twinkling stars at night
      if (uIsNight > 0.5 && dir.y > 0.05) {
        vec2 starUV = floor(dir.xz / (dir.y + 0.15) * 90.0);
        float s = hash(starUV);
        if (s > 0.992) {
          float twinkle = 0.5 + 0.5 * sin(uTime * 3.0 + s * 100.0);
          col += vec3(0.9, 0.94, 1.0) * twinkle * smoothstep(0.05, 0.3, dir.y);
        }
      }

      // Soft drifting clouds
      if (dir.y > 0.04) {
        vec2 cloudUV = dir.xz / (dir.y + 0.25) * 1.4 + vec2(uTime * 0.015, uTime * 0.008);
        float c = noise(cloudUV) * 0.6 + noise(cloudUV * 2.3) * 0.4;
        float cloudMask = smoothstep(0.56, 0.82, c) * smoothstep(0.04, 0.35, dir.y);
        vec3 dayCloud = mix(vec3(1.0, 0.78, 0.68), vec3(1.0, 0.92, 0.82), pow(sunAmt, 2.0));
        vec3 nightCloud = vec3(0.12, 0.16, 0.32);
        vec3 cloudCol = mix(dayCloud, nightCloud, uIsNight);
        col = mix(col, cloudCol, cloudMask * mix(0.5, 0.35, uIsNight));
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const skyDome = new THREE.Mesh(skyGeo, skyMaterial);
scene.add(skyDome);

// --- Floating Ambient Plaza Particles (GLSL) ---
const PARTICLE_COUNT = 180;
const pPositions = new Float32Array(PARTICLE_COUNT * 3);
const pSeeds = new Float32Array(PARTICLE_COUNT);
for (let i = 0; i < PARTICLE_COUNT; i++) {
  pPositions[i * 3] = (Math.random() - 0.5) * 28;
  pPositions[i * 3 + 1] = 0.4 + Math.random() * 6.5;
  pPositions[i * 3 + 2] = (Math.random() - 0.5) * 28;
  pSeeds[i] = Math.random() * Math.PI * 2;
}
const particleGeo = new THREE.BufferGeometry();
particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeeds, 1));

const particleMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uTime: { value: 0 },
    uColorA: { value: new THREE.Color(0x3730A3) },
    uColorB: { value: new THREE.Color(0x059669) },
  },
  vertexShader: /* glsl */ `
    attribute float aSeed;
    uniform float uTime;
    varying float vAlpha;
    varying float vMix;
    void main() {
      vec3 pos = position;
      pos.y += sin(uTime * 0.6 + aSeed) * 0.35;
      pos.x += cos(uTime * 0.4 + aSeed * 1.3) * 0.25;
      vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
      gl_PointSize = (22.0 / -mvPos.z) * (0.7 + 0.3 * sin(uTime * 1.5 + aSeed));
      vAlpha = 0.35 + 0.35 * sin(uTime * 1.2 + aSeed * 2.0);
      vMix = fract(aSeed);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColorA;
    uniform vec3 uColorB;
    varying float vAlpha;
    varying float vMix;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float glow = smoothstep(0.5, 0.05, d);
      vec3 col = mix(uColorA, uColorB, vMix);
      gl_FragColor = vec4(col, glow * vAlpha);
    }
  `,
});
const ambientParticles = new THREE.Points(particleGeo, particleMat);
scene.add(ambientParticles);

// --- Breathing Central Pavilion Beacon Light ---
const centerGlowLight = new THREE.PointLight(0x38BDF8, 1.4, 18, 1.6);
centerGlowLight.position.set(0, 1.6, 0);
scene.add(centerGlowLight);

// --- Custom GLSL Shader 1: Architectural Plaza Ground Grid ---
const groundGeo = new THREE.PlaneGeometry(140, 140);
const groundMat = new THREE.ShaderMaterial({
  transparent: true,
  uniforms: {
    uGridColor: { value: new THREE.Color(0xCBD5E1) },
    uAccentColor: { value: new THREE.Color(0x3730A3) },
    uBgColor: { value: new THREE.Color(0xF1F5F9) },
  },
  vertexShader: /* glsl */ `
    varying vec3 vWorldPos;
    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vWorldPos;
    uniform vec3 uGridColor;
    uniform vec3 uAccentColor;
    uniform vec3 uBgColor;

    float gridLine(vec2 coord, float scale, float width) {
      vec2 p = coord / scale;
      vec2 grid = abs(fract(p - 0.5) - 0.5) / fwidth(p);
      float line = min(grid.x, grid.y);
      return 1.0 - min(line / width, 1.0);
    }

    void main() {
      float dist = length(vWorldPos.xz);
      float fade = 1.0 - smoothstep(14.0, 52.0, dist);

      float minor = gridLine(vWorldPos.xz, 1.0, 1.0) * 0.35;
      float major = gridLine(vWorldPos.xz, 5.0, 1.4) * 0.75;

      vec3 col = mix(uBgColor, uGridColor, minor);
      col = mix(col, uAccentColor, major * 0.25);

      gl_FragColor = vec4(col, fade * 0.9);
    }
  `,
});
const groundMesh = new THREE.Mesh(groundGeo, groundMat);
groundMesh.rotation.x = -Math.PI / 2;
groundMesh.position.y = -0.01;
scene.add(groundMesh);

// Shadow-receiving plane
const shadowPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(80, 80),
  new THREE.ShadowMaterial({ opacity: 0.14 })
);
shadowPlane.rotation.x = -Math.PI / 2;
shadowPlane.receiveShadow = true;
scene.add(shadowPlane);

// --- Custom GLSL Shader 2: Indigo Rim (Fresnel + Sunlit Architectural Shader) ---
const fresnelMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uIntensity: { value: 0.75 },
    uSunDir: { value: new THREE.Vector3(1, 1, 1).normalize() },
    uBaseColor: { value: new THREE.Color(0xFFFFFF) },
    uShadowColor: { value: new THREE.Color(0xCBD5E1) },
    uRimColor: { value: new THREE.Color(0x3730A3) }, // Plotos Royal Indigo
    uAccentColor: { value: new THREE.Color(0x059669) }, // Plotos Growth Emerald
  },
  vertexShader: /* glsl */ `
    varying vec3 vNormalWorld;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;

    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;
      vNormalWorld = normalize(mat3(modelMatrix) * normal);
      vViewDir = normalize(cameraPosition - worldPos.xyz);
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vNormalWorld;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;

    uniform float uTime;
    uniform float uIntensity;
    uniform vec3 uSunDir;
    uniform vec3 uBaseColor;
    uniform vec3 uShadowColor;
    uniform vec3 uRimColor;
    uniform vec3 uAccentColor;

    void main() {
      vec3 N = normalize(vNormalWorld);
      vec3 V = normalize(vViewDir);
      vec3 L = normalize(uSunDir);

      // Soft architectural diffuse
      float NdotL = dot(N, L) * 0.5 + 0.5;
      vec3 lit = mix(uShadowColor, uBaseColor, smoothstep(0.15, 0.85, NdotL));

      // Fresnel rim glow
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);
      float pulse = 0.85 + 0.15 * sin(uTime * 1.4 + vWorldPos.y * 0.5);
      vec3 rimCol = mix(uRimColor, uAccentColor, clamp(vWorldPos.y * 0.08, 0.0, 0.45));

      vec3 finalCol = lit + rimCol * fresnel * uIntensity * pulse;
      gl_FragColor = vec4(finalCol, 1.0);
    }
  `,
});

// --- Custom GLSL Shader 3: Blueprint / Hologram Scan Shader ---
const blueprintMaterial = new THREE.ShaderMaterial({
  transparent: true,
  side: THREE.DoubleSide,
  uniforms: {
    uTime: { value: 0 },
    uIntensity: { value: 0.75 },
    uPrimary: { value: new THREE.Color(0x3730A3) },
    uHighlight: { value: new THREE.Color(0x059669) },
    uFill: { value: new THREE.Color(0xEEF2FF) },
  },
  vertexShader: /* glsl */ `
    varying vec3 vNormalWorld;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;

    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;
      vNormalWorld = normalize(mat3(modelMatrix) * normal);
      vViewDir = normalize(cameraPosition - worldPos.xyz);
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vNormalWorld;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;

    uniform float uTime;
    uniform float uIntensity;
    uniform vec3 uPrimary;
    uniform vec3 uHighlight;
    uniform vec3 uFill;

    void main() {
      vec3 N = normalize(vNormalWorld);
      vec3 V = normalize(vViewDir);

      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.0);

      // Animated architectural scanline
      float scanPos = mod(uTime * 2.2, 16.0) - 2.0;
      float scanBand = exp(-abs(vWorldPos.y - scanPos) * 2.8);

      // Subtle elevation contour lines
      float contours = smoothstep(0.92, 0.98, abs(sin(vWorldPos.y * 6.0)));

      vec3 col = mix(uFill, uPrimary, clamp(fresnel * 1.15 + contours * 0.4, 0.0, 1.0));
      col = mix(col, uHighlight, scanBand * 0.85 * uIntensity);

      float alpha = clamp(0.28 + fresnel * 0.65 + scanBand * 0.45, 0.25, 0.96);
      gl_FragColor = vec4(col, alpha);
    }
  `,
});

updateSunPosition(Number(sunSlider.value));

// --- Load GLB Model ---
let pavilionRoot = null;
let artifactCube = null;
let artifactCubeBaseY = 0;
const originalMaterials = new Map();
const pavilionMeshes = [];
const neonMaterials = [];
let isNightMode = false;
let modelCenter = new THREE.Vector3(0, 2, 0);
let modelRadius = 10;

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

gltfLoader.load(
  './plotos_capstone_plaza_pavilion (1).glb',
  (gltf) => {
    pavilionRoot = gltf.scene;

    // Compute bounding box & normalize scale/position on the plaza
    const box = new THREE.Box3().setFromObject(pavilionRoot);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const targetSize = 14;
    const scale = targetSize / maxDim;
    pavilionRoot.scale.setScalar(scale);

    // Recompute box after scaling
    const scaledBox = new THREE.Box3().setFromObject(pavilionRoot);
    const center = scaledBox.getCenter(new THREE.Vector3());
    pavilionRoot.position.x -= center.x;
    pavilionRoot.position.z -= center.z;
    pavilionRoot.position.y -= scaledBox.min.y; // Sit flush on y = 0

    // Store original materials, enable shadows, & collect meshes for raycast collision
    pavilionRoot.updateMatrixWorld(true);
    pavilionRoot.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        originalMaterials.set(child.uuid, child.material);
        pavilionMeshes.push(child);

        // Collect accent/colored materials for night neon glow
        if (child.material && child.material.color) {
          const c = child.material.color;
          // Non-grayish / colored trim or glass
          const maxC = Math.max(c.r, c.g, c.b);
          const minC = Math.min(c.r, c.g, c.b);
          if (maxC - minC > 0.12 || child.material.transparent) {
            neonMaterials.push({
              mat: child.material,
              baseEmissive: child.material.emissive ? child.material.emissive.clone() : new THREE.Color(0x000000),
              baseIntensity: child.material.emissiveIntensity || 0,
              neonColor: c.clone(),
            });
          }
        }
      }
    });

    scene.add(pavilionRoot);

    artifactCube = gltf.scene.getObjectByName('Artifact_Cube');
    if (artifactCube) {
      artifactCubeBaseY = artifactCube.position.y;
    }

    // Update camera target
    const finalBox = new THREE.Box3().setFromObject(pavilionRoot);
    modelCenter = finalBox.getCenter(new THREE.Vector3());
    modelRadius = finalBox.getSize(new THREE.Vector3()).length() * 0.5;
    setCameraPreset('iso');

    // Update UI
    loadingOverlay.classList.add('hidden');
    statusPill.classList.remove('badge-neutral');
    statusPill.classList.add('badge-positive');
    statusText.textContent = 'GLB Ready';
  },
  (xhr) => {
    if (xhr.total > 0) {
      const pct = Math.round((xhr.loaded / xhr.total) * 100);
      loadingProgress.textContent = `${pct}%`;
    }
  },
  (err) => {
    console.error('Failed to load GLB:', err);
    loadingProgress.textContent = 'Failed to load GLB. Serve via HTTP server.';
    statusText.textContent = 'Load Error';
  }
);

// --- Exploration Mode Switching ---
function setExploreMode(mode) {
  exploreMode = mode;

  if (fpsControls.isLocked && mode !== 'fps') {
    fpsControls.unlock();
  }

  if (mode === 'orbit') {
    controls.enabled = true;
    characterGroup.visible = false;
    fpsCrosshair.classList.add('hidden');
    controlsHint.textContent = 'Drag to orbit · Scroll to zoom · Right-drag to pan';
    setCameraPreset('iso');
  } else if (mode === 'fps') {
    controls.enabled = false;
    characterGroup.visible = false;
    fpsCrosshair.classList.remove('hidden');
    camera.position.set(characterGroup.position.x, EYE_HEIGHT, characterGroup.position.z);
    camera.lookAt(modelCenter.x, EYE_HEIGHT, modelCenter.z);
    controlsHint.textContent = 'Click viewport to look · WASD to walk · Shift to sprint · Esc to unlock';
  } else if (mode === 'top') {
    controls.enabled = true;
    characterGroup.visible = true;
    fpsCrosshair.classList.add('hidden');
    controls.target.set(
      characterGroup.position.x,
      characterGroup.position.y + 0.4,
      characterGroup.position.z
    );
    camera.position.set(
      characterGroup.position.x,
      characterGroup.position.y + 4.5,
      characterGroup.position.z + 5.5
    );
    controls.update();
    controlsHint.textContent = 'WASD to move · Drag to rotate camera · Scroll to zoom · Space to jump';
  }
}

modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    modeButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    setExploreMode(btn.dataset.mode);
  });
});

// --- Time of Day Slider (06:00 Pagi -> 22:00 Malam) ---
function setTimeOfDay(hour) {
  const hh = Math.floor(hour);
  const mm = Math.round((hour - hh) * 60);
  const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  let label = 'Siang';
  if (hour < 10) label = 'Pagi';
  else if (hour >= 16 && hour < 18.5) label = 'Senja';
  else if (hour >= 18.5) label = 'Malam';
  timeVal.textContent = `${timeStr} · ${label}`;

  // Sun elevation arc (peaks at 12:00 = 75 deg, low at 06:00 & 18:00 = 8 deg)
  const dayProgress = Math.max(0, Math.min(1, (hour - 6) / 12));
  const elev = hour <= 18 ? 8 + Math.sin(dayProgress * Math.PI) * 67 : 12;
  updateSunPosition(elev);
  sunSlider.value = Math.round(elev);
  sunVal.textContent = `${Math.round(elev)}°`;

  // Color keyframes: Pagi (6), Siang (12), Senja (17.5), Malam (20+)
  const cZenith = new THREE.Color();
  const cMid = new THREE.Color();
  const cHorizon = new THREE.Color();
  const cSun = new THREE.Color();

  let nightFactor = 0;
  if (hour < 10) {
    const t = (hour - 6) / 4;
    cZenith.lerpColors(new THREE.Color(0x60A5FA), new THREE.Color(0x3B82F6), t);
    cMid.lerpColors(new THREE.Color(0xBAE6FD), new THREE.Color(0x93C5FD), t);
    cHorizon.lerpColors(new THREE.Color(0xFDE68A), new THREE.Color(0xE2E8F0), t);
    cSun.setHex(0xFEF3C7);
    sunLight.intensity = 2.0 + t * 0.6;
  } else if (hour < 16) {
    const t = (hour - 10) / 6;
    cZenith.lerpColors(new THREE.Color(0x3B82F6), new THREE.Color(0x312E81), t * 0.35);
    cMid.lerpColors(new THREE.Color(0x93C5FD), new THREE.Color(0xFDBA74), t * 0.4);
    cHorizon.lerpColors(new THREE.Color(0xE2E8F0), new THREE.Color(0xF1F5F9), t);
    cSun.setHex(0xFFFBEB);
    sunLight.intensity = 2.6;
  } else if (hour < 18.5) {
    const t = (hour - 16) / 2.5;
    cZenith.lerpColors(new THREE.Color(0x3B82F6), new THREE.Color(0x312E81), t);
    cMid.lerpColors(new THREE.Color(0x93C5FD), new THREE.Color(0xFB7185), t);
    cHorizon.lerpColors(new THREE.Color(0xE2E8F0), new THREE.Color(0xFDBA74), t);
    cSun.setHex(0xFEF08A);
    sunLight.intensity = 2.6 - t * 0.3;
  } else {
    nightFactor = Math.min(1, (hour - 18.5) / 1.5);
    cZenith.lerpColors(new THREE.Color(0x312E81), new THREE.Color(0x020617), nightFactor);
    cMid.lerpColors(new THREE.Color(0xFB7185), new THREE.Color(0x0F172A), nightFactor);
    cHorizon.lerpColors(new THREE.Color(0xFDBA74), new THREE.Color(0x1E1B4B), nightFactor);
    cSun.lerpColors(new THREE.Color(0xFEF08A), new THREE.Color(0xC7D2FE), nightFactor);
    sunLight.intensity = 2.3 - nightFactor * 1.15;
  }

  isNightMode = nightFactor > 0.4;
  skyMaterial.uniforms.uZenithColor.value.copy(cZenith);
  skyMaterial.uniforms.uMidColor.value.copy(cMid);
  skyMaterial.uniforms.uHorizonColor.value.copy(cHorizon);
  skyMaterial.uniforms.uSunColor.value.copy(cSun);
  skyMaterial.uniforms.uIsNight.value = nightFactor;

  scene.background.copy(cHorizon);
  scene.fog.color.copy(cHorizon);
  sunLight.color.copy(cSun);
  hemiLight.intensity = 1.0 - nightFactor * 0.35;

  // Sync ground plaza shader colors with time of day
  groundMat.uniforms.uBgColor.value.lerpColors(
    new THREE.Color(0xF1F5F9),
    new THREE.Color(0x0F172A),
    nightFactor
  );
  groundMat.uniforms.uGridColor.value.lerpColors(
    new THREE.Color(0xCBD5E1),
    new THREE.Color(0x1E293B),
    nightFactor
  );
  groundMat.uniforms.uAccentColor.value.lerpColors(
    new THREE.Color(0x3730A3),
    new THREE.Color(0x38BDF8),
    nightFactor
  );
}

timeSlider.addEventListener('input', (e) => {
  setTimeOfDay(parseFloat(e.target.value));
});
setTimeOfDay(parseFloat(timeSlider.value));

// --- Shader Mode Switching ---
function applyShaderMode(mode) {
  if (!pavilionRoot) return;
  pavilionRoot.traverse((child) => {
    if (!child.isMesh) return;
    if (mode === 'pbr') {
      child.material = originalMaterials.get(child.uuid);
    } else if (mode === 'fresnel') {
      child.material = fresnelMaterial;
    } else if (mode === 'blueprint') {
      child.material = blueprintMaterial;
    }
  });
}

shaderButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    shaderButtons.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    applyShaderMode(btn.dataset.shader);
  });
});

intensitySlider.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  intensityVal.textContent = val.toFixed(2);
  fresnelMaterial.uniforms.uIntensity.value = val;
  blueprintMaterial.uniforms.uIntensity.value = val;
});

sunSlider.addEventListener('input', (e) => {
  const deg = parseInt(e.target.value, 10);
  sunVal.textContent = `${deg}°`;
  updateSunPosition(deg);
});

// --- Camera Presets ---
function setCameraPreset(preset) {
  const r = Math.max(modelRadius, 8);
  controls.target.copy(modelCenter);

  if (preset === 'iso') {
    camera.position.set(modelCenter.x + r * 1.15, modelCenter.y + r * 0.75, modelCenter.z + r * 1.25);
  } else if (preset === 'front') {
    camera.position.set(modelCenter.x, modelCenter.y + r * 0.35, modelCenter.z + r * 1.6);
  } else if (preset === 'top') {
    camera.position.set(modelCenter.x, modelCenter.y + r * 1.9, modelCenter.z + 0.01);
  } else if (preset === 'detail') {
    camera.position.set(modelCenter.x + r * 0.55, modelCenter.y + r * 0.25, modelCenter.z + r * 0.65);
  }
  controls.update();
}

camButtons.forEach((btn) => {
  btn.addEventListener('click', () => setCameraPreset(btn.dataset.cam));
});

resetCamBtn.addEventListener('click', () => setCameraPreset('iso'));

autoRotateToggle.addEventListener('change', (e) => {
  controls.autoRotate = e.target.checked;
  controls.autoRotateSpeed = 1.2;
});

// --- Resize Handler ---
window.addEventListener('resize', () => {
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
});

// --- Render Loop ---
const clock = new THREE.Clock();
const moveVec = new THREE.Vector3();
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();

const raycaster = new THREE.Raycaster();
const rayOrigin = new THREE.Vector3();
const rayDir = new THREE.Vector3();
const COLLISION_DIST = 0.25;
const PLAZA_LIMIT = 45;

function collidesWithBuilding(x, z, dx, dz) {
  if (Math.abs(x) > PLAZA_LIMIT || Math.abs(z) > PLAZA_LIMIT) {
    return true;
  }
  if (pavilionMeshes.length === 0) return false;

  rayDir.set(dx, 0, dz).normalize();
  raycaster.far = COLLISION_DIST;

  // Check at waist height and chest height relative to character's current Y (so jumping clears low obstacles)
  const baseY = characterGroup.position.y;
  const heights = [baseY + 0.25, baseY + 0.48];
  for (let h = 0; h < heights.length; h++) {
    rayOrigin.set(x - dx, heights[h], z - dz);
    raycaster.set(rayOrigin, rayDir);
    const hits = raycaster.intersectObjects(pavilionMeshes, false);
    if (hits.length > 0 && hits[0].distance < COLLISION_DIST) {
      return true;
    }
  }
  return false;
}

function moveWithCollision(dx, dz) {
  const curX = characterGroup.position.x;
  const curZ = characterGroup.position.z;

  let nextX = curX;
  let nextZ = curZ;

  if (dx !== 0 && !collidesWithBuilding(curX + dx, curZ, dx, 0)) {
    nextX = curX + dx;
  }
  if (dz !== 0 && !collidesWithBuilding(nextX, curZ + dz, 0, dz)) {
    nextZ = curZ + dz;
  }

  characterGroup.position.x = nextX;
  characterGroup.position.z = nextZ;
}

const downRayOrigin = new THREE.Vector3();
const downDir = new THREE.Vector3(0, -1, 0);

function getGroundHeight(x, z, currentY) {
  if (pavilionMeshes.length === 0) return 0;
  downRayOrigin.set(x, currentY + 0.6, z);
  raycaster.far = 5.0;
  raycaster.set(downRayOrigin, downDir);
  const hits = raycaster.intersectObjects(pavilionMeshes, false);
  if (hits.length > 0) {
    return hits[0].point.y;
  }
  return 0;
}

function updateCharacterMovement(dt) {
  const groundY = getGroundHeight(
    characterGroup.position.x,
    characterGroup.position.z,
    characterGroup.position.y
  );

  // Vertical jump & gravity physics
  if (!isGrounded || characterGroup.position.y > groundY) {
    velocityY += GRAVITY * dt;
    characterGroup.position.y += velocityY * dt;
    if (characterGroup.position.y <= groundY) {
      characterGroup.position.y = groundY;
      velocityY = 0;
      isGrounded = true;
    }
  } else {
    // Snap smoothly to stairs / raised plaza
    characterGroup.position.y = groundY;
  }

  const speed = keys.shift ? 5.0 : 2.5;
  const moveZ = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
  const moveX = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);

  if (moveZ !== 0 || moveX !== 0) {
    camera.getWorldDirection(forwardVec);
    forwardVec.y = 0;
    forwardVec.normalize();
    rightVec.crossVectors(forwardVec, camera.up).normalize();

    moveVec
      .set(0, 0, 0)
      .addScaledVector(forwardVec, moveZ)
      .addScaledVector(rightVec, moveX)
      .normalize()
      .multiplyScalar(speed * dt);

    const prevX = characterGroup.position.x;
    const prevZ = characterGroup.position.z;
    moveWithCollision(moveVec.x, moveVec.z);
    const actualDx = characterGroup.position.x - prevX;
    const actualDz = characterGroup.position.z - prevZ;

    if (exploreMode === 'top') {
      // Shift camera with character so OrbitControls stays centered on character
      camera.position.x += actualDx;
      camera.position.z += actualDz;
      // Rotate character toward movement direction
      const targetAngle = Math.atan2(-moveVec.x, -moveVec.z);
      characterGroup.rotation.y = targetAngle;
    }
  }

  if (exploreMode === 'fps') {
    camera.position.set(
      characterGroup.position.x,
      characterGroup.position.y + EYE_HEIGHT,
      characterGroup.position.z
    );
  } else if (exploreMode === 'top') {
    controls.target.set(
      characterGroup.position.x,
      characterGroup.position.y + 0.4,
      characterGroup.position.z
    );
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  fresnelMaterial.uniforms.uTime.value = elapsed;
  blueprintMaterial.uniforms.uTime.value = elapsed;
  skyMaterial.uniforms.uTime.value = elapsed;
  particleMat.uniforms.uTime.value = elapsed;

  const baseGlow = isNightMode ? 2.8 : 1.0;
  centerGlowLight.intensity = baseGlow + Math.sin(elapsed * 2.0) * 0.55;

  if (artifactCube) {
    artifactCube.rotation.y += dt * 0.5;
    artifactCube.position.y = artifactCubeBaseY + Math.sin(elapsed * 1.2) * 0.12;
  }

  if (exploreMode === 'fps' || exploreMode === 'top') {
    updateCharacterMovement(dt);
  }

  if (exploreMode === 'top' || exploreMode === 'orbit') {
    controls.update();
  }

  renderer.render(scene, camera);
}
animate();
