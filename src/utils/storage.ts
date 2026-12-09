import { StudioDocument } from '../types/studio';

export interface StudioSample {
  id: string;
  labelBn: string;
  labelEn: string;
  url: string;
  aspect: string;
}

export const STUDIO_SAMPLES: StudioSample[] = [
  {
    id: 'portrait',
    labelBn: 'পাসপোর্ট পোর্ট্রেট',
    labelEn: 'Studio Portrait',
    url: '/src/assets/images/sample_studio_portrait_1796739608519.jpg',
    aspect: '3:4',
  },
  {
    id: 'street',
    labelBn: 'রিভারসাইড সিন',
    labelEn: 'Editorial Scene',
    url: '/src/assets/images/sample_editorial_street_1796739608025.jpg',
    aspect: '4:3',
  },
  {
    id: 'watch',
    labelBn: 'প্রোডাক্ট স্টুডিও',
    labelEn: 'Studio Watch',
    url: '/src/assets/images/sample_studio_watch_1796739609329.jpg',
    aspect: '1:1',
  },
];

const DB_NAME = 'chobistudio-offline-db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';
const ACTIVE_KEY = 'active-document';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not available'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectOffline(doc: StudioDocument): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(doc, ACTIVE_KEY);
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // Fail gracefully if storage quota exceeded
  }
}

export async function loadProjectOffline(): Promise<StudioDocument | null> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(ACTIVE_KEY);
    return await new Promise<StudioDocument | null>((res, rej) => {
      req.onsuccess = () => res((req.result as StudioDocument) ?? null);
      req.onerror = () => rej(req.error);
    });
  } catch {
    return null;
  }
}

export async function fileToNormalizedDataUrl(file: File, maxDim = 2400): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d')!;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        resolve({ dataUrl: c.toDataURL('image/png'), width: w, height: h });
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function urlToNormalizedDataUrl(url: string, maxDim = 2400): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      if (w > maxDim || h > maxDim) {
        const scale = maxDim / Math.max(w, h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      resolve({ dataUrl: c.toDataURL('image/png'), width: w, height: h });
    };
    img.onerror = reject;
    img.src = url;
  });
}
