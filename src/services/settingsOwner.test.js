import { describe, it, expect } from 'vitest';
import { selectSettingsForUser } from './settingsOwner';

function memoryStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    dump: () => Object.fromEntries(map)
  };
}

describe('selectSettingsForUser', () => {
  it('keeps settings for the first account on a browser', () => {
    const store = memoryStorage({ jalur_guide_state: 'done' });
    selectSettingsForUser('a', store);
    expect(store.getItem('jalur_guide_state')).toBe('done');
    expect(store.getItem('ara_settings_owner')).toBe('a');
  });

  it('gives a new account empty settings and restores the old ones on switch back', () => {
    const store = memoryStorage({ ara_db_owner: 'a', jalur_guide_state: 'done', jalur_prompt_settings: '{"x":1}' });
    selectSettingsForUser('b', store);
    expect(store.getItem('jalur_guide_state')).toBeNull();
    expect(store.getItem('jalur_prompt_settings')).toBeNull();
    store.setItem('jalur_guide_state', 'active');
    selectSettingsForUser('a', store);
    expect(store.getItem('jalur_guide_state')).toBe('done');
    expect(store.getItem('jalur_prompt_settings')).toBe('{"x":1}');
    selectSettingsForUser('b', store);
    expect(store.getItem('jalur_guide_state')).toBe('active');
    expect(store.getItem('jalur_prompt_settings')).toBeNull();
  });
});
