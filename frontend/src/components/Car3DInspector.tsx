import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  AlertTriangle,
  Box,
  Crosshair,
  Plus,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';

export type DamageSeverity = 'LOW' | 'MODERATE' | 'HIGH';

export interface DamageHighlight {
  id: string;
  part: string;
  severity: DamageSeverity;
  note: string;
  repair_cost?: number;
  position: [number, number, number];
}

export interface Car3DInspectorProps {
  modelUrl?: string | null;
  vehicleLabel: string;
  vehicleColor?: string;
  highlights: DamageHighlight[];
  mode?: 'view' | 'edit';
  onChangeHighlights?: (updated: DamageHighlight[]) => void;
  heightClassName?: string;
}

const SEVERITY_META: Record<
  DamageSeverity,
  { label: string; hex: number; badgeClass: string; pinClass: string; ringClass: string }
> = {
  LOW: {
    label: 'Minor / Cosmetic',
    hex: 0xf59e0b,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    pinClass: 'bg-amber-500 border-amber-200 text-white',
    ringClass: 'ring-amber-400/50',
  },
  MODERATE: {
    label: 'Moderate Wear',
    hex: 0xf97316,
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    pinClass: 'bg-orange-500 border-orange-200 text-white',
    ringClass: 'ring-orange-400/50',
  },
  HIGH: {
    label: 'Major Damage',
    hex: 0xef4444,
    badgeClass: 'bg-red-50 text-red-800 border-red-200',
    pinClass: 'bg-red-600 border-red-200 text-white',
    ringClass: 'ring-red-400/50',
  },
};

const ZONE_PRESETS: Array<{ part: string; position: [number, number, number] }> = [
  { part: 'Front Bumper', position: [0, 0.38, 2.04] },
  { part: 'Hood / Bonnet', position: [0, 0.86, 1.32] },
  { part: 'Front Windshield', position: [0, 1.18, 0.56] },
  { part: 'Left Door Panel', position: [-0.94, 0.66, 0.05] },
  { part: 'Right Door Panel', position: [0.94, 0.66, 0.05] },
  { part: 'Roof Panel', position: [0, 1.44, -0.15] },
  { part: 'Rear Bumper', position: [0, 0.4, -2.04] },
  { part: 'Front Left Wheel', position: [-0.92, 0.34, 1.28] },
  { part: 'Rear Right Wheel', position: [0.92, 0.34, -1.28] },
];

function resolvePaintHex(colorName?: string): number {
  const c = (colorName || '').toLowerCase();
  if (c.includes('white') || c.includes('pearl') || c.includes('ivory')) return 0xe8edf3;
  if (c.includes('black') || c.includes('obsidian') || c.includes('midnight')) return 0x1e293b;
  if (c.includes('red') || c.includes('crimson') || c.includes('ruby')) return 0xb91c1c;
  if (c.includes('silver') || c.includes('grey') || c.includes('gray')) return 0x94a3b8;
  if (c.includes('teal') || c.includes('green')) return 0x0f766e;
  if (c.includes('orange') || c.includes('amber')) return 0xc2410c;
  return 0x1d4ed8; // AutoTrust signature metallic blue fallback
}

function buildProceduralCar(paintHex: number): THREE.Group {
  const car = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: paintHex,
    metalness: 0.58,
    roughness: 0.24,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.2,
    roughness: 0.68,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.35,
    roughness: 0.08,
    transparent: true,
    opacity: 0.88,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    metalness: 0.85,
    roughness: 0.15,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.9,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.8,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.85,
    metalness: 0.05,
  });

  // Lower main chassis
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.52, 4.02), bodyMat);
  lowerBody.position.set(0, 0.56, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  lowerBody.name = 'Main Body Chassis';
  car.add(lowerBody);

  // Sculpted hood slope
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.16, 1.38), bodyMat);
  hood.position.set(0, 0.82, 1.24);
  hood.rotation.x = 0.06;
  hood.castShadow = true;
  hood.name = 'Hood / Bonnet';
  car.add(hood);

  // Rear trunk deck
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.18, 0.86), bodyMat);
  trunk.position.set(0, 0.84, -1.52);
  trunk.castShadow = true;
  trunk.name = 'Rear Decklid';
  car.add(trunk);

  // Upper cabin / greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.58, 1.98), bodyMat);
  cabin.position.set(0, 1.12, -0.14);
  cabin.castShadow = true;
  cabin.name = 'Cabin & Roof';
  car.add(cabin);

  // Front windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.54, 0.08), glassMat);
  windshield.position.set(0, 1.09, 0.86);
  windshield.rotation.x = -0.58;
  windshield.name = 'Front Windshield';
  car.add(windshield);

  // Rear window
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.48, 0.08), glassMat);
  rearGlass.position.set(0, 1.11, -1.14);
  rearGlass.rotation.x = 0.54;
  rearGlass.name = 'Rear Windshield';
  car.add(rearGlass);

  // Side windows
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.42, 1.72), glassMat);
  sideGlass.position.set(0, 1.13, -0.14);
  sideGlass.name = 'Side Windows';
  car.add(sideGlass);

  // Front & rear bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 0.22), trimMat);
  frontBumper.position.set(0, 0.36, 2.02);
  frontBumper.name = 'Front Bumper';
  car.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.26, 0.22), trimMat);
  rearBumper.position.set(0, 0.37, -2.02);
  rearBumper.name = 'Rear Bumper';
  car.add(rearBumper);

  // Grille & lights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.08), trimMat);
  grille.position.set(0, 0.56, 2.02);
  grille.name = 'Front Grille';
  car.add(grille);

  [-0.68, 0.68].forEach((xPos) => {
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.1), headlightMat);
    headlight.position.set(xPos, 0.64, 2.01);
    headlight.name = xPos < 0 ? 'Left Headlight' : 'Right Headlight';
    car.add(headlight);

    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.14), bodyMat);
    mirror.position.set(xPos < 0 ? -0.96 : 0.96, 0.9, 0.62);
    mirror.name = xPos < 0 ? 'Left Side Mirror' : 'Right Side Mirror';
    car.add(mirror);
  });

  const taillightBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.11, 0.08), taillightMat);
  taillightBar.position.set(0, 0.68, -2.01);
  taillightBar.name = 'Rear Taillight Assembly';
  car.add(taillightBar);

  // 4 Wheels + Alloy Rims
  const wheelCoords: Array<[string, number, number]> = [
    ['Front Left Wheel', -0.9, 1.26],
    ['Front Right Wheel', 0.9, 1.26],
    ['Rear Left Wheel', -0.9, -1.26],
    ['Rear Right Wheel', 0.9, -1.26],
  ];
  wheelCoords.forEach(([wheelName, x, z]) => {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(x, 0.34, z);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 28), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    tire.name = wheelName;
    wheelGroup.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.25, 16), chromeMat);
    rim.rotation.z = Math.PI / 2;
    rim.name = wheelName;
    wheelGroup.add(rim);

    car.add(wheelGroup);
  });

  return car;
}

const Car3DInspector = ({
  modelUrl,
  vehicleLabel,
  vehicleColor,
  highlights,
  mode = 'view',
  onChangeHighlights,
  heightClassName = 'h-[360px] sm:h-[430px]',
}: Car3DInspectorProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pinRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const carGroupRef = useRef<THREE.Group | null>(null);
  const markersGroupRef = useRef<THREE.Group | null>(null);

  const highlightsRef = useRef<DamageHighlight[]>(highlights);
  highlightsRef.current = highlights;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const [autoRotate, setAutoRotate] = useState(true);
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  const [selectedId, setSelectedId] = useState<string | null>(
    highlights.length > 0 ? highlights[0].id : null
  );
  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;

  const [modelSource, setModelSource] = useState<'procedural' | 'loading' | 'custom' | 'error'>(
    modelUrl ? 'loading' : 'procedural'
  );

  // Pending click-to-place state for Mechanic edit mode
  const [draftPosition, setDraftPosition] = useState<[number, number, number] | null>(null);
  const [draftPart, setDraftPart] = useState('Front Bumper');
  const [draftSeverity, setDraftSeverity] = useState<DamageSeverity>('LOW');
  const [draftNote, setDraftNote] = useState('');
  const [draftRepairCost, setDraftRepairCost] = useState('');

  const handleOpenDraftAt = (partName: string, pos: [number, number, number]) => {
    setDraftPart(partName);
    setDraftPosition(pos);
    setDraftSeverity('LOW');
    setDraftNote('');
    setDraftRepairCost('');
    setAutoRotate(false);
  };

  const openDraftRef = useRef(handleOpenDraftAt);
  openDraftRef.current = handleOpenDraftAt;

  // Keep selectedId valid when highlights list updates
  useEffect(() => {
    if (highlights.length === 0) {
      setSelectedId(null);
    } else if (!selectedId || !highlights.some((h) => h.id === selectedId)) {
      setSelectedId(highlights[0].id);
    }
  }, [highlights, selectedId]);

  // Initialize Three.js scene
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 400;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1628);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(4.1, 2.35, 4.4);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.6;
    controls.maxDistance = 9.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.target.set(0, 0.65, 0);
    controlsRef.current = controls;

    // Studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.1);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
    keyLight.position.set(5, 8, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.9);
    rimLight.position.set(-5, 4, -5);
    scene.add(rimLight);

    // Showroom turntable platform
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(2.85, 2.95, 0.12, 64),
      new THREE.MeshStandardMaterial({ color: 0x162238, metalness: 0.45, roughness: 0.4 })
    );
    platform.position.y = -0.06;
    platform.receiveShadow = true;
    scene.add(platform);

    const glowRing = new THREE.Mesh(
      new THREE.RingGeometry(2.76, 2.86, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.005;
    scene.add(glowRing);

    const grid = new THREE.GridHelper(14, 24, 0x1e3a5f, 0x12223a);
    grid.position.y = -0.12;
    scene.add(grid);

    const carGroup = new THREE.Group();
    carGroupRef.current = carGroup;
    scene.add(carGroup);

    const markersGroup = new THREE.Group();
    markersGroupRef.current = markersGroup;
    scene.add(markersGroup);

    // Pointer raycaster for click-to-place damage highlight in Mechanic edit mode
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const handlePointerUp = (ev: PointerEvent) => {
      if (modeRef.current !== 'edit') return;
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (dist > 6) return; // Ignore orbit drags

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(carGroup.children, true);
      if (hits.length > 0) {
        const hit = hits[0];
        const pt = hit.point;
        const hitName = hit.object?.name && !hit.object.name.startsWith('mesh_')
          ? hit.object.name
          : 'Body Panel';
        openDraftRef.current(hitName, [
          Number(pt.x.toFixed(2)),
          Number(pt.y.toFixed(2)),
          Number(pt.z.toFixed(2)),
        ]);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObserver.observe(container);

    let animFrame = 0;
    const projVec = new THREE.Vector3();

    const animate = () => {
      animFrame = requestAnimationFrame(animate);
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 1.2;
      controls.update();

      // Gentle pulse on selected 3D marker
      const t = performance.now() * 0.004;
      markersGroup.children.forEach((child) => {
        const isSel = child.userData.highlightId === selectedIdRef.current;
        const scale = isSel ? 1.25 + Math.sin(t * 2) * 0.16 : 1;
        child.scale.setScalar(scale);
      });

      renderer.render(scene, camera);

      // Update 2D projected pin coordinates smoothly without React re-renders
      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;
      highlightsRef.current.forEach((hl) => {
        const el = pinRefs.current[hl.id];
        if (!el) return;
        projVec.set(hl.position[0], hl.position[1], hl.position[2]).project(camera);
        if (projVec.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const x = (projVec.x * 0.5 + 0.5) * w;
        const y = (-projVec.y * 0.5 + 0.5) * h;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      });
    };
    animate();

    return () => {
      cancelAnimationFrame(animFrame);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Load either uploaded .glb/.gltf model OR built-in procedural car
  useEffect(() => {
    const carGroup = carGroupRef.current;
    if (!carGroup) return;

    let cancelled = false;
    const clearCarGroup = () => {
      while (carGroup.children.length > 0) {
        carGroup.remove(carGroup.children[0]);
      }
    };

    if (!modelUrl) {
      clearCarGroup();
      carGroup.add(buildProceduralCar(resolvePaintHex(vehicleColor)));
      setModelSource('procedural');
      return;
    }

    setModelSource('loading');
    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        if (cancelled) return;
        clearCarGroup();
        const root = gltf.scene;

        // Normalize uploaded 3D scan size & center onto the showroom turntable
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 4.1 / maxDim;
        root.scale.setScalar(scale);

        const scaledBox = new THREE.Box3().setFromObject(root);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);
        root.position.set(-center.x, -scaledBox.min.y, -center.z);

        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });

        carGroup.add(root);
        setModelSource('custom');
      },
      undefined,
      () => {
        if (cancelled) return;
        clearCarGroup();
        carGroup.add(buildProceduralCar(resolvePaintHex(vehicleColor)));
        setModelSource('error');
      }
    );

    return () => {
      cancelled = true;
    };
  }, [modelUrl, vehicleColor]);

  // Sync 3D marker spheres with damage highlights
  useEffect(() => {
    const markersGroup = markersGroupRef.current;
    if (!markersGroup) return;

    while (markersGroup.children.length > 0) {
      markersGroup.remove(markersGroup.children[0]);
    }

    highlights.forEach((hl) => {
      const meta = SEVERITY_META[hl.severity] || SEVERITY_META.LOW;
      const markerGroup = new THREE.Group();
      markerGroup.position.set(hl.position[0], hl.position[1], hl.position[2]);
      markerGroup.userData.highlightId = hl.id;

      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 18, 18),
        new THREE.MeshBasicMaterial({ color: meta.hex })
      );
      markerGroup.add(core);

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.145, 18, 18),
        new THREE.MeshBasicMaterial({ color: meta.hex, transparent: true, opacity: 0.3 })
      );
      markerGroup.add(halo);

      markersGroup.add(markerGroup);
    });
  }, [highlights]);

  const handleResetCamera = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(4.1, 2.35, 4.4);
    controlsRef.current.target.set(0, 0.65, 0);
    controlsRef.current.update();
  };

  const handleSaveDraftHighlight = () => {
    if (!draftPosition || !onChangeHighlights) return;
    const newItem: DamageHighlight = {
      id: `dmg-${Date.now()}`,
      part: draftPart.trim() || 'Exterior Panel',
      severity: draftSeverity,
      note: draftNote.trim() || `${draftPart} inspected — cosmetic wear flagged.`,
      repair_cost: draftRepairCost ? Number(draftRepairCost) : undefined,
      position: draftPosition,
    };
    const next = [...highlights, newItem];
    onChangeHighlights(next);
    setSelectedId(newItem.id);
    setDraftPosition(null);
  };

  const handleDeleteHighlight = (id: string) => {
    if (!onChangeHighlights) return;
    onChangeHighlights(highlights.filter((h) => h.id !== id));
  };

  const selectedHighlight = highlights.find((h) => h.id === selectedId) || null;
  const totalEstimatedRepair = highlights.reduce((sum, h) => sum + (Number(h.repair_cost) || 0), 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
      {/* Top Studio Bar */}
      <div className="bg-[#002244] text-white px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center">
            <Box className="w-4 h-4 text-sky-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider">
                3D Physical Inspection
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/30 text-sky-200">
                {modelSource === 'custom'
                  ? 'Uploaded 3D Scan (.GLB)'
                  : modelSource === 'loading'
                    ? 'Loading 3D Scan...'
                    : 'Interactive 3D Chassis'}
              </span>
            </div>
            <p className="text-[11px] text-slate-300">{vehicleLabel}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRotate((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
              autoRotate
                ? 'bg-sky-500 text-slate-950'
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            {autoRotate ? 'Spinning' : 'Paused'}
          </button>
          <button
            type="button"
            onClick={handleResetCamera}
            className="inline-flex items-center gap-1 bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-lg text-[11px] font-bold transition"
            title="Reset 3D camera view"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* 3D Viewport + 2D Projected Pins */}
      <div className={`relative w-full ${heightClassName} bg-[#0b1628] select-none overflow-hidden`}>
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Projected numbered damage markers */}
        {highlights.map((hl, idx) => {
          const meta = SEVERITY_META[hl.severity] || SEVERITY_META.LOW;
          const isSelected = hl.id === selectedId;
          return (
            <button
              key={hl.id}
              type="button"
              ref={(el) => {
                pinRefs.current[hl.id] = el;
              }}
              onClick={() => {
                setSelectedId(hl.id);
                setAutoRotate(false);
              }}
              className={`absolute top-0 left-0 w-6 h-6 rounded-full border-2 text-[10px] font-black flex items-center justify-center shadow-lg transition-transform ${
                meta.pinClass
              } ${isSelected ? `scale-125 ring-4 ${meta.ringClass} z-20` : 'z-10 opacity-90 hover:scale-110'}`}
              title={`${hl.part} (${meta.label})`}
            >
              {idx + 1}
            </button>
          );
        })}

        {/* Floating Viewport Helper Hint */}
        <div className="absolute bottom-3 left-3 bg-slate-950/75 backdrop-blur-md border border-white/15 text-slate-200 px-3 py-1.5 rounded-lg text-[11px] font-medium pointer-events-none flex items-center gap-2">
          {mode === 'edit' ? (
            <>
              <Crosshair className="w-3.5 h-3.5 text-amber-400" />
              <span>Drag to orbit · Scroll to zoom · Click directly on car body to mark damage</span>
            </>
          ) : (
            <span>Drag to rotate 360° · Scroll to zoom · Click numbered pins to inspect damage</span>
          )}
        </div>

        {/* Floating Damage Count Pill */}
        <div className="absolute top-3 right-3 bg-slate-950/80 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5">
          {highlights.length > 0 ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-white">{highlights.length} Highlight{highlights.length > 1 ? 's' : ''}</span>
            </>
          ) : (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-300">Zero Physical Defects</span>
            </>
          )}
        </div>
      </div>

      {/* Mechanic Draft Marker Editor (appears on 3D car click or zone click) */}
      {mode === 'edit' && (
        <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-[#002c6c]" />
              Quick-Tag Physical Zone or Click Directly on 3D Model
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ZONE_PRESETS.map((zone) => (
              <button
                key={zone.part}
                type="button"
                onClick={() => handleOpenDraftAt(zone.part, zone.position)}
                className="inline-flex items-center gap-1 bg-white hover:bg-blue-50 border border-slate-300 hover:border-[#002c6c] text-slate-700 hover:text-[#002c6c] px-2.5 py-1 rounded-md text-[11px] font-bold transition"
              >
                <Plus className="w-3 h-3" />
                {zone.part}
              </button>
            ))}
          </div>

          {draftPosition && (
            <div className="bg-white p-4 rounded-xl border-2 border-[#002c6c]/30 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-[#002c6c]">
                  New Damage Pin at [{draftPosition.join(', ')}]
                </span>
                <button
                  type="button"
                  onClick={() => setDraftPosition(null)}
                  className="text-xs font-bold text-slate-400 hover:text-slate-700"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Vehicle Part / Zone
                  </label>
                  <input
                    type="text"
                    value={draftPart}
                    onChange={(e) => setDraftPart(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#002c6c]"
                    placeholder="e.g. Left Rear Door"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Severity
                  </label>
                  <select
                    value={draftSeverity}
                    onChange={(e) => setDraftSeverity(e.target.value as DamageSeverity)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#002c6c]"
                  >
                    <option value="LOW">Minor / Cosmetic</option>
                    <option value="MODERATE">Moderate Wear</option>
                    <option value="HIGH">Major Damage</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Est. Repair Cost (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={draftRepairCost}
                    onChange={(e) => setDraftRepairCost(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#002c6c]"
                    placeholder="e.g. 2500"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#002c6c]"
                  placeholder="Describe scratch, dent, paint depth, or part condition..."
                />
                <button
                  type="button"
                  onClick={handleSaveDraftHighlight}
                  className="bg-[#002c6c] hover:bg-[#001f4d] text-white px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition shrink-0"
                >
                  Pin Damage on 3D Car
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Damage Highlights Inspection Summary */}
      <div className="p-4 sm:p-5 border-t border-slate-200 bg-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
            Physical Damage Highlights ({highlights.length})
          </h4>
          {totalEstimatedRepair > 0 && (
            <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md">
              Est. Exterior Repair: ₹{totalEstimatedRepair.toLocaleString('en-IN')}
            </span>
          )}
        </div>

        {highlights.length === 0 ? (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {mode === 'edit'
                ? 'No physical damage pins placed yet. Click anywhere on the 3D car above or pick a zone to highlight defects.'
                : 'Clean body panels: mechanic flagged zero exterior damage on the 3D scan.'}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {highlights.map((hl, idx) => {
              const meta = SEVERITY_META[hl.severity] || SEVERITY_META.LOW;
              const isSelected = selectedHighlight?.id === hl.id;
              return (
                <div
                  key={hl.id}
                  onClick={() => {
                    setSelectedId(hl.id);
                    setAutoRotate(false);
                  }}
                  className={`p-3 rounded-xl border transition cursor-pointer flex items-start justify-between gap-2 ${
                    isSelected
                      ? 'border-[#002c6c] bg-blue-50/40 shadow-sm'
                      : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5 border ${meta.pinClass}`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-extrabold text-xs text-slate-900">{hl.part}</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 leading-snug">{hl.note}</p>
                      {hl.repair_cost ? (
                        <span className="inline-block text-[10px] font-bold text-slate-500 mt-1">
                          Est. fix: ₹{Number(hl.repair_cost).toLocaleString('en-IN')}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {mode === 'edit' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteHighlight(hl.id);
                      }}
                      className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition shrink-0"
                      title="Remove damage highlight"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default Car3DInspector;
