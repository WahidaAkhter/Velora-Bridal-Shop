import * as THREE from 'three';
import { validateFittingItem } from './GarmentValidator';

/**
 * Wrap a loaded GLB garment/accessory scene inside a metric fitting root group
 * anchored to its designated mannequin landmark, with explicit manual offset,
 * rotation (degrees), and per-axis scale adjustments.
 */
export const createGLBFittingItem = ({ id, fit, glbScene, adjustments = {} }) => {
  const root = new THREE.Group();
  root.name = `fitting-item-${id}`;
  root.userData = {
    fittingItemId: id,
    assetStatus: fit.geometryStatus,
    attachmentPoint: fit.attachmentPoint,
    fittingConfiguration: fit
  };

  applyFittingTransform(root, fit, adjustments);
  if (glbScene) {
    glbScene.name = `geometry-${id}`;
    root.add(glbScene);
  }
  root.updateMatrixWorld(true);
  root.userData.validation = validateFittingItem(root, fit);
  return root;
};

export const applyFittingTransform = (root, fit, adjustments = {}) => {
  if (!root || !fit) return;
  const position = adjustments.position || [0, 0, 0];
  const rotation = adjustments.rotation || fit.defaultRotation || [0, 0, 0];
  const scale = adjustments.scale || fit.defaultScale || [1, 1, 1];
  root.position.set(
    fit.defaultPosition[0] + position[0],
    fit.defaultPosition[1] + position[1],
    fit.defaultPosition[2] + position[2]
  );
  root.rotation.set(...rotation.map((value) => THREE.MathUtils.degToRad(value)));
  root.scale.set(...scale);
  root.updateMatrixWorld(true);
};
