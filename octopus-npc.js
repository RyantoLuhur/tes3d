import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* -------------------------------------------------------------------------
   Octopus toy — living floating companion
   -------------------------------------------------------------------------
   The GLB is a single mesh (no skeleton, no clips), so everything here is
   procedural and cheap:
     · sine-wave hover + squash/stretch + gentle tilt
     · vertex-shader tentacle sway (independent phase per tentacle, derived
       from each vertex's radial angle so it never looks synchronised)
     · tentacles trail behind the body and react to vertical motion
     · random curiosity turns, excited bounces and slow little spins
     · soft follow around the player, clamped to a leash near spawn
   The texture/material/UVs are untouched, so the original toy look survives.
   ------------------------------------------------------------------------- */

const TARGET_HEIGHT = 0.62;      // how tall the toy reads in world units
const HOVER_BASE = 0.42;         // resting gap under the body centre
const FOLLOW_DISTANCE = 1.7;     // comfortable trailing distance from player
const LEASH_RADIUS = 5.0;        // it never wanders far from its spawn spot

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function createOctopusNPC({
  scene,
  anchor,
  groundY,
  getPlayer,
}) {
  const group = new THREE.Group();
  group.name = 'OctopusNPC';
  group.position.set(anchor.x, groundY + HOVER_BASE, anchor.z);
  scene.add(group);

  const yawGroup = new THREE.Group();
  const tiltGroup = new THREE.Group();
  const squashGroup = new THREE.Group();
  const normGroup = new THREE.Group();
  group.add(yawGroup);
  yawGroup.add(tiltGroup);
  tiltGroup.add(squashGroup);
  squashGroup.add(normGroup);

  // Soft contact shadow that shrinks/fades as the toy floats higher.
  const shadow = createSoftShadow();
  shadow.position.set(anchor.x, groundY + 0.02, anchor.z);
  scene.add(shadow);

  const uniforms = {
    uTime: { value: 0 },
    uTrailDir: { value: new THREE.Vector2(0, 0) },
    uTrail: { value: 0 },
    uBob: { value: 0 },
  };

  let mesh = null;
  let mat = null;
  let baseScale = 1;
  let ready = false;
  let disposed = false;

  const home = new THREE.Vector2(anchor.x, anchor.z);
  const playerPos = new THREE.Vector2(anchor.x, anchor.z);

  // Live state ---------------------------------------------------------------
  const vel = new THREE.Vector2(0, 0); // horizontal velocity (world xz)
  const pos = new THREE.Vector2(anchor.x, anchor.z);
  let hoverY = groundY + HOVER_BASE;
  let bounceVel = 0;
  let bounceY = 0;
  let facing = 0;          // smoothed yaw
  let curiosity = 0;       // extra yaw from looking around
  let curiosityTarget = 0;
  let spinOffset = 0;
  let spinTime = -1;
  let squash = 0;

  // Personality timers (seconds) ---------------------------------------------
  let lookTimer = rand(2.2, 5.0);
  let spinTimer = rand(9, 18);
  let bounceTimer = rand(4, 9);

  function triggerBounce(strength = 1) {
    bounceVel += 2.6 * strength;
  }

  function triggerSpin() {
    // Only queue a spin while no other spin is running.
    if (spinTime < 0) spinTime = 0;
  }

  const loader = new GLTFLoader();
  loader.load(
    './Octopus_toy.glb',
    (gltf) => {
      if (disposed) return;
      gltf.scene.traverse((child) => {
        if (!child.isMesh) return;
        mesh = child;
        mat = child.material;
        child.castShadow = false;
        child.receiveShadow = false;
        child.frustumCulled = false; // shader wobble can push tips out of bounds
      });
      if (!mesh) return;

      // Normalise size and centre the body on the group origin.
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox;
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      baseScale = TARGET_HEIGHT / Math.max(size.y, 0.001);
      normGroup.scale.setScalar(baseScale);
      mesh.position.set(-center.x, -center.y, -center.z);

      injectShaders(mat, uniforms);
      normGroup.add(mesh);
      ready = true;
    },
    undefined,
    (err) => {
      console.warn('Octopus NPC failed to load', err);
    }
  );

  function update(elapsed, dt) {
    uniforms.uTime.value = elapsed;

    const player = getPlayer ? getPlayer() : null;
    if (player) playerPos.set(player.x, player.z);

    // --- choose a target spot ------------------------------------------------
    // Idle drift uses two slow, incommensurate sines so it never loops neatly.
    const driftX = Math.sin(elapsed * 0.31 + 1.7) * 0.5 + Math.sin(elapsed * 0.17) * 0.28;
    const driftZ = Math.cos(elapsed * 0.24 + 0.4) * 0.46 + Math.cos(elapsed * 0.13 + 2.1) * 0.24;

    let targetX = home.x + driftX;
    let targetZ = home.y + driftZ;

    if (player) {
      const toPlayer = new THREE.Vector2(
        playerPos.x - pos.x,
        playerPos.y - pos.y
      );
      const dist = Math.max(toPlayer.length(), 0.001);
      const playerFromHome = playerPos.distanceTo(home);

      // Stay engaged with the player while they're around the plaza. The
      // target sits one comfortable gap away, so the toy both follows and
      // politely backs off if the avatar walks into it.
      if (playerFromHome < LEASH_RADIUS + 3.0) {
        toPlayer.multiplyScalar(1 / dist);
        let fx = playerPos.x - toPlayer.x * FOLLOW_DISTANCE;
        let fz = playerPos.y - toPlayer.y * FOLLOW_DISTANCE;
        // Keep the follow point inside the octopus's home playground.
        const off = new THREE.Vector2(fx - home.x, fz - home.y);
        if (off.length() > LEASH_RADIUS) {
          off.setLength(LEASH_RADIUS);
          fx = home.x + off.x;
          fz = home.y + off.y;
        }
        // A little orbit around the avatar keeps it from parking robotically.
        const orbit = Math.min(dist, 3.0) * 0.16;
        targetX = fx + Math.cos(elapsed * 0.9) * orbit;
        targetZ = fz + Math.sin(elapsed * 0.9) * orbit;
      }
    }

    // --- smooth spring movement ---------------------------------------------
    const stiff = 2.6;
    const damping = 2.4;
    vel.x += (targetX - pos.x) * stiff * dt - vel.x * damping * dt;
    vel.y += (targetZ - pos.y) * stiff * dt - vel.y * damping * dt;
    const speed = vel.length();
    const maxSpeed = 2.4;
    if (speed > maxSpeed) vel.multiplyScalar(maxSpeed / speed);
    pos.x += vel.x * dt;
    pos.y += vel.y * dt;

    group.position.x = pos.x;
    group.position.z = pos.y;

    // --- personality timers --------------------------------------------------
    lookTimer -= dt;
    if (lookTimer <= 0) {
      lookTimer = rand(2.4, 5.6);
      curiosityTarget = rand(-0.85, 0.85);
    }
    curiosity = damp(curiosity, curiosityTarget, 2.0, dt);
    if (Math.abs(curiosity - curiosityTarget) < 0.05) curiosityTarget *= 0.6;

    bounceTimer -= dt;
    if (bounceTimer <= 0) {
      bounceTimer = rand(5, 11);
      if (Math.random() < 0.6) triggerBounce(rand(0.6, 1.2));
    }

    spinTimer -= dt;
    if (spinTimer <= 0) {
      spinTimer = rand(12, 24);
      if (Math.random() < 0.55) triggerSpin();
    }

    // --- vertical hover + bounce --------------------------------------------
    const breathe = Math.sin(elapsed * 1.35) * 0.055 + Math.sin(elapsed * 0.61 + 1.2) * 0.035;
    // Springy bounce: excited little hops that settle naturally.
    bounceVel += -34 * bounceY * dt - 7.5 * bounceVel * dt;
    bounceY += bounceVel * dt;
    if (bounceY < -0.06) { bounceY = -0.06; bounceVel = Math.abs(bounceVel) * 0.2; }

    const targetHover = groundY + HOVER_BASE + breathe + bounceY;
    hoverY = damp(hoverY, targetHover, 6.5, dt);
    group.position.y = hoverY;

    // Vertical speed feeds the tentacle reaction and the squash/stretch.
    const verticalSpeed = (bounceY * 1.0) + (Math.cos(elapsed * 1.35) * 0.05);
    const targetSquash = THREE.MathUtils.clamp(verticalSpeed * 1.8, -0.16, 0.18);
    squash = damp(squash, targetSquash, 9, dt);

    // --- spin ----------------------------------------------------------------
    if (spinTime >= 0) {
      spinTime += dt;
      const dur = 0.95;
      const t = Math.min(1, spinTime / dur);
      spinOffset = Math.PI * 2 * easeOutCubic(t);
      if (t >= 1) {
        spinTime = -1;
        spinOffset = 0;
      }
    }

    // --- facing + tilt -------------------------------------------------------
    // Look toward the player when close, otherwise wander with curiosity.
    // The toy's painted face points down local -Z, so add π when aiming its
    // "forward" axis at a world direction.
    let wantYaw = curiosity;
    if (player) {
      const dx = playerPos.x - pos.x;
      const dz = playerPos.y - pos.y;
      if (dx * dx + dz * dz > 2.2 * 2.2) {
        wantYaw = Math.atan2(-dx, -dz) + curiosity * 0.4;
      }
    }
    // Facing should lag slightly behind motion for a soft, floaty feel.
    if (speed > 0.12) {
      const moveYaw = Math.atan2(-vel.x, -vel.y);
      wantYaw = wantYaw * 0.35 + moveYaw * 0.65;
    }
    facing = dampAngle(facing, wantYaw, 2.2, dt);
    yawGroup.rotation.y = facing + spinOffset;

    // Tilt into the movement direction (in world space, applied inside yaw).
    const localVX = Math.cos(-facing) * vel.x - Math.sin(-facing) * vel.y;
    const localVZ = Math.sin(-facing) * vel.x + Math.cos(-facing) * vel.y;
    const tiltX = THREE.MathUtils.clamp(-localVZ * 0.09, -0.16, 0.16);
    const tiltZ = THREE.MathUtils.clamp(localVX * 0.09, -0.16, 0.16);
    const wobble = Math.sin(elapsed * 0.8) * 0.035;
    tiltGroup.rotation.x = damp(tiltGroup.rotation.x, tiltX + wobble, 4, dt);
    tiltGroup.rotation.z = damp(tiltGroup.rotation.z, tiltZ + Math.cos(elapsed * 0.7) * 0.03, 4, dt);

    // --- squash & stretch ----------------------------------------------------
    const sy = 1 + squash;
    const sxz = 1 - squash * 0.45;
    squashGroup.scale.set(sxz, sy, sxz);

    // --- tentacle shader react ----------------------------------------------
    const invYaw = -yawGroup.rotation.y;
    const tx = Math.cos(invYaw) * vel.x - Math.sin(invYaw) * vel.y;
    const tz = Math.sin(invYaw) * vel.x + Math.cos(invYaw) * vel.y;
    uniforms.uTrailDir.value.set(tx, tz);
    uniforms.uTrail.value = damp(uniforms.uTrail.value, Math.min(1, speed / maxSpeed), 5, dt);
    uniforms.uBob.value = damp(uniforms.uBob.value, verticalSpeed * 2.5, 6, dt);

    // --- contact shadow ------------------------------------------------------
    const heightFactor = THREE.MathUtils.clamp(
      (hoverY - groundY) / (HOVER_BASE + 0.5),
      0.35,
      1.4
    );
    shadow.position.x = pos.x;
    shadow.position.z = pos.y;
    shadow.scale.setScalar(1.15 * heightFactor);
    shadow.material.opacity = 0.34 / heightFactor;

    if (ready && mesh) {
      // Keep the shader's uTime alive even when the tab was throttled.
      uniforms.uTime.value = elapsed;
    }
  }

  function setAnchor(x, z) {
    home.set(x, z);
  }

  function dispose() {
    disposed = true;
    scene.remove(group);
    scene.remove(shadow);
    shadow.geometry.dispose();
    shadow.material.map?.dispose();
    shadow.material.dispose();
    if (mesh) {
      mesh.geometry.dispose();
      mat?.dispose();
      mat?.map?.dispose();
    }
  }

  return {
    group,
    update,
    setAnchor,
    dispose,
    triggerSpin,
    triggerBounce,
    get ready() { return ready; },
  };
}

/* ------------------------------------------------------------------------- */
/* Shader injection                                                          */
/* ------------------------------------------------------------------------- */

function injectShaders(mat, uniforms) {
  if (!mat || mat.userData.octoInjected) return;
  mat.userData.octoInjected = true;

  // The toy is a closed, smooth surface: keep its original PBR look, just
  // soften the roughness a touch so it reads like jelly rather than plastic.
  if ('roughness' in mat) {
    mat.roughness = Math.min(mat.roughness ?? 1, 0.72);
    mat.metalness = 0;
  }
  if (mat.map) mat.map.anisotropy = 4;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform vec2 uTrailDir;
         uniform float uTrail;
         uniform float uBob;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         {
           // Tentacle mask: 0 on the head, 1 toward the tips. The head sphere
           // sits above y ≈ 0.3, so everything below that fades in smoothly.
           float tw = smoothstep(0.30, -0.95, transformed.y);
           tw = pow(tw, 1.35);

           float ang = atan(transformed.z, transformed.x);
           float seed = sin(transformed.x * 2.7 + transformed.z * 3.1);
           float ph = ang * 2.0 + seed * 0.9;

           // Three incommensurate waves = independent, non-robotic wiggle.
           float wig = sin(uTime * 1.55 + ph) * 0.085
                     + sin(uTime * 0.87 + ph * 1.7 + 1.3) * 0.065
                     + sin(uTime * 2.65 + ph * 0.6) * 0.022;

           vec2 radial = normalize(transformed.xz + vec2(0.0001));
           transformed.x += radial.x * wig * tw;
           transformed.z += radial.y * wig * tw;

           // Trail behind horizontal motion (uTrailDir points along velocity).
           transformed.x -= uTrailDir.x * uTrail * tw * tw * 0.22;
           transformed.z -= uTrailDir.y * uTrail * tw * tw * 0.22;

           // Drag tips with vertical bob + stretch along the tentacle.
           transformed.y += (uBob * 0.035 + sin(uTime * 1.1 + ph) * 0.018) * tw;
           float stretch = 1.0 + sin(uTime * 0.7 + ph * 0.5) * 0.05 * tw;
           transformed.y = -0.08 + (transformed.y + 0.08) * stretch;
         }`
      );
  };
  mat.needsUpdate = true;
}

/* ------------------------------------------------------------------------- */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------- */

function createSoftShadow() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(28, 16, 40, 0.55)');
  g.addColorStop(0.55, 'rgba(28, 16, 40, 0.28)');
  g.addColorStop(1, 'rgba(28, 16, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;
  return mesh;
}

function dampAngle(current, target, lambda, dt) {
  let delta = target - current;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * (1 - Math.exp(-lambda * dt));
}
