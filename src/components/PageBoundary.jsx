import React from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { captureError } from '../services/monitoring';
import ReportIssueLink from './ReportIssueLink';

const CHUNK_RELOAD_KEY = 'ara_chunk_reload_at';

function isChunkError(error) {
  return /Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(String(error?.message || error));
}

export function PageLoading({ label = 'Memuat halaman...' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-24 text-sm font-semibold text-ink-600" role="status">
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> {label}
    </div>
  );
}

export default class PageBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    if (isChunkError(error)) {
      const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
      if (Date.now() - last > 60000) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        window.location.reload();
        return;
      }
    }
    captureError(error, { page: this.props.name, componentStack: info?.componentStack?.slice(0, 2000) });
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-lg rounded-[28px] border-2 border-ink-900 bg-paper-50 p-6 shadow-pop text-center" role="alert">
        <span className="mx-auto w-12 h-12 rounded-2xl bg-coral-100 text-coral-600 border-2 border-ink-900 flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </span>
        <h2 className="font-display text-xl font-extrabold text-ink-900 mt-4">Halaman ini gagal ditampilkan</h2>
        <p className="text-sm font-semibold text-ink-600 mt-1.5 leading-relaxed">
          Datamu aman. Coba buka lagi. Kalau masih gagal, laporkan supaya kami bisa memperbaikinya.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="sm-press inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-sm font-extrabold text-white hover:bg-ink-800"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" /> Coba lagi
          </button>
          {this.props.onHome && (
            <button type="button" onClick={this.props.onHome} className="sm-press-soft rounded-full bg-paper-200 px-4 py-2 text-sm font-extrabold text-ink-800 hover:bg-paper-300">
              Ke beranda
            </button>
          )}
          <ReportIssueLink className="sm-press-soft inline-flex items-center gap-1.5 rounded-full bg-paper-50 border-2 border-coral-500 px-4 py-1.5 text-sm font-extrabold text-coral-600 hover:bg-coral-100" />
        </div>
      </div>
    );
  }
}
