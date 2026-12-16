import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface StudioContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  startLoop: (onFrame: (dt: number, elapsed: number) => void) => void;
  dispose: () => void;
}

export function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createStudioScene(
  mountEl: HTMLElement,
  opts: {
    fov?: number;
    near?: number;
    far?: number;
    bgColor: number;
    fogNear?: number;
    fogFar?: number;
    fogDensity?: number;
    exposure?: number;
    testId?: string;
  },
): StudioContext {
  const isSoftwareGl = detectSoftwareWebGL();
  const width = Math.max(640, mountEl.clientWidth || window.innerWidth);
  const height = Math.max(400, mountEl.clientHeight || window.innerHeight);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(opts.bgColor);
  if (typeof opts.fogDensity === 'number') {
    scene.fog = new THREE.FogExp2(opts.bgColor, opts.fogDensity);
  } else if (typeof opts.fogNear === 'number' && typeof opts.fogFar === 'number') {
    scene.fog = new THREE.Fog(opts.bgColor, opts.fogNear, opts.fogFar);
  }

  const camera = new THREE.PerspectiveCamera(
    opts.fov ?? 52,
    width / height,
    opts.near ?? 0.1,
    opts.far ?? 320,
  );

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = opts.exposure ?? 1.1;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const domEl = renderer.domElement;
  domEl.style.width = '100%';
  domEl.style.height = '100%';
  domEl.style.display = 'block';
  if (opts.testId) {
    domEl.setAttribute('data-testid', opts.testId);
  }

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  domEl.addEventListener('webglcontextlost', onContextLost, false);

  mountEl.innerHTML = '';
  mountEl.appendChild(domEl);

  // Mandatory studio PMREM environment on every device
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();
  pmremGenerator.dispose();

  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  const resize = () => {
    const rect = mountEl.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(mountEl);

  let rafId = 0;
  let timeoutId = 0;
  let disposed = false;

  function afterDraw(cb: () => void) {
    if (disposed) return;
    const gl = renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        timeoutId = window.setTimeout(cb, 80);
      }
    };
    timeoutId = window.setTimeout(poll, 5);
  }

  const startLoop = (onFrame: (dt: number, elapsed: number) => void) => {
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let lastTime = performance.now();
    let elapsed = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.max(0, (now - lastTime) / 1000);
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      elapsed += dt;

      onFrame(dt, elapsed);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      tick();
    } else {
      rafId = requestAnimationFrame(tick);
    }
  };

  const dispose = () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    clearTimeout(timeoutId);
    ro.disconnect();
    domEl.removeEventListener('webglcontextlost', onContextLost);

    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh || obj instanceof THREE.Line) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (!mat) continue;
          const anyMat = mat as unknown as Record<string, unknown>;
          for (const key of ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'emissiveMap']) {
            const tex = anyMat[key];
            if (tex && tex instanceof THREE.Texture) {
              tex.dispose();
            }
          }
          mat.dispose();
        }
      }
    });
    envTarget.dispose();
    renderer.dispose();
    if (domEl.parentNode === mountEl) {
      mountEl.removeChild(domEl);
    }
  };

  return {
    scene,
    camera,
    renderer,
    isSoftwareGl,
    maxAnisotropy,
    startLoop,
    dispose,
  };
}

// ============================================================
// Procedural Canvas Textures (Zero 404 Dependencies)
// ============================================================

export function createWoodPlankTexture(
  maxAnisotropy: number,
  baseHex = '#d98a3c',
  grainHex = '#9c521b',
  planks = 8,
  repeatX = 1,
  repeatY = 4,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const plankW = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const shade = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    ctx.fillStyle = shade;
    ctx.fillRect(i * plankW, 0, plankW, 512);

    ctx.strokeStyle = grainHex;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(i * plankW, 0);
    ctx.lineTo(i * plankW, 512);
    ctx.stroke();

    // Subtle wood grain streaks
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 1;
    for (let g = 0; g < 6; g++) {
      const gx = i * plankW + ((g + 0.5) / 6) * plankW;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(gx + 3, 170, gx - 3, 340, gx, 512);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTurfTexture(
  maxAnisotropy: number,
  colorA = '#15803d',
  colorB = '#16a34a',
  stripes = 8,
  repeatX = 1,
  repeatY = 2,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const stripeH = 512 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(0, i * stripeH, 512, stripeH);
  }
  // Fine grass noise flecks
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect((i * 73) % 512, (i * 137) % 512, 2, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSoccerBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#0f172a';
  const centers = [
    [64, 64], [192, 64], [320, 64], [448, 64],
    [128, 128], [256, 128], [384, 128],
    [64, 192], [192, 192], [320, 192], [448, 192],
  ];
  for (const [cx, cy] of centers) {
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * 24;
      const y = cy + Math.sin(a) * 24;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBasketballTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle pebble dots
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let i = 0; i < 1400; i++) {
    ctx.fillRect((i * 53) % 512, (i * 97) % 256, 2, 2);
  }

  ctx.strokeStyle = '#1c0f06';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(384, 0);
  ctx.lineTo(384, 256);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(128, 128, 86, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(384, 128, 86, Math.PI * 0.55, Math.PI * 1.45);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRadialShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadow(
  radius = 0.6,
  opacity = 0.42,
  texture?: THREE.CanvasTexture,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: texture ?? createRadialShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const geo = new THREE.CircleGeometry(radius, 20);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.015;
  return mesh;
}

// ============================================================
// Composite 3D Procedural Models (3-12 Distinct Parts)
// ============================================================

export function createCompositeCharacter(
  colorHex: string,
  options?: { withRacket?: boolean; sport?: 'tennis' | 'badminton'; withGloves?: boolean },
): { group: THREE.Group; armPivot: THREE.Group } {
  const group = new THREE.Group();
  const jerseyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.65, metalness: 0.08 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.55, metalness: 0.02 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.15 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.78, metalness: 0.1 });

  // 1-2. Left & Right Shoes (bottom-center grounded at y=0)
  const shoeGeo = new THREE.BoxGeometry(0.24, 0.14, 0.36);
  const leftShoe = new THREE.Mesh(shoeGeo, darkMat);
  leftShoe.position.set(-0.2, 0.07, 0.04);
  leftShoe.castShadow = true;
  const rightShoe = new THREE.Mesh(shoeGeo, darkMat);
  rightShoe.position.set(0.2, 0.07, 0.04);
  rightShoe.castShadow = true;
  group.add(leftShoe, rightShoe);

  // 3-4. Legs
  const legGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.52, 10);
  const leftLeg = new THREE.Mesh(legGeo, darkMat);
  leftLeg.position.set(-0.18, 0.38, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, darkMat);
  rightLeg.position.set(0.18, 0.38, 0);
  rightLeg.castShadow = true;
  group.add(leftLeg, rightLeg);

  // 5. Primary silhouette: Torso jersey
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.68, 14), jerseyMat);
  torso.position.y = 0.96;
  torso.castShadow = true;
  group.add(torso);

  // 6. Collar / Shoulder Stripe Accent
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.045, 8, 18), trimMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.y = 1.24;
  group.add(stripe);

  // 7. Head + 8. Cap/Headband
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), skinMat);
  head.position.y = 1.54;
  head.castShadow = true;
  group.add(head);

  const headband = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.038, 8, 18), jerseyMat);
  headband.rotation.x = Math.PI / 2;
  headband.position.y = 1.62;
  group.add(headband);

  // 9. Visor eyes
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.14), darkMat);
  visor.position.set(0, 1.56, 0.18);
  group.add(visor);

  // 10. Left Arm (optional goalie glove)
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.42, 4, 8), skinMat);
  leftArm.position.set(-0.38, 1.04, 0.05);
  leftArm.rotation.z = options?.withGloves ? 0.65 : 0.25;
  group.add(leftArm);

  if (options?.withGloves) {
    const gloveGeo = new THREE.SphereGeometry(0.14, 12, 10);
    const lGlove = new THREE.Mesh(gloveGeo, trimMat);
    lGlove.position.set(-0.56, 1.24, 0.12);
    group.add(lGlove);
  }

  // 11. Right Arm Pivot (for swinging racket or goalie glove)
  const armPivot = new THREE.Group();
  armPivot.position.set(0.36, 1.18, 0.04);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.42, 4, 8), skinMat);
  rightArm.position.set(0.08, -0.14, 0.1);
  rightArm.rotation.x = -0.6;
  armPivot.add(rightArm);

  if (options?.withGloves) {
    const rGlove = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), trimMat);
    rGlove.position.set(0.18, 0.06, 0.2);
    armPivot.add(rGlove);
  }

  if (options?.withRacket) {
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.028, 0.65, 8),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.7 }),
    );
    shaft.position.set(0.12, 0.15, 0.34);
    shaft.rotation.x = 0.35;
    armPivot.add(shaft);

    const frame = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.028, 8, 22),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.55 }),
    );
    frame.scale.set(0.86, 1.15, 1);
    frame.position.set(0.12, 0.58, 0.5);
    frame.rotation.x = 0.35;
    armPivot.add(frame);

    const strings = new THREE.Mesh(
      new THREE.CircleGeometry(0.21, 18),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        roughness: 0.8,
      }),
    );
    strings.scale.set(0.86, 1.15, 1);
    strings.position.copy(frame.position);
    strings.rotation.copy(frame.rotation);
    armPivot.add(strings);
  }

  group.add(armPivot);
  return { group, armPivot };
}

export function createPineTreeInstanced(
  scene: THREE.Scene,
  positions: { x: number; y: number; z: number; scale?: number }[],
): void {
  if (positions.length === 0) return;

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 1.8, 7);
  trunkGeo.translate(0, 0.9, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9, metalness: 0.02 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  trunks.castShadow = true;
  trunks.receiveShadow = true;

  const tier1Geo = new THREE.ConeGeometry(1.5, 2.4, 8);
  tier1Geo.translate(0, 2.4, 0);
  const tier2Geo = new THREE.ConeGeometry(1.15, 2.1, 8);
  tier2Geo.translate(0, 3.6, 0);
  const foliageMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0.02 });
  const tier1 = new THREE.InstancedMesh(tier1Geo, foliageMat, positions.length);
  const tier2 = new THREE.InstancedMesh(tier2Geo, foliageMat, positions.length);
  tier1.castShadow = true;
  tier2.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  positions.forEach((p, idx) => {
    const s = p.scale ?? 0.85 + ((idx * 37) % 30) / 100;
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, (idx * 1.1) % (Math.PI * 2), 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    tier1.setMatrixAt(idx, dummy.matrix);
    tier2.setMatrixAt(idx, dummy.matrix);

    const tint = 0.88 + ((idx * 19) % 24) / 100;
    color.setRGB(0.09 * tint, 0.45 * tint, 0.21 * tint);
    tier1.setColorAt(idx, color);
    color.setRGB(0.11 * tint, 0.54 * tint, 0.26 * tint);
    tier2.setColorAt(idx, color);
  });

  trunks.instanceMatrix.needsUpdate = true;
  tier1.instanceMatrix.needsUpdate = true;
  tier2.instanceMatrix.needsUpdate = true;
  if (tier1.instanceColor) tier1.instanceColor.needsUpdate = true;
  if (tier2.instanceColor) tier2.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  tier1.computeBoundingSphere();
  tier2.computeBoundingSphere();
  scene.add(trunks, tier1, tier2);
}

// Zero-GC Instanced Particle Burst Pool
export interface ParticlePool {
  burst: (x: number, y: number, z: number, colorHex: string, count: number, speed?: number) => void;
  update: (dt: number) => void;
}

export function createParticlePool(scene: THREE.Scene, maxCount = 120): ParticlePool {
  const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.35,
    metalness: 0.1,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
  mesh.frustumCulled = false;

  const active = new Uint8Array(maxCount);
  const pos = new Float32Array(maxCount * 3);
  const vel = new Float32Array(maxCount * 3);
  const life = new Float32Array(maxCount);
  const maxLife = new Float32Array(maxCount);

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  dummy.scale.setScalar(0);
  dummy.updateMatrix();
  for (let i = 0; i < maxCount; i++) {
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, tmpColor.set('#fde047'));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);

  const burst = (x: number, y: number, z: number, colorHex: string, count: number, speed = 6.5) => {
    let spawned = 0;
    tmpColor.set(colorHex);
    for (let i = 0; i < maxCount && spawned < count; i++) {
      if (active[i] === 0) {
        active[i] = 1;
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
        const theta = Math.random() * Math.PI * 2;
        const up = 0.35 + Math.random() * 0.85;
        const s = speed * (0.5 + Math.random() * 0.7);
        vel[i * 3] = Math.cos(theta) * s;
        vel[i * 3 + 1] = up * s;
        vel[i * 3 + 2] = Math.sin(theta) * s;
        life[i] = 0;
        maxLife[i] = 0.45 + Math.random() * 0.4;
        mesh.setColorAt(i, tmpColor);
        spawned++;
      }
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  const update = (dt: number) => {
    let dirty = false;
    for (let i = 0; i < maxCount; i++) {
      if (active[i] === 0) continue;
      dirty = true;
      life[i] += dt;
      if (life[i] >= maxLife[i]) {
        active[i] = 0;
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      } else {
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        vel[i * 3 + 1] -= 13 * dt;
        const s = Math.max(0.05, 1 - life[i] / maxLife[i]);
        dummy.position.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        dummy.rotation.set(life[i] * 6, life[i] * 4, 0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
    }
    if (dirty) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  return { burst, update };
}
