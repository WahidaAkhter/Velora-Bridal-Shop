import * as THREE from 'three';
import { MANNEQUIN_REFERENCE } from '../mannequin/MannequinReference';

export const validateFittingItem = (object, fit) => {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const finite = [...box.min.toArray(), ...box.max.toArray(), ...size.toArray()].every(Number.isFinite);
  const nonZero = size.x > 0.001 && size.y > 0.001 && size.z > 0.001;
  const withinStudioFloor = box.min.y >= -0.05 && box.max.y <= MANNEQUIN_REFERENCE.height + 0.15;
  const proxy = fit.geometryStatus !== 'production-asset';
  const pass = finite && nonZero && withinStudioFloor;

  return {
    status: !pass ? 'FAIL' : proxy ? 'WARNING' : 'PASS',
    message: !pass
      ? 'Geometry has invalid bounds or extends outside mannequin limits.'
      : proxy
        ? 'Procedural preview only; body-matched garment GLB is not present.'
        : 'Preview geometry is within mannequin bounds.',
    bounds: { min: box.min.toArray(), max: box.max.toArray(), size: size.toArray() },
    center: box.getCenter(new THREE.Vector3()).toArray(),
    attachmentPoint: fit.attachmentPoint,
    source: fit.source,
    modelUrl: fit.modelUrl
  };
};
