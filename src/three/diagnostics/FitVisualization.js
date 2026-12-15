import * as THREE from 'three';
import { MANNEQUIN_REFERENCE } from '../mannequin/MannequinReference';
import { getMannequinAnchor } from '../mannequin/MannequinAnchors';

const marker = (color, position, radius = 0.013) => {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), new THREE.MeshBasicMaterial({ color, depthTest: false }));
  mesh.position.fromArray(position);
  mesh.renderOrder = 20;
  return mesh;
};

export const createFitVisualization = (mannequin, garments) => {
  const overlay = new THREE.Group();
  overlay.name = 'developer-fit-diagnostics';
  overlay.renderOrder = 20;

  const bodyBox = new THREE.Box3().setFromObject(mannequin);
  overlay.add(new THREE.Box3Helper(bodyBox, '#39778b'));
  overlay.add(new THREE.AxesHelper(0.24));
  overlay.add(marker('#39778b', bodyBox.getCenter(new THREE.Vector3()).toArray(), 0.02));

  [
    ['shoulders', MANNEQUIN_REFERENCE.shoulders.left[1], '#b98b4d'],
    ['chest', MANNEQUIN_REFERENCE.chest.referenceY, '#6f9b73'],
    ['waist', MANNEQUIN_REFERENCE.waist.referenceY, '#b36a5e'],
    ['hips', MANNEQUIN_REFERENCE.hips.referenceY, '#927ca8']
  ].forEach(([name, y, color]) => {
    const points = [new THREE.Vector3(-0.34, y, 0), new THREE.Vector3(0.34, y, 0)];
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color, depthTest: false }));
    line.name = `reference-${name}`;
    line.renderOrder = 20;
    overlay.add(line);
    overlay.add(marker(color, getMannequinAnchor(name === 'shoulders' ? 'shoulder' : name === 'hips' ? 'hip' : name)));
  });

  garments.forEach((garment) => {
    const box = new THREE.Box3().setFromObject(garment);
    overlay.add(new THREE.Box3Helper(box, garment.userData.assetStatus === 'production-asset' ? '#408c65' : '#c17f3c'));
    overlay.add(marker('#c17f3c', box.getCenter(new THREE.Vector3()).toArray(), 0.016));
  });
  return overlay;
};
