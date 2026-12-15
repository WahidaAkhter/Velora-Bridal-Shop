import { MANNEQUIN_REFERENCE } from '../three/mannequin/MannequinReference.js';

/**
 * Dual-Mode Production Asset Registry for the VELORA Bridal Studio:
 * - 3D GLB assets anchored to exact mannequin landmarks (metres, +Y up, +Z front)
 * - Pose-locked 896x1200 visual layers (JPG gowns + transparent RGBA PNG overlays)
 */
const defaultScale = [1, 1, 1];
const gownAsset = (id, silhouette, thumbnailUrl, layeredImageUrl, supportedColors) => ({
  productId: id,
  category: 'gowns',
  attachmentType: 'base-garment',
  anchor: 'waist',
  defaultPosition: MANNEQUIN_REFERENCE.waist.center,
  defaultRotation: [0, 0, 0],
  defaultScale,
  silhouette,
  compatibleSilhouettes: ['all'],
  compatibleGownIds: ['all'],
  supportedColors: supportedColors || ['Ivory', 'White', 'Champagne', 'Blush', 'Soft pink'],
  source: 'velora-fitted-glb',
  modelUrl: `/models/gowns/${id}.glb`,
  layeredImageUrl,
  thumbnailUrl
});

const accessoryAsset = (id, category, attachmentType, anchor, defaultPosition, thumbnailUrl, compatibleSilhouettes = ['all'], compatibleGownIds = ['all']) => ({
  productId: id,
  category,
  attachmentType,
  anchor,
  defaultPosition,
  defaultRotation: [0, 0, 0],
  defaultScale,
  compatibleSilhouettes,
  compatibleGownIds,
  supportedColors: ['Ivory', 'White', 'Champagne', 'Blush', 'Soft pink'],
  source: 'velora-fitted-glb',
  modelUrl: `/models/accessories/${id}.glb`,
  layeredImageUrl: `/images/studio-layers/accessories/${id}.png`,
  thumbnailUrl
});

export const gownStudioAssets = {
  model: {
    id: 'velora-mannequin-faceless',
    productId: 'velora-mannequin-faceless',
    name: 'VELORA faceless dressmaking mannequin',
    path: '/models/velora-mannequin-faceless.glb',
    layeredImageUrl: '/images/studio-layers/base-mannequin.jpg',
    format: 'glb',
    source: 'VELORA Sculpted Matte Porcelain Base',
    status: 'available'
  },
  gowns: {
    'gown-ward': gownAsset('gown-ward', 'aline', '/images/bridal/signature-ward.jpg', '/images/studio-layers/gowns/gown-ward.jpg', ['Ivory', 'White', 'Champagne', 'Blush', 'Soft pink']),
    'gown-odelle': gownAsset('gown-odelle', 'sheath', '/images/bridal/signature-odelle.jpg', '/images/studio-layers/gowns/gown-odelle.jpg', ['Ivory', 'White', 'Champagne', 'Blush']),
    'gown-opera': gownAsset('gown-opera', 'sheath', '/images/bridal/signature-opera.jpg', '/images/studio-layers/gowns/gown-opera.jpg', ['Ivory', 'White', 'Champagne', 'Soft pink']),
    'gown-nivaya': gownAsset('gown-nivaya', 'aline', '/images/bridal/signature-nivaya.jpg', '/images/studio-layers/gowns/gown-nivaya.jpg', ['Ivory', 'White', 'Champagne', 'Blush']),
    'gown-wendall': gownAsset('gown-wendall', 'basque', '/images/bridal/signature-wendall.jpg', '/images/studio-layers/gowns/gown-wendall.jpg', ['Ivory', 'White', 'Champagne', 'Blush']),
    'gown-osha': gownAsset('gown-osha', 'ball', '/images/bridal/signature-osha.jpg', '/images/studio-layers/gowns/gown-osha.jpg', ['Ivory', 'White', 'Champagne', 'Blush']),
    'gown-callista': gownAsset('gown-callista', 'sheath', '/images/bridal/style-modern-crepe.jpg', '/images/studio-layers/gowns/gown-callista.jpg', ['Ivory', 'White', 'Champagne', 'Soft pink']),
    'gown-sienna': gownAsset('gown-sienna', 'aline', '/images/studio-layers/gowns/gown-sienna.jpg', '/images/studio-layers/gowns/gown-sienna.jpg', ['Ivory', 'White', 'Champagne', 'Blush']),
    'gown-seraphina': gownAsset('gown-seraphina', 'aline', '/images/bridal/featured-lace-dream.jpg', '/images/studio-layers/gowns/gown-seraphina.jpg', ['Ivory', 'White', 'Champagne', 'Blush', 'Soft pink']),
    'gown-elora': gownAsset('gown-elora', 'mermaid', '/images/bridal/style-mermaid.jpg', '/images/studio-layers/gowns/gown-elora.jpg', ['Ivory', 'White', 'Champagne', 'Soft pink'])
  },
  accessories: {
    'crystal-belt': accessoryAsset('crystal-belt', 'belts', 'waist-belt', 'waist', MANNEQUIN_REFERENCE.waist.center, '/images/bridal/accessory-crystal-pearl-belt.jpg'),
    'mikado-bow': accessoryAsset('mikado-bow', 'belts', 'waist-bow', 'waist', MANNEQUIN_REFERENCE.waist.center, '/images/bridal/accessory-mikado-bow.jpg'),
    'floral-vine-belt': accessoryAsset('floral-vine-belt', 'belts', 'waist-vine', 'waist', MANNEQUIN_REFERENCE.waist.center, '/images/bridal/studio-belt-floral-vine.jpg'),
    'sash-s156': accessoryAsset('sash-s156', 'belts', 'waist-pearl-double', 'waist', MANNEQUIN_REFERENCE.waist.center, 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/S156F__11469.jpg?v=1754885604'),
    'sash-s154': accessoryAsset('sash-s154', 'belts', 'waist-crystal-sash', 'waist', MANNEQUIN_REFERENCE.waist.center, 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/S154.jpg?v=1752620070'),
    'sash-s33': accessoryAsset('sash-s33', 'belts', 'waist-marquise-sash', 'waist', MANNEQUIN_REFERENCE.waist.center, 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/s33__80686.jpg?v=1754886950'),
    'sash-s153': accessoryAsset('sash-s153', 'belts', 'waist-filigree-sash', 'waist', MANNEQUIN_REFERENCE.waist.center, 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/S153.jpg?v=1752620070'),
    'sash-s151': accessoryAsset('sash-s151', 'belts', 'waist-silver-sash', 'waist', MANNEQUIN_REFERENCE.waist.center, 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/S151.jpg?v=1752620073'),
    'pearl-veil': accessoryAsset('pearl-veil', 'veils', 'crown-veil', 'head', MANNEQUIN_REFERENCE.head.center, '/images/bridal/accessory-pearl-veil.jpg'),
    'cathedral-veil': accessoryAsset('cathedral-veil', 'veils', 'crown-veil', 'head', MANNEQUIN_REFERENCE.head.center, '/images/bridal/studio-veil-cathedral-lace.jpg'),
    'blusher-veil': accessoryAsset('blusher-veil', 'veils', 'crown-blusher', 'head', MANNEQUIN_REFERENCE.head.center, '/images/bridal/studio-veil-blusher.jpg'),
    'lace-sleeves': accessoryAsset('lace-sleeves', 'sleeves', 'arm-sleeves', 'arms', MANNEQUIN_REFERENCE.arms.center, '/images/bridal/accessory-detachable-sleeves.jpg', ['aline', 'ball', 'mermaid', 'basque']),
    'bishop-sleeves': accessoryAsset('bishop-sleeves', 'sleeves', 'arm-sleeves', 'arms', MANNEQUIN_REFERENCE.arms.center, '/images/bridal/studio-sleeves-bishop.jpg', ['aline', 'ball', 'mermaid', 'basque']),
    'opera-gloves': accessoryAsset('opera-gloves', 'sleeves', 'arm-gloves', 'arms', MANNEQUIN_REFERENCE.arms.center, '/images/bridal/accessory-opera-gloves.jpg'),
    'acc-jacket-a1408j': accessoryAsset('acc-jacket-a1408j', 'sleeves', 'lace-jacket', 'arms', MANNEQUIN_REFERENCE.arms.center, 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/A1408J-Studio-01.jpg?v=1761851890', ['aline', 'ball', 'mermaid', 'basque', 'sheath']),
    'acc-sleeves-pearl': accessoryAsset('acc-sleeves-pearl', 'sleeves', 'pearl-sleeves', 'arms', MANNEQUIN_REFERENCE.arms.center, '/images/bridal/accessory-detachable-sleeves.jpg', ['aline', 'ball', 'mermaid', 'basque']),
    'watteau-cape': accessoryAsset('watteau-cape', 'capes', 'shoulder-cape', 'shoulders', MANNEQUIN_REFERENCE.shoulders.center, '/images/bridal/accessory-watteau-cape.jpg'),
    'pearl-capelet': accessoryAsset('pearl-capelet', 'capes', 'shoulder-capelet', 'shoulders', MANNEQUIN_REFERENCE.shoulders.center, '/images/bridal/studio-cape-capelet.jpg'),
    'silk-scarf': accessoryAsset('silk-scarf', 'capes', 'neck-scarf', 'neck', MANNEQUIN_REFERENCE.neck.center, '/images/bridal/accessory-silk-scarf.jpg'),
    'tulle-overskirt': accessoryAsset('tulle-overskirt', 'overskirts', 'wrap-overskirt', 'hip', MANNEQUIN_REFERENCE.waist.center, '/images/bridal/studio-gown-ballgown.jpg', ['aline', 'mermaid', 'sheath', 'basque']),
    'soft-overskirt': accessoryAsset('soft-overskirt', 'overskirts', 'wrap-overskirt', 'hip', MANNEQUIN_REFERENCE.waist.center, '/images/bridal/studio-gown-aline.jpg', ['aline', 'mermaid', 'sheath', 'basque']),
    'acc-train-a1478t': accessoryAsset('acc-train-a1478t', 'overskirts', 'royal-train', 'hip', MANNEQUIN_REFERENCE.waist.center, 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/A1478T-Studio-01.jpg?v=1778617541', ['aline', 'mermaid', 'sheath', 'basque']),
    'pearl-collar': accessoryAsset('pearl-collar', 'neck', 'neck-collar', 'neck', MANNEQUIN_REFERENCE.neck.center, '/images/bridal/accessory-pearl-collar.jpg'),
    'crystal-drop-earrings': accessoryAsset('crystal-drop-earrings', 'jewelry', 'ear-jewelry', 'earrings', MANNEQUIN_REFERENCE.head.faceCenter, '/images/bridal/accessory-pearl-collar.jpg'),
    'bridal-corset': accessoryAsset('bridal-corset', 'other', 'chest-detail', 'chest', MANNEQUIN_REFERENCE.chest.center, '/images/bridal/accessory-bridal-corset.jpg', ['aline', 'sheath', 'mermaid'])
  }
};

const silhouetteKey = (value = '') => {
  const text = String(value).toLowerCase();
  if (text.includes('ball')) return 'ball';
  if (text.includes('mermaid') || text.includes('trumpet')) return 'mermaid';
  if (text.includes('basque')) return 'basque';
  if (text.includes('sheath') || text.includes('column')) return 'sheath';
  return 'aline';
};

export const silhouetteModelUrl = (silhouette) => ({
  ball: '/models/gowns/gown-osha.glb',
  mermaid: '/models/gowns/gown-elora.glb',
  basque: '/models/gowns/gown-wendall.glb',
  sheath: '/models/gowns/gown-callista.glb',
  aline: '/models/gowns/gown-seraphina.glb'
}[silhouette] || '/models/gowns/gown-seraphina.glb');

export const silhouetteLayeredUrl = (silhouette) => ({
  ball: '/images/studio-layers/gowns/gown-osha.jpg',
  mermaid: '/images/studio-layers/gowns/gown-elora.jpg',
  basque: '/images/studio-layers/gowns/gown-wendall.jpg',
  sheath: '/images/studio-layers/gowns/gown-callista.jpg',
  aline: '/images/studio-layers/gowns/gown-seraphina.jpg'
}[silhouette] || '/images/studio-layers/gowns/gown-seraphina.jpg');

export const getGownSilhouette = (gown) => gownStudioAssets.gowns[gown?.id]?.silhouette || silhouetteKey(gown?.cut || gown?.shape);

export const getGownStudioAsset = (gown) => {
  if (gown?.id && gownStudioAssets.gowns[gown.id]) return gownStudioAssets.gowns[gown.id];
  const normalizedName = String(gown?.name || gown?.id || '').toLowerCase().replace(/^sig-|^gown-/, '').trim();
  const bySlug = gownStudioAssets.gowns[`gown-${normalizedName}`];
  if (bySlug) return bySlug;
  const sil = getGownSilhouette(gown);
  return {
    id: gown?.id || 'unlisted-gown',
    productId: gown?.id || 'unlisted-gown',
    category: 'gowns',
    attachmentType: 'base-garment',
    silhouette: sil,
    thumbnailUrl: gown?.image || silhouetteLayeredUrl(sil),
    layeredImageUrl: silhouetteLayeredUrl(sil),
    source: 'velora-silhouette-fitted-glb',
    status: 'fitted-silhouette-glb',
    modelUrl: silhouetteModelUrl(sil),
    anchor: 'waist',
    defaultPosition: MANNEQUIN_REFERENCE.waist.center,
    defaultRotation: [0, 0, 0],
    defaultScale,
    compatibleSilhouettes: ['all'],
    compatibleGownIds: ['all'],
    supportedColors: ['Ivory', 'White', 'Champagne', 'Blush', 'Soft pink']
  };
};

export const isStudioAccessoryCompatible = (accessoryId, gown) => {
  if (!gown) return true;
  const rules = gownStudioAssets.accessories[accessoryId];
  if (!rules) return true;
  const gownMatch = rules.compatibleGownIds.includes('all') || rules.compatibleGownIds.includes(gown.id);
  const silMatch = rules.compatibleSilhouettes.includes('all') || rules.compatibleSilhouettes.includes(getGownSilhouette(gown));
  return gownMatch && silMatch;
};
