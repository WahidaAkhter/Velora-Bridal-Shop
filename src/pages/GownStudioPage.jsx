import {useSavedList} from '../hooks/useSavedList'
import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  Download,
  Heart,
  Mail,
  Maximize2,
  Minimize2,
  Move3d,
  Plus,
  RotateCcw,
  RotateCw,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { gownStudioAssets, isStudioAccessoryCompatible } from '../data/gownStudioAssets';
import { migrateLegacyFit } from '../three/garments/GarmentRegistry';
import LayeredGownViewer from '../components/LayeredGownViewer';
import '../styles/gown-studio.css';

const GownModelThree = lazy(() => import('../components/GownModelThree'));

const SILHOUETTE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'aline', label: 'A-Line' },
  { id: 'ball', label: 'Ballgown' },
  { id: 'basque', label: 'Basque' },
  { id: 'mermaid', label: 'Mermaid' },
  { id: 'sheath', label: 'Sheath' }
];

const builtInGowns = [
  { id: 'gown-ward', name: 'Ward', cut: 'Off-shoulder Chantilly lace', shape: 'aline', price: 2570, image: '/images/bridal/signature-ward.jpg', shade: 'French Chantilly lace & long sheer sleeves', supportedColors: ['Ivory', 'White', 'Champagne', 'Blush', 'Soft pink'] },
  { id: 'gown-odelle', name: 'Odelle', cut: 'Draped crepe & lace slit', shape: 'sheath', price: 2640, image: '/images/bridal/signature-odelle.jpg', shade: 'Ruched crepe satin with sheer lace sleeves', supportedColors: ['Ivory', 'White', 'Champagne', 'Blush'] },
  { id: 'gown-opera', name: 'Opera', cut: 'Pleated bustier column', shape: 'sheath', price: 2590, image: '/images/bridal/signature-opera.jpg', shade: 'Sculpted taffeta drape & hip ruffle', supportedColors: ['Ivory', 'White', 'Champagne', 'Soft pink'] },
  { id: 'gown-nivaya', name: 'Nivaya', cut: 'Alençon lace fit & flare', shape: 'aline', price: 2720, image: '/images/bridal/signature-nivaya.jpg', shade: 'Exposed-boning corset & scalloped hem', supportedColors: ['Ivory', 'White', 'Champagne', 'Blush'] },
  { id: 'gown-wendall', name: 'Wendall', cut: 'Drop-waist Basque ballgown', shape: 'basque', price: 2750, image: '/images/bridal/signature-wendall.jpg', shade: 'Structured satin corset & full skirt', supportedColors: ['Ivory', 'White', 'Champagne', 'Blush'] },
  { id: 'gown-osha', name: 'Osha', cut: 'Botanical tulle ballgown', shape: 'ball', price: 2790, image: '/images/bridal/signature-osha.jpg', shade: '3D floral appliqué & layered tulle', supportedColors: ['Ivory', 'White', 'Champagne', 'Blush'] },
  { id: 'gown-callista', name: 'Callista', cut: 'Square-neck silk column', shape: 'sheath', price: 2485, image: '/images/bridal/style-modern-crepe.jpg', shade: 'Minimalist liquid silk crepe', supportedColors: ['Ivory', 'White', 'Champagne', 'Soft pink'] },
  { id: 'gown-sienna', name: 'Sienna', cut: 'Folded-cuff Mikado A-line', shape: 'aline', price: 2540, image: '/images/studio-layers/gowns/gown-sienna.jpg', shade: 'Architectural silk Mikado pleats', supportedColors: ['Ivory', 'White', 'Champagne', 'Blush'] },
  { id: 'gown-seraphina', name: 'Seraphina', cut: 'Sweetheart lace A-line', shape: 'aline', price: 2450, image: '/images/bridal/featured-lace-dream.jpg', shade: 'Chantilly bodice & soft tulle skirt', supportedColors: ['Ivory', 'White', 'Champagne', 'Blush', 'Soft pink'] },
  { id: 'gown-elora', name: 'Elora', cut: 'Sculpted lace mermaid', shape: 'mermaid', price: 2680, image: '/images/bridal/style-mermaid.jpg', shade: 'Contoured Chantilly mermaid flare', supportedColors: ['Ivory', 'White', 'Champagne', 'Soft pink'] }
];

const colors = [
  { name: 'Ivory', value: '#f3eee5' },
  { name: 'White', value: '#fffdf8' },
  { name: 'Champagne', value: '#d9c2a2' },
  { name: 'Blush', value: '#d3a5a5' },
  { name: 'Soft pink', value: '#e2c3c3' }
];

const accessoryGroups = [
  {
    id: 'belts',
    label: 'Belts & Sashes',
    choices: [
      { id: 'crystal-belt', name: 'Valeria Crystal & Pearl Sash', detail: 'Faceted crystals along waist curve', price: 290, image: '/images/bridal/accessory-crystal-pearl-belt.jpg' },
      { id: 'mikado-bow', name: 'B24 Mikado Bow Sash', detail: 'Oversized French Mikado bow & tails', price: 250, image: '/images/bridal/accessory-mikado-bow.jpg' },
      { id: 'floral-vine-belt', name: 'Floral Vine Belt', detail: 'Silver vine & pearl blossoms', price: 310, image: '/images/bridal/studio-belt-floral-vine.jpg' },
      { id: 'sash-s156', name: 'S156 Double Pearl Waist Belt', detail: 'Tiered double strand freshwater pearls', price: 220, image: 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/S156F__11469.jpg?v=1754885604' },
      { id: 'sash-s154', name: 'S154 Sparkle Crystal Sash', detail: 'Hand-sewn micro-crystals on satin', price: 185, image: 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/S154.jpg?v=1752620070' },
      { id: 'sash-s33', name: 'S33 Marquise Crystal Sash', detail: 'Classic marquise rhinestone crest', price: 195, image: 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/s33__80686.jpg?v=1754886950' },
      { id: 'sash-s153', name: 'S153 Filigree Bridal Sash', detail: 'Slender champagne & pearl band', price: 185, image: 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/S153.jpg?v=1752620070' },
      { id: 'sash-s151', name: 'S151 Silver Embroidered Sash', detail: 'Metallic corded silver & rhinestone', price: 175, image: 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/S151.jpg?v=1752620073' }
    ]
  },
  {
    id: 'veils',
    label: 'Veils',
    choices: [
      { id: 'pearl-veil', name: 'V40 Pearl Droplet Veil', detail: 'Crown comb tulle, scattered pearls', price: 440, image: '/images/bridal/accessory-pearl-veil.jpg' },
      { id: 'cathedral-veil', name: 'V098C Cathedral Lace Veil', detail: 'Floor-sweeping Chantilly lace edge', price: 520, image: '/images/bridal/studio-veil-cathedral-lace.jpg' },
      { id: 'blusher-veil', name: 'Sheer Silk Blusher Veil', detail: 'Chic face-framing silk tulle', price: 320, image: '/images/bridal/studio-veil-blusher.jpg' }
    ]
  },
  {
    id: 'capes',
    label: 'Capes & Scarves',
    choices: [
      { id: 'watteau-cape', name: 'Celestial Watteau Cape', detail: 'Airy tulle wings from shoulder clasps', price: 410, image: '/images/bridal/accessory-watteau-cape.jpg' },
      { id: 'pearl-capelet', name: 'Pearl Organza Capelet', detail: 'Sheer shoulder drape & pearl trim', price: 360, image: '/images/bridal/studio-cape-capelet.jpg' },
      { id: 'silk-scarf', name: 'Aurelia Silk Neck Scarf', detail: 'Draped crepe collar & trailing sash', price: 240, image: '/images/bridal/accessory-silk-scarf.jpg' }
    ]
  },
  {
    id: 'sleeves',
    label: 'Sleeves & Jackets',
    choices: [
      { id: 'lace-sleeves', name: 'Detachable Lace Sleeves', detail: 'Chantilly lace hugging upper arm', price: 340, image: '/images/bridal/accessory-detachable-sleeves.jpg' },
      { id: 'bishop-sleeves', name: 'Bishop Organza Sleeves', detail: 'Voluminous sheer sleeve & cuff', price: 380, image: '/images/bridal/studio-sleeves-bishop.jpg' },
      { id: 'acc-sleeves-pearl', name: 'Celeste Pearl Tulle Sleeves', detail: 'Full illusion sleeves with micro-pearls', price: 340, image: '/images/bridal/accessory-detachable-sleeves.jpg' },
      { id: 'acc-jacket-a1408j', name: 'A1408J Botanical Lace Jacket', detail: 'Illusion mock-neck long-sleeve shrug', price: 490, image: 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/A1408J-Studio-01.jpg?v=1761851890' },
      { id: 'opera-gloves', name: 'Seraphina Opera Gloves', detail: 'Sheer tulle forearm & wrist line', price: 260, image: '/images/bridal/accessory-opera-gloves.jpg' }
    ]
  },
  {
    id: 'overskirts',
    label: 'Overskirts & Trains',
    choices: [
      { id: 'tulle-overskirt', name: 'SK111 Frosted Tulle Overskirt', detail: 'Open-front layered tulle train', price: 720, image: 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/SK111-B48-A1410-01.jpg?v=1761851696' },
      { id: 'soft-overskirt', name: 'Sculpted Satin Overskirt', detail: 'Architectural pleated Mikado wrap', price: 680, image: '/images/studio-layers/gowns/gown-sienna.jpg' },
      { id: 'acc-train-a1478t', name: 'A1478T Royal Detachable Train', detail: '85-inch cathedral Mikado extension', price: 680, image: 'https://cdn.shopify.com/s/files/1/0592/3396/0030/files/A1478T-Studio-01.jpg?v=1778617541' }
    ]
  },
  {
    id: 'other_all',
    label: 'Collars & Corsets',
    choices: [
      { id: 'pearl-collar', groupId: 'neck', name: 'Helena Baroque Pearl Collar', detail: 'Graduated pearl neckline strand', price: 320, image: '/images/bridal/accessory-pearl-collar.jpg' },
      { id: 'crystal-drop-earrings', groupId: 'jewelry', name: 'Crystal Drop Earrings', detail: 'Faceted gold & crystal drops', price: 160, image: '/images/bridal/accessory-pearl-collar.jpg' },
      { id: 'bridal-corset', groupId: 'other', name: 'Sovereign Boned Corset Detail', detail: '14-bone Chantilly crystal filigree', price: 580, image: '/images/bridal/accessory-bridal-corset.jpg' }
    ]
  }
];

const STATE_ACCESSORY_KEYS = ['capes', 'veils', 'sleeves', 'belts', 'overskirts', 'neck', 'jewelry', 'other'];

const STEP_PRESETS = [
  { id: 'fine', label: 'Small · 0.005 m / 1°', pos: 0.005, rot: 1, scale: 0.01 },
  { id: 'standard', label: 'Standard · 0.02 m / 5°', pos: 0.02, rot: 5, scale: 0.03 },
  { id: 'fast', label: 'Large · 0.05 m / 15°', pos: 0.05, rot: 15, scale: 0.08 }
];

const slug = (value = '') => String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const LOOKS_STORAGE_KEY = 'velora_custom_gown_looks_v2';

const createLookMetadata = () => {
  const now = new Date();
  return {
    reference: `VL-${now.getTime().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    savedAt: now.toISOString()
  };
};

const readSavedLooks = () => {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(LOOKS_STORAGE_KEY) || '[]');
    if (Array.isArray(parsed) && parsed.length) return parsed;
    const legacy = JSON.parse(window.localStorage.getItem('velora_custom_gown_look') || 'null');
    return legacy ? [{ ...legacy, ...createLookMetadata(), name: 'Earlier saved look' }] : [];
  } catch {
    return [];
  }
};

const selectedIds = (value) => Array.isArray(value) ? value : value ? [value] : [];
const emptyAccessorySelection = () => Object.fromEntries(STATE_ACCESSORY_KEYS.map((key) => [key, []]));

const normalizeFitAdjustments = (value, units) => {
  if (!value || typeof value !== 'object') return {};
  if (units === 'metres') return value;
  return Object.fromEntries(Object.entries(value).map(([id, fit]) => [id, migrateLegacyFit(fit)]));
};

const readFitAdjustments = (value, units) => {
  try { return normalizeFitAdjustments(JSON.parse(value || '{}'), units); } catch { return {}; }
};

const allAccessoryChoices = accessoryGroups.flatMap((group) =>
  group.choices.map((choice) => ({
    ...choice,
    stateKey: choice.groupId || group.id
  }))
);

const lookAccessoriesLabel = (look) =>
  STATE_ACCESSORY_KEYS.flatMap((key) =>
    selectedIds(look.accessories?.[key]).map((id) => allAccessoryChoices.find((c) => c.id === id)?.name)
  ).filter(Boolean).join(', ') || 'Clean silhouette';

export const GownStudioPage = () => {
  const [searchParams] = useSearchParams();
  const { user,catalog,addToCart,setIsAppointmentModalOpen, formatPrice } = useApp();

  const initialGownParam = searchParams.get('gown');
  const resolveGownLookup = (param) => {
    if (!param || param === 'none') return null;
    const key = slug(param).replace(/^sig-|^gown-/, '');
    const exact = builtInGowns.find((g) => g.id === param || slug(g.name) === key || slug(g.id) === slug(param));
    if (exact) return exact;
    if (key === 'lissy') return builtInGowns.find((g) => g.id === 'gown-seraphina');
    if (key === 'aurelia') return builtInGowns.find((g) => g.id === 'gown-wendall');
    if (key === 'camille') return builtInGowns.find((g) => g.id === 'gown-callista');
    return null;
  };

  const initialPreset = resolveGownLookup(initialGownParam);
  const initialGownObj = initialGownParam === 'none' ? null : (initialPreset || builtInGowns[0]);

  const [gownId, setGownId] = useState(
    initialGownParam === 'none' ? '' : (initialGownObj?.id || 'gown-ward')
  );
  const [colorName, setColorName] = useState(() => {
    const requested = searchParams.get('color');
    const choices = (initialGownObj?.supportedColors || ['Ivory', 'White', 'Champagne', 'Blush'])
      .map((name) => colors.find((c) => c.name === name))
      .filter(Boolean);
    return choices.find((c) => c.name === requested)?.name || choices[0]?.name || 'Ivory';
  });

  const [selected, setSelected] = useState(() =>
    Object.fromEntries(STATE_ACCESSORY_KEYS.map((key) => {
      const requested = selectedIds(searchParams.get(key)?.split(',').filter(Boolean));
      return [key, requested.filter((id) => allAccessoryChoices.some((c) => c.id === id && c.stateKey === key && isStudioAccessoryCompatible(id, initialGownObj)))];
    }))
  );

  const [activeAssetId, setActiveAssetId] = useState('gown');
  const [fittingAdjustments, setFittingAdjustments] = useState(() => readFitAdjustments(searchParams.get('fit'), searchParams.get('fitUnits')));
  const [activeGroup, setActiveGroup] = useState('belts');
  const [viewerMode, setViewerMode] = useState('layered');
  const [modelView, setModelView] = useState('front');
  const [orbitDelta, setOrbitDelta] = useState(0);
  const [cameraZoom, setCameraZoom] = useState(3.15);
  const [showFitDiagnostics, setShowFitDiagnostics] = useState(false);
  const [fitDiagnosticReport, setFitDiagnosticReport] = useState(null);
  const [stepPresetId, setStepPresetId] = useState('standard');
  const [showAdvancedFit, setShowAdvancedFit] = useState(false);
  const [gownSearch, setGownSearch] = useState('');
  const [silhouetteFilter, setSilhouetteFilter] = useState('all');
  const [saved, setSaved] = useState(false);
  const [savedLooks,setSavedLooks,syncState]=useSavedList('looks',user.id?[]:readSavedLooks)
  const [option,setOption]=useState('')
  const listing=catalog.find(p=>p.id===gownId)
  const options=listing?.variants?.filter(v=>v.stock>0)||[]
  const choice=options.find(v=>v.id===option)||options[0]
  const [comparisonIds, setComparisonIds] = useState([]);
  const [showComparison, setShowComparison] = useState(false);
  const [notice, setNotice] = useState('');
  const [openSections, setOpenSections] = useState({ gowns: true, accessories: true, fitting: true });

  const receiveFitDiagnosticReport = useCallback((report) => setFitDiagnosticReport(report), []);
  const stepConfig = STEP_PRESETS.find((s) => s.id === stepPresetId) || STEP_PRESETS[1];

  const getGownColors = (targetGown) => {
    const options = targetGown?.supportedColors || [colors[0]];
    const resolved = options.map((opt) => typeof opt === 'string' ? colors.find((c) => c.name === opt) : opt).filter(Boolean);
    return resolved.length ? resolved : [colors[0]];
  };

  // Every gown listed in Table 1 has a verified bespoke 3D GLB & pose-locked mannequin visual
  const availableGowns = builtInGowns;

  const gown = useMemo(() => {
    if (!gownId) return null;
    return availableGowns.find((item) => item.id === gownId || slug(item.name) === slug(gownId)) || null;
  }, [availableGowns, gownId]);

  const filteredGowns = useMemo(() => {
    const q = gownSearch.trim().toLowerCase();
    return availableGowns.filter((item) => {
      if (silhouetteFilter !== 'all' && item.shape !== silhouetteFilter) return false;
      if (!q) return true;
      return `${item.id} ${item.name} ${item.cut} ${item.shade}`.toLowerCase().includes(q);
    });
  }, [availableGowns, gownSearch, silhouetteFilter]);

  const availableColors = gown ? getGownColors(gown) : colors;
  const activeColor = availableColors.find((c) => c.name === colorName) || availableColors[0];

  useEffect(() => {
    if(user.id)return;try { localStorage.setItem(LOOKS_STORAGE_KEY, JSON.stringify(savedLooks)); } catch { /* Optional */ }
  }, [savedLooks,user.id]);

  const selectedAccessories = useMemo(
    () => STATE_ACCESSORY_KEYS.flatMap((key) =>
      selectedIds(selected[key]).map((id) => allAccessoryChoices.find((c) => c.id === id)).filter(Boolean)
    ),
    [selected]
  );

  const total = (gown?.price || 0) + selectedAccessories.reduce((sum, choice) => sum + choice.price, 0);

  const fittingItems = useMemo(() => {
    const list = [];
    if (gown) list.push({ id: 'gown', name: `${gown.name} · Base Gown (${gown.id})` });
    selectedAccessories.forEach(({ id, name, stateKey }) => {
      list.push({ id, name: `${name} · ${stateKey}` });
    });
    return list;
  }, [gown, selectedAccessories]);

  const resolvedActiveAssetId = fittingItems.some((item) => item.id === activeAssetId)
    ? activeAssetId
    : (fittingItems[0]?.id || '');

  const rawActiveFit = fittingAdjustments[resolvedActiveAssetId] || {};
  const activeFit = {
    position: [0, 0, 0].map((v, i) => rawActiveFit.position?.[i] ?? v),
    rotation: [0, 0, 0].map((v, i) => rawActiveFit.rotation?.[i] ?? v),
    scale: [1, 1, 1].map((v, i) => rawActiveFit.scale?.[i] ?? v)
  };

  const activeItemLabel = fittingItems.find((i) => i.id === resolvedActiveAssetId)?.name || 'No active item';

  const updateFitValue = (kind, axis, value) => {
    if (!resolvedActiveAssetId) return;
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    setFittingAdjustments((current) => {
      const previous = current[resolvedActiveAssetId] || { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
      const vector = [...(previous[kind] || (kind === 'scale' ? [1, 1, 1] : [0, 0, 0]))];
      vector[axis] = kind === 'scale'
        ? Math.max(0.25, Math.min(2, parsed))
        : kind === 'position'
          ? Math.max(-0.5, Math.min(0.5, parsed))
          : Math.max(-360, Math.min(360, parsed));
      return { ...current, [resolvedActiveAssetId]: { ...previous, [kind]: vector } };
    });
    setSaved(false);
  };

  const nudgeFit = (kind, axis, delta) => {
    if (!resolvedActiveAssetId) return;
    updateFitValue(kind, axis, activeFit[kind][axis] + delta);
  };

  const scaleUniform = (delta) => {
    if (!resolvedActiveAssetId) return;
    setFittingAdjustments((current) => {
      const previous = current[resolvedActiveAssetId] || { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
      const prevScale = previous.scale || [1, 1, 1];
      const nextScale = prevScale.map((val) => Math.max(0.25, Math.min(2, Number((val + delta).toFixed(3)))));
      return { ...current, [resolvedActiveAssetId]: { ...previous, scale: nextScale } };
    });
    setSaved(false);
  };

  const resetAssetFit = (assetId) => {
    if (!assetId) return;
    setFittingAdjustments((current) => {
      const next = { ...current };
      delete next[assetId];
      return next;
    });
    setSaved(false);
    setNotice(`Default alignment restored for ${assetId === 'gown' ? 'base gown' : assetId}.`);
  };

  const resetFittingPresetByCategory = (targetKey) => {
    if (targetKey === 'gown') {
      setActiveAssetId('gown');
      resetAssetFit('gown');
      return;
    }
    const ids = selectedIds(selected[targetKey]);
    if (!ids.length) return;
    setFittingAdjustments((current) => {
      const next = { ...current };
      ids.forEach((id) => delete next[id]);
      return next;
    });
    setActiveAssetId(ids[0]);
    setSaved(false);
    setNotice(`Restored default ${targetKey.replace(/s$/, '')} alignment.`);
  };

  const toggleAccessory = (stateKey, choiceId) => {
    const currentIds = selectedIds(selected[stateKey]);
    const isRemoving = currentIds.includes(choiceId);
    setSelected((current) => ({
      ...current,
      [stateKey]: isRemoving ? currentIds.filter((id) => id !== choiceId) : [...currentIds, choiceId]
    }));
    if (!isRemoving) {
      setActiveAssetId(choiceId);
      setNotice(`${allAccessoryChoices.find((c) => c.id === choiceId)?.name || choiceId} attached to mannequin.`);
    } else {
      setFittingAdjustments((current) => {
        const next = { ...current };
        delete next[choiceId];
        return next;
      });
      if (activeAssetId === choiceId) setActiveAssetId(gownId ? 'gown' : '');
      setNotice(`${allAccessoryChoices.find((c) => c.id === choiceId)?.name || choiceId} removed.`);
    }
    setSaved(false);
  };

  const removeGown = () => {
    setGownId('');
    setFittingAdjustments((current) => {
      const next = { ...current };
      delete next.gown;
      return next;
    });
    if (activeAssetId === 'gown') {
      setActiveAssetId(selectedAccessories[0]?.id || '');
    }
    setSaved(false);
    setNotice('Base gown removed. Showing the bare faceless mannequin.');
  };

  const clearAllAccessories = () => {
    if (selectedAccessories.length === 0) return;
    setSelected(emptyAccessorySelection());
    setFittingAdjustments((current) => (current.gown ? { gown: current.gown } : {}));
    setActiveAssetId(gownId ? 'gown' : '');
    setSaved(false);
    setNotice('All bridal finishing pieces removed.');
  };

  const removeSelectedItem = () => {
    if (!resolvedActiveAssetId) return;
    if (resolvedActiveAssetId === 'gown') {
      removeGown();
      return;
    }
    const target = allAccessoryChoices.find((c) => c.id === resolvedActiveAssetId);
    if (target) {
      toggleAccessory(target.stateKey, target.id);
    }
  };

  const selectGown = (nextGownId) => {
    const nextGown = availableGowns.find((item) => item.id === nextGownId);
    if (!nextGown) return;

    const removed = [];
    const nextSelected = Object.fromEntries(STATE_ACCESSORY_KEYS.map((key) => {
      const kept = selectedIds(selected[key]).filter((id) => {
        const choice = allAccessoryChoices.find((item) => item.id === id);
        if (choice && !isStudioAccessoryCompatible(id, nextGown)) {
          removed.push(choice.name);
          return false;
        }
        return Boolean(choice);
      });
      return [key, kept];
    }));

    setSelected(nextSelected);
    setFittingAdjustments((current) => {
      const nextAdjustments = { ...current };
      delete nextAdjustments.gown;
      return nextAdjustments;
    });
    setGownId(nextGownId);
    setActiveAssetId('gown');
    const nextColors = getGownColors(nextGown);
    if (!nextColors.some((color) => color.name === colorName)) setColorName(nextColors[0].name);
    setSaved(false);
    setNotice(
      removed.length
        ? `Replaced with ${nextGown.name}. Removed incompatible pieces: ${removed.join(', ')}.`
        : `${nextGown.name} fitted to mannequin.`
    );
  };

  const resetLook = () => {
    setGownId('gown-lissy');
    setColorName('Ivory');
    setSelected(emptyAccessorySelection());
    setFittingAdjustments({});
    setActiveAssetId('gown');
    setModelView('front');
    setOrbitDelta(0);
    setCameraZoom(3.15);
    setSaved(false);
    setNotice('Studio look and fitting adjustments reset.');
  };

  const createLookRecord = (reference, savedAt) => ({
    reference,
    name: `Look ${savedLooks.length + 1}`,
    gownId: gown?.id || '',
    gown: gown ? { id: gown.id, name: gown.name, cut: gown.cut, shape: gown.shape, price: gown.price, shade: gown.shade, image: gown.image } : null,
    color: colorName,
    colorValue: activeColor.value,
    accessories: { ...selected },
    adjustments: { ...fittingAdjustments },
    adjustmentUnits: 'metres',
    savedAt
  });

  const saveLook = () => {
    const metadata = createLookMetadata();
    const look = createLookRecord(metadata.reference, metadata.savedAt);
    setSavedLooks((current) => [look, ...current]);
    setSaved(true);
    setNotice(`${look.name} saved · ${look.reference}`);
  };

  const restoreLook = (look) => {
    const targetGown = look.gownId
      ? (availableGowns.find((item) => item.id === look.gownId) || look.gown || builtInGowns[0])
      : null;
    const supported = targetGown ? getGownColors(targetGown) : colors;
    const restoredColor = supported.find((color) => color.name === look.color) || supported[0];
    const compatibleAccessories = Object.fromEntries(STATE_ACCESSORY_KEYS.map((key) => {
      const requested = selectedIds(look.accessories?.[key]);
      return [key, requested.filter((accId) => allAccessoryChoices.some((c) => c.id === accId && c.stateKey === key && isStudioAccessoryCompatible(accId, targetGown)))];
    }));
    setGownId(targetGown?.id || '');
    setColorName(restoredColor.name);
    setSelected(compatibleAccessories);
    setFittingAdjustments(normalizeFitAdjustments(look.adjustments || {}, look.adjustmentUnits));
    setActiveAssetId(targetGown ? 'gown' : (Object.values(compatibleAccessories).flat()[0] || ''));
    setSaved(true);
    setNotice(`${look.name} restored · ${look.reference}`);
  };

  const removeSavedLook = (reference) => {
    setSavedLooks((current) => current.filter((look) => look.reference !== reference));
    setComparisonIds((current) => current.filter((id) => id !== reference));
  };

  const toggleCompareLook = (reference) => {
    setComparisonIds((current) => current.includes(reference)
      ? current.filter((id) => id !== reference)
      : current.length >= 2 ? current : [...current, reference]);
    setShowComparison(true);
  };

  const makeShareUrl = (look) => {
    const url = new URL(window.location.href);
    url.searchParams.set('gown', look.gownId || 'none');
    url.searchParams.set('color', look.color);
    url.searchParams.set('ref', look.reference);
    STATE_ACCESSORY_KEYS.forEach((key) =>
      selectedIds(look.accessories[key]).length
        ? url.searchParams.set(key, selectedIds(look.accessories[key]).join(','))
        : url.searchParams.delete(key)
    );
    if (look.adjustments && Object.keys(look.adjustments).length) url.searchParams.set('fit', JSON.stringify(look.adjustments));
    url.searchParams.set('fitUnits', 'metres');
    return url.toString();
  };

  const getCurrentSavedLook = () => savedLooks.find((look) =>
    (look.gownId || '') === (gown?.id || '')
    && look.color === colorName
    && STATE_ACCESSORY_KEYS.every((key) => JSON.stringify(selectedIds(look.accessories?.[key]).slice().sort()) === JSON.stringify(selectedIds(selected[key]).slice().sort()))
    && JSON.stringify(look.adjustments || {}) === JSON.stringify(fittingAdjustments)
  );

  const shareLook = async () => {
    const metadata = createLookMetadata();
    const look = getCurrentSavedLook() || createLookRecord(metadata.reference, metadata.savedAt);
    if (!savedLooks.some((item) => item.reference === look.reference)) setSavedLooks((current) => [look, ...current]);
    const url = makeShareUrl(look);
    try {
      await navigator.clipboard.writeText(url);
      setNotice(`Design link copied · ${look.reference}`);
    } catch {
      setNotice(`Share link: ${url}`);
    }
  };

  const emailLook = () => {
    const metadata = createLookMetadata();
    const look = getCurrentSavedLook() || createLookRecord(metadata.reference, metadata.savedAt);
    if (!savedLooks.some((item) => item.reference === look.reference)) setSavedLooks((current) => [look, ...current]);
    const accessoryText = selectedAccessories.map((choice) => choice.name).join(', ') || 'No extra accessories';
    const body = `Design reference: ${look.reference}\nGown: ${gown?.name || 'Bare Mannequin'}\nColour: ${colorName}\nDetails: ${accessoryText}\n\nPreview: ${makeShareUrl(look)}`;
    window.location.assign(`mailto:concierge@velorabridal.com?subject=${encodeURIComponent(`Bridal design ${look.reference}`)}&body=${encodeURIComponent(body)}`);
    setNotice(`Inquiry prepared · ${look.reference}`);
  };

  const downloadPreview = () => {
    if (viewerMode === 'layered') {
      const imgs = Array.from(document.querySelectorAll('.studio-layered-frame img.studio-layer-img'));
      if (!imgs.length) { setNotice('Layered preview is still loading.'); return; }
      const canvas = document.createElement('canvas');
      canvas.width = 896;
      canvas.height = 1200;
      const ctx = canvas.getContext('2d');
      imgs.forEach((img) => {
        if (img.complete && img.naturalWidth > 0) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      });
      const link = document.createElement('a');
      link.download = `${slug(gown?.name || 'mannequin')}-${slug(colorName)}-layered-studio.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      setNotice('Layered studio preview PNG downloaded.');
      return;
    }
    const canvas = document.querySelector('.studio-three-canvas canvas');
    if (!canvas) { setNotice('The 3D preview is still loading.'); return; }
    const link = document.createElement('a');
    link.download = `${slug(gown?.name || 'mannequin')}-${slug(colorName)}-3d-fitting.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setNotice('3D fitting preview PNG downloaded.');
  };

  const activeCategoryChoices = accessoryGroups.find((group) => group.id === activeGroup)?.choices || [];
  const comparisonLooks = comparisonIds.map((ref) => savedLooks.find((look) => look.reference === ref)).filter(Boolean);

  const fittingPresetCategories = [
    gown ? { key: 'gown', label: 'Restore default gown fit' } : null,
    selectedIds(selected.veils).length ? { key: 'veils', label: 'Restore veil position' } : null,
    selectedIds(selected.capes).length ? { key: 'capes', label: 'Restore cape position' } : null,
    selectedIds(selected.sleeves).length ? { key: 'sleeves', label: 'Restore sleeve alignment' } : null,
    selectedIds(selected.belts).length ? { key: 'belts', label: 'Restore belt alignment' } : null,
    selectedIds(selected.overskirts).length ? { key: 'overskirts', label: 'Restore overskirt fit' } : null
  ].filter(Boolean);

  return (
    <main className="gown-studio-page">
      <div className="studio-topline">
        <Link to="/dresses" className="studio-back-link"><ArrowLeft size={15} /> Back to gowns</Link>
        <span className="studio-edition"><span /> THE VELORA ATELIER — 3D MANNEQUIN FITTING STUDIO</span>
        <button type="button" className="studio-reset" onClick={resetLook}><RotateCcw size={14} /> Reset studio</button>
      </div>

      <header className="studio-heading">
        <div>
          <p className="studio-eyebrow">Interactive bridal preview</p>
          <h1>Your gown, <em>sculpted to fit.</em></h1>
        </div>
        <p>Layer accessories and adjust their position on the mannequin. This is a style preview. Confirm measurements with a stylist.</p>
      </header>

      {/* DESKTOP: LEFT 60% MANNEQUIN VIEWER | RIGHT 40% PRODUCT TABLES & FITTING PANEL */}
      <section className="studio-workspace" aria-label="3D Bridal Fitting Workspace">
        {/* LEFT SECTION (60%): LARGE 3D MANNEQUIN VIEWER */}
        <div className="studio-preview-column">
          <div className="studio-preview-stage">
            {viewerMode === 'layered' ? (
              <LayeredGownViewer
                gown={gown}
                color={activeColor}
                selected={selected}
                adjustments={fittingAdjustments}
                zoom={cameraZoom}
                onSelectAsset={(id) => setActiveAssetId(id)}
              />
            ) : (
              <Suspense fallback={<div className="studio-three-model is-loading" role="status">Loading 3D mannequin & fitted garments…</div>}>
                <GownModelThree
                  gown={gown}
                  color={activeColor}
                  selected={selected}
                  adjustments={fittingAdjustments}
                  view={modelView}
                  orbitDelta={orbitDelta}
                  zoom={cameraZoom}
                  showDiagnostics={import.meta.env.DEV && showFitDiagnostics}
                  onDiagnosticReport={receiveFitDiagnosticReport}
                  onSelectAsset={(id) => setActiveAssetId(id)}
                />
              </Suspense>
            )}

            {/* TOP BAR: DUAL VIEW SWITCHER + MANNEQUIN CAMERA CONTROLS */}
            <div className="studio-camera-bar" aria-label="Viewer mode and camera controls">
              <div className="studio-camera-group studio-mode-switcher" role="tablist" aria-label="Studio display mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewerMode === 'layered'}
                  className={viewerMode === 'layered' ? 'is-active' : ''}
                  onClick={() => setViewerMode('layered')}
                >
                  Layered Model
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewerMode === '3d'}
                  className={viewerMode === '3d' ? 'is-active' : ''}
                  onClick={() => setViewerMode('3d')}
                >
                  3D Mannequin
                </button>
              </div>
              {viewerMode === '3d' && (
                <>
                  <div className="studio-camera-group">
                    <button type="button" title="Rotate mannequin left" aria-label="Rotate mannequin left" onClick={() => setOrbitDelta((d) => d - Math.PI / 12)}><RotateCcw size={13} /></button>
                    <button type="button" title="Rotate mannequin right" aria-label="Rotate mannequin right" onClick={() => setOrbitDelta((d) => d + Math.PI / 12)}><RotateCw size={13} /></button>
                  </div>
                  <div className="studio-camera-group">
                    {[['front', 'Front'], ['threeQuarter', '¾ View'], ['left', 'Left'], ['right', 'Right'], ['back', 'Back']].map(([angle, label]) => (
                      <button
                        key={angle}
                        type="button"
                        className={modelView === angle ? 'is-active' : ''}
                        aria-pressed={modelView === angle}
                        onClick={() => { setModelView(angle); setOrbitDelta(0); }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className="studio-camera-group">
                <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => setCameraZoom((z) => Math.max(1.75, z - 0.22))}><ZoomIn size={13} /></button>
                <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => setCameraZoom((z) => Math.min(4.1, z + 0.22))}><ZoomOut size={13} /></button>
                <button type="button" onClick={() => { setModelView('front'); setOrbitDelta(0); setCameraZoom(3.15); }}>Reset camera</button>
                {viewerMode === '3d' && import.meta.env.DEV && (
                  <button type="button" aria-pressed={showFitDiagnostics} onClick={() => setShowFitDiagnostics((v) => !v)}>
                    {showFitDiagnostics ? 'Hide bounds' : 'Fit check'}
                  </button>
                )}
              </div>
            </div>

            {/* LEFT SIDE CONTROLS: MOVE LEFT/RIGHT/UP/DOWN + ROTATE + QUICK REMOVE */}
            <div className="studio-viewer-adjustments studio-viewer-adjustments-left" aria-label="Left manual position, rotation and remove controls">
              <span>POSITION & ROTATE</span>
              <div className="studio-dpad-grid">
                <button type="button" disabled={!resolvedActiveAssetId} title="Move selected item up" aria-label="Move selected item up" onClick={() => nudgeFit('position', 1, stepConfig.pos)}><ArrowUp size={13} /> Up</button>
                <div className="studio-dpad-row">
                  <button type="button" disabled={!resolvedActiveAssetId} title="Move selected item left" aria-label="Move selected item left" onClick={() => nudgeFit('position', 0, -stepConfig.pos)}><ArrowLeft size={13} /> L</button>
                  <button type="button" disabled={!resolvedActiveAssetId} title="Move selected item right" aria-label="Move selected item right" onClick={() => nudgeFit('position', 0, stepConfig.pos)}>R <ArrowRight size={13} /></button>
                </div>
                <button type="button" disabled={!resolvedActiveAssetId} title="Move selected item down" aria-label="Move selected item down" onClick={() => nudgeFit('position', 1, -stepConfig.pos)}><ArrowDown size={13} /> Down</button>
              </div>
              <div className="studio-rot-pair">
                <button type="button" disabled={!resolvedActiveAssetId} title="Rotate counterclockwise" aria-label="Rotate selected item counterclockwise" onClick={() => nudgeFit('rotation', 1, -stepConfig.rot)}><RotateCcw size={12} /> CCW</button>
                <button type="button" disabled={!resolvedActiveAssetId} title="Rotate clockwise" aria-label="Rotate selected item clockwise" onClick={() => nudgeFit('rotation', 1, stepConfig.rot)}>CW <RotateCw size={12} /></button>
              </div>
              <button
                type="button"
                className="studio-overlay-remove-btn"
                disabled={!resolvedActiveAssetId}
                title="Remove currently selected gown or accessory"
                onClick={removeSelectedItem}
              >
                <X size={11} /> {resolvedActiveAssetId === 'gown' ? 'Remove Gown' : 'Remove Piece'}
              </button>
              {selectedAccessories.length > 0 && (
                <button
                  type="button"
                  className="studio-overlay-clear-btn"
                  title="Remove all attached bridal finishing touches"
                  onClick={clearAllAccessories}
                >
                  <Trash2 size={11} /> Clear Touches
                </button>
              )}
            </div>

            {/* RIGHT SIDE CONTROLS: DEPTH, SCALE, ROTATE, RESET & QUICK REMOVE */}
            <div className="studio-viewer-adjustments studio-viewer-adjustments-right" aria-label="Right manual depth, scale, reset and remove controls">
              <span>DEPTH, SCALE &amp; REMOVE</span>
              <div className="studio-rot-pair">
                <button type="button" disabled={!resolvedActiveAssetId} title="Move selected item forward (+Z)" aria-label="Move selected item forward" onClick={() => nudgeFit('position', 2, stepConfig.pos)}>+Z Fwd</button>
                <button type="button" disabled={!resolvedActiveAssetId} title="Move selected item backward (-Z)" aria-label="Move selected item backward" onClick={() => nudgeFit('position', 2, -stepConfig.pos)}>−Z Back</button>
              </div>
              <div className="studio-rot-pair">
                <button type="button" disabled={!resolvedActiveAssetId} title="Increase scale" aria-label="Increase scale" onClick={() => scaleUniform(stepConfig.scale)}><Maximize2 size={12} /> +</button>
                <button type="button" disabled={!resolvedActiveAssetId} title="Decrease scale" aria-label="Decrease scale" onClick={() => scaleUniform(-stepConfig.scale)}><Minimize2 size={12} /> −</button>
              </div>
              <div className="studio-rot-pair">
                <button type="button" disabled={!resolvedActiveAssetId} title="Tilt forward (-X rotation)" aria-label="Adjust rotation pitch down" onClick={() => nudgeFit('rotation', 0, -stepConfig.rot)}>Tilt −</button>
                <button type="button" disabled={!resolvedActiveAssetId} title="Tilt backward (+X rotation)" aria-label="Adjust rotation pitch up" onClick={() => nudgeFit('rotation', 0, stepConfig.rot)}>Tilt +</button>
              </div>
              <button type="button" className="studio-overlay-reset-btn" disabled={!resolvedActiveAssetId} onClick={() => resetAssetFit(resolvedActiveAssetId)}>
                <RotateCcw size={11} /> Reset item
              </button>
              <button
                type="button"
                className="studio-overlay-remove-btn"
                disabled={!resolvedActiveAssetId}
                title="Remove currently selected item from mannequin"
                onClick={removeSelectedItem}
              >
                <Trash2 size={11} /> Remove Active
              </button>
              {gown && resolvedActiveAssetId !== 'gown' && (
                <button
                  type="button"
                  className="studio-overlay-clear-btn"
                  title="Remove base gown"
                  onClick={removeGown}
                >
                  <X size={11} /> Remove Gown
                </button>
              )}
            </div>

            {/* CAPTION OVERLAY */}
            <div className="studio-preview-caption">
              <span>{viewerMode === 'layered' ? 'POSE-LOCKED LAYERED STUDIO · FACELESS MODEL' : 'FACELESS FITTING MANNEQUIN · GLB 3D'}</span>
              <strong>{gown ? `${gown.name} · ${colorName}` : 'Bare Mannequin'}</strong>
              <small>Editing: {activeItemLabel}</small>
            </div>
          </div>

          {import.meta.env.DEV && showFitDiagnostics && fitDiagnosticReport && (
            <div className="studio-diagnostic-report">
              <strong>3D GLB Fit &amp; Bounds Audit · Metres (+Y up, +Z front)</strong>
              <span>Mannequin: {fitDiagnosticReport.mannequin.source} ({fitDiagnosticReport.mannequin.dimensions.height.toFixed(3)} m high)</span>
              {fitDiagnosticReport.garments.map((item) => (
                <span key={item.id}>{item.id}: <b>{item.status}</b> · {item.message}</span>
              ))}
            </div>
          )}

          <div className="studio-preview-meta">
            <div>
              <span>{gown ? gown.cut : 'No base gown selected'}</span>
              <strong>{gown ? gown.shade : 'Select a gown from Table 1 to begin fitting'}</strong>
            </div>
            <p>Drag viewer to orbit camera. Left/right controls adjust only the selected garment or accessory.</p>
          </div>
        </div>

        {/* RIGHT SECTION (40%): TABLE 1 (BASE GOWNS) + TABLE 2 (ACCESSORIES) + FITTING PANEL */}
        <div className="studio-product-rail">
          {/* TABLE 1: BASE GOWNS */}
          <aside className="studio-table-card studio-gown-rail" aria-label="Table 1: Base Gowns">
            <div className="studio-table-header">
              <div>
                <span className="studio-table-eyebrow">TABLE 01 / BASE GOWNS · {availableGowns.length} BESPOKE FITS</span>
                <h2>{gown ? gown.name : 'Choose a foundation gown'}</h2>
              </div>
              <div className="studio-table-header-actions">
                <button
                  type="button"
                  className="studio-mobile-collapse"
                  aria-expanded={openSections.gowns}
                  onClick={() => setOpenSections((s) => ({ ...s, gowns: !s.gowns }))}
                >
                  <ChevronDown size={15} />
                </button>
              </div>
            </div>

            {openSections.gowns && (
              <>
                <div className="studio-table-toolbar">
                  <input
                    id="studio-gown-search"
                    className="studio-gown-search"
                    type="search"
                    value={gownSearch}
                    onChange={(event) => setGownSearch(event.target.value)}
                    placeholder="Search by gown name, lace, crepe, or cut…"
                    aria-label="Filter base gowns"
                  />
                  <div className="studio-silhouette-pills" role="group" aria-label="Filter by silhouette">
                    {SILHOUETTE_FILTERS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={silhouetteFilter === s.id ? 'is-active' : ''}
                        onClick={() => setSilhouetteFilter(s.id)}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {!gown && (
                  <div className="studio-empty-banner" role="status">
                    No base gown is worn yet. Tap <strong>Try on</strong> on any gown below to fit it onto the mannequin.
                  </div>
                )}

                <div className="studio-table-scroll studio-gown-grid" role="table" aria-label="Base gowns table">
                  {filteredGowns.length === 0 ? (
                    <p className="studio-no-results">No matching gowns found. Try clearing your filter or search term.</p>
                  ) : (
                    filteredGowns.map((item) => {
                      const isSelected = gown?.id === item.id;
                      const itemColors = getGownColors(item);
                      return (
                        <article key={item.id} className={`studio-gown-card ${isSelected ? 'is-selected' : ''}`} role="row">
                          <button
                            type="button"
                            className="studio-gown-card-thumb"
                            onClick={() => (isSelected ? removeGown() : selectGown(item.id))}
                            title={isSelected ? `Remove ${item.name}` : `Try on ${item.name}`}
                          >
                            <img src={item.image} alt={`${item.name} — ${item.cut}`} />
                            {isSelected && <span className="studio-card-badge"><Check size={10} /> Wearing</span>}
                          </button>
                          <div className="studio-gown-card-body">
                            <div className="studio-gown-card-top">
                              <strong>{item.name}</strong>
                              <span>{formatPrice ? formatPrice(item.price) : `$${item.price}`}</span>
                            </div>
                            <small>{item.cut}</small>
                            <div className="studio-row-colors" aria-label={`Available colors: ${itemColors.map((c) => c.name).join(', ')}`}>
                              {itemColors.map((c) => (
                                <i key={c.name} title={c.name} style={{ '--swatch': c.value }} />
                              ))}
                            </div>
                            <button
                              type="button"
                              className={`studio-gown-card-btn ${isSelected ? 'is-remove' : ''}`}
                              onClick={() => (isSelected ? removeGown() : selectGown(item.id))}
                            >
                              {isSelected ? 'Remove Gown' : (gown ? 'Try On Instead' : 'Try On')}
                            </button>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>

                <div className="studio-color-picker">
                  <div className="studio-color-title">
                    <span>GOWN SHADE</span>
                    <strong>{colorName}</strong>
                  </div>
                  <div className="studio-swatches" role="radiogroup" aria-label="Gown colour preview">
                    {availableColors.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        className={`studio-swatch ${colorName === c.name ? 'is-selected' : ''}`}
                        style={{ '--swatch': c.value }}
                        role="radio"
                        aria-checked={colorName === c.name}
                        aria-label={c.name}
                        title={c.name}
                        onClick={() => { setColorName(c.name); setSaved(false); }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </aside>

          {/* TABLE 2: CAPES, VEILS & ACCESSORIES */}
          <aside className="studio-table-card studio-detail-rail" aria-label="Table 2: Capes, Veils and Accessories">
            <div className="studio-table-header">
              <div>
                <span className="studio-table-eyebrow">TABLE 02 / CAPES, VEILS & ACCESSORIES</span>
                <h2>{selectedAccessories.length ? `${selectedAccessories.length} attached · ${formatPrice ? formatPrice(total) : `$${total.toLocaleString()}`}` : 'Add bridal finishing pieces'}</h2>
              </div>
              <button
                type="button"
                className="studio-mobile-collapse"
                aria-expanded={openSections.accessories}
                onClick={() => setOpenSections((s) => ({ ...s, accessories: !s.accessories }))}
              >
                <ChevronDown size={15} />
              </button>
            </div>

            {openSections.accessories && (
              <>
                <div className="studio-category-tabs" role="tablist" aria-label="Accessory categories">
                  {accessoryGroups.map((group) => {
                    const count = group.choices.filter((c) => selectedIds(selected[c.groupId || group.id]).includes(c.id)).length;
                    return (
                      <button
                        key={group.id}
                        type="button"
                        role="tab"
                        aria-selected={activeGroup === group.id}
                        className={activeGroup === group.id ? 'is-active' : ''}
                        onClick={() => setActiveGroup(group.id)}
                      >
                        {group.label}{count > 0 ? ` (${count})` : ''}
                      </button>
                    );
                  })}
                </div>

                {selectedAccessories.length === 0 ? (
                  <p className="studio-empty-banner">No accessories attached yet. Add multiple compatible pieces below.</p>
                ) : (
                  <div className="studio-attached-chips" aria-label="Currently attached accessories">
                    {selectedAccessories.map((acc) => (
                      <div key={acc.id} className={`studio-attached-chip-wrap ${resolvedActiveAssetId === acc.id ? 'is-editing' : ''}`}>
                        <button
                          type="button"
                          className="studio-attached-chip-label"
                          onClick={() => setActiveAssetId(acc.id)}
                          title="Click to adjust this accessory"
                        >
                          {acc.name}
                        </button>
                        <button
                          type="button"
                          className="studio-attached-chip-x"
                          aria-label={`Remove ${acc.name}`}
                          onClick={() => toggleAccessory(acc.stateKey, acc.id)}
                        >
                          <X size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="studio-table-scroll" role="table" aria-label="Accessories table">
                  {activeCategoryChoices.map((choice) => {
                    const stateKey = choice.groupId || activeGroup;
                    const isSelected = selectedIds(selected[stateKey]).includes(choice.id);
                    const compatible = isStudioAccessoryCompatible(choice.id, gown);
                    const meta = gownStudioAssets.accessories[choice.id];
                    return (
                      <div key={choice.id} className={`studio-table-row ${isSelected ? 'is-selected' : ''} ${!compatible ? 'is-incompatible' : ''}`} role="row">
                        <span className="studio-row-thumb"><img src={choice.image} alt={choice.name} /></span>
                        <div className="studio-row-info">
                          <div className="studio-row-title">
                            <strong>{choice.name}</strong>
                          </div>
                          <small>{choice.detail} · {formatPrice ? formatPrice(choice.price) : `$${choice.price}`}</small>
                          <div className="studio-compat-line">
                            <span className={`studio-compat-badge ${compatible ? 'is-ok' : 'is-no'}`}>
                              {compatible ? `Fits ${meta?.anchor || 'silhouette'}` : 'Not paired with this cut'}
                            </span>
                            {isSelected && <span className="studio-selected-pill"><Check size={10} /> Wearing</span>}
                          </div>
                        </div>
                        <div className="studio-row-actions">
                          {isSelected ? (
                            <>
                              <button type="button" className="studio-row-btn is-edit" onClick={() => setActiveAssetId(choice.id)}>Adjust</button>
                              <button type="button" className="studio-row-btn is-remove" onClick={() => toggleAccessory(stateKey, choice.id)}>Remove</button>
                            </>
                          ) : (
                            <button type="button" className="studio-row-btn" disabled={!compatible} onClick={() => toggleAccessory(stateKey, choice.id)}>
                              <Plus size={12} /> Add
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </aside>

          {/* ADVANCED FITTING PANEL */}
          <section className="studio-table-card studio-fit-panel" aria-label="Advanced 3D Fitting Controls">
            <div className="studio-table-header">
              <div>
                <span className="studio-table-eyebrow"><SlidersHorizontal size={11} /> PRECISION FITTING PANEL</span>
                <h2>{resolvedActiveAssetId ? activeItemLabel : 'Select a gown or accessory to adjust'}</h2>
              </div>
              <button
                type="button"
                className="studio-mobile-collapse"
                aria-expanded={openSections.fitting}
                onClick={() => setOpenSections((s) => ({ ...s, fitting: !s.fitting }))}
              >
                <ChevronDown size={15} />
              </button>
            </div>

            {openSections.fitting && (
              !resolvedActiveAssetId ? (
                <p className="studio-empty-banner">Select a base gown or attach an accessory to unlock Position, Rotation, and Scale controls.</p>
              ) : (
                <div className="studio-fit-body">
                  <div className="studio-fit-selectors">
                    <label>
                      <span>Editing item</span>
                      <select id="studio-fit-item" value={resolvedActiveAssetId} onChange={(e) => setActiveAssetId(e.target.value)}>
                        {fittingItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </select>
                    </label>
                    <label>
                      <span>Step size</span>
                      <select id="studio-fit-step" value={stepPresetId} onChange={(e) => setStepPresetId(e.target.value)}>
                        {STEP_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                      </select>
                    </label>
                  </div>

                  <div className="studio-fit-presets" aria-label="Garment fit presets">
                    <span>QUICK FIT RESTORE</span>
                    <div className="studio-preset-buttons">
                      {fittingPresetCategories.map((p) => (
                        <button key={p.key} type="button" onClick={() => resetFittingPresetByCategory(p.key)}>
                          {p.label}
                        </button>
                      ))}
                      <button type="button" className="is-reset-all" onClick={() => resetAssetFit(resolvedActiveAssetId)}>
                        <RotateCcw size={11} /> Reset selected item
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="studio-advanced-fit-toggle"
                    aria-expanded={showAdvancedFit}
                    onClick={() => setShowAdvancedFit((v) => !v)}
                  >
                    <span>{showAdvancedFit ? 'Hide exact X / Y / Z coordinates' : 'Fine-tune exact X / Y / Z sliders'}</span>
                    <ChevronDown size={14} style={{ transform: showAdvancedFit ? 'rotate(180deg)' : 'none', transition: 'transform 0.16s ease' }} />
                  </button>

                  {showAdvancedFit && [
                    { kind: 'position', title: 'POSITION (METRES)', min: -0.5, max: 0.5, step: stepConfig.pos, decimals: 3 },
                    { kind: 'rotation', title: 'ROTATION (DEGREES)', min: -180, max: 180, step: stepConfig.rot, decimals: 0 },
                    { kind: 'scale', title: 'SCALE (MULTIPLIER)', min: 0.25, max: 2, step: stepConfig.scale, decimals: 2 }
                  ].map(({ kind, title, min, max, step, decimals }) => (
                    <div className="studio-vector-controls" key={kind}>
                      <strong>{title}</strong>
                      <div className="studio-axes-grid">
                        {['X', 'Y', 'Z'].map((axisName, axis) => (
                          <div className="studio-axis-box" key={axisName}>
                            <div className="studio-axis-top">
                              <span>{axisName}</span>
                              <div className="studio-axis-stepper">
                                <button type="button" aria-label={`Decrease ${kind} ${axisName}`} onClick={() => nudgeFit(kind, axis, -step)}>−</button>
                                <input
                                  type="number"
                                  aria-label={`${kind} ${axisName} numeric`}
                                  step={step}
                                  min={min}
                                  max={max}
                                  value={Number(activeFit[kind][axis]).toFixed(decimals)}
                                  onChange={(e) => updateFitValue(kind, axis, e.target.value)}
                                />
                                <button type="button" aria-label={`Increase ${kind} ${axisName}`} onClick={() => nudgeFit(kind, axis, step)}>+</button>
                              </div>
                            </div>
                            <input
                              type="range"
                              aria-label={`${kind} ${axisName} slider`}
                              min={min}
                              max={max}
                              step={step}
                              value={activeFit[kind][axis]}
                              onChange={(e) => updateFitValue(kind, axis, e.target.value)}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}
          </section>
        </div>
      </section>

      {/* SAVED DESIGNS & COMPARISON */}
      <section className="studio-look-library" aria-labelledby="studio-saved-heading">
        <div className="studio-library-heading">
          <div>
            <p className="studio-eyebrow">Persisted 3D fits &amp; configurations</p>
            <h2 id="studio-saved-heading">Your saved fitting configurations</h2>
          </div>
          {savedLooks.length > 1 && (
            <button type="button" className="studio-compare-toggle" onClick={() => setShowComparison((c) => !c)}>
              {showComparison ? 'Hide comparison' : `Compare ${comparisonIds.length}/2 designs`}
            </button>
          )}
        </div>

        {savedLooks.length ? (
          <div className="studio-saved-list">
            {savedLooks.map((look) => {
              const isComparing = comparisonIds.includes(look.reference);
              return (
                <article key={look.reference} className="studio-saved-look">
                  <img src={look.gown?.image || builtInGowns.find((g) => g.id === look.gownId)?.image || '/images/bridal/studio-gown-aline.jpg'} alt="" />
                  <div className="studio-saved-copy">
                    <strong>{look.name} <span>{look.reference}</span></strong>
                    <p>{look.gown?.name || 'Bare Mannequin'} · {look.color} · {lookAccessoriesLabel(look)}</p>
                  </div>
                  <div className="studio-saved-actions">
                    <button type="button" onClick={() => restoreLook(look)}><Bookmark size={13} /> Restore fit</button>
                    <button type="button" aria-pressed={isComparing} disabled={!isComparing && comparisonIds.length >= 2} onClick={() => toggleCompareLook(look.reference)}>
                      {isComparing ? 'Remove compare' : 'Compare'}
                    </button>
                    <button type="button" aria-label={`Remove ${look.name}`} onClick={() => removeSavedLook(look.reference)}><Trash2 size={13} /></button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="studio-empty-looks">Save your customized fit to preserve exact position, rotation, and scale values.</p>
        )}

        {showComparison && comparisonLooks.length > 0 && (
          <div className="studio-comparison-grid">
            {comparisonLooks.map((look) => {
              const lookColor = colors.find((c) => c.name === look.color) || { name: look.color, value: look.colorValue || '#f3eee5' };
              return (
                <article className="studio-comparison-card" key={look.reference}>
                  <div className="studio-comparison-view">
                    <Suspense fallback={<div className="studio-three-model is-loading" role="status">Loading look…</div>}>
                      <GownModelThree gown={look.gown} color={lookColor} selected={look.accessories} adjustments={look.adjustments} view="front" />
                    </Suspense>
                  </div>
                  <div className="studio-comparison-copy">
                    <strong>{look.name} · {look.gown?.name || 'Bare Mannequin'}</strong>
                    <span>{look.color} / {lookAccessoriesLabel(look)}</span>
                    <small>{look.reference}</small>
                  </div>
                </article>
              );
            })}
            {comparisonLooks.length === 1 && <p className="studio-compare-hint">Choose one more saved look to compare side by side.</p>}
          </div>
        )}
      </section>

      <section className="studio-order" aria-label="Order this gown">
        {choice?<><label>Order {listing.name} <select aria-label="Available gown option" value={choice.id} onChange={e=>setOption(e.target.value)}>{options.map(v=><option key={v.id} value={v.id}>{v.name} · {formatPrice(v.price)}</option>)}</select></label>
        <button onClick={()=>addToCart(listing,choice,1,['Studio inspiration',colorName,...selectedAccessories.map(a=>a.name)].join(' · '))}>Add gown to bag</button>
        <span>Only the selected catalog option is included. Preview colors and accessories are fitting notes.</span></>:<p>This look is available for consultation only.</p>}
      </section>
      <footer className="studio-action-bar">
        <div className="studio-action-summary">
          <span>YOUR ATELIER LOOK</span>
          <strong>{gown?.name || 'Bare Mannequin'} <i>·</i> {selectedAccessories.length} {selectedAccessories.length === 1 ? 'detail' : 'details'} <i>·</i> {formatPrice ? formatPrice(total) : `$${total.toLocaleString()}`}</strong>
        </div>
        <div className="studio-action-buttons">
          <button type="button" className={`studio-secondary-action ${saved ? 'is-saved' : ''}`} disabled={syncState==='loading'} onClick={saveLook}><Heart size={16} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Configuration saved' : 'Save fit'}</button>
          <button type="button" className="studio-share-action" onClick={shareLook}><Share2 size={15} /> Share</button>
          <button type="button" className="studio-share-action" onClick={downloadPreview}><Download size={15} /> Export PNG</button>
          <button type="button" className="studio-share-action" onClick={emailLook}><Mail size={15} /> Email atelier</button>
          <button type="button" className="studio-primary-action" onClick={() => setIsAppointmentModalOpen(true)}>Bring it to a fitting <Move3d size={15} /></button>
        </div>
        <span className="studio-live-notice" role="status" aria-live="polite">{notice}</span>
      </footer>
    </main>
  );
};

export default GownStudioPage;
