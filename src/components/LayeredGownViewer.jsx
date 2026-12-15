import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { gownStudioAssets, getGownStudioAsset } from '../data/gownStudioAssets';

const LAYER_ORDER = [
  { key: 'veils', zIndex: 2 },
  { key: 'capes', zIndex: 2 },
  { key: 'overskirts', zIndex: 3 },
  { key: 'sleeves', zIndex: 4 },
  { key: 'other', zIndex: 4 },
  { key: 'belts', zIndex: 5 },
  { key: 'neck', zIndex: 5 },
  { key: 'jewelry', zIndex: 5 }
];

const SHADE_WASH = {
  Ivory: { tint: 'transparent', opacity: 0 },
  White: { tint: '#ffffff', opacity: 0.16 },
  Champagne: { tint: '#d4b48c', opacity: 0.28 },
  Blush: { tint: '#d99e9e', opacity: 0.24 },
  'Soft pink': { tint: '#e4b8bc', opacity: 0.24 }
};

/**
 * Compute CSS transform for a pose-locked layer from metric fitting adjustments.
 */
const buildLayerTransform = (adj = {}) => {
  const pos = adj.position || [0, 0, 0];
  const rot = adj.rotation || [0, 0, 0];
  const scale = adj.scale || [1, 1, 1];
  const dxPct = pos[0] * 100;
  const dyPct = -pos[1] * 100;
  const zScale = 1 + pos[2] * 0.25;
  const rotZ = (rot[2] || 0) + (rot[1] || 0) * 0.35;
  const sx = (scale[0] ?? 1) * zScale;
  const sy = (scale[1] ?? 1) * zScale;
  return `translate(${dxPct.toFixed(2)}%, ${dyPct.toFixed(2)}%) rotate(${rotZ.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
};

export const LayeredGownViewer = ({
  gown,
  color,
  selected = {},
  adjustments = {},
  zoom = 3.15,
  onSelectAsset
}) => {
  const baseImage = gown
    ? (getGownStudioAsset(gown)?.layeredImageUrl || gown.image || gownStudioAssets.model.layeredImageUrl)
    : gownStudioAssets.model.layeredImageUrl;

  const wash = SHADE_WASH[color?.name] || SHADE_WASH.Ivory;
  const zoomScale = Math.max(0.85, Math.min(1.65, 3.15 / zoom));

  const activeLayers = useMemo(() => {
    const items = [];
    LAYER_ORDER.forEach(({ key, zIndex }) => {
      const val = selected[key];
      const ids = Array.isArray(val) ? val : val ? [val] : [];
      ids.forEach((id) => {
        const asset = gownStudioAssets.accessories[id];
        if (asset?.layeredImageUrl) {
          items.push({
            id,
            key,
            zIndex: id === 'blusher-veil' ? 6 : zIndex,
            src: asset.layeredImageUrl
          });
        }
      });
    });
    return items;
  }, [selected]);

  return (
    <div className="studio-layered-viewport" aria-label="Pose-locked layered bridal preview">
      <div
        className="studio-layered-frame"
        style={{ transform: `scale(${zoomScale.toFixed(3)})` }}
      >
        <AnimatePresence mode="wait">
          <motion.img
            key={baseImage}
            src={baseImage}
            alt={gown ? `${gown.name} fitted on faceless atelier mannequin` : 'Faceless atelier mannequin'}
            className="studio-layer-img studio-layer-base"
            style={{ transform: buildLayerTransform(adjustments.gown) }}
            initial={{ opacity: 0.5 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0.5 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={() => gown && onSelectAsset?.('gown')}
          />
        </AnimatePresence>

        {gown && wash.opacity > 0 && (
          <div
            className="studio-layer-wash"
            style={{
              backgroundColor: wash.tint,
              opacity: wash.opacity,
              mixBlendMode: color?.name === 'White' ? 'screen' : 'multiply'
            }}
            aria-hidden="true"
          />
        )}

        <AnimatePresence>
          {activeLayers.map((layer) => (
            <motion.img
              key={layer.id}
              src={layer.src}
              alt=""
              className="studio-layer-img studio-layer-accessory"
              style={{
                zIndex: layer.zIndex,
                transform: buildLayerTransform(adjustments[layer.id])
              }}
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAsset?.(layer.id);
              }}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default LayeredGownViewer;
