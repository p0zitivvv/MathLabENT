import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, Layers, Maximize2, RotateCcw } from 'lucide-react';
import type { StereometryShape } from '../../types/math';
import { useApp } from '../../context/AppContext';

export type HighlightMode = 'base' | 'lateral' | 'total' | 'volume';

interface Stereometry3DEngineProps {
  shape: StereometryShape;
  allowShapeSwitch?: boolean;
  externalParams?: Record<string, number>;
}

const SHAPE_LABELS: Record<StereometryShape, string> = {
  cube: 'Куб',
  parallelepiped: 'Прямоугольный параллелепипед',
  prism: 'Правильная призма',
  pyramid: 'Правильная пирамида',
  cylinder: 'Цилиндр',
  cone: 'Конус',
  sphere: 'Шар и сфера',
  'frustum-pyramid': 'Усечённая пирамида',
  'frustum-cone': 'Усечённый конус',
};

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

export const Stereometry3DEngine: React.FC<Stereometry3DEngineProps> = ({
  shape: initialShape,
  allowShapeSwitch = false,
  externalParams,
}) => {
  const { theme, activeHighlight } = useApp();
  const [shape, setShape] = useState<StereometryShape>(initialShape);
  const [mode, setMode] = useState<HighlightMode>('total');
  const [unfolded, setUnfolded] = useState(false);

  // Dimensions (normalized in cm)
  const [pA, setPA] = useState(4); // a / r / R
  const [pB, setPB] = useState(3); // b / r_top
  const [pH, setPH] = useState(5); // h
  const [prismSides, setPrismSides] = useState(4); // 3, 4, 6

  useEffect(() => {
    setShape(initialShape);
    setUnfolded(false);
  }, [initialShape]);

  // Sync from external calculator if passed
  useEffect(() => {
    if (!externalParams) return;
    if (externalParams.a !== undefined) setPA(externalParams.a);
    if (externalParams.r !== undefined) setPA(externalParams.r);
    if (externalParams.R !== undefined) setPA(externalParams.R);
    if (externalParams.b !== undefined) setPB(externalParams.b);
    if (externalParams.r2 !== undefined) setPB(externalParams.r2);
    if (externalParams.h !== undefined) setPH(externalParams.h);
  }, [externalParams]);

  // Reset sensible defaults on shape change (when no external params override)
  useEffect(() => {
    if (externalParams) return;
    if (shape === 'cube') {
      setPA(4);
    } else if (shape === 'parallelepiped') {
      setPA(5);
      setPB(3);
      setPH(4);
    } else if (shape === 'prism') {
      setPA(3.5);
      setPH(5);
      setPrismSides(6);
    } else if (shape === 'pyramid') {
      setPA(4.5);
      setPH(5);
    } else if (shape === 'cylinder') {
      setPA(2.5);
      setPH(5);
    } else if (shape === 'cone') {
      setPA(3);
      setPH(5);
    } else if (shape === 'sphere') {
      setPA(3.5);
    } else if (shape === 'frustum-pyramid') {
      setPA(5);
      setPB(2.5);
      setPH(4);
    } else if (shape === 'frustum-cone') {
      setPA(3.5);
      setPB(1.8);
      setPH(4);
    }
  }, [shape, externalParams]);

  // Sync mode when formula card is hovered/clicked in textbook
  useEffect(() => {
    if (
      activeHighlight === 'base' ||
      activeHighlight === 'lateral' ||
      activeHighlight === 'total' ||
      activeHighlight === 'volume'
    ) {
      setMode(activeHighlight);
    }
  }, [activeHighlight]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraResetRef = useRef<(() => void) | null>(null);

  // Compute exact stereometric values
  const metrics = useMemo(() => {
    let sBase = 0;
    let sBaseTop = 0;
    let sLat = 0;
    let sTotal = 0;
    let vol = 0;
    let extraLabel = '';
    let extraVal = '';

    if (shape === 'cube') {
      const a = pA;
      sBase = a * a;
      sLat = 4 * a * a;
      sTotal = 6 * a * a;
      vol = a * a * a;
      extraLabel = 'Простр. диагональ d';
      extraVal = `${fmt(a * Math.sqrt(3))} см`;
    } else if (shape === 'parallelepiped') {
      const a = pA;
      const b = pB;
      const h = pH;
      sBase = a * b;
      sLat = 2 * h * (a + b);
      sTotal = 2 * sBase + sLat;
      vol = a * b * h;
      extraLabel = 'Диагональ d';
      extraVal = `${fmt(Math.hypot(a, b, h))} см`;
    } else if (shape === 'prism') {
      const a = pA;
      const h = pH;
      const n = prismSides;
      const P = n * a;
      sBase = (n * a * a) / (4 * Math.tan(Math.PI / n));
      sLat = P * h;
      sTotal = 2 * sBase + sLat;
      vol = sBase * h;
      extraLabel = 'Периметр осн. Pосн';
      extraVal = `${fmt(P)} см`;
    } else if (shape === 'pyramid') {
      const a = pA;
      const h = pH;
      sBase = a * a;
      const apothem = Math.hypot(h, a / 2);
      const P = 4 * a;
      sLat = 0.5 * P * apothem;
      sTotal = sBase + sLat;
      vol = (1 / 3) * sBase * h;
      extraLabel = 'Апофема l';
      extraVal = `${fmt(apothem)} см`;
    } else if (shape === 'cylinder') {
      const r = pA;
      const h = pH;
      sBase = Math.PI * r * r;
      sLat = 2 * Math.PI * r * h;
      sTotal = 2 * sBase + sLat;
      vol = sBase * h;
      extraLabel = 'Длина окр. 2πr';
      extraVal = `${fmt(2 * Math.PI * r)} см`;
    } else if (shape === 'cone') {
      const r = pA;
      const h = pH;
      const l = Math.hypot(r, h);
      sBase = Math.PI * r * r;
      sLat = Math.PI * r * l;
      sTotal = sBase + sLat;
      vol = (1 / 3) * sBase * h;
      extraLabel = 'Образующая l';
      extraVal = `${fmt(l)} см`;
    } else if (shape === 'sphere') {
      const r = pA;
      sBase = Math.PI * r * r; // Great circle
      sLat = 4 * Math.PI * r * r;
      sTotal = 4 * Math.PI * r * r;
      vol = (4 / 3) * Math.PI * r * r * r;
      extraLabel = 'Большой круг πr²';
      extraVal = `${fmt(sBase)} см²`;
    } else if (shape === 'frustum-pyramid') {
      const a = Math.max(pA, pB + 0.5);
      const b = Math.min(pB, a - 0.5);
      const h = pH;
      sBase = a * a;
      sBaseTop = b * b;
      const l = Math.hypot(h, (a - b) / 2);
      sLat = 0.5 * (4 * a + 4 * b) * l;
      sTotal = sBase + sBaseTop + sLat;
      vol = (h / 3) * (sBase + Math.sqrt(sBase * sBaseTop) + sBaseTop);
      extraLabel = 'Апофема l';
      extraVal = `${fmt(l)} см`;
    } else if (shape === 'frustum-cone') {
      const R = Math.max(pA, pB + 0.4);
      const r = Math.min(pB, R - 0.4);
      const h = pH;
      sBase = Math.PI * R * R;
      sBaseTop = Math.PI * r * r;
      const l = Math.hypot(h, R - r);
      sLat = Math.PI * (R + r) * l;
      sTotal = sBase + sBaseTop + sLat;
      vol = (Math.PI * h * (R * R + R * r + r * r)) / 3;
      extraLabel = 'Образующая l';
      extraVal = `${fmt(l)} см`;
    }

    return { sBase, sBaseTop, sLat, sTotal, vol, extraLabel, extraVal };
  }, [shape, pA, pB, pH, prismSides]);

  // Build & manage Three.js scene
  useEffect(() => {
    if (unfolded) return;
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 340;
    const height = container.clientHeight || 300;

    const scene = new THREE.Scene();
    const isDark = theme === 'dark';

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(5.4, 4.4, 6.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3;
    controls.maxDistance = 16;

    cameraResetRef.current = () => {
      camera.position.set(5.4, 4.4, 6.4);
      controls.target.set(0, 0, 0);
      controls.update();
    };

    // Lights
    const ambient = new THREE.AmbientLight(0xffffff, isDark ? 0.75 : 0.9);
    scene.add(ambient);
    const dir1 = new THREE.DirectionalLight(0xffffff, 0.95);
    dir1.position.set(6, 10, 7);
    scene.add(dir1);
    const dir2 = new THREE.DirectionalLight(0x06b6d4, 0.35);
    dir2.position.set(-6, -4, -5);
    scene.add(dir2);

    // Subtle ground grid
    const grid = new THREE.GridHelper(10, 10, isDark ? 0x334155 : 0xcbd5e1, isDark ? 0x1e293b : 0xe2e8f0);
    grid.position.y = -2.2;
    scene.add(grid);

    // Materials based on HighlightMode
    const baseActive = mode === 'base' || mode === 'total';
    const latActive = mode === 'lateral' || mode === 'total';
    const isVol = mode === 'volume';

    const baseMat = new THREE.MeshPhysicalMaterial({
      color: baseActive ? 0x06b6d4 : 0x64748b,
      transparent: true,
      opacity: isVol ? 0.22 : baseActive ? 0.85 : 0.12,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });

    const latMat = new THREE.MeshPhysicalMaterial({
      color: latActive ? 0x10b981 : 0x64748b,
      transparent: true,
      opacity: isVol ? 0.18 : latActive ? 0.78 : 0.1,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });

    const volMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.52,
      roughness: 0.25,
    });

    const edgeColor = isDark ? 0xe2e8f0 : 0x0f172a;
    const edgeMat = new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: 0.65 });

    const group = new THREE.Group();
    scene.add(group);

    // Normalize scale so figures fit nicely in ~3.6 units
    const scaleFactor = 0.55;
    const addMeshWithEdges = (geom: THREE.BufferGeometry, mat: THREE.Material, yPos = 0, addEdges = true) => {
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.y = yPos;
      group.add(mesh);
      if (addEdges) {
        const edges = new THREE.EdgesGeometry(geom);
        const line = new THREE.LineSegments(edges, edgeMat);
        line.position.y = yPos;
        group.add(line);
      }
      return mesh;
    };

    const addHelperLine = (p1: THREE.Vector3, p2: THREE.Vector3, color: number) => {
      const g = new THREE.BufferGeometry().setFromPoints([p1, p2]);
      const m = new THREE.LineBasicMaterial({ color });
      group.add(new THREE.Line(g, m));
    };

    if (shape === 'cube' || shape === 'parallelepiped') {
      const w = pA * scaleFactor;
      const d = (shape === 'cube' ? pA : pB) * scaleFactor;
      const h = (shape === 'cube' ? pA : pH) * scaleFactor;

      // Lateral 4 walls
      const wallF = new THREE.PlaneGeometry(w, h);
      const mF = new THREE.Mesh(wallF, latMat);
      mF.position.set(0, 0, d / 2);
      group.add(mF);

      const mBack = new THREE.Mesh(wallF, latMat);
      mBack.position.set(0, 0, -d / 2);
      mBack.rotation.y = Math.PI;
      group.add(mBack);

      const wallS = new THREE.PlaneGeometry(d, h);
      const mL = new THREE.Mesh(wallS, latMat);
      mL.position.set(-w / 2, 0, 0);
      mL.rotation.y = -Math.PI / 2;
      group.add(mL);

      const mR = new THREE.Mesh(wallS, latMat);
      mR.position.set(w / 2, 0, 0);
      mR.rotation.y = Math.PI / 2;
      group.add(mR);

      // Top and bottom bases
      const baseGeom = new THREE.PlaneGeometry(w, d);
      const mBot = new THREE.Mesh(baseGeom, baseMat);
      mBot.position.set(0, -h / 2, 0);
      mBot.rotation.x = Math.PI / 2;
      group.add(mBot);

      const mTop = new THREE.Mesh(baseGeom, baseMat);
      mTop.position.set(0, h / 2, 0);
      mTop.rotation.x = -Math.PI / 2;
      group.add(mTop);

      // Outer wireframe box
      const boxG = new THREE.BoxGeometry(w, h, d);
      group.add(new THREE.LineSegments(new THREE.EdgesGeometry(boxG), edgeMat));

      // Space diagonal
      addHelperLine(new THREE.Vector3(-w / 2, -h / 2, d / 2), new THREE.Vector3(w / 2, h / 2, -d / 2), 0xf59e0b);

      if (isVol) {
        const inner = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.92, d * 0.92), volMat);
        group.add(inner);
      }
      grid.position.y = -h / 2 - 0.1;
    } else if (shape === 'prism') {
      const n = prismSides;
      const r = (pA / (2 * Math.sin(Math.PI / n))) * scaleFactor;
      const h = pH * scaleFactor;

      // Lateral shell (openEnded = true)
      const latGeom = new THREE.CylinderGeometry(r, r, h, n, 1, true);
      addMeshWithEdges(latGeom, latMat, 0, true);

      // Bottom & top caps
      const capGeom = new THREE.CircleGeometry(r, n);
      const mBot = new THREE.Mesh(capGeom, baseMat);
      mBot.position.y = -h / 2;
      mBot.rotation.x = Math.PI / 2;
      mBot.rotation.z = -Math.PI / 2;
      group.add(mBot);

      const mTop = new THREE.Mesh(capGeom, baseMat);
      mTop.position.y = h / 2;
      mTop.rotation.x = -Math.PI / 2;
      mTop.rotation.z = Math.PI / 2;
      group.add(mTop);

      // Rotate prism so cylinder caps align with cylinder vertices
      const fullG = new THREE.CylinderGeometry(r, r, h, n, 1, false);
      group.add(new THREE.LineSegments(new THREE.EdgesGeometry(fullG), edgeMat));
      // Remove mismatch by aligning circle rotation: CylinderGeometry starts at angle 0 along +Z, CircleGeometry starts at +X
      mBot.rotation.z = Math.PI / 2;
      mTop.rotation.z = -Math.PI / 2;

      // Height line
      addHelperLine(new THREE.Vector3(0, -h / 2, 0), new THREE.Vector3(0, h / 2, 0), 0xf59e0b);

      if (isVol) {
        group.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.92, h * 0.92, n), volMat));
      }
      grid.position.y = -h / 2 - 0.1;
    } else if (shape === 'pyramid') {
      const a = pA * scaleFactor;
      const r = a / Math.SQRT2;
      const h = pH * scaleFactor;

      const latGeom = new THREE.ConeGeometry(r, h, 4, 1, true);
      latGeom.rotateY(Math.PI / 4);
      addMeshWithEdges(latGeom, latMat, 0, true);

      const baseGeom = new THREE.PlaneGeometry(a, a);
      const mBot = new THREE.Mesh(baseGeom, baseMat);
      mBot.position.y = -h / 2;
      mBot.rotation.x = Math.PI / 2;
      group.add(mBot);
      group.add(new THREE.LineSegments(new THREE.EdgesGeometry(baseGeom), edgeMat)).position.set(0, -h / 2, 0);

      // Height h (amber) from center to apex
      addHelperLine(new THREE.Vector3(0, -h / 2, 0), new THREE.Vector3(0, h / 2, 0), 0xf59e0b);
      // Apothem l (pink/rose) from midpoint of front edge to apex
      addHelperLine(new THREE.Vector3(0, -h / 2, a / 2), new THREE.Vector3(0, h / 2, 0), 0xfb7185);
      // Connect base center to front midpoint to form right triangle!
      addHelperLine(new THREE.Vector3(0, -h / 2, 0), new THREE.Vector3(0, -h / 2, a / 2), 0x06b6d4);

      if (isVol) {
        const volG = new THREE.ConeGeometry(r * 0.92, h * 0.92, 4);
        volG.rotateY(Math.PI / 4);
        group.add(new THREE.Mesh(volG, volMat));
      }
      grid.position.y = -h / 2 - 0.1;
    } else if (shape === 'cylinder') {
      const r = pA * scaleFactor;
      const h = pH * scaleFactor;

      const latGeom = new THREE.CylinderGeometry(r, r, h, 40, 1, true);
      const latMesh = new THREE.Mesh(latGeom, latMat);
      group.add(latMesh);

      const capGeom = new THREE.CircleGeometry(r, 40);
      const mBot = new THREE.Mesh(capGeom, baseMat);
      mBot.position.y = -h / 2;
      mBot.rotation.x = Math.PI / 2;
      group.add(mBot);

      const mTop = new THREE.Mesh(capGeom, baseMat);
      mTop.position.y = h / 2;
      mTop.rotation.x = -Math.PI / 2;
      group.add(mTop);

      // Circle rings for crisp edges
      const ringG = new THREE.RingGeometry(r - 0.015, r + 0.015, 48);
      const rBot = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: edgeColor, side: THREE.DoubleSide }));
      rBot.position.y = -h / 2;
      rBot.rotation.x = Math.PI / 2;
      group.add(rBot);
      const rTop = rBot.clone();
      rTop.position.y = h / 2;
      group.add(rTop);

      // Radius & Height lines
      addHelperLine(new THREE.Vector3(0, -h / 2, 0), new THREE.Vector3(r, -h / 2, 0), 0x06b6d4);
      addHelperLine(new THREE.Vector3(0, -h / 2, 0), new THREE.Vector3(0, h / 2, 0), 0xf59e0b);

      if (isVol) {
        group.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 0.92, h * 0.92, 36), volMat));
      }
      grid.position.y = -h / 2 - 0.1;
    } else if (shape === 'cone') {
      const r = pA * scaleFactor;
      const h = pH * scaleFactor;

      const latGeom = new THREE.ConeGeometry(r, h, 40, 1, true);
      group.add(new THREE.Mesh(latGeom, latMat));

      const capGeom = new THREE.CircleGeometry(r, 40);
      const mBot = new THREE.Mesh(capGeom, baseMat);
      mBot.position.y = -h / 2;
      mBot.rotation.x = Math.PI / 2;
      group.add(mBot);

      const ringG = new THREE.RingGeometry(r - 0.015, r + 0.015, 48);
      const rBot = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: edgeColor, side: THREE.DoubleSide }));
      rBot.position.y = -h / 2;
      rBot.rotation.x = Math.PI / 2;
      group.add(rBot);

      // Right triangle l^2 = r^2 + h^2
      addHelperLine(new THREE.Vector3(0, -h / 2, 0), new THREE.Vector3(0, h / 2, 0), 0xf59e0b); // h
      addHelperLine(new THREE.Vector3(0, -h / 2, 0), new THREE.Vector3(r, -h / 2, 0), 0x06b6d4); // r
      addHelperLine(new THREE.Vector3(r, -h / 2, 0), new THREE.Vector3(0, h / 2, 0), 0xfb7185); // l

      if (isVol) {
        group.add(new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, h * 0.92, 36), volMat));
      }
      grid.position.y = -h / 2 - 0.1;
    } else if (shape === 'sphere') {
      const r = pA * scaleFactor;
      const sphGeom = new THREE.SphereGeometry(r, 36, 28);
      const shellMat = isVol ? latMat : mode === 'base' ? latMat : latMat;
      group.add(new THREE.Mesh(sphGeom, shellMat));

      // Great circle (equator)
      const eqG = new THREE.TorusGeometry(r + 0.01, 0.025, 12, 64);
      const eqMesh = new THREE.Mesh(
        eqG,
        new THREE.MeshBasicMaterial({ color: mode === 'base' ? 0x06b6d4 : 0xf59e0b })
      );
      eqMesh.rotation.x = Math.PI / 2;
      group.add(eqMesh);

      if (mode === 'base') {
        const disk = new THREE.Mesh(new THREE.CircleGeometry(r, 48), baseMat);
        disk.rotation.x = Math.PI / 2;
        group.add(disk);
      }

      // Radius vector
      addHelperLine(new THREE.Vector3(0, 0, 0), new THREE.Vector3(r, 0, 0), 0x06b6d4);

      if (isVol) {
        group.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.92, 32, 24), volMat));
      }
      grid.position.y = -r - 0.15;
    } else if (shape === 'frustum-pyramid' || shape === 'frustum-cone') {
      const isPy = shape === 'frustum-pyramid';
      const segs = isPy ? 4 : 40;
      const R = Math.max(pA, pB + 0.5) * (isPy ? scaleFactor / Math.SQRT2 : scaleFactor);
      const r = Math.min(pB, Math.max(pA, pB + 0.5) - 0.5) * (isPy ? scaleFactor / Math.SQRT2 : scaleFactor);
      const h = pH * scaleFactor;

      const latGeom = new THREE.CylinderGeometry(r, R, h, segs, 1, true);
      if (isPy) latGeom.rotateY(Math.PI / 4);
      addMeshWithEdges(latGeom, latMat, 0, isPy);

      const botCap = new THREE.CircleGeometry(R, segs);
      const topCap = new THREE.CircleGeometry(r, segs);
      const mBot = new THREE.Mesh(botCap, baseMat);
      mBot.position.y = -h / 2;
      mBot.rotation.x = Math.PI / 2;
      if (isPy) mBot.rotation.z = Math.PI / 4;
      group.add(mBot);

      const mTop = new THREE.Mesh(topCap, baseMat);
      mTop.position.y = h / 2;
      mTop.rotation.x = -Math.PI / 2;
      if (isPy) mTop.rotation.z = -Math.PI / 4;
      group.add(mTop);

      addHelperLine(new THREE.Vector3(0, -h / 2, 0), new THREE.Vector3(0, h / 2, 0), 0xf59e0b);

      if (isVol) {
        const vG = new THREE.CylinderGeometry(r * 0.92, R * 0.92, h * 0.92, segs);
        if (isPy) vG.rotateY(Math.PI / 4);
        group.add(new THREE.Mesh(vG, volMat));
      }
      grid.position.y = -h / 2 - 0.1;
    }

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
    };
  }, [shape, mode, unfolded, pA, pB, pH, prismSides, theme]);

  // 2D Unfolded Net SVG Generator
  const renderNet = () => {
    if (shape === 'sphere') {
      return (
        <div className="flex flex-col items-center justify-center h-full p-5 text-center space-y-2">
          <div className="text-sm font-semibold text-[var(--accent-amber)]">
            Сфера не имеет точной плоской развёртки
          </div>
          <p className="text-xs text-[var(--text-secondary)] max-w-xs">
            Поверхность шара имеет положительную гауссову кривизну — её невозможно развернуть на плоскость без растяжений и разрывов (поэтому на картах мира возникают искажения).
          </p>
        </div>
      );
    }

    if (shape === 'cylinder') {
      const r = pA;
      const h = pH;
      const circ = 2 * Math.PI * r;
      return (
        <svg viewBox="0 0 340 260" className="w-full h-full">
          {/* Top circle */}
          <circle cx="170" cy="44" r="30" fill="rgba(6,182,212,0.28)" stroke="#06B6D4" strokeWidth="2" />
          <text x="170" y="48" textAnchor="middle" fontSize="10" fill="var(--text-primary)">
            Sосн = πr²
          </text>
          {/* Lateral rectangle */}
          <rect x="65" y="78" width="210" height="104" fill="rgba(16,185,129,0.26)" stroke="#10B981" strokeWidth="2" />
          <text x="170" y="125" textAnchor="middle" fontSize="11" fontWeight="600" fill="#10B981">
            Sбок = 2πr · h = {fmt(metrics.sLat)} см²
          </text>
          <text x="170" y="142" textAnchor="middle" fontSize="10" fill="var(--text-secondary)">
            Ширина = 2πr ≈ {fmt(circ)} см
          </text>
          <text x="56" y="132" textAnchor="end" fontSize="10" fill="#F59E0B">
            h={fmt(h)}
          </text>
          {/* Bottom circle */}
          <circle cx="170" cy="216" r="30" fill="rgba(6,182,212,0.28)" stroke="#06B6D4" strokeWidth="2" />
          <text x="170" y="220" textAnchor="middle" fontSize="10" fill="var(--text-primary)">
            Sосн = πr²
          </text>
        </svg>
      );
    }

    if (shape === 'cone') {
      const r = pA;
      const h = pH;
      const l = Math.hypot(r, h);
      const theta = Math.min(320, Math.max(45, (360 * r) / l));
      const rad = (theta * Math.PI) / 180;
      const Rpx = 95;
      const cx = 170;
      const cy = 120;
      const aStart = -Math.PI / 2 - rad / 2;
      const aEnd = -Math.PI / 2 + rad / 2;
      const x1 = cx + Rpx * Math.cos(aStart);
      const y1 = cy + Rpx * Math.sin(aStart);
      const x2 = cx + Rpx * Math.cos(aEnd);
      const y2 = cy + Rpx * Math.sin(aEnd);
      const large = theta > 180 ? 1 : 0;
      return (
        <svg viewBox="0 0 340 260" className="w-full h-full">
          <path
            d={`M ${cx} ${cy} L ${x1} ${y1} A ${Rpx} ${Rpx} 0 ${large} 1 ${x2} ${y2} Z`}
            fill="rgba(16,185,129,0.26)"
            stroke="#10B981"
            strokeWidth="2"
          />
          <text x={cx} y={cy - 44} textAnchor="middle" fontSize="10" fontWeight="600" fill="#10B981">
            Сектор: Sбок = πrl
          </text>
          <text x={cx} y={cy - 28} textAnchor="middle" fontSize="10" fill="var(--text-secondary)">
            Радиус = l ≈ {fmt(l)} см
          </text>
          <circle cx={cx} cy={cy + 64} r="36" fill="rgba(6,182,212,0.28)" stroke="#06B6D4" strokeWidth="2" />
          <text x={cx} y={cy + 68} textAnchor="middle" fontSize="10" fill="var(--text-primary)">
            Основание πr²
          </text>
        </svg>
      );
    }

    if (shape === 'cube' || shape === 'parallelepiped') {
      return (
        <svg viewBox="0 0 340 260" className="w-full h-full">
          {/* Classic cross net: 4 lateral + 2 bases */}
          <rect x="135" y="25" width="70" height="50" fill="rgba(6,182,212,0.28)" stroke="#06B6D4" strokeWidth="2" />
          <rect x="65" y="75" width="70" height="55" fill="rgba(16,185,129,0.25)" stroke="#10B981" strokeWidth="2" />
          <rect x="135" y="75" width="70" height="55" fill="rgba(16,185,129,0.25)" stroke="#10B981" strokeWidth="2" />
          <rect x="205" y="75" width="70" height="55" fill="rgba(16,185,129,0.25)" stroke="#10B981" strokeWidth="2" />
          <rect x="275" y="75" width="45" height="55" fill="rgba(16,185,129,0.25)" stroke="#10B981" strokeWidth="2" />
          <rect x="135" y="130" width="70" height="50" fill="rgba(6,182,212,0.28)" stroke="#06B6D4" strokeWidth="2" />
          <text x="170" y="54" textAnchor="middle" fontSize="10" fill="var(--text-primary)">Верх. осн.</text>
          <text x="170" y="106" textAnchor="middle" fontSize="10" fill="#10B981">Бок. грань</text>
          <text x="170" y="159" textAnchor="middle" fontSize="10" fill="var(--text-primary)">Нижн. осн.</text>
          <text x="170" y="218" textAnchor="middle" fontSize="11" fill="var(--text-secondary)">
            Sполн = 2Sосн + Sбок = {fmt(metrics.sTotal)} см²
          </text>
        </svg>
      );
    }

    if (shape === 'pyramid') {
      return (
        <svg viewBox="0 0 340 260" className="w-full h-full">
          <rect x="130" y="90" width="80" height="80" fill="rgba(6,182,212,0.28)" stroke="#06B6D4" strokeWidth="2" />
          <polygon points="130,90 210,90 170,22" fill="rgba(16,185,129,0.26)" stroke="#10B981" strokeWidth="2" />
          <polygon points="210,90 210,170 278,130" fill="rgba(16,185,129,0.26)" stroke="#10B981" strokeWidth="2" />
          <polygon points="130,170 210,170 170,238" fill="rgba(16,185,129,0.26)" stroke="#10B981" strokeWidth="2" />
          <polygon points="130,90 130,170 62,130" fill="rgba(16,185,129,0.26)" stroke="#10B981" strokeWidth="2" />
          <text x="170" y="134" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--text-primary)">
            Sосн
          </text>
          <text x="170" y="68" textAnchor="middle" fontSize="10" fill="#10B981">Грань</text>
        </svg>
      );
    }

    // Prism or frustum net
    return (
      <svg viewBox="0 0 340 260" className="w-full h-full">
        <rect x="45" y="80" width="250" height="95" fill="rgba(16,185,129,0.22)" stroke="#10B981" strokeWidth="2" />
        <line x1="107" y1="80" x2="107" y2="175" stroke="#10B981" strokeDasharray="4 3" />
        <line x1="170" y1="80" x2="170" y2="175" stroke="#10B981" strokeDasharray="4 3" />
        <line x1="232" y1="80" x2="232" y2="175" stroke="#10B981" strokeDasharray="4 3" />
        <rect x="107" y="25" width="63" height="55" fill="rgba(6,182,212,0.28)" stroke="#06B6D4" strokeWidth="2" />
        <rect x="107" y="175" width="63" height="55" fill="rgba(6,182,212,0.28)" stroke="#06B6D4" strokeWidth="2" />
        <text x="170" y="130" textAnchor="middle" fontSize="11" fontWeight="600" fill="#10B981">
          Боковая поверхность: Sбок = {fmt(metrics.sLat)} см²
        </text>
      </svg>
    );
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Box className="w-4 h-4 text-[var(--accent-emerald)]" />
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            3D-лаборатория: {SHAPE_LABELS[shape]}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {allowShapeSwitch && (
            <select
              value={shape}
              onChange={(e) => setShape(e.target.value as StereometryShape)}
              className="text-xs rounded-lg px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
            >
              {Object.entries(SHAPE_LABELS).map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
          )}
          {!unfolded && (
            <button
              type="button"
              onClick={() => cameraResetRef.current?.()}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
              title="Сбросить камеру"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher: Base / Lateral / Total / Volume + Unfold */}
      <div className="p-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/40 flex flex-wrap gap-1.5">
        {[
          { id: 'base' as const, label: 'Только основание (Sосн)', color: 'cyan' },
          { id: 'lateral' as const, label: 'Только боковая (Sбок)', color: 'emerald' },
          { id: 'total' as const, label: 'Полная поверхн. (Sполн)', color: 'emerald' },
          { id: 'volume' as const, label: 'Объём (V)', color: 'amber' },
        ].map((btn) => {
          const active = !unfolded && mode === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                setUnfolded(false);
                setMode(btn.id);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all ${
                active
                  ? btn.color === 'cyan'
                    ? 'bg-[#06B6D4]/15 border-[#06B6D4] text-[#06B6D4]'
                    : btn.color === 'amber'
                    ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-[#F59E0B]'
                    : 'bg-[#10B981]/15 border-[#10B981] text-[#10B981]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {btn.label}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setUnfolded((u) => !u)}
          className={`ml-auto px-2.5 py-1 rounded-lg text-[11px] font-medium border flex items-center gap-1 transition-all ${
            unfolded
              ? 'bg-[#06B6D4]/20 border-[#06B6D4] text-[#06B6D4]'
              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[#06B6D4]'
          }`}
        >
          {unfolded ? <Maximize2 className="w-3 h-3" /> : <Layers className="w-3 h-3" />}
          {unfolded ? 'Вернуть 3D-вид' : 'Развернуть фигуру'}
        </button>
      </div>

      {/* 3D Canvas or 2D Unfolded Net */}
      <div className="relative w-full h-[290px] sm:h-[310px] bg-[var(--bg-primary)]/30">
        {!unfolded ? (
          <>
            <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
            <div className="absolute bottom-2 left-2 right-2 flex justify-between pointer-events-none">
              <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--bg-surface)]/85 border border-[var(--border-subtle)] text-[var(--text-muted)]">
                Вращайте мышкой • Колёсико — масштаб
              </span>
              {(shape === 'pyramid' || shape === 'cone') && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--bg-surface)]/85 border border-[var(--border-subtle)] text-[#FB7185]">
                  Жёлтая — высота h • Розовая — {shape === 'pyramid' ? 'апофема l' : 'образующая l'}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="w-full h-full p-2">{renderNet()}</div>
        )}
      </div>

      {/* Dimension Sliders */}
      <div className="p-3.5 border-t border-[var(--border-subtle)] space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {shape === 'cube' && (
            <DimSlider label="Ребро a (см)" value={pA} min={1.5} max={7} step={0.5} onChange={setPA} />
          )}
          {shape === 'parallelepiped' && (
            <>
              <DimSlider label="Длина a (см)" value={pA} min={2} max={8} step={0.5} onChange={setPA} />
              <DimSlider label="Ширина b (см)" value={pB} min={1.5} max={7} step={0.5} onChange={setPB} />
              <DimSlider label="Высота h (см)" value={pH} min={2} max={8} step={0.5} onChange={setPH} />
            </>
          )}
          {shape === 'prism' && (
            <>
              <DimSlider label="Сторона осн. a (см)" value={pA} min={1.5} max={6} step={0.5} onChange={setPA} />
              <DimSlider label="Высота h (см)" value={pH} min={2} max={8} step={0.5} onChange={setPH} />
              <div className="flex items-center gap-1.5 col-span-full">
                <span className="text-xs text-[var(--text-secondary)] mr-1">Основание:</span>
                {[3, 4, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPrismSides(n)}
                    className={`px-2 py-0.5 rounded text-xs border ${
                      prismSides === n
                        ? 'bg-[var(--accent-emerald)]/15 border-[var(--accent-emerald)] text-[var(--accent-emerald)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {n}-угольник
                  </button>
                ))}
              </div>
            </>
          )}
          {(shape === 'pyramid' || shape === 'cylinder' || shape === 'cone') && (
            <>
              <DimSlider
                label={shape === 'pyramid' ? 'Сторона осн. a (см)' : 'Радиус r (см)'}
                value={pA}
                min={1.5}
                max={6}
                step={0.5}
                onChange={setPA}
              />
              <DimSlider label="Высота h (см)" value={pH} min={2} max={8} step={0.5} onChange={setPH} />
            </>
          )}
          {shape === 'sphere' && (
            <DimSlider label="Радиус r (см)" value={pA} min={1.5} max={6} step={0.5} onChange={setPA} />
          )}
          {(shape === 'frustum-pyramid' || shape === 'frustum-cone') && (
            <>
              <DimSlider
                label={shape === 'frustum-pyramid' ? 'Нижнее осн. a (см)' : 'Нижний радиус R (см)'}
                value={pA}
                min={2.5}
                max={7}
                step={0.5}
                onChange={setPA}
              />
              <DimSlider
                label={shape === 'frustum-pyramid' ? 'Верхнее осн. b (см)' : 'Верхний радиус r (см)'}
                value={pB}
                min={1}
                max={5}
                step={0.5}
                onChange={setPB}
              />
              <DimSlider label="Высота h (см)" value={pH} min={2} max={7} step={0.5} onChange={setPH} />
            </>
          )}
        </div>

        {/* Readout Cards: Sосн, Sбок, Sполн, V */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <div
            className={`rounded-lg px-2.5 py-1.5 border transition-colors ${
              mode === 'base'
                ? 'bg-[#06B6D4]/15 border-[#06B6D4]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
            }`}
          >
            <div className="text-[10px] text-[#06B6D4] font-semibold">Sосн (площадь основания)</div>
            <div className="text-xs font-mono-math font-semibold text-[var(--text-primary)]">
              {fmt(metrics.sBase)} см²
            </div>
          </div>

          <div
            className={`rounded-lg px-2.5 py-1.5 border transition-colors ${
              mode === 'lateral'
                ? 'bg-[#10B981]/15 border-[#10B981]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
            }`}
          >
            <div className="text-[10px] text-[#10B981] font-semibold">Sбок (боковая поверхн.)</div>
            <div className="text-xs font-mono-math font-semibold text-[var(--text-primary)]">
              {fmt(metrics.sLat)} см²
            </div>
          </div>

          <div
            className={`rounded-lg px-2.5 py-1.5 border transition-colors ${
              mode === 'total'
                ? 'bg-[#10B981]/15 border-[#10B981]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
            }`}
          >
            <div className="text-[10px] text-[var(--text-secondary)] font-semibold">Sполн (полная поверхн.)</div>
            <div className="text-xs font-mono-math font-semibold text-[var(--text-primary)]">
              {fmt(metrics.sTotal)} см²
            </div>
          </div>

          <div
            className={`rounded-lg px-2.5 py-1.5 border transition-colors ${
              mode === 'volume'
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
            }`}
          >
            <div className="text-[10px] text-[#F59E0B] font-semibold">V (объём тела)</div>
            <div className="text-xs font-mono-math font-semibold text-[var(--text-primary)]">
              {fmt(metrics.vol)} см³
            </div>
          </div>
        </div>

        {metrics.extraLabel && (
          <div className="text-[11px] flex justify-between px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <span className="text-[var(--text-secondary)]">{metrics.extraLabel}</span>
            <span className="font-mono-math font-semibold text-[var(--accent-cyan)]">
              {metrics.extraVal}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

const DimSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, onChange }) => (
  <div className="space-y-1">
    <div className="flex justify-between text-xs">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <span className="font-mono-math font-semibold text-[var(--accent-emerald)]">{fmt(value)}</span>
    </div>
    <input
      type="range"
      className="w-full math-slider"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
    />
  </div>
);
