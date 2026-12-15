import { gownStudioAssets } from '../../data/gownStudioAssets';
import { MANNEQUIN_REFERENCE } from '../mannequin/MannequinReference';

/** Per-accessory attachment metadata; coordinates are metres in mannequin space. */
export const resolveAccessoryFit = (accessoryId) => {
  const source = gownStudioAssets.accessories[accessoryId];
  if (!source) return null;
  return {
    id: accessoryId,
    source: source.source,
    modelUrl: source.modelUrl || null,
    attachmentPoint: source.anchor,
    defaultPosition: source.defaultPosition,
    defaultRotation: source.defaultRotation || [0, 0, 0],
    defaultScale: source.defaultScale || [1, 1, 1],
    compatibility: source.compatibleSilhouettes || ['all'],
    coordinateUnits: MANNEQUIN_REFERENCE.units,
    geometryStatus: source.modelUrl ? 'production-asset' : 'procedural-proxy'
  };
};
