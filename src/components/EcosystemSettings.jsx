import React, { useEffect, useState } from 'react';
import { Check, Loader2, Palette, IdCard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PALETTES, applyPalette, savePalette, saveSharedProfile } from '../services/palette';

const LIMITS = { displayName: 60, niche: 80, bio: 500 };

function Field({ id, label, hint, value, onChange, max, multiline = false }) {
  const Input = multiline ? 'textarea' : 'input';
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-extrabold text-ink-800">
        {label}
      </label>
      <Input
        id={id}
        value={value}
        maxLength={max}
        rows={multiline ? 3 : undefined}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-2xl bg-white px-4 py-2.5 text-sm font-semibold text-ink-900 placeholder:text-ink-400 ring-1 ring-ink-900/20 focus:ring-2 focus:ring-ink-900 outline-none resize-y"
      />
      {hint && <p className="mt-1 text-[11px] font-bold text-ink-500">{hint}</p>}
    </div>
  );
}

/** Profile and color theme shared with Sekolah WFA and KANA (shown only when WFA Core is on). */
export default function EcosystemSettings() {
  const { account, refreshAccount } = useAuth();
  const eco = account?.ecosystem;
  const [form, setForm] = useState({ displayName: '', niche: '', bio: '' });
  const [profileState, setProfileState] = useState({ busy: false, saved: false, error: '' });
  const [palette, setPalette] = useState(eco?.palette || 'wfa');
  const [paletteError, setPaletteError] = useState('');

  useEffect(() => {
    if (eco?.profile) setForm({ displayName: eco.profile.displayName || '', niche: eco.profile.niche || '', bio: eco.profile.bio || '' });
  }, [eco?.profile?.displayName, eco?.profile?.niche, eco?.profile?.bio]);

  useEffect(() => {
    if (eco?.palette) setPalette(eco.palette);
  }, [eco?.palette]);

  if (!eco) return null;

  const unchanged =
    form.displayName.trim() === (eco.profile?.displayName || '') && form.niche.trim() === (eco.profile?.niche || '') && form.bio.trim() === (eco.profile?.bio || '');

  const set = (key) => (value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setProfileState((s) => ({ ...s, saved: false, error: '' }));
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    if (!form.displayName.trim()) {
      setProfileState({ busy: false, saved: false, error: 'Nama tampilan wajib diisi.' });
      return;
    }
    setProfileState({ busy: true, saved: false, error: '' });
    try {
      await saveSharedProfile({ displayName: form.displayName.trim(), niche: form.niche.trim(), bio: form.bio.trim() });
      await refreshAccount();
      setProfileState({ busy: false, saved: true, error: '' });
    } catch (err) {
      setProfileState({ busy: false, saved: false, error: err.message });
    }
  };

  const choosePalette = async (id) => {
    if (id === palette) return;
    const previous = palette;
    setPalette(id);
    setPaletteError('');
    applyPalette(id);
    try {
      await savePalette(id);
    } catch (err) {
      setPalette(previous);
      applyPalette(previous);
      setPaletteError(err.message || 'Tema belum tersimpan. Coba lagi.');
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
      <form onSubmit={saveProfile} className="sm-enter rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" aria-labelledby="eco-profile-title">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-leaf-100 text-leaf-700 flex items-center justify-center">
            <IdCard className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2 id="eco-profile-title" className="font-display text-lg font-extrabold text-ink-900">
            Profil
          </h2>
        </div>
        <p className="text-sm font-semibold text-ink-600 mt-2 leading-relaxed">Satu profil untuk Sekolah WFA, ARA, dan KANA. Ubah di sini, ikut berubah di semuanya.</p>
        <div className="mt-4 space-y-3">
          <Field id="eco-name" label="Nama tampilan" value={form.displayName} onChange={set('displayName')} max={LIMITS.displayName} />
          <Field id="eco-niche" label="Bidang atau niche" hint="Contoh: kuliner rumahan, desain grafis, keuangan pribadi" value={form.niche} onChange={set('niche')} max={LIMITS.niche} />
          <Field id="eco-bio" label="Bio singkat" value={form.bio} onChange={set('bio')} max={LIMITS.bio} multiline />
        </div>
        <div className="mt-3 flex items-center justify-end gap-2">
          {profileState.saved && unchanged && (
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-leaf-700" role="status">
              <Check className="w-3.5 h-3.5" aria-hidden="true" /> Tersimpan
            </span>
          )}
          <button
            type="submit"
            disabled={profileState.busy || unchanged}
            className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {profileState.busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            Simpan profil
          </button>
        </div>
        {profileState.error && (
          <p className="mt-2 text-xs font-bold text-coral-600" role="alert">
            {profileState.error}
          </p>
        )}
      </form>

      <section className="sm-enter rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-5 sm:p-6" aria-labelledby="eco-theme-title">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-leaf-100 text-leaf-700 flex items-center justify-center">
            <Palette className="w-5 h-5" aria-hidden="true" />
          </span>
          <h2 id="eco-theme-title" className="font-display text-lg font-extrabold text-ink-900">
            Tema warna
          </h2>
        </div>
        <p className="text-sm font-semibold text-ink-600 mt-2 leading-relaxed">Tema yang kamu pilih juga dipakai di Sekolah WFA dan KANA.</p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2" role="group" aria-label="Pilih tema warna">
          {PALETTES.map((p) => {
            const active = p.id === palette;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => choosePalette(p.id)}
                className={`sm-press-soft flex items-center gap-3 rounded-2xl px-3 py-2.5 text-left border-2 ${active ? 'border-ink-900 bg-white' : 'border-transparent bg-paper-200/70 hover:bg-paper-200'}`}
              >
                <span className="flex shrink-0 -space-x-1.5" aria-hidden="true">
                  {p.swatch.slice(0, 4).map((c) => (
                    <span key={c} className="w-4 h-4 rounded-full ring-2 ring-white" style={{ backgroundColor: c }} />
                  ))}
                </span>
                <span className="flex-1 text-sm font-extrabold text-ink-900">{p.name}</span>
                {active && <Check className="w-4 h-4 text-ink-900" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        {paletteError && (
          <p className="mt-2 text-xs font-bold text-coral-600" role="alert">
            {paletteError}
          </p>
        )}
      </section>
    </div>
  );
}
