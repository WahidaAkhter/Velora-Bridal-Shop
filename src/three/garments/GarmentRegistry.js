import { getGownStudioAsset, getGownSilhouette } from '../../data/gownStudioAssets';
import { MANNEQUIN_REFERENCE } from '../mannequin/MannequinReference';

/** Resolve catalog entries to explicit, repeatable, silhouette-aware metric GLB fit data. */
export const resolveGownFit = (gown) => {
  const asset = getGownStudioAsset(gown);
  const silhouette = getGownSilhouette(gown);
  return {
    id: gown?.id || 'unlisted-gown',
    silhouette,
    source: asset.source,
    modelUrl: asset.modelUrl,
    attachmentPoint: asset.anchor || 'waist',
    defaultPosition: asset.defaultPosition || MANNEQUIN_REFERENCE.waist.center,
    defaultRotation: asset.defaultRotation || [0, 0, 0],
    defaultScale: asset.defaultScale || [1, 1, 1],
    compatibility: asset.compatibleSilhouettes || ['all'],
    coordinateUnits: MANNEQUIN_REFERENCE.units,
    geometryStatus: asset.modelUrl ? 'production-asset' : 'procedural-proxy'
  };
};

export const migrateLegacyFit = (fit = {}) => ({
  ...fit,
  position: (fit.position || [0, 0, 0]).map((value) => Number(value) * 0.2),
  rotation: fit.rotation || [0, 0, 0],
  scale: fit.scale || [1, 1, 1]
});
