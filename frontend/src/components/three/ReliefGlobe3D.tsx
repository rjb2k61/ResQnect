import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export type GlobeMode = 'allocate' | 'forecast' | 'redistribute' | 'verify';

interface ReliefGlobe3DProps {
  heightClass?: string;
  compact?: boolean;
  activeMode?: GlobeMode;
}

interface SupplyPacket {
  mesh: THREE.Mesh;
  curve: THREE.QuadraticBezierCurve3;
  offset: number;
  speed: number;
}

function latLonToVec3(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - latDeg);
  const theta = THREE.MathUtils.degToRad(lonDeg + 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

const HUB_COORDS = [
  { lat: 26.14, lon: 91.73, kind: 'hub' }, // Guwahati NGO Alpha
  { lat: 27.47, lon: 94.91, kind: 'hub' }, // Dibrugarh Hub
  { lat: 24.83, lon: 92.78, kind: 'hub' }, // Silchar Hub
  { lat: 26.75, lon: 94.22, kind: 'village' }, // Jorhat / Majuli zone
  { lat: 26.35, lon: 92.68, kind: 'village' }, // Nagaon zone
  { lat: 26.18, lon: 90.62, kind: 'village' }, // Goalpara zone
  { lat: 27.24, lon: 94.11, kind: 'village' }, // Lakhimpur zone
  { lat: 26.92, lon: 94.63, kind: 'village' }, // Sivasagar zone
  { lat: 25.67, lon: 91.88, kind: 'village' }, // Shillong corridor
  { lat: 19.07, lon: 72.88, kind: 'hub' }, // National reserve
  { lat: 28.61, lon: 77.21, kind: 'hub' }, // Central command
  { lat: 13.08, lon: 80.27, kind: 'village' }, // Coastal node
  { lat: 22.57, lon: 88.36, kind: 'hub' }, // Kolkata staging
  { lat: 25.59, lon: 85.13, kind: 'village' }, // Patna flood plain
];

const ARC_PAIRS: [number, number][] = [
  [0, 3],
  [0, 4],
  [0, 5],
  [1, 6],
  [1, 7],
  [2, 8],
  [10, 0],
  [12, 0],
  [12, 13],
  [9, 11],
  [3, 6],
  [4, 8],
];

export function ReliefGlobe3D({
  heightClass = 'h-[320px] sm:h-[360px]',
  compact = false,
  activeMode = 'allocate',
}: ReliefGlobe3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<GlobeMode>(activeMode);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    modeRef.current = activeMode;
  }, [activeMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 220);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0.25, compact ? 4.6 : 4.85);

    const globeGroup = new THREE.Group();
    // Orient Assam / South Asia roughly forward initially
    globeGroup.rotation.y = -2.25;
    globeGroup.rotation.x = 0.28;
    scene.add(globeGroup);

    const radius = 1.52;
    const geometriesToDispose: THREE.BufferGeometry[] = [];
    const materialsToDispose: THREE.Material[] = [];

    // 1. Inner core sphere (subtle warm white/paper tint)
    const coreGeo = new THREE.SphereGeometry(radius * 0.97, 36, 36);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xf4f4f2,
      transparent: true,
      opacity: 0.78,
    });
    geometriesToDispose.push(coreGeo);
    materialsToDispose.push(coreMat);
    globeGroup.add(new THREE.Mesh(coreGeo, coreMat));

    // 2. Wireframe geodesic mesh
    const wireGeo = new THREE.IcosahedronGeometry(radius, 3);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0xd4d4d0,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
    });
    geometriesToDispose.push(wireGeo);
    materialsToDispose.push(wireMat);
    globeGroup.add(new THREE.Mesh(wireGeo, wireMat));

    // 3. Outer orbital rings
    const ringGeo1 = new THREE.TorusGeometry(radius * 1.24, 0.0055, 8, 96);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: 0xfa5d19,
      transparent: true,
      opacity: 0.35,
    });
    geometriesToDispose.push(ringGeo1);
    materialsToDispose.push(ringMat1);
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI * 0.42;
    ring1.rotation.y = 0.3;
    globeGroup.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(radius * 1.36, 0.004, 8, 96);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x262626,
      transparent: true,
      opacity: 0.14,
    });
    geometriesToDispose.push(ringGeo2);
    materialsToDispose.push(ringMat2);
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.x = -Math.PI * 0.35;
    ring2.rotation.z = 0.5;
    globeGroup.add(ring2);

    // 4. Hub & village 3D nodes
    const nodeVectors: THREE.Vector3[] = [];
    const pulseRings: { mesh: THREE.Mesh; phase: number }[] = [];
    const hubGeo = new THREE.SphereGeometry(0.044, 14, 14);
    const villageGeo = new THREE.SphereGeometry(0.032, 12, 12);
    const pulseGeo = new THREE.RingGeometry(0.048, 0.072, 24);
    const hubMat = new THREE.MeshBasicMaterial({ color: 0xfa5d19 });
    const villageMat = new THREE.MeshBasicMaterial({ color: 0x262626 });
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xfa5d19,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    geometriesToDispose.push(hubGeo, villageGeo, pulseGeo);
    materialsToDispose.push(hubMat, villageMat, pulseMat);

    HUB_COORDS.forEach((coord, idx) => {
      const pos = latLonToVec3(coord.lat, coord.lon, radius * 1.015);
      nodeVectors.push(pos);
      const isHub = coord.kind === 'hub';
      const node = new THREE.Mesh(isHub ? hubGeo : villageGeo, isHub ? hubMat : villageMat);
      node.position.copy(pos);
      globeGroup.add(node);

      if (isHub) {
        const ring = new THREE.Mesh(pulseGeo, pulseMat.clone());
        materialsToDispose.push(ring.material as THREE.Material);
        ring.position.copy(pos.clone().multiplyScalar(1.004));
        ring.lookAt(pos.clone().multiplyScalar(2));
        globeGroup.add(ring);
        pulseRings.push({ mesh: ring, phase: idx * 0.9 });
      }
    });

    // 5. Supply route arcs + animated relief packets
    const packets: SupplyPacket[] = [];
    const packetGeo = new THREE.SphereGeometry(0.034, 12, 12);
    const packetMat = new THREE.MeshBasicMaterial({ color: 0xfa5d19 });
    geometriesToDispose.push(packetGeo);
    materialsToDispose.push(packetMat);

    ARC_PAIRS.forEach(([fromIdx, toIdx], idx) => {
      const start = nodeVectors[fromIdx];
      const end = nodeVectors[toIdx];
      if (!start || !end) return;

      const dist = start.distanceTo(end);
      const mid = start.clone().add(end).multiplyScalar(0.5);
      mid.normalize().multiplyScalar(radius + 0.18 + dist * 0.22);

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const points = curve.getPoints(36);
      const arcGeo = new THREE.BufferGeometry().setFromPoints(points);
      const arcMat = new THREE.LineBasicMaterial({
        color: idx % 3 === 0 ? 0xfa5d19 : 0x262626,
        transparent: true,
        opacity: idx % 3 === 0 ? 0.52 : 0.22,
      });
      geometriesToDispose.push(arcGeo);
      materialsToDispose.push(arcMat);
      globeGroup.add(new THREE.Line(arcGeo, arcMat));

      const packetMesh = new THREE.Mesh(packetGeo, packetMat);
      globeGroup.add(packetMesh);
      packets.push({
        mesh: packetMesh,
        curve,
        offset: (idx * 0.17) % 1,
        speed: 0.22 + (idx % 4) * 0.05,
      });
    });

    // Interaction state (pointer drag + hover parallax + scroll coupling)
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let velX = 0;
    let velY = 0;
    let pointerParallaxX = 0;
    let pointerParallaxY = 0;
    let lastScrollY = window.scrollY;
    let scrollImpulse = 0;

    const dom = renderer.domElement;
    dom.style.touchAction = 'pan-y';
    dom.style.cursor = 'grab';

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointerParallaxX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.18;
        pointerParallaxY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.14;
      }
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      velY = dx * 0.0065;
      velX = dy * 0.0045;
      globeGroup.rotation.y += velY;
      globeGroup.rotation.x = THREE.MathUtils.clamp(globeGroup.rotation.x + velX, -0.85, 0.85);
    };

    const onPointerUp = () => {
      isDragging = false;
      dom.style.cursor = 'grab';
    };

    const onScroll = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollY;
      lastScrollY = currentY;
      scrollImpulse += delta * 0.00085;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 200);
      const h = Math.max(entry.contentRect.height, 200);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      const mode = modeRef.current;
      const modeSpeed =
        mode === 'redistribute' ? 1.55 : mode === 'forecast' ? 1.25 : mode === 'verify' ? 0.8 : 1.0;

      if (!isDragging) {
        const autoSpin = reducedMotion ? 0 : 0.16 * dt * modeSpeed;
        globeGroup.rotation.y += autoSpin + velY + scrollImpulse;
        globeGroup.rotation.x = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(
            globeGroup.rotation.x + velX,
            0.28 + pointerParallaxY + Math.min(0.25, window.scrollY * 0.00018),
            0.04,
          ),
          -0.85,
          0.85,
        );
        globeGroup.position.x = THREE.MathUtils.lerp(globeGroup.position.x, pointerParallaxX * 0.4, 0.05);
        velX *= 0.92;
        velY *= 0.92;
        scrollImpulse *= 0.9;
      }

      ring1.rotation.z += dt * 0.22 * modeSpeed;
      ring2.rotation.y -= dt * 0.14;

      if (!reducedMotion) {
        for (const p of packets) {
          const t = (p.offset + elapsed * p.speed * modeSpeed) % 1;
          const pt = p.curve.getPoint(t);
          p.mesh.position.copy(pt);
          const pulse = 0.85 + 0.35 * Math.sin(elapsed * 5 + p.offset * 10);
          p.mesh.scale.setScalar(pulse);
        }

        for (const pr of pulseRings) {
          const cycle = (elapsed * 1.1 + pr.phase) % 1;
          const s = 1 + cycle * 1.45;
          pr.mesh.scale.setScalar(s);
          (pr.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - cycle) * 0.55;
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('scroll', onScroll);
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [compact]);

  if (webglError) {
    return (
      <div
        className={`flex ${heightClass} items-center justify-center rounded-xl border border-[#ededed] bg-[#f9f9f9] p-6 text-center`}
      >
        <div>
          <span className="inline-block rounded-full border border-[#fa5d19]/30 bg-[#fa5d19]/10 px-3 py-1 font-mono text-[11px] font-medium text-[#fa5d19]">
            [ 3D NETWORK STANDBY ]
          </span>
          <p className="mt-2 text-xs text-[#666666]">
            WebGL context unavailable — telemetry routes remain active.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full overflow-hidden ${heightClass}`}>
      <div
        ref={mountRef}
        aria-label="Interactive 3D disaster relief logistics network globe"
        className="h-full w-full"
      />
      <div className="pointer-events-none absolute bottom-2.5 left-3 flex items-center gap-2 rounded-full border border-[#e6e6e6] bg-white/90 px-2.5 py-1 font-mono text-[10px] text-[#666666] backdrop-blur">
        <span className="h-1.5 w-1.5 rounded-full bg-[#fa5d19]" />
        <span>DRAG OR SCROLL TO ROTATE 3D NETWORK</span>
      </div>
    </div>
  );
}
