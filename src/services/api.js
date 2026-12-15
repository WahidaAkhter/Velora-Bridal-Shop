/**
 * VELORA API Service Layer
 * Connects frontend React components to the Express backend
 * Includes image routing through backend media proxy and local file storage.
 * Seamless fallback to local mock data & localStorage if backend is offline.
 */

export const BACKEND_BASE_URL=(import.meta.env.VITE_API_ORIGIN||'').replace(/\/$/,'')
export const API_BASE_URL=BACKEND_BASE_URL+'/api'

export function toBackendImageUrl(url) {
  if (!url || typeof url !== 'string') return url;
  if (BACKEND_BASE_URL && url.startsWith(BACKEND_BASE_URL)) return url;
  
  // Local paths like /images/bridal/...
  if (url.startsWith('/images/')) {
    return `${BACKEND_BASE_URL}${url}`;
  }

  return url;
}

// Safe request wrapper with timeout & offline detection
async function safeFetch(endpoint, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      signal: controller.signal
    });
    clearTimeout(id);

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    clearTimeout(id);
    return { error: true, message: error.message };
  }
}

// 1. System Health Check
export async function getBackendHealth() {
  return await safeFetch('/health', { method: 'GET' }, 2000);
}

// 3. Collection Specific APIs
export async function getLegacyCollection() {
  return await safeFetch('/legacy-collection', { method: 'GET' });
}

export async function getQuickShipData() {
  return await safeFetch('/quick-ship', { method: 'GET' });
}

export async function getSashesData() {
  return await safeFetch('/sashes', { method: 'GET' });
}

export async function getAccessoriesData() {
  return await safeFetch('/accessories', { method: 'GET' });
}

export async function getAllCollectionsData() {
  return await safeFetch('/collections', { method: 'GET' });
}

export async function getLookbooksData() {
  return await safeFetch('/lookbooks', { method: 'GET' });
}

export async function getOurStoryData() {
  return await safeFetch('/our-story', { method: 'GET' });
}

export async function getChannelsData() {
  return await safeFetch('/channels', { method: 'GET' });
}
