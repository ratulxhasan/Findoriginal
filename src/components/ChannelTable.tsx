import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import type { ChannelStatus, ParsedChannel } from '../types/extractor';

interface ChannelTableProps {
  channels: ParsedChannel[];
  isRunning: boolean;
  onRetryFailed: () => void;
  onBackToExtractor: () => void;
}

type StatusFilter = 'all' | 'successful' | 'recovered' | 'failed';

function renderStatusCell(status: ChannelStatus, attempts: number) {
  switch (status) {
    case 'captured':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          Captured
        </span>
      );
    case 'recovered':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 whitespace-nowrap">
          <RefreshCw className="h-3.5 w-3.5 shrink-0" />
          Recovered (Try {attempts})
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 shrink-0" />
          Failed
        </span>
      );
    case 'extracting':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 whitespace-nowrap">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          Extracting
        </span>
      );
    case 'pending':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          Pending
        </span>
      );
  }
}

export function ChannelTable({
  channels,
  isRunning,
  onRetryFailed,
  onBackToExtractor,
}: ChannelTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const failedCount = useMemo(
    () => channels.filter((ch) => ch.status === 'failed').length,
    [channels]
  );

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return channels.filter((ch) => {
      if (statusFilter === 'successful' && ch.status !== 'captured' && ch.status !== 'recovered') {
        return false;
      }
      if (statusFilter === 'recovered' && ch.status !== 'recovered') {
        return false;
      }
      if (statusFilter === 'failed' && ch.status !== 'failed') {
        return false;
      }
      if (q) {
        const matchName = ch.name.toLowerCase().includes(q);
        const matchOrig = ch.originalUrl.toLowerCase().includes(q);
        const matchResolved = ch.resolvedUrl?.toLowerCase().includes(q) ?? false;
        return matchName || matchOrig || matchResolved;
      }
      return true;
    });
  }, [channels, searchQuery, statusFilter]);

  const handleCopyUrl = async (id: number, url: string) => {
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  if (channels.length === 0) {
    return (
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-12 text-center">
        <h2 className="text-lg font-semibold text-slate-100">No channels parsed yet</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
          Start an extraction from a playlist URL or raw M3U text to inspect every channel&apos;s HTTP status, attempts, and resolved stream URL here.
        </p>
        <button
          type="button"
          onClick={onBackToExtractor}
          className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-cyan-400 px-5 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 cursor-pointer"
        >
          Go to Extractor
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70">
      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-800 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'successful', label: 'Successful' },
                { id: 'recovered', label: 'Recovered' },
                { id: 'failed', label: 'Failed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {failedCount > 0 && !isRunning && (
            <button
              type="button"
              onClick={onRetryFailed}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry {failedCount} Failed
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by channel or URL..."
            className="min-h-9 w-full rounded-lg border border-slate-700/80 bg-slate-950/80 pl-9 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      {/* High-Density Data Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/50 text-xs font-medium text-slate-400">
              <th className="w-14 px-4 py-3 text-right font-mono">#</th>
              <th className="px-4 py-3">Channel</th>
              <th className="px-4 py-3">Status</th>
              <th className="w-24 px-4 py-3 text-right">HTTP</th>
              <th className="px-4 py-3">Target / Error</th>
              <th className="w-24 px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {filteredChannels.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">
                  No channels match your current filter.
                </td>
              </tr>
            ) : (
              filteredChannels.map((ch) => {
                const targetToShow = ch.resolvedUrl || ch.originalUrl;
                return (
                  <tr
                    key={ch.id}
                    className="h-11 transition-colors hover:bg-slate-800/35"
                  >
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {ch.id}
                    </td>
                    <td className="max-w-[220px] truncate px-4 py-2.5 font-medium text-slate-100">
                      {ch.name}
                    </td>
                    <td className="px-4 py-2.5">{renderStatusCell(ch.status, ch.attempts)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-300 tabular-nums">
                      {ch.httpCode > 0 ? ch.httpCode : '—'}
                    </td>
                    <td className="max-w-md truncate px-4 py-2.5 font-mono text-xs">
                      {ch.status === 'failed' && ch.error ? (
                        <span className="text-rose-400">{ch.error}</span>
                      ) : (
                        <span className="text-slate-300">{targetToShow}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(ch.id, targetToShow)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100 cursor-pointer"
                      >
                        {copiedId === ch.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
