import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Player, SensorEventPayload } from '../../shared/types';
import { soundEngine } from '../../utils/sound';
import {
  createContactShadow,
  createParticlePool,
  createPineTreeInstanced,
  createRadialShadowTexture,
  createStudioScene,
  createTurfTexture,
} from '../three/threeHelpers';

interface PocketGpGameProps {
  players: Player[];
  mapId?: string;
  latestSensorEvent: SensorEventPayload | null;
  onFinishGame: (finalScores: Record<string, { score: number; stats?: Record<string, number> }>) => void;
  onTriggerHaptic: (playerId: string, pattern: number | number[]) => void;
}

interface Kart {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  x: number;
  y: number;
  angle: number;
  speed: number;
  steerInput: number;
  throttle: boolean;
  brake: boolean;
  lap: number;
  checkpoint: number;
  finished: boolean;
  finishOrder: number;
}

const TOTAL_LAPS = 3;

const TRACK_MAPS: Record<
  string,
  {
    waypoints: { x: number; y: number }[];
    skyColor: number;
    hemiTop: number;
    hemiBottom: number;
    sunColor: number;
    groundA: string;
    groundB: string;
    kerbA: string;
    kerbB: string;
    roadColor: string;
    scenery: 'pine' | 'canyon' | 'frost';
  }
> = {
  meadow: {
    waypoints: [
      { x: 500, y: 500 },
      { x: 820, y: 480 },
      { x: 860, y: 240 },
      { x: 700, y: 120 },
      { x: 500, y: 190 },
      { x: 290, y: 110 },
      { x: 140, y: 240 },
      { x: 180, y: 480 },
    ],
    skyColor: 0x60a5fa,
    hemiTop: 0xdbeafe,
    hemiBottom: 0x166534,
    sunColor: 0xfff1cc,
    groundA: '#15803d',
    groundB: '#166534',
    kerbA: '#ef4444',
    kerbB: '#f8fafc',
    roadColor: '#334155',
    scenery: 'pine',
  },
  canyon: {
    waypoints: [
      { x: 500, y: 505 },
      { x: 845, y: 490 },
      { x: 890, y: 270 },
      { x: 750, y: 115 },
      { x: 530, y: 135 },
      { x: 330, y: 255 },
      { x: 155, y: 135 },
      { x: 120, y: 440 },
    ],
    skyColor: 0xfb923c,
    hemiTop: 0xfed7aa,
    hemiBottom: 0x7c2d12,
    sunColor: 0xffedd5,
    groundA: '#c2410c',
    groundB: '#9a3412',
    kerbA: '#f59e0b',
    kerbB: '#fef3c7',
    roadColor: '#44403c',
    scenery: 'canyon',
  },
  frost: {
    waypoints: [
      { x: 500, y: 500 },
      { x: 810, y: 470 },
      { x: 875, y: 180 },
      { x: 640, y: 115 },
      { x: 490, y: 285 },
      { x: 340, y: 115 },
      { x: 125, y: 200 },
      { x: 190, y: 475 },
    ],
    skyColor: 0x93c5fd,
    hemiTop: 0xf0f9ff,
    hemiBottom: 0x64748b,
    sunColor: 0xe0f2fe,
    groundA: '#e2e8f0',
    groundB: '#cbd5e1',
    kerbA: '#0284c7',
    kerbB: '#f8fafc',
    roadColor: '#475569',
    scenery: 'frost',
  },
};

const WORLD_SCALE = 0.14;
function toWorldX(nx: number): number {
  return (nx - 500) * WORLD_SCALE;
}
function toWorldZ(ny: number): number {
  return (ny - 300) * WORLD_SCALE;
}

function createKartGroup(colorHex: string, shadowTex: THREE.CanvasTexture) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.22,
    metalness: 0.35,
    clearcoat: 0.9,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.78, metalness: 0.15 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.85 });
  const helmetMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.15, clearcoat: 1.0 });

  // 1. Primary chassis tub (forward is +X in physics angle=0)
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.38, 1.25), bodyMat);
  chassis.position.set(0, 0.34, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // 2. Tapered front nose fairing
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.26, 0.9), bodyMat);
  nose.position.set(1.32, 0.29, 0);
  nose.castShadow = true;
  group.add(nose);

  // 3-4. Side bumper pods
  for (const sz of [-0.72, 0.72]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.28, 0.26), darkMat);
    pod.position.set(0, 0.28, sz);
    group.add(pod);
  }

  // 5. Rear spoiler wing + 2 struts
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 1.55), bodyMat);
  wing.position.set(-1.05, 0.88, 0);
  wing.castShadow = true;
  group.add(wing);
  for (const sz of [-0.45, 0.45]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.08), darkMat);
    strut.position.set(-1.05, 0.65, sz);
    group.add(strut);
  }

  // 6. Chrome dual exhaust pipes
  for (const sz of [-0.22, 0.22]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.45, 10), chromeMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(-1.25, 0.4, sz);
    group.add(pipe);
  }

  // 7-8. Driver torso & helmet
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.45, 12), darkMat);
  torso.position.set(-0.1, 0.7, 0);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), helmetMat);
  helmet.position.set(-0.08, 1.06, 0);
  helmet.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.38), darkMat);
  visor.position.set(0.14, 1.06, 0);
  group.add(torso, helmet, visor);

  // 9-12. Four wheels (with front steering pivots)
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.26, 14);
  wheelGeo.rotateX(Math.PI / 2);
  const wheels: THREE.Mesh[] = [];
  const frontPivots: THREE.Group[] = [];

  for (const [wx, wz, isFront] of [
    [0.88, -0.78, true],
    [0.88, 0.78, true],
    [-0.86, -0.82, false],
    [-0.86, 0.82, false],
  ] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.32, wz);
    const wheel = new THREE.Mesh(wheelGeo, darkMat);
    wheel.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.28, 10), chromeMat);
    hub.rotation.x = Math.PI / 2;
    wheel.add(hub);
    pivot.add(wheel);
    group.add(pivot);
    wheels.push(wheel);
    if (isFront) frontPivots.push(pivot);
  }

  group.add(createContactShadow(1.35, 0.45, shadowTex));
  return { group, wheels, frontPivots };
}

function buildRibbonTrackGeometry(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  halfWidth: number,
  yOffset: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const pt = curve.getPointAt(u % 1);
    curve.getTangentAt(u % 1, tangent).normalize();
    side.crossVectors(tangent, up).normalize();

    const leftX = pt.x - side.x * halfWidth;
    const leftZ = pt.z - side.z * halfWidth;
    const rightX = pt.x + side.x * halfWidth;
    const rightZ = pt.z + side.z * halfWidth;

    positions.push(leftX, yOffset, leftZ, rightX, yOffset, rightZ);
    uvs.push(0, u * 18, 1, u * 18);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function PocketGpGame({
  players,
  mapId = 'meadow',
  latestSensorEvent,
  onFinishGame,
  onTriggerHaptic,
}: PocketGpGameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const trackDef = TRACK_MAPS[mapId] ?? TRACK_MAPS.meadow;
  const roster =
    players.length > 0
      ? players.slice(0, 4)
      : [
          {
            id: 'solo',
            nickname: 'Pemain TV',
            avatar: 'fox' as const,
            color: '#F59E0B',
            isLeader: true,
            ready: true,
            connected: true,
            score: 0,
            tournamentScore: 0,
            stats: {},
          },
        ];
  const aiCount = Math.max(0, 4 - roster.length);

  const initialKarts: Kart[] = [
    ...roster.map((p, idx) => ({
      id: p.id,
      name: p.nickname,
      color: p.color,
      isAi: false,
      x: 450 - idx * 38,
      y: 486 + (idx % 2) * 28,
      angle: 0,
      speed: 0,
      steerInput: 0,
      throttle: false,
      brake: false,
      lap: 1,
      checkpoint: 0,
      finished: false,
      finishOrder: 0,
    })),
    ...Array.from({ length: aiCount }, (_, idx) => {
      const slot = roster.length + idx;
      const aiColors = ['#94A3B8', '#A855F7', '#EC4899', '#14B8A6'];
      return {
        id: `ai_${idx}`,
        name: `Bot ${idx + 1}`,
        color: aiColors[idx % aiColors.length],
        isAi: true,
        x: 472 - (slot - 1) * 16,
        y: 486 + (slot % 2) * 26,
        angle: 0,
        speed: 0,
        steerInput: 0,
        throttle: true,
        brake: false,
        lap: 1,
        checkpoint: 0,
        finished: false,
        finishOrder: 0,
      };
    }),
  ];

  const [hudRows, setHudRows] = useState(
    initialKarts.map((k) => ({ id: k.id, name: k.name, color: k.color, lap: 1, finished: false })),
  );

  const simRef = useRef({
    karts: initialKarts,
    finishedCount: 0,
    done: false,
    elapsed: 0,
  });

  const callbacksRef = useRef({ onFinishGame, onTriggerHaptic });
  callbacksRef.current = { onFinishGame, onTriggerHaptic };

  useEffect(() => {
    if (!latestSensorEvent || latestSensorEvent.type !== 'racing_input') return;
    const kart = simRef.current.karts.find((k) => k.id === latestSensorEvent.playerId);
    if (!kart) return;
    kart.steerInput = Math.max(-1, Math.min(1, latestSensorEvent.steer ?? 0));
    kart.throttle = Boolean(latestSensorEvent.throttle);
    kart.brake = Boolean(latestSensorEvent.brake);
  }, [latestSensorEvent]);

  useEffect(() => {
    const keys = new Set<string>();
    const syncKeys = () => {
      const k = simRef.current.karts.find((item) => !item.isAi);
      if (!k) return;
      k.steerInput = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
      k.throttle = keys.has('ArrowUp') || keys.has('w') || keys.has(' ');
      k.brake = keys.has('ArrowDown') || keys.has('s');
    };
    const onDown = (e: KeyboardEvent) => {
      keys.add(e.key);
      syncKeys();
    };
    const onUp = (e: KeyboardEvent) => {
      keys.delete(e.key);
      syncKeys();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const activeMap = TRACK_MAPS[mapId] ?? TRACK_MAPS.meadow;
    const waypoints = activeMap.waypoints;

    const studio = createStudioScene(mount, {
      fov: 58,
      bgColor: activeMap.skyColor,
      fogNear: 75,
      fogFar: 210,
      exposure: 1.08,
      testId: 'racing-canvas',
    });
    const { scene, camera, maxAnisotropy } = studio;

    // Warm Sun + Cool Sky Hemisphere Lighting
    const hemi = new THREE.HemisphereLight(activeMap.hemiTop, activeMap.hemiBottom, 0.9);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(activeMap.sunColor, 1.9);
    sun.position.set(35, 55, 25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -70;
    sun.shadow.camera.right = 70;
    sun.shadow.camera.top = 70;
    sun.shadow.camera.bottom = -70;
    sun.shadow.camera.far = 160;
    sun.shadow.bias = -0.0006;
    scene.add(sun);

    const shadowTex = createRadialShadowTexture();
    const grassTex = createTurfTexture(maxAnisotropy, activeMap.groundA, activeMap.groundB, 12, 14, 14);

    // Extensive rolling infield & horizon terrain
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0.02 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Smooth Closed 3D Circuit Curve
    const curvePts = waypoints.map((wp) => new THREE.Vector3(toWorldX(wp.x), 0, toWorldZ(wp.y)));
    const trackCurve = new THREE.CatmullRomCurve3(curvePts, true, 'catmullrom', 0.5);

    // Procedural Asphalt & Kerb Textures
    const kerbCanvas = document.createElement('canvas');
    kerbCanvas.width = 128;
    kerbCanvas.height = 128;
    const kctx = kerbCanvas.getContext('2d')!;
    kctx.fillStyle = activeMap.kerbA;
    kctx.fillRect(0, 0, 128, 64);
    kctx.fillStyle = activeMap.kerbB;
    kctx.fillRect(0, 64, 128, 64);
    const kerbTex = new THREE.CanvasTexture(kerbCanvas);
    kerbTex.colorSpace = THREE.SRGBColorSpace;
    kerbTex.wrapS = THREE.RepeatWrapping;
    kerbTex.wrapT = THREE.RepeatWrapping;
    kerbTex.anisotropy = maxAnisotropy;

    const roadCanvas = document.createElement('canvas');
    roadCanvas.width = 256;
    roadCanvas.height = 256;
    const rctx = roadCanvas.getContext('2d')!;
    rctx.fillStyle = activeMap.roadColor;
    rctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1200; i++) {
      rctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
      rctx.fillRect((i * 41) % 256, (i * 89) % 256, 2, 2);
    }
    rctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
    rctx.fillRect(124, 24, 8, 92);
    rctx.fillRect(124, 152, 8, 92);
    const roadTex = new THREE.CanvasTexture(roadCanvas);
    roadTex.colorSpace = THREE.SRGBColorSpace;
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.anisotropy = maxAnisotropy;

    const kerbMesh = new THREE.Mesh(
      buildRibbonTrackGeometry(trackCurve, 180, 6.9, 0.02),
      new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.7 }),
    );
    kerbMesh.receiveShadow = true;
    scene.add(kerbMesh);

    const roadMesh = new THREE.Mesh(
      buildRibbonTrackGeometry(trackCurve, 180, 5.6, 0.045),
      new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.78 }),
    );
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // Start/Finish Gantry Arch at (500, 500)
    const startX = toWorldX(500);
    const startZ = toWorldZ(496);
    const gantry = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.5 });
    for (const pz of [-6.8, 6.8]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6.2, 12), pillarMat);
      pillar.position.set(0, 3.1, pz);
      pillar.castShadow = true;
      gantry.add(pillar);
    }
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.5, 14.2),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 }),
    );
    banner.position.set(0, 5.6, 0);
    banner.castShadow = true;
    gantry.add(banner);
    const checkerStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.45, 13.4),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.7 }),
    );
    checkerStrip.position.set(0, 5.6, 0);
    gantry.add(checkerStrip);
    gantry.position.set(startX, 0, startZ);
    scene.add(gantry);

    // Checkered road line
    const finishLine = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 11.2),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -1 }),
    );
    finishLine.rotation.x = -Math.PI / 2;
    finishLine.position.set(startX, 0.06, startZ);
    scene.add(finishLine);

    // Stepped Grandstand & Map-Specific Natural Props
    const standColors = activeMap.scenery === 'canyon'
      ? ['#78350f', '#ea580c', '#451a03']
      : activeMap.scenery === 'frost'
      ? ['#1e293b', '#0284c7', '#334155']
      : ['#334155', '#1d4ed8', '#1e293b'];
    for (let t = 0; t < 3; t++) {
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(22, 1.4 + t * 1.3, 2.2),
        new THREE.MeshStandardMaterial({ color: standColors[t], roughness: 0.72 }),
      );
      stand.position.set(startX, (1.4 + t * 1.3) / 2, startZ + 11.2 + t * 2.0);
      stand.castShadow = true;
      scene.add(stand);
    }

    if (activeMap.scenery === 'canyon') {
      const mesaMat = new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.9 });
      const rockMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.92 });
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const r = 68 + (i % 4) * 10;
        const h = 4 + (i % 5) * 2.4;
        const mesa = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.2, h, 7), i % 2 === 0 ? mesaMat : rockMat);
        mesa.position.set(Math.cos(a) * r * 1.15, h / 2, Math.sin(a) * r * 0.75);
        mesa.castShadow = true;
        scene.add(mesa);
      }
      // Infield canyon rocks
      for (const [rx, rz, rh] of [[-12, 2, 5.5], [14, -4, 4.2], [0, -2, 6.2]]) {
        const rock = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 3.0, rh, 7), mesaMat);
        rock.position.set(rx, rh / 2, rz);
        rock.castShadow = true;
        scene.add(rock);
      }
    } else {
      const treeSpots: { x: number; y: number; z: number; scale?: number }[] = [];
      for (let i = 0; i < 42; i++) {
        const a = (i / 42) * Math.PI * 2;
        const r = 68 + (i % 5) * 9;
        treeSpots.push({ x: Math.cos(a) * r * 1.15, y: 0, z: Math.sin(a) * r * 0.75, scale: 1.3 + (i % 3) * 0.35 });
      }
      treeSpots.push(
        { x: 0, y: 0, z: 3, scale: 1.5 },
        { x: -16, y: 0, z: -2, scale: 1.3 },
        { x: 16, y: 0, z: -1, scale: 1.4 },
      );
      createPineTreeInstanced(scene, treeSpots);

      if (activeMap.scenery === 'frost') {
        const iceMat = new THREE.MeshPhysicalMaterial({ color: '#bae6fd', roughness: 0.15, clearcoat: 0.9 });
        for (const [ix, iz, ih] of [[-12, 5, 4.5], [12, 5, 3.8], [0, -14, 5.2]]) {
          const spire = new THREE.Mesh(new THREE.ConeGeometry(2.0, ih, 6), iceMat);
          spire.position.set(ix, ih / 2, iz);
          scene.add(spire);
        }
      }
    }

    // 4 Composite 3D Karts
    const kartRigList = simRef.current.karts.map((k) => {
      const rig = createKartGroup(k.color, shadowTex);
      scene.add(rig.group);
      return rig;
    });

    const particles = createParticlePool(scene, 80);

    const distToTrack = (px: number, py: number) => {
      let minDist = Infinity;
      for (let i = 0; i < waypoints.length; i++) {
        const a = waypoints[i];
        const b = waypoints[(i + 1) % waypoints.length];
        const abx = b.x - a.x;
        const aby = b.y - a.y;
        const lenSq = abx * abx + aby * aby;
        const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (py - a.y) * aby) / lenSq));
        const cx = a.x + t * abx;
        const cy = a.y + t * aby;
        const d = Math.hypot(px - cx, py - cy);
        if (d < minDist) minDist = d;
      }
      return minDist;
    };

    const humansCount = simRef.current.karts.filter((k) => !k.isAi).length;
    const useChaseCam = humansCount <= 1;
    let camX = toWorldX(450) - 10;
    let camY = useChaseCam ? 5.2 : 52;
    let camZ = useChaseCam ? toWorldZ(486) + 4 : 46;
    const lookTarget = new THREE.Vector3(toWorldX(500), 0.8, toWorldZ(486));

    let hudSyncTimer = 0;

    studio.startLoop((dt) => {
      const sim = simRef.current;
      sim.elapsed += dt;

      if (!sim.done) {
        for (const k of sim.karts) {
          if (k.finished) continue;

          if (k.isAi) {
            const targetWp = waypoints[(k.checkpoint * 2 + 1) % waypoints.length];
            const desiredAngle = Math.atan2(targetWp.y - k.y, targetWp.x - k.x);
            let diff = desiredAngle - k.angle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            k.steerInput = Math.max(-1, Math.min(1, diff * 2.2));
            k.throttle = true;
          }

          const onRoad = distToTrack(k.x, k.y) < 58;
          const maxSpeed = onRoad ? 245 : 130;

          if (k.throttle) {
            k.speed = Math.min(maxSpeed, k.speed + 230 * dt);
          } else if (k.brake) {
            k.speed = Math.max(-60, k.speed - 320 * dt);
          } else {
            k.speed *= Math.pow(0.25, dt);
          }

          const turnRate = (Math.abs(k.speed) > 25 ? 2.6 : 1.1) * k.steerInput;
          k.angle += turnRate * dt;
          k.x = Math.max(40, Math.min(960, k.x + Math.cos(k.angle) * k.speed * dt));
          k.y = Math.max(40, Math.min(560, k.y + Math.sin(k.angle) * k.speed * dt));

          for (const other of sim.karts) {
            if (other.id === k.id) continue;
            const dx = k.x - other.x;
            const dy = k.y - other.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 0 && dist < 26) {
              const push = (26 - dist) * 0.4;
              k.x += (dx / dist) * push;
              k.y += (dy / dist) * push;
            }
          }

          const cpIndices = [1, 3, 5, 0];
          const nextTarget = waypoints[cpIndices[k.checkpoint]];
          if (Math.hypot(k.x - nextTarget.x, k.y - nextTarget.y) < 95) {
            k.checkpoint += 1;
            if (k.checkpoint >= 4) {
              k.checkpoint = 0;
              if (k.lap >= TOTAL_LAPS) {
                k.finished = true;
                sim.finishedCount += 1;
                k.finishOrder = sim.finishedCount;
                if (!k.isAi) {
                  soundEngine.playStrike();
                  particles.burst(toWorldX(k.x), 1.4, toWorldZ(k.y), '#fde047', 22, 8);
                  callbacksRef.current.onTriggerHaptic(k.id, [60, 40, 80]);
                }
              } else {
                k.lap += 1;
                if (!k.isAi) soundEngine.playTick();
              }
            }
          }
        }

        const humans = sim.karts.filter((k) => !k.isAi);
        const allHumansFinished =
          humans.length > 0 ? humans.every((k) => k.finished) : sim.karts[0]?.finished;
        if (allHumansFinished) {
          sim.done = true;
          const finalScores: Record<string, { score: number; stats?: Record<string, number> }> = {};
          humans.forEach((k) => {
            const rank = k.finishOrder || 4;
            finalScores[k.id] = {
              score: Math.max(100, 1000 - (rank - 1) * 220),
              stats: { raceRank: rank },
            };
          });
          callbacksRef.current.onFinishGame(finalScores);
        }
      }

      hudSyncTimer += dt;
      if (hudSyncTimer > 0.25) {
        hudSyncTimer = 0;
        setHudRows(
          sim.karts.map((k) => ({
            id: k.id,
            name: k.name,
            color: k.color,
            lap: k.lap,
            finished: k.finished,
          })),
        );
      }

      // Sync 3D Karts
      sim.karts.forEach((k, idx) => {
        const rig = kartRigList[idx];
        const wx = toWorldX(k.x);
        const wz = toWorldZ(k.y);
        rig.group.position.set(wx, 0, wz);
        rig.group.rotation.y = -k.angle;
        // Subtle body roll on steering
        rig.group.rotation.x = THREE.MathUtils.damp(rig.group.rotation.x, k.steerInput * 0.08, 8, dt);

        for (const w of rig.wheels) {
          w.rotation.z -= (k.speed * dt) / 14;
        }
        for (const fp of rig.frontPivots) {
          fp.rotation.y = -k.steerInput * 0.35;
        }
      });

      // Camera Choreography
      if (useChaseCam) {
        const focus = sim.karts[0];
        const fx = toWorldX(focus.x);
        const fz = toWorldZ(focus.y);
        const dirX = Math.cos(focus.angle);
        const dirZ = Math.sin(focus.angle);
        const desiredX = fx - dirX * 10.5;
        const desiredZ = fz - dirZ * 10.5;
        camX = THREE.MathUtils.damp(camX, desiredX, 6.5, dt);
        camY = THREE.MathUtils.damp(camY, 4.8, 5, dt);
        camZ = THREE.MathUtils.damp(camZ, desiredZ, 6.5, dt);
        camera.position.set(camX, camY, camZ);
        lookTarget.set(
          THREE.MathUtils.damp(lookTarget.x, fx + dirX * 6, 8, dt),
          1.1,
          THREE.MathUtils.damp(lookTarget.z, fz + dirZ * 6, 8, dt),
        );
        camera.lookAt(lookTarget);

        const targetFov = 56 + Math.min(12, Math.abs(focus.speed) * 0.045);
        if (Math.abs(camera.fov - targetFov) > 0.2) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4, dt);
          camera.updateProjectionMatrix();
        }
      } else {
        // Elevated 3D Stadium Broadcast Camera keeping multiplayer karts in view
        camera.position.set(0, 56, 52);
        camera.lookAt(0, 0, 2);
      }

      particles.update(dt);
    });

    return () => {
      studio.dispose();
    };
  }, [mapId]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-4 left-4 bg-[#12192E]/90 border border-slate-700/80 rounded-xl px-4 py-2.5 flex items-center gap-4">
        <div>
          <div className="text-xs text-slate-400">Pocket GP · {TOTAL_LAPS} Lap</div>
          <div className="flex items-center gap-3 mt-1">
            {hudRows.map((row) => (
              <div key={row.id} className="flex items-center gap-1.5 text-xs font-semibold">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: row.color }} />
                <span className="text-white">{row.name}</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  {row.finished ? 'FIN' : `L${row.lap}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {players.length === 0 && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 bg-[#12192E]/90 border border-slate-700 rounded-xl px-4 py-2 text-xs text-slate-300">
          Mode Latihan Solo: Panah Atas Gas · Panah Kiri/Kanan Setir
        </div>
      )}
    </div>
  );
}
