import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const glbCache = new Map();
const fabrics=new Map()
// Small repeatable height maps add thread relief without changing garment dimensions.
function weave(lace){
 if(fabrics.has(lace))return fabrics.get(lace)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=128
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#888'
 ctx.fillRect(0,0,128,128)
 ctx.strokeStyle='#aaa'
 for(let i=-128;i<256;i+=4){
   ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+128,128);ctx.stroke()
 }
 if(lace){
   ctx.translate(64,64)
   ctx.strokeStyle='#eee';ctx.lineWidth=4
   for(let i=0;i<8;i++){
     ctx.rotate(Math.PI/4);ctx.beginPath();ctx.ellipse(0,30,9,26,0,0,2*Math.PI);ctx.stroke()
   }
 }
 const tex=new THREE.CanvasTexture(canvas)
 tex.wrapS=tex.wrapT=THREE.RepeatWrapping
 tex.repeat.set(lace?18:35,lace?14:32)
 fabrics.set(lace,tex)
 return tex
}

/**
 * Load and cache a GLB/GLTF asset by URL. Concurrent requests share the same promise.
 */
export const loadGLBAsset = (url) => {
  if (!url) return Promise.resolve(null);
  if (!glbCache.has(url)) {
    const promise = new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          glbCache.delete(url);
          reject(err);
        }
      );
    });
    glbCache.set(url, promise);
  }
  return glbCache.get(url);
};

/**
 * Preload an array of GLB URLs silently in the background.
 */
export const preloadGLBAssets = (urls = []) => {
  urls.filter(Boolean).forEach((url) => {
    loadGLBAsset(url).catch(() => {});
  });
};

/**
 * Clone a loaded GLTF scene and clone every mesh's geometry/materials
 * so instance-level color, opacity, or highlight changes never mutate the cache.
 */
export const cloneGLBScene = (gltf) => {
  if (!gltf?.scene) return null;
  const cloned = gltf.scene.clone(true);
  cloned.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map((m) => m.clone());
    } else if (obj.material) {
      obj.material = obj.material.clone();
    }
  });
  return cloned;
};

/**
 * React hook returning a cloned, instance-safe Three.js Group for a cached GLB URL.
 */
export const useClonedGLB = (url) => {
  const [scene, setScene] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    if (!url) {
      setScene(null);
      setError(null);
      return undefined;
    }
    loadGLBAsset(url)
      .then((gltf) => {
        if (!active) return;
        setScene(cloneGLBScene(gltf));
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err);
      });
    return () => {
      active = false;
    };
  }, [url]);

  return { scene, error };
};

const NON_TINTED_MAT_RE = /(pearl|crystal|gold|silver|gem|clasp|boning|laceborder|veil|glove|mannequin)/i;

/**
 * Tint fabric materials inside a cloned garment instance while keeping metallic,
 * crystal, pearl, and sheer white trim materials faithful.
 */
export const applyGarmentColorToScene = (root, hexColor) => {
  if (!root || !hexColor) return;
  const target = new THREE.Color(hexColor);
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mat) => {
      if (NON_TINTED_MAT_RE.test(mat.name || '')) return;
      if(!mat.bumpMap&&obj.geometry.attributes.uv&&/lace|crepe|satin|silk/i.test(mat.name)){
        const lace=/lace/i.test(mat.name)
        mat.bumpMap=weave(lace)
        mat.bumpScale=lace?0.00045:0.00008
        mat.roughness=/satin|silk/i.test(mat.name)?0.38:0.72
      }
      if (/lace|tulle|organza/i.test(mat.name || '')) {
        // Sheer overlays blend lightly toward selected shade so lace stays airy
        mat.color.copy(new THREE.Color('#fffcf7')).lerp(target, 0.55);
      } else {
        mat.color.copy(target);
      }
      mat.needsUpdate = true;
    });
  });
};

/**
 * Dispose cloned GPU resources cleanly when unmounting an instance.
 */
export const disposeSceneResources = (root) => {
  if (!root) return;
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.geometry?.dispose();
    if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
    else obj.material?.dispose();
  });
};
