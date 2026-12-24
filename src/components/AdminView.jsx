import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BatteryCharging, Loader2, Search, ShieldCheck, Trash2, UserPlus, X, Minus, Plus, Lock, Users, Handshake, TicketPercent, LineChart, Gauge } from 'lucide-react';
import AdminAffiliates from './AdminAffiliates';
import AdminVouchers from './AdminVouchers';
import AdminStats from './AdminStats';
import AdminOps from './AdminOps';
import { useAuth } from '../context/AuthContext';
import { Avatar } from './AccountMenu';
import DeleteConfirmModal from './DeleteConfirmModal';
import NumberInput from './NumberInput';
import { EnergyHistory, RetryButton } from './SettingsView';
import { adminListUsers, adminAddUser, adminUpdateUser, adminUserLedger, adminDeleteUser, formatDateTime } from '../services/accountApi';

function EnergyDialog({ target, onClose, onSaved }) {
  const [mode, setMode] = useState('add');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [historyKey, setHistoryKey] = useState(0);
  const load = useCallback(() => adminUserLedger(target.id), [target.id]);
  const n = Math.floor(Number(amount));
  const valid = Number.isFinite(n) && n > 0;

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError('');
    try {
      const { user } = await adminUpdateUser(target.id, { energyDelta: mode === 'add' ? n : -n, note });
      onSaved(user);
      setAmount('');
      setNote('');
      setHistoryKey((k) => k + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="energy-dialog-title">
      <button type="button" className="absolute inset-0 bg-ink-900/50 backdrop-blur-[2px]" aria-label="Tutup" onClick={() => !busy && onClose()} />
      <div className="relative w-full max-w-lg flex flex-col max-h-[92vh] overflow-hidden rounded-[28px] bg-paper-50 border-2 border-ink-900 shadow-pop sm-live-pop">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 z-10 p-1.5 rounded-full bg-paper-50/90 hover:bg-paper-200 text-ink-500" aria-label="Tutup">
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
        <div className="scroll-inset min-h-0 overflow-y-auto overscroll-contain my-2 mr-1.5 py-3 pl-5 pr-3.5 sm:py-4 sm:pl-6 sm:pr-[18px]">
          <h2 id="energy-dialog-title" className="font-display text-xl font-extrabold text-ink-900 pr-8">
            Atur Energy
          </h2>
          <p className="text-sm font-semibold text-ink-600 break-all">{target.email}</p>
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-marigold-100 px-3 py-1 text-sm font-extrabold text-ink-900">
            <BatteryCharging className="w-4 h-4 text-marigold-700" aria-hidden="true" /> {target.balance.toLocaleString('id-ID')} Energy
          </p>

          <form onSubmit={submit} className="mt-4 rounded-2xl bg-paper-100/80 p-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-full bg-paper-200 p-1" role="radiogroup" aria-label="Jenis perubahan">
              {[
                { id: 'add', label: 'Tambah', icon: Plus },
                { id: 'sub', label: 'Kurangi', icon: Minus }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.id}
                  onClick={() => setMode(m.id)}
                  className={`inline-flex items-center justify-center gap-1 rounded-full py-1.5 text-xs font-extrabold ${mode === m.id ? 'bg-ink-900 text-white' : 'text-ink-600 hover:text-ink-900'}`}
                >
                  <m.icon className="w-3.5 h-3.5" aria-hidden="true" /> {m.label}
                </button>
              ))}
            </div>
            <label htmlFor="energy-amount" className="block mt-3 text-xs font-extrabold text-ink-700">
              Jumlah Energy
            </label>
            <NumberInput
              id="energy-amount"
              value={amount}
              onChange={setAmount}
              maxDigits={7}
              placeholder="contoh 50"
              className="mt-1 w-full rounded-xl bg-white px-3 py-2 text-sm font-extrabold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none"
            />
            <label htmlFor="energy-note" className="block mt-3 text-xs font-extrabold text-ink-700">
              Catatan untuk pengguna <span className="font-semibold text-ink-500">(opsional, tampil di riwayatnya)</span>
            </label>
            <input
              id="energy-note"
              value={note}
              maxLength={200}
              onChange={(e) => setNote(e.target.value)}
              placeholder="contoh: Hadiah ikut kelas WFA"
              className="mt-1 w-full rounded-xl bg-white px-3 py-2 text-sm font-semibold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none"
            />
            {error && (
              <p className="mt-2 text-xs font-bold text-coral-600" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={!valid || busy}
              className="sm-press mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-ink-900 py-2.5 text-sm font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {valid ? `${mode === 'add' ? 'Tambah' : 'Kurangi'} ${n.toLocaleString('id-ID')} Energy` : 'Isi jumlah Energy'}
            </button>
          </form>

          <h3 className="mt-5 text-xs font-extrabold text-ink-700">Riwayat Energy</h3>
          <EnergyHistory load={load} showActor refreshKey={historyKey} />
        </div>
      </div>
    </div>,
    document.body
  );
}

function AddUserForm({ onAdded }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const { user } = await adminAddUser(email.trim(), role);
      onAdded(user);
      setEmail('');
      setRole('member');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-[24px] bg-paper-50 border-2 border-ink-900/15 p-4 sm:p-5" aria-labelledby="add-user-title">
      <h2 id="add-user-title" className="font-display text-base font-extrabold text-ink-900 flex items-center gap-2">
        <UserPlus className="w-4 h-4 text-leaf-700" aria-hidden="true" /> Tambah pengguna
      </h2>
      <p className="text-xs font-semibold text-ink-600 mt-1">Cukup email Gmail-nya. Akunnya aktif begitu orang itu masuk dengan Google.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label htmlFor="new-user-email" className="sr-only">
          Email
        </label>
        <input
          id="new-user-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nama@gmail.com"
          autoComplete="off"
          className="w-full rounded-xl bg-white px-3 py-2.5 text-sm font-semibold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none"
        />
        <label htmlFor="new-user-role" className="sr-only">
          Role
        </label>
        <select
          id="new-user-role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="rounded-xl bg-white px-3 py-2.5 text-sm font-extrabold text-ink-900 ring-1 ring-ink-900/25 focus:ring-2 focus:ring-ink-900 outline-none cursor-pointer"
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </select>
        <button
          type="submit"
          disabled={!email.trim() || busy}
          className="sm-press inline-flex items-center justify-center gap-1.5 rounded-xl bg-ink-900 px-4 py-2.5 text-sm font-extrabold text-white disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Plus className="w-4 h-4" aria-hidden="true" />} Tambah
        </button>
      </div>
      {error && (
        <p className="mt-2 text-xs font-bold text-coral-600" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

const APP_NAMES = { sekolah: 'Sekolah WFA', ara: 'ARA', kana: 'KANA', fina: 'FINA' };

function UserRow({ u, isMe, onEnergy, onRole, onDelete, busy }) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl bg-paper-50 border-2 border-ink-900/10 px-3.5 py-3">
      <Avatar src={u.avatar} name={u.name || u.email} className="w-10 h-10" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-sm font-extrabold text-ink-900 truncate">
          {u.name || u.email.split('@')[0]}
          {isMe && <span className="ml-1.5 text-[11px] font-bold text-ink-500">(kamu)</span>}
        </p>
        <p className="text-xs font-semibold text-ink-600 truncate">{u.email}</p>
        <p className="text-[11px] font-semibold text-ink-500 mt-0.5">
          {u.apps
            ? u.lastLoginAt
              ? `Aktif terakhir ${formatDateTime(u.lastLoginAt)}`
              : 'Belum ada aktivitas Energy'
            : u.linked
              ? `Terakhir masuk ${formatDateTime(u.lastLoginAt) || '-'}`
              : 'Belum pernah masuk'}
          {u.apps?.length > 0 && <span className="ml-1.5">· pakai {u.apps.map((a) => APP_NAMES[a] || a).join(', ')}</span>}
          {u.referrerCode && <span className="ml-1.5 rounded bg-leaf-100 px-1.5 py-0.5 font-bold text-leaf-700">via {u.referrerCode}</span>}
          {u.affiliateStatus === 'approved' && <span className="ml-1.5 rounded bg-marigold-100 px-1.5 py-0.5 font-bold text-ink-900">Afiliator</span>}
        </p>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={onEnergy}
          className="sm-press-soft inline-flex items-center gap-1 rounded-full bg-marigold-100 hover:bg-marigold-200 px-3 py-1.5 text-xs font-extrabold text-ink-900"
          aria-label={`Atur Energy ${u.email}, sekarang ${u.balance.toLocaleString('id-ID')}`}
        >
          <BatteryCharging className="w-4 h-4 text-marigold-700" aria-hidden="true" /> {u.balance.toLocaleString('id-ID')}
        </button>
        <label htmlFor={`role-${u.id}`} className="sr-only">
          Role {u.email}
        </label>
        <select
          id={`role-${u.id}`}
          value={u.role}
          disabled={isMe || busy}
          onChange={(e) => onRole(e.target.value)}
          className={`rounded-full px-3 py-1.5 text-xs font-extrabold outline-none ring-1 focus:ring-2 focus:ring-ink-900 disabled:cursor-not-allowed ${u.role === 'admin' ? 'bg-ink-900 text-marigold-200 ring-ink-900' : 'bg-white text-ink-800 ring-ink-900/20 cursor-pointer'}`}
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </select>
        <button
          type="button"
          onClick={onDelete}
          disabled={isMe || busy}
          className="sm-press-soft p-2 rounded-full text-ink-500 hover:text-coral-600 hover:bg-coral-100 disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label={`Hapus ${u.email}`}
          title={isMe ? 'Hapus akunmu lewat halaman Pengaturan' : 'Hapus pengguna'}
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

export default function AdminView({ onBack }) {
  const { account, refreshAccount } = useAuth();
  const me = account?.user;
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [energyFor, setEnergyFor] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [rowBusy, setRowBusy] = useState('');
  const [rowError, setRowError] = useState('');
  const isAdmin = me?.role === 'admin';
  const alerts = account?.adminAlerts || { affiliates: 0, withdrawals: 0 };
  const alertCount = alerts.affiliates + alerts.withdrawals;
  const [tab, setTab] = useState(() => (alertCount > 0 ? 'affiliates' : 'users'));

  const load = useCallback(() => {
    setError('');
    adminListUsers()
      .then(({ users: list }) => setUsers(list))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin, load]);

  const replace = (next) => setUsers((list) => list.map((x) => (x.id === next.id ? { ...x, ...next } : x)));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!users) return [];
    if (!q) return users;
    return users.filter((u) => u.email.includes(q) || (u.name || '').toLowerCase().includes(q));
  }, [users, query]);

  const changeRole = async (u, role) => {
    setRowBusy(u.id);
    setRowError('');
    try {
      const { user } = await adminUpdateUser(u.id, { role });
      replace(user);
    } catch (err) {
      setRowError(err.message);
    } finally {
      setRowBusy('');
    }
  };

  const remove = async (u) => {
    setRowBusy(u.id);
    setRowError('');
    try {
      await adminDeleteUser(u.id);
      setUsers((list) => list.filter((x) => x.id !== u.id));
    } catch (err) {
      setRowError(err.message);
    } finally {
      setRowBusy('');
    }
  };

  if (!account) {
    return (
      <p className="flex items-center justify-center gap-2 py-24 text-sm font-semibold text-ink-600">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat...
      </p>
    );
  }

  if (!isAdmin) {
    return (
      <section className="mx-auto max-w-md rounded-[28px] bg-paper-50 border-2 border-ink-900 shadow-pop p-6 text-center">
        <span className="mx-auto w-12 h-12 rounded-2xl bg-paper-200 flex items-center justify-center">
          <Lock className="w-6 h-6 text-ink-600" aria-hidden="true" />
        </span>
        <h1 className="font-display text-xl font-extrabold text-ink-900 mt-3">Halaman ini khusus admin</h1>
        <p className="text-sm font-semibold text-ink-600 mt-1">Akunmu belum punya akses ke halaman ini.</p>
        <button type="button" onClick={onBack} className="sm-press mt-5 rounded-full bg-ink-900 px-5 py-2.5 text-sm font-extrabold text-white">
          Kembali ke Beranda
        </button>
      </section>
    );
  }

  const adminCount = users ? users.filter((u) => u.role === 'admin').length : 0;

  return (
    <div className="space-y-5 pb-6">
      <section className="sm-enter relative overflow-hidden rounded-[28px] border-2 border-ink-900 shadow-pop p-5 sm:p-6 bg-gradient-to-br from-pine-950 via-pine-900 to-pine-800 text-white">
        <div className="absolute inset-0 roadmap-grid-bg-dark opacity-30 pointer-events-none" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-leaf-200">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" /> Admin
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">Halaman admin</h1>
            <p className="text-sm font-semibold text-paper-100/80 mt-1">
              {users ? `${users.length.toLocaleString('id-ID')} pengguna · ${adminCount} admin` : 'Memuat daftar pengguna...'}
              {alertCount > 0 && ` · ${[alerts.withdrawals && `${alerts.withdrawals} penarikan menunggu`, alerts.affiliates && `${alerts.affiliates} pendaftar afiliasi`].filter(Boolean).join(', ')}`}
            </p>
            <p className="text-xs font-semibold text-paper-100/70 mt-2 max-w-xl">
              Pengguna, Energy, voucher, afiliasi, dan operasional di sini memakai data WFA Core yang sama dengan{' '}
              <a href="https://sekolahwfa.com/ruang-arsip" target="_blank" rel="noreferrer" className="font-extrabold text-leaf-200 underline underline-offset-2 hover:text-white">
                Ruang Arsip Sekolah WFA
              </a>
              . Ubah di salah satu, keduanya ikut berubah.
            </p>
          </div>
        </div>
      </section>

      <div className="flex gap-1 rounded-full bg-paper-200 p-1 w-fit max-w-full overflow-x-auto" role="tablist" aria-label="Bagian admin">
        {[
          { id: 'users', label: 'Pengguna', icon: Users },
          { id: 'affiliates', label: 'Afiliasi', icon: Handshake, count: alertCount },
          { id: 'vouchers', label: 'Voucher', icon: TicketPercent },
          { id: 'stats', label: 'Statistik ARA', icon: LineChart },
          { id: 'ops', label: 'Operasional', icon: Gauge }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 sm:px-4 py-2 text-[13px] sm:text-sm font-extrabold ${tab === t.id ? 'bg-ink-900 text-white' : 'text-ink-600 hover:text-ink-900'}`}
          >
            <t.icon className="w-4 h-4" aria-hidden="true" /> {t.label}
            {t.count > 0 && (
              <span className="rounded-full bg-coral-600 px-1.5 text-[11px] font-extrabold text-white" aria-label={`${t.count} perlu ditindak`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'affiliates' && <AdminAffiliates />}
      {tab === 'vouchers' && <AdminVouchers />}
      {tab === 'stats' && <AdminStats />}
      {tab === 'ops' && <AdminOps />}
      {tab === 'users' && (
      <>
      <AddUserForm onAdded={(u) => setUsers((list) => [u, ...(list || [])])} />

      <section aria-labelledby="users-title" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="users-title" className="font-display text-lg font-extrabold text-ink-900">
            Semua pengguna
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400" aria-hidden="true" />
            <label htmlFor="user-search" className="sr-only">
              Cari pengguna
            </label>
            <input
              id="user-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau email"
              className="w-full rounded-full bg-white pl-9 pr-3 py-2 text-sm font-semibold text-ink-900 ring-1 ring-ink-900/20 focus:ring-2 focus:ring-ink-900 outline-none"
            />
          </div>
        </div>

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
        ) : !users ? (
          <p className="flex items-center justify-center gap-2 py-12 text-sm font-semibold text-ink-600">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat pengguna...
          </p>
        ) : !filtered.length ? (
          <p className="rounded-2xl bg-paper-50 border-2 border-dashed border-ink-900/15 py-10 text-center text-sm font-semibold text-ink-500">
            {query ? `Tidak ada pengguna yang cocok dengan "${query}".` : 'Belum ada pengguna.'}
          </p>
        ) : (
          <ul className="grid gap-2">
            {filtered.map((u) => (
              <UserRow
                key={u.id}
                u={u}
                isMe={u.email === me.email}
                busy={rowBusy === u.id}
                onEnergy={() => setEnergyFor(u)}
                onRole={(role) => changeRole(u, role)}
                onDelete={() => setDeleting(u)}
              />
            ))}
          </ul>
        )}
      </section>
      </>
      )}

      {energyFor && (
        <EnergyDialog
          target={energyFor}
          onClose={() => setEnergyFor(null)}
          onSaved={(u) => {
            replace(u);
            setEnergyFor(u);
            if (u.email === me.email) refreshAccount();
          }}
        />
      )}
      <DeleteConfirmModal
        isOpen={Boolean(deleting)}
        title="Hapus pengguna ini?"
        message={deleting ? `${deleting.email} dan semua datanya (roadmap, vision board, foto, Energy) akan dihapus permanen.` : ''}
        confirmText="Hapus permanen"
        onConfirm={() => remove(deleting)}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
