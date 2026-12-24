import React, { useCallback, useEffect, useState } from 'react';
import { BatteryCharging, Loader2, Plus, Trash2 } from 'lucide-react';
import { RetryButton } from './SettingsView';
import { Modal } from './AdminAffiliates';
import DeleteConfirmModal from './DeleteConfirmModal';
import NumberInput from './NumberInput';
import {
  adminListVouchers,
  adminCreateVoucher,
  adminSetVoucherActive,
  adminDeleteVoucher,
  adminVoucherClaims,
  formatDate,
  formatDateTime
} from '../services/accountApi';

const STATE = {
  live: { label: 'Aktif', tone: 'bg-leaf-100 text-leaf-700' },
  inactive: { label: 'Nonaktif', tone: 'bg-paper-200 text-ink-700' },
  expired: { label: 'Kedaluwarsa', tone: 'bg-coral-100 text-coral-600' },
  used_up: { label: 'Kuota habis', tone: 'bg-marigold-100 text-ink-900' }
};

const field = 'w-full rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none';

function todayWib() {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

function CreateForm({ onCreated }) {
  const blank = { kind: 'instant', code: '', energy: '', minSpend: '25000', maxClaims: '', expiresOn: '' };
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: k === 'code' ? e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') : e.target.value }));
  const valid = form.code.length >= 3 && Number(form.energy) > 0;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    try {
      const { voucher } = await adminCreateVoucher({
        code: form.code,
        kind: form.kind,
        energy: Number(form.energy),
        ...(form.kind === 'purchase' ? { minSpend: Number(form.minSpend) || 0 } : {}),
        maxClaims: form.maxClaims ? Number(form.maxClaims) : null,
        expiresOn: form.expiresOn || null
      });
      onCreated(voucher);
      setForm(blank);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-4 sm:p-5" aria-labelledby="voucher-new-title">
      <h3 id="voucher-new-title" className="font-display text-base font-extrabold text-ink-900">
        Buat voucher
      </h3>
      <p className="text-xs font-semibold text-ink-600 mt-1">
        Satu daftar voucher untuk ARA dan Sekolah WFA. Setiap akun hanya bisa memakai voucher yang sama satu kali. Batas pemakaian dan tanggal berakhir boleh dikosongkan.
      </p>
      <fieldset className="mt-3 grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">Mode voucher</legend>
        {[
          ['instant', 'Langsung dapat Energy', 'Energy masuk begitu kode dipakai.'],
          ['purchase', 'Bonus setelah beli', 'Bonus masuk setelah isi ulang lunas dan mencapai minimal belanja.']
        ].map(([id, title, desc]) => (
          <label key={id} className={`flex cursor-pointer gap-2.5 rounded-2xl p-3 ${form.kind === id ? 'bg-marigold-100 ring-2 ring-ink-900' : 'bg-white ring-1 ring-ink-900/15 hover:ring-ink-900/35'}`}>
            <input type="radio" name="v-kind" value={id} checked={form.kind === id} onChange={() => setForm((f) => ({ ...f, kind: id }))} className="mt-0.5 accent-ink-900" />
            <span>
              <span className="block text-sm font-extrabold text-ink-900">{title}</span>
              <span className="block text-xs font-semibold text-ink-600">{desc}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="v-code" className="block text-xs font-extrabold text-ink-800">
            Kode
          </label>
          <input id="v-code" value={form.code} maxLength={32} onChange={set('code')} placeholder="ENERGYARA" autoComplete="off" className={`${field} mt-1 font-mono tracking-wide`} />
        </div>
        <div>
          <label htmlFor="v-energy" className="block text-xs font-extrabold text-ink-800">
            {form.kind === 'purchase' ? 'Bonus Energy' : 'Energy per klaim'}
          </label>
          <NumberInput id="v-energy" value={form.energy} onChange={(v) => setForm((f) => ({ ...f, energy: v }))} maxDigits={7} placeholder="contoh 50" className={`${field} mt-1`} />
        </div>
        {form.kind === 'purchase' && (
          <div>
            <label htmlFor="v-min" className="block text-xs font-extrabold text-ink-800">
              Minimal belanja <span className="font-semibold text-ink-500">(Rp)</span>
            </label>
            <NumberInput id="v-min" value={form.minSpend} onChange={(v) => setForm((f) => ({ ...f, minSpend: v }))} maxDigits={9} placeholder="0 = tanpa minimal" className={`${field} mt-1`} />
          </div>
        )}
        <div>
          <label htmlFor="v-max" className="block text-xs font-extrabold text-ink-800">
            Batas pemakaian <span className="font-semibold text-ink-500">(orang)</span>
          </label>
          <NumberInput id="v-max" value={form.maxClaims} onChange={(v) => setForm((f) => ({ ...f, maxClaims: v }))} maxDigits={9} placeholder="tanpa batas" className={`${field} mt-1`} />
        </div>
        <div>
          <label htmlFor="v-exp" className="block text-xs font-extrabold text-ink-800">
            Berlaku sampai <span className="font-semibold text-ink-500">(23.59 WIB)</span>
          </label>
          <input id="v-exp" type="date" min={todayWib()} value={form.expiresOn} onChange={set('expiresOn')} className={`${field} mt-1`} />
        </div>
      </div>
      {error && (
        <p className="mt-2 text-xs font-bold text-coral-600" role="alert">
          {error}
        </p>
      )}
      <div className="mt-3 flex justify-end">
        <button type="submit" disabled={!valid || busy} className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-5 py-2.5 text-sm font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Plus className="w-4 h-4" aria-hidden="true" />}
          Buat voucher
        </button>
      </div>
    </form>
  );
}

function ClaimsDialog({ voucher, onClose }) {
  const [state, setState] = useState({ loading: true, error: '', claims: [] });
  useEffect(() => {
    adminVoucherClaims(voucher.id)
      .then(({ claims }) => setState({ loading: false, error: '', claims }))
      .catch((err) => setState({ loading: false, error: err.message, claims: [] }));
  }, [voucher.id]);
  return (
    <Modal title={`Pemakai ${voucher.code}`} onClose={onClose}>
      {state.loading ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm font-semibold text-ink-600">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat...
        </p>
      ) : state.error ? (
        <p className="py-6 text-sm font-bold text-coral-600">{state.error}</p>
      ) : !state.claims.length ? (
        <p className="py-10 text-center text-sm font-semibold text-ink-500">Belum ada yang memakai voucher ini.</p>
      ) : (
        <ul className="mt-3 divide-y divide-ink-900/[0.07]">
          {state.claims.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="text-[13px] font-extrabold text-ink-900 break-all">{c.email}</p>
                <p className="text-[11px] font-semibold text-ink-500">
                  {formatDateTime(c.claimedAt)}
                  {c.app && ` · ${{ sekolah: 'Sekolah WFA', ara: 'ARA', kana: 'KANA' }[c.app] || c.app}`}
                </p>
              </div>
              <p className={`text-sm font-extrabold shrink-0 ${c.status === 'pending' ? 'text-ink-500' : 'text-leaf-700'}`}>
                {c.status === 'pending' ? 'menunggu bayar' : `+${c.energy.toLocaleString('id-ID')}`}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export default function AdminVouchers() {
  const [vouchers, setVouchers] = useState(null);
  const [error, setError] = useState('');
  const [rowBusy, setRowBusy] = useState('');
  const [rowError, setRowError] = useState('');
  const [claimsOf, setClaimsOf] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(() => {
    setError('');
    adminListVouchers()
      .then(({ vouchers: list }) => setVouchers(list))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (v) => {
    setRowBusy(v.id);
    setRowError('');
    try {
      const { voucher } = await adminSetVoucherActive(v.id, !v.active);
      setVouchers((list) => list.map((x) => (x.id === v.id ? voucher : x)));
    } catch (err) {
      setRowError(err.message);
    } finally {
      setRowBusy('');
    }
  };

  const remove = async (v) => {
    setRowBusy(v.id);
    setRowError('');
    try {
      await adminDeleteVoucher(v.id);
      setVouchers((list) => list.filter((x) => x.id !== v.id));
    } catch (err) {
      setRowError(err.message);
    } finally {
      setRowBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <CreateForm onCreated={(v) => setVouchers((list) => [v, ...(list || [])])} />

      <section aria-labelledby="voucher-list-title" className="space-y-2.5">
        <h3 id="voucher-list-title" className="font-display text-lg font-extrabold text-ink-900">
          Semua voucher
        </h3>
        {rowError && (
          <p className="rounded-2xl bg-coral-100 px-3 py-2 text-xs font-bold text-coral-600" role="alert">
            {rowError}
          </p>
        )}
        {error ? (
          <div className="rounded-2xl bg-paper-50 border-2 border-ink-900/10 p-5 text-center">
            <p className="text-sm font-bold text-coral-600">{error}</p>
            <div className="mt-3">
              <RetryButton onClick={load} />
            </div>
          </div>
        ) : !vouchers ? (
          <p className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-ink-600">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat voucher...
          </p>
        ) : !vouchers.length ? (
          <p className="rounded-2xl border-2 border-dashed border-ink-900/15 bg-paper-50 py-10 text-center text-sm font-semibold text-ink-500">Belum ada voucher.</p>
        ) : (
          <ul className="grid gap-2">
            {vouchers.map((v) => (
              <li key={v.id} className="rounded-2xl bg-paper-50 border-2 border-ink-900/10 px-4 py-3 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-sm font-extrabold text-ink-900 flex flex-wrap items-center gap-2">
                    <span className="font-mono tracking-wide">{v.code}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${STATE[v.state].tone}`}>{STATE[v.state].label}</span>
                    <span className="rounded-full bg-paper-200 px-2 py-0.5 text-[11px] font-extrabold text-ink-700">{v.kind === 'purchase' ? 'Bonus setelah beli' : 'Langsung dapat Energy'}</span>
                  </p>
                  <p className="text-xs font-semibold text-ink-600 mt-0.5 flex flex-wrap items-center gap-x-2">
                    <span className="inline-flex items-center gap-1">
                      <BatteryCharging className="w-3.5 h-3.5 text-marigold-700" aria-hidden="true" /> {v.energy.toLocaleString('id-ID')} Energy
                      {v.kind === 'purchase' && ` setelah bayar${v.minSpend > 0 ? ` min. Rp${v.minSpend.toLocaleString('id-ID')}` : ''}`}
                    </span>
                    <span>· dipakai {v.claims.toLocaleString('id-ID')}{v.maxClaims ? `/${v.maxClaims.toLocaleString('id-ID')}` : ''} orang</span>
                    <span>· {v.expiresAt ? `sampai ${formatDate(v.expiresAt)}` : 'tanpa batas waktu'}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setClaimsOf(v)} className="sm-press-soft rounded-full bg-paper-200 hover:bg-paper-300 px-3 py-1.5 text-xs font-extrabold text-ink-800">
                    Pemakai
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={v.active}
                    disabled={rowBusy === v.id}
                    onClick={() => toggle(v)}
                    className={`sm-press-soft rounded-full px-3 py-1.5 text-xs font-extrabold disabled:opacity-45 disabled:cursor-not-allowed ${v.active ? 'bg-ink-900 text-white' : 'bg-paper-200 text-ink-800 hover:bg-paper-300'}`}
                  >
                    {v.active ? 'Aktif' : 'Nonaktif'}
                  </button>
                  <button
                    type="button"
                    disabled={rowBusy === v.id || v.claims > 0}
                    onClick={() => setDeleting(v)}
                    className="sm-press-soft p-2 rounded-full text-ink-500 hover:text-coral-600 hover:bg-coral-100 disabled:opacity-30 disabled:cursor-not-allowed"
                    aria-label={`Hapus voucher ${v.code}`}
                    title={v.claims > 0 ? 'Sudah dipakai, nonaktifkan saja' : 'Hapus voucher'}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {claimsOf && <ClaimsDialog voucher={claimsOf} onClose={() => setClaimsOf(null)} />}
      <DeleteConfirmModal
        isOpen={Boolean(deleting)}
        title="Hapus voucher ini?"
        message={deleting ? `Voucher ${deleting.code} belum pernah dipakai dan akan dihapus.` : ''}
        confirmText="Hapus"
        onConfirm={() => remove(deleting)}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
