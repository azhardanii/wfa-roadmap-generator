import { dbGetAll, STORES } from './db';
// Storage Service for Ara AI Roadmap Generator

const STORAGE_KEYS = {
  SETTINGS: 'jalur_settings'
};

export const DEFAULT_SETTINGS = {
  models: ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'],
  theme: 'emerald-pine',
  autoSave: true,
};

// Storage helper functions
export const getStoredSettings = () => {
  try {
    const data = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    return data ? { ...DEFAULT_SETTINGS, ...JSON.parse(data) } : DEFAULT_SETTINGS;
  } catch (e) {
    console.error('Failed to load settings:', e);
    return DEFAULT_SETTINGS;
  }
};

export const saveStoredSettings = (settings) => {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    return true;
  } catch (e) {
    console.error('Failed to save settings:', e);
    return false;
  }
};

const blobToDataURL = (blob) =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });

export const exportAllDataAsJSON = async () => {
  const settings = getStoredSettings();
  let items = [];
  let folders = [];
  let activity = [];
  let images = [];
  try {
    [items, folders, activity] = await Promise.all([
      dbGetAll(STORES.ITEMS),
      dbGetAll(STORES.FOLDERS),
      dbGetAll(STORES.ACTIVITY)
    ]);
    const rawImages = await dbGetAll(STORES.IMAGES);
    images = await Promise.all(
      rawImages.map(async (img) => ({
        id: img.id,
        mimeType: img.mimeType,
        width: img.width,
        height: img.height,
        dataUrl: img.blob ? await blobToDataURL(img.blob) : null
      }))
    );
  } catch (e) {
    console.error('Gagal membaca IndexedDB untuk backup:', e);
  }

  const exportData = {
    version: '2.0',
    exportDate: new Date().toISOString(),
    items,
    folders,
    activity,
    images,
    theme: settings.theme
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Ara-Backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
};

