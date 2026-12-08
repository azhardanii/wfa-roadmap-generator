import React, { useState } from 'react';
import { X, Key, Cpu, ShieldCheck, Eye, EyeOff, CheckCircle2, AlertCircle, RefreshCw, Download, ChevronDown } from 'lucide-react';
import { testGeminiKey } from '../services/gemini';
import { exportAllDataAsJSON } from '../services/storage';

export default function SettingsModal({
  isOpen,
  onClose,
  settings,
  onSaveSettings
}) {
  const [apiKey, setApiKey] = useState(settings.apiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState(settings.models || ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash']);
  const [newModelInput, setNewModelInput] = useState('');
  const [testStatus, setTestStatus] = useState(null);
  const [isTesting, setIsTesting] = useState(false);
  const [testRunId, setTestRunId] = useState(0);
  const [showBackup, setShowBackup] = useState(false);

  if (!isOpen) return null;

  const handleTestKey = async () => {
    setIsTesting(true);
    setTestStatus(null);
    const primaryModel = models[0] || 'gemini-2.5-flash';
    const res = await testGeminiKey(apiKey, primaryModel);
    setTestStatus(res);
    setTestRunId((id) => id + 1);
    setIsTesting(false);
  };

  const handleSave = () => {
    onSaveSettings({
      ...settings,
      apiKey: apiKey.trim(),
      models: models.filter(m => Boolean(m.trim()))
    });
    onClose();
  };

  const handleAddModel = (e) => {
    e?.preventDefault();
    if (!newModelInput.trim()) return;
    if (!models.includes(newModelInput.trim())) {
      setModels([...models, newModelInput.trim()]);
    }
    setNewModelInput('');
  };

  const handleRemoveModel = (index) => {
    if (models.length <= 1) return;
    setModels(models.filter((_, i) => i !== index));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/65 backdrop-blur-sm animate-fadeIn">
      <div className="bg-paper-50 rounded-3xl w-full max-w-lg overflow-hidden shadow-pop border-2 border-ink-900">
        {/* Header */}
        <div className="px-6 py-4 border-b-2 border-ink-900/15 flex items-center justify-between bg-pine-950 text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-marigold-300 border-2 border-ink-900 text-ink-900 flex items-center justify-center shadow-edge-sm">
              <Key className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-white">Pengaturan & Kunci Layanan</h2>
              <p className="text-xs text-leaf-200">Kunci disimpan aman hanya di perangkat Anda</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
            aria-label="Tutup pengaturan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 sm:p-6 space-y-6 max-h-[75vh] overflow-y-auto paper-sheet-grid">
          {/* API Key Section */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-extrabold text-ink-900 uppercase tracking-wider">
                Kunci Google Gemini
              </label>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-leaf-700 hover:underline font-extrabold whitespace-nowrap"
              >
                Ambil Kunci Gratis ↗
              </a>
            </div>

            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  setTestStatus(null);
                }}
                placeholder="Masukkan kunci Anda di sini..."
                className="w-full px-4 py-2.5 pr-10 text-xs sm:text-sm rounded-2xl bg-white border-2 border-ink-900/25 text-ink-900 placeholder:text-ink-400 focus:outline-none focus:border-ink-900 font-mono sm-live-fade"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-500 hover:text-ink-900 sm-live-fade"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-2.5">
              <button
                type="button"
                onClick={handleTestKey}
                disabled={!apiKey.trim() || isTesting}
                className="sm-press-soft whitespace-nowrap px-3.5 py-1.5 rounded-full bg-white text-ink-900 text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-40 disabled:pointer-events-none"
              >
                {isTesting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-leaf-700" />
                    <span>Menguji...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 text-leaf-600" />
                    <span>Uji Sambungan</span>
                  </>
                )}
              </button>
            </div>

            {testStatus && (
              <div key={testRunId} className={`mt-3 p-3 rounded-2xl text-xs font-semibold flex items-start gap-2 border-2 sm-live-pop ${
                testStatus.success
                  ? 'bg-leaf-100 text-ink-900 border-leaf-500'
                  : 'bg-coral-100 text-ink-900 border-coral-500'
              }`}>
                {testStatus.success ? (
                  <CheckCircle2 className="w-4 h-4 text-leaf-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-coral-600 shrink-0 mt-0.5" />
                )}
                <span>{testStatus.message}</span>
              </div>
            )}
          </div>

          {/* Fallback Model Chain Section */}
          <div className="pt-4 border-t-2 border-ink-900/10">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="text-xs font-extrabold text-ink-900 uppercase tracking-wider flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-leaf-600 shrink-0" />
                <span>Daftar Cadangan Otomatis</span>
              </label>
            </div>
            <p className="text-xs text-ink-600 mb-3 leading-relaxed">
              Dicoba berurutan jika model utama gagal merespons.
            </p>

            <div className="space-y-2 mb-3">
              {models.map((model, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border-2 border-ink-900/15 text-xs sm-live-fade hover:border-ink-900/35">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-lg bg-marigold-200 border border-ink-900/30 text-ink-900 flex items-center justify-center font-extrabold text-[10px] shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-mono font-bold text-ink-900 truncate">{model}</span>
                  </div>
                  {models.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveModel(idx)}
                      className="text-ink-500 hover:text-coral-600 font-bold text-xs px-2 py-0.5 shrink-0 sm-live-fade"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddModel} className="flex items-center gap-2">
              <input
                type="text"
                value={newModelInput}
                onChange={(e) => setNewModelInput(e.target.value)}
                placeholder="Tambah nama cadangan..."
                className="min-w-0 flex-1 px-3 py-1.5 text-xs rounded-xl bg-white border-2 border-ink-900/20 text-ink-900 outline-none focus:border-ink-900 font-mono"
              />
              <button
                type="submit"
                disabled={!newModelInput.trim()}
                className="sm-press-soft shrink-0 whitespace-nowrap px-3.5 py-1.5 rounded-xl bg-paper-200 hover:bg-marigold-300 text-ink-900 text-xs font-extrabold disabled:opacity-40"
              >
                + Tambah
              </button>
            </form>
          </div>

          {/* Backup & Data Section (collapsed by default, lower priority than API key) */}
          <div className="pt-4 border-t-2 border-ink-900/10">
            <button
              type="button"
              onClick={() => setShowBackup(!showBackup)}
              className="w-full flex items-center justify-between gap-2 text-[11px] font-bold text-ink-500 uppercase tracking-wider sm-live-fade hover:text-ink-900"
            >
              <span>Cadangan Data</span>
              <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${showBackup ? 'rotate-180' : ''}`} />
            </button>
            {showBackup && (
              <div className="mt-2.5 sm-live-rise">
                <button
                  type="button"
                  onClick={exportAllDataAsJSON}
                  className="whitespace-nowrap text-xs font-extrabold text-leaf-700 hover:text-ink-900 flex items-center gap-1 hover:underline sm-live-fade"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Unduh Cadangan</span>
                </button>
                <p className="text-[11px] font-medium text-ink-600 leading-relaxed mt-1.5">
                  Ekspor seluruh riwayat sebagai file JSON untuk cadangan.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-paper-100 border-t-2 border-ink-900/15 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="sm-press-soft px-4 py-2 rounded-full bg-white text-ink-800 text-xs font-extrabold"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="sm-press px-6 py-2 rounded-full bg-marigold-300 hover:bg-marigold-200 text-ink-900 text-xs font-extrabold"
          >
            Simpan Pengaturan
          </button>
        </div>
      </div>
    </div>
  );
}
