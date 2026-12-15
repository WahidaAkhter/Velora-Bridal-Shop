import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { gownStudioAssets } from '../data/gownStudioAssets';
import { MANNEQUIN_REFERENCE } from '../three/mannequin/MannequinReference';
import { createGLBFittingItem } from '../three/garments/GarmentFittingEngine';
import { resolveGownFit } from '../three/garments/GarmentRegistry';
import { resolveAccessoryFit } from '../three/accessories/AccessoryRegistry';
import { createFitVisualization } from '../three/diagnostics/FitVisualization';
import {
  applyGarmentColorToScene,
  cloneGLBScene,
  disposeSceneResources,
  loadGLBAsset,
  preloadGLBAssets,
  useClonedGLB
} from '../three/assets/AssetLoader';

const VIEW_ANGLES = {
  front: 0,
  threeQuarter: Math.PI / 4,
  left: Math.PI / 2,
  right: -Math.PI / 2,
  back: Math.PI
};

const TARGET_CENTER = new THREE.Vector3(0, 0.81, 0);

/**
 * Render one fitted GLB item (gown or accessory) loaded from cache, cloned per instance,
 * tinted with the active colour if applicable, and transformed strictly by its fitting offsets.
 */
const FittedGLBItem = ({ id, fit, colorValue, tintable = false, adjustments, onSelectAsset, onValidated }) => {
  const { scene: clonedScene } = useClonedGLB(fit?.modelUrl);

  const fittingRoot = useMemo(() => {
    if (!clonedScene || !fit) return null;
    if (tintable && colorValue) {
      applyGarmentColorToScene(clonedScene, colorValue);
    }
    const root = createGLBFittingItem({ id, fit, glbScene: clonedScene, adjustments });
    root.traverse((obj) => {
      if (obj.isMesh) obj.userData.fittingItemId = id;
    });
    return root;
  }, [clonedScene, fit, id, tintable, colorValue, adjustments]);

  useEffect(() => {
    if (fittingRoot) onValidated?.(id, fittingRoot.userData.validation, fittingRoot);
    return () => {
      if (fittingRoot) {
        onValidated?.(id, null, null);
        disposeSceneResources(fittingRoot);
      }
    };
  }, [fittingRoot, id, onValidated]);

  if (!fittingRoot) return null;
  return (
    <primitive
      object={fittingRoot}
      onClick={(e) => {
        if (!onSelectAsset) return;
        e.stopPropagation();
        onSelectAsset(id);
      }}
    />
  );
};

const ModelScene = ({
  gown,
  color,
  selected = {},
  adjustments = {},
  view = 'front',
  orbitDelta = 0,
  zoom = 3.15,
  showDiagnostics = false,
  onDiagnosticReport,
  onSelectAsset
}) => {
  const { gl, invalidate, camera } = useThree();
  const [mannequinScene, setMannequinScene] = useState(null);
  const [validatedMap, setValidatedMap] = useState({});
  const fittedNodesRef = useRef({});
  const orbitRef = useRef({ yaw: VIEW_ANGLES[view] ?? 0, pitch: 0.04, dragging: false, startX: 0, startY: 0, startYaw: 0, startPitch: 0 });

  // Preload core gown + mannequin GLBs once for instant switching
  useEffect(() => {
    if(window.matchMedia('(max-width: 760px)').matches||navigator.connection?.saveData)return
    preloadGLBAssets([
      gownStudioAssets.model.path,
      ...Object.values(gownStudioAssets.gowns).map((g) => g.modelUrl)
    ]);
  }, []);

  // Load standardized faceless female dressmaking mannequin GLB
  useEffect(() => {
    let mounted = true;
    loadGLBAsset(gownStudioAssets.model.path)
      .then((gltf) => {
        if (!mounted || !gltf) return;
        const cloned = cloneGLBScene(gltf);
        cloned.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.material = new THREE.MeshPhysicalMaterial({
            color: '#eee6da',
            roughness: 0.76,
            metalness: 0,
            sheen: 0.16,
            sheenColor: '#f7f1e7',
            sheenRoughness: 0.85,
            clearcoat: 0
          });
          obj.castShadow = true;
          obj.receiveShadow = true;
        });
        setMannequinScene(cloned);
        invalidate();
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [invalidate]);

  useEffect(() => () => disposeSceneResources(mannequinScene), [mannequinScene]);

  const gownFit = useMemo(() => (gown ? resolveGownFit(gown) : null), [gown]);

  const activeAccessories = useMemo(() => {
    const list = [];
    const groups = ['belts', 'veils', 'sleeves', 'capes', 'overskirts', 'neck', 'jewelry', 'other'];
    groups.forEach((groupKey) => {
      const val = selected[groupKey];
      const ids = Array.isArray(val) ? val : val ? [val] : [];
      ids.forEach((id) => {
        const fit = resolveAccessoryFit(id);
        if (fit) {
          list.push({
            id,
            fit,
            tintable: groupKey === 'overskirts' || id === 'mikado-bow' || id === 'silk-scarf'
          });
        }
      });
    });
    return list;
  }, [selected]);

  const handleValidated = useMemo(() => (id, report, node) => {
    if (node) fittedNodesRef.current[id] = node;
    else delete fittedNodesRef.current[id];
    setValidatedMap((prev) => {
      if (!report) {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: report };
    });
    invalidate();
  }, [invalidate]);

  // Diagnostics overlay
  const diagnostics = useMemo(() => {
    if (!showDiagnostics || !mannequinScene) return null;
    const nodes = Object.values(fittedNodesRef.current).filter(Boolean);
    return createFitVisualization(mannequinScene, nodes);
  }, [showDiagnostics, mannequinScene, validatedMap]);

  useEffect(() => () => { if (diagnostics) disposeSceneResources(diagnostics); }, [diagnostics]);

  useEffect(() => {
    onDiagnosticReport?.({
      mannequin: { source: gownStudioAssets.model.path, dimensions: MANNEQUIN_REFERENCE.bounds, units: MANNEQUIN_REFERENCE.units },
      garments: Object.entries(validatedMap).map(([id, report]) => ({ id, ...report }))
    });
  }, [onDiagnosticReport, validatedMap]);

  // Sync preset camera view + explicit orbit delta independently from garment transforms
  useEffect(() => {
    orbitRef.current.yaw = (VIEW_ANGLES[view] ?? 0) + orbitDelta;
    const r = zoom;
    const { yaw, pitch } = orbitRef.current;
    camera.position.set(
      TARGET_CENTER.x + Math.sin(yaw) * Math.cos(pitch) * r,
      TARGET_CENTER.y + Math.sin(pitch) * r,
      TARGET_CENTER.z + Math.cos(yaw) * Math.cos(pitch) * r
    );
    camera.lookAt(TARGET_CENTER);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, view, orbitDelta, zoom, invalidate]);

  // Pointer drag orbit & wheel zoom around mannequin center (never moves garments!)
  useEffect(() => {
    const canvas = gl.domElement;
    const updateCameraFromOrbit = (dist) => {
      const { yaw, pitch } = orbitRef.current;
      camera.position.set(
        TARGET_CENTER.x + Math.sin(yaw) * Math.cos(pitch) * dist,
        TARGET_CENTER.y + Math.sin(pitch) * dist,
        TARGET_CENTER.z + Math.cos(yaw) * Math.cos(pitch) * dist
      );
      camera.lookAt(TARGET_CENTER);
      camera.updateProjectionMatrix();
      invalidate();
    };
    const onPointerDown = (e) => {
      orbitRef.current.dragging = true;
      orbitRef.current.startX = e.clientX;
      orbitRef.current.startY = e.clientY;
      orbitRef.current.startYaw = orbitRef.current.yaw;
      orbitRef.current.startPitch = orbitRef.current.pitch;
      canvas.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e) => {
      if (!orbitRef.current.dragging) return;
      const dist = camera.position.distanceTo(TARGET_CENTER);
      orbitRef.current.yaw = orbitRef.current.startYaw - (e.clientX - orbitRef.current.startX) * 0.009;
      orbitRef.current.pitch = THREE.MathUtils.clamp(orbitRef.current.startPitch + (e.clientY - orbitRef.current.startY) * 0.005, -0.35, 0.55);
      updateCameraFromOrbit(dist);
    };
    const onPointerUp = () => { orbitRef.current.dragging = false; };
    const onWheel = (e) => {
      e.preventDefault();
      const dist = THREE.MathUtils.clamp(camera.position.distanceTo(TARGET_CENTER) + e.deltaY * 0.0022, 1.75, 4.1);
      updateCameraFromOrbit(dist);
    };
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [camera, gl, invalidate]);

  return (
    <group>
      {mannequinScene && <primitive object={mannequinScene} />}
      {gown && gownFit && (
        <FittedGLBItem
          key={`gown-${gown.id}`}
          id="gown"
          fit={gownFit}
          colorValue={color?.value}
          tintable
          adjustments={adjustments.gown}
          onSelectAsset={onSelectAsset}
          onValidated={handleValidated}
        />
      )}
      {activeAccessories.map(({ id, fit, tintable }) => (
        <FittedGLBItem
          key={`acc-${id}`}
          id={id}
          fit={fit}
          colorValue={color?.value}
          tintable={tintable}
          adjustments={adjustments[id]}
          onSelectAsset={onSelectAsset}
          onValidated={handleValidated}
        />
      ))}
      {diagnostics && <primitive object={diagnostics} />}
    </group>
  );
};

export default function GownModelThree({
  gown,
  color,
  selected = {},
  adjustments = {},
  view = 'front',
  orbitDelta = 0,
  zoom = 3.15,
  showDiagnostics = false,
  onDiagnosticReport,
  onSelectAsset
}) {
  const compact=window.matchMedia('(max-width: 760px)').matches
  return (
    <Canvas
      className="studio-three-canvas"
      camera={{ position: [0, 0.85, 3.15], fov: 32, near: 0.05, far: 25 }}
      dpr={[1, compact?1.15:1.75]}
      frameloop="demand"
      shadows={!compact}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      onCreated={({ gl, scene, camera }) => {
        scene.background = new THREE.Color('#eae2d7');
        camera.lookAt(TARGET_CENTER);
        camera.updateProjectionMatrix();
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.06;
      }}
    >
      <hemisphereLight args={['#fffaf3', '#968779', 1.9]} />
      <directionalLight
        castShadow={!compact}
        color="#fff6ea"
        intensity={2.15}
        position={[-0.7, 1.8, 1.8]}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight color="#dfd0be" intensity={0.95} position={[0.9, 1.1, -1.2]} />
      <directionalLight color="#f3ebe0" intensity={0.65} position={[-0.9, 0.9, -1.0]} />

      <ModelScene
        gown={gown}
        color={color}
        selected={selected}
        adjustments={adjustments}
        view={view}
        orbitDelta={orbitDelta}
        zoom={zoom}
        showDiagnostics={showDiagnostics}
        onDiagnosticReport={onDiagnosticReport}
        onSelectAsset={onSelectAsset}
      />

      {/* Subtle studio pedestal floor shadow disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
        <circleGeometry args={[0.72, 64]} />
        <meshStandardMaterial color="#dfd5c8" roughness={0.96} metalness={0} />
      </mesh>
    </Canvas>
  );
}
