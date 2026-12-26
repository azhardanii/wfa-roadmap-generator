export const SYNCED_SETTING_KEYS = ['jalur_prompt_settings', 'jalur_guide_state'];

const OWNER_KEY = 'ara_settings_owner';
const DB_OWNER_KEY = 'ara_db_owner';
const stashKey = (key, userId) => `${key}::${userId}`;

export function selectSettingsForUser(userId, storage = globalThis.localStorage) {
  if (!userId || !storage) return;
  try {
    const owner = storage.getItem(OWNER_KEY) || storage.getItem(DB_OWNER_KEY);
    if (owner && owner !== userId) {
      for (const key of SYNCED_SETTING_KEYS) {
        const current = storage.getItem(key);
        if (current !== null) storage.setItem(stashKey(key, owner), current);
        else storage.removeItem(stashKey(key, owner));
        const mine = storage.getItem(stashKey(key, userId));
        if (mine !== null) storage.setItem(key, mine);
        else storage.removeItem(key);
        storage.removeItem(stashKey(key, userId));
      }
    }
    storage.setItem(OWNER_KEY, userId);
  } catch (err) {
    console.warn('[settings] gagal memisahkan setelan akun:', err?.message || err);
  }
}
