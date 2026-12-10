import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Link2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  TableProperties,
} from 'lucide-react';
import type {
  DelayPreset,
  ExtractionPhase,
  ExtractionSettings,
  FfmpegMode,
  LogCategory,
  LogEntry,
  ParsedChannel,
} from '../types/extractor';

interface ExtractorWorkspaceProps {
  inputMode: 'url' | 'raw';
  setInputMode: (mode: 'url' | 'raw') => void;
  playlistUrl: string;
  setPlaylistUrl: (url: string) => void;
  rawM3uText: string;
  setRawM3uText: (text: string) => void;
  settings: ExtractionSettings;
  setSettings: (settings: ExtractionSettings) => void;
  phase: ExtractionPhase;
  currentRetryRound: number;
  channels: ParsedChannel[];
  logs: LogEntry[];
  finalM3u: string;
  isRunning: boolean;
  ffmpegDone: boolean;
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
  onRunFfmpegFilter: () => void;
  onDownloadM3u: () => void;
  onOpenChannelTable: () => void;
}

const LOG_CATEGORY_COLORS: Record<LogCategory, string> = {
  SYSTEM: 'text-slate-400',
  FETCHING: 'text-violet-400',
  SUCCESS: 'text-emerald-400',
  EXTRACTING: 'text-amber-300',
  CAPTURED: 'text-cyan-400',
  RETRY: 'text-orange-400',
  RETRYING: 'text-orange-300',
  RECOVERED: 'text-emerald-400',
  FFMPEG: 'text-fuchsia-400',
  FAILED: 'text-rose-400',
  SKIPPED: 'text-orange-400',
  ERROR: 'text-rose-400',
};

function getPhaseLabel(phase: ExtractionPhase, retryRound: number, maxRounds: number): string {
  switch (phase) {
    case 'idle':
      return 'Ready';
    case 'fetching':
      return 'Fetching Playlist';
    case 'initial_pass':
      return 'Initial Pass';
    case 'retry_pass':
      return `Retry ${retryRound} of ${maxRounds}`;
    case 'ffmpeg_pass':
      return 'FFmpeg Check';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Stopped';
    case 'error':
      return 'Error';
  }
}

export function ExtractorWorkspace({
  inputMode,
  setInputMode,
  playlistUrl,
  setPlaylistUrl,
  rawM3uText,
  setRawM3uText,
  settings,
  setSettings,
  phase,
  currentRetryRound,
  channels,
  logs,
  finalM3u,
  isRunning,
  ffmpegDone,
  onStart,
  onStop,
  onReset,
  onRunFfmpegFilter,
  onDownloadM3u,
  onOpenChannelTable,
}: ExtractorWorkspaceProps) {
  const [showSettings, setShowSettings] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [copiedM3u, setCopiedM3u] = useState(false);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const totalCount = channels.length;
  const resolvedCount = channels.filter(
    (c) => c.status === 'captured' || c.status === 'recovered'
  ).length;
  const recoveredCount = channels.filter((c) => c.status === 'recovered').length;
  const failedCount = channels.filter((c) => c.status === 'failed').length;
  const processedCount = channels.filter(
    (c) => c.status === 'captured' || c.status === 'recovered' || c.status === 'failed'
  ).length;
  const progressPercent = totalCount > 0 ? Math.round((processedCount / totalCount) * 100) : 0;

  const handleCopyLogs = async () => {
    const text = logs
      .map((entry) => `${entry.timestamp} [${entry.category}] ${entry.message}`)
      .join('\n');
    await navigator.clipboard.writeText(text);
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 1800);
  };

  const handleCopyM3u = async () => {
    if (!finalM3u) return;
    await navigator.clipboard.writeText(finalM3u);
    setCopiedM3u(true);
    setTimeout(() => setCopiedM3u(false), 1800);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRunning) {
      onStart();
    }
  };

  return (
    <div className="space-y-6">
      {/* Input & Configuration Panel */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-100 text-balance">
              Playlist URL &amp; Stream Resolver
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Extracts direct stream targets with initial verification and automated multi-round recovery for failed channels.
            </p>
          </div>

          {/* Segmented Input Mode Control */}
          <div className="flex items-center gap-1 self-start rounded-lg border border-slate-800 bg-slate-950/70 p-1">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => setInputMode('url')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                inputMode === 'url'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              Playlist URL
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => setInputMode('raw')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                inputMode === 'raw'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Paste M3U Text
            </button>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
          {inputMode === 'url' ? (
            <div className="flex flex-col gap-3 sm:flex-row">
              <label htmlFor="playlist-url-input" className="sr-only">
                Master M3U Playlist URL
              </label>
              <input
                id="playlist-url-input"
                type="url"
                value={playlistUrl}
                onChange={(e) => setPlaylistUrl(e.target.value)}
                disabled={isRunning}
                placeholder="https://example.com/playlist.m3u"
                className="min-h-11 flex-1 rounded-lg border border-slate-700/80 bg-slate-950/80 px-4 py-2.5 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20 disabled:opacity-60"
                required
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSettings((prev) => !prev)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showSettings
                      ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
                      : 'border-slate-700/80 bg-slate-950/60 text-slate-300 hover:border-slate-600 hover:text-slate-100'
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Options
                </button>
                {isRunning ? (
                  <button
                    type="button"
                    onClick={onStop}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-400 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="h-4 w-4 fill-current" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-cyan-400 px-6 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Extract
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label htmlFor="raw-m3u-input" className="sr-only">
                Paste M3U Playlist Content
              </label>
              <textarea
                id="raw-m3u-input"
                rows={5}
                value={rawM3uText}
                onChange={(e) => setRawM3uText(e.target.value)}
                disabled={isRunning}
                placeholder={'#EXTM3U\n#EXTINF:-1,Channel Name\nhttps://example.com/stream'}
                className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 p-3.5 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20 disabled:opacity-60"
                required
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowSettings((prev) => !prev)}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showSettings
                      ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
                      : 'border-slate-700/80 bg-slate-950/60 text-slate-300 hover:border-slate-600 hover:text-slate-100'
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Options
                </button>
                <div className="flex items-center gap-2">
                  {isRunning ? (
                    <button
                      type="button"
                      onClick={onStop}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-rose-500 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-400 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Square className="h-4 w-4 fill-current" />
                      Stop
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-cyan-400 px-6 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Extract
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {showSettings && (
            <div className="grid grid-cols-1 gap-4 border-t border-slate-800 pt-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="retry-rounds"
                  className="block text-xs font-medium text-slate-400"
                >
                  Max Retry Rounds (0–10)
                </label>
                <input
                  id="retry-rounds"
                  type="number"
                  min={0}
                  max={10}
                  disabled={isRunning}
                  value={settings.maxRetryRounds}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    const clamped = Number.isFinite(parsed)
                      ? Math.max(0, Math.min(10, Math.round(parsed)))
                      : 0;
                    setSettings({ ...settings, maxRetryRounds: clamped });
                  }}
                  className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="delay-preset"
                  className="block text-xs font-medium text-slate-400"
                >
                  Request Delay Pacing
                </label>
                <select
                  id="delay-preset"
                  disabled={isRunning}
                  value={settings.delayPreset}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      delayPreset: e.target.value as DelayPreset,
                    })
                  }
                  className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                >
                  <option value="fast">Fast (0.3–0.8 s)</option>
                  <option value="standard">Standard (1.5–3.5 s)</option>
                  <option value="gentle">Gentle (2.5–4.5 s)</option>
                  <option value="custom">Custom (seconds)</option>
                </select>
                {settings.delayPreset === 'custom' && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={30}
                      disabled={isRunning}
                      aria-label="Minimum delay seconds"
                      value={settings.customDelayMinSec}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(30, Number(e.target.value) || 0));
                        setSettings({
                          ...settings,
                          customDelayMinSec: v,
                          customDelayMaxSec: Math.max(v, settings.customDelayMaxSec),
                        });
                      }}
                      placeholder="Min s"
                      className="min-h-9 w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                    />
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={30}
                      disabled={isRunning}
                      aria-label="Maximum delay seconds"
                      value={settings.customDelayMaxSec}
                      onChange={(e) => {
                        const v = Math.max(
                          settings.customDelayMinSec,
                          Math.min(30, Number(e.target.value) || 0)
                        );
                        setSettings({ ...settings, customDelayMaxSec: v });
                      }}
                      placeholder="Max s"
                      className="min-h-9 w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="ffmpeg-mode"
                  className="block text-xs font-medium text-slate-400"
                >
                  FFmpeg Dead-Link Check
                </label>
                <select
                  id="ffmpeg-mode"
                  disabled={isRunning}
                  value={settings.ffmpegMode}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      ffmpegMode: e.target.value as FfmpegMode,
                    })
                  }
                  className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                >
                  <option value="off">Off (HTTP check only)</option>
                  <option value="auto">Auto-run after scan</option>
                  <option value="ask">Ask after scan finishes</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="referer-header"
                  className="block text-xs font-medium text-slate-400"
                >
                  Referer Header (Optional)
                </label>
                <input
                  id="referer-header"
                  type="url"
                  disabled={isRunning}
                  value={settings.referer}
                  onChange={(e) => setSettings({ ...settings, referer: e.target.value })}
                  placeholder="https://example.com/"
                  className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-700/80 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-cyan-400 focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>
          )}
        </form>
      </section>

      {/* Summary Metrics Strip */}
      <section className="grid grid-cols-2 divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/50 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4 sm:px-5">
          <div className="text-xs font-medium text-slate-400">Total Channels</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
            {totalCount}
          </div>
        </div>
        <div className="border-l border-slate-800 p-4 sm:border-l-0 sm:px-5">
          <div className="text-xs font-medium text-slate-400">Successful</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
              {resolvedCount}
            </span>
            {recoveredCount > 0 && (
              <span className="text-xs text-slate-400 tabular-nums">
                ({recoveredCount} recovered)
              </span>
            )}
          </div>
        </div>
        <div className="p-4 sm:px-5">
          <div className="text-xs font-medium text-slate-400">Failed</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-rose-400 tabular-nums">
            {failedCount}
          </div>
        </div>
        <div className="border-l border-slate-800 p-4 sm:border-l-0 sm:px-5">
          <div className="text-xs font-medium text-slate-400">Stage</div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-100">
              {getPhaseLabel(phase, currentRetryRound, settings.maxRetryRounds)}
            </span>
            {totalCount > 0 && isRunning && (
              <span className="font-mono text-xs text-cyan-400 tabular-nums">
                {progressPercent}%
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Two-Column Split: Live Terminal Log & Resolved Output */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Live Extraction Log */}
        <section className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/70 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-100">Extraction Log</h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {logs.length} entries
              </span>
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200">
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => setAutoScroll(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-950 text-cyan-400 focus:ring-cyan-400/30"
                />
                Auto-scroll
              </label>
              <button
                type="button"
                disabled={logs.length === 0}
                onClick={handleCopyLogs}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100 disabled:opacity-40 cursor-pointer"
              >
                {copiedLogs ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Log
                  </>
                )}
              </button>
            </div>
          </div>

          <div
            ref={logContainerRef}
            className="h-[380px] overflow-y-auto bg-slate-950/80 p-4 font-mono text-xs leading-relaxed"
          >
            {logs.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                <p className="text-sm font-medium text-slate-300">
                  No active extraction session
                </p>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
                  Enter a master M3U URL or paste raw playlist lines above and click Extract.
                  Failed channels are queued and retried automatically after the initial pass.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {logs.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-2 break-all">
                    <span className="shrink-0 text-slate-600 tabular-nums">
                      {entry.timestamp}
                    </span>
                    <span
                      className={`w-24 shrink-0 font-semibold ${LOG_CATEGORY_COLORS[entry.category]}`}
                    >
                      [{entry.category}]
                    </span>
                    <span className="text-slate-200">{entry.message}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Output & Playlist Builder */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-100">Output Playlist</h2>
              {resolvedCount > 0 && (
                <button
                  type="button"
                  onClick={onOpenChannelTable}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
                >
                  <TableProperties className="h-3.5 w-3.5" />
                  Inspect Channels
                </button>
              )}
            </div>

            <div className="p-5">
              {phase === 'idle' ? (
                <div className="space-y-3 text-sm text-slate-400">
                  <p className="font-medium text-slate-200">How smart extraction works</p>
                  <ol className="list-inside list-decimal space-y-2 text-xs leading-relaxed text-slate-400">
                    <li>Downloads the master playlist with session cookies and custom Referer.</li>
                    <li>Probes each stream URL via HEAD requests without following redirects automatically.</li>
                    <li>Captures 3xx Location targets and 2xx direct streams immediately.</li>
                    <li>Retries failed channels in separate recovery rounds before building the final #EXTM3U file.</li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Progress indicator */}
                  {totalCount > 0 && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="text-slate-400">
                          {isRunning ? 'Pass progress' : 'Pass summary'}
                        </span>
                        <span className="font-mono text-slate-200 tabular-nums">
                          {resolvedCount} / {totalCount} resolved
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-cyan-400 transition-[width] duration-200"
                          style={{
                            width: `${totalCount > 0 ? Math.round((resolvedCount / totalCount) * 100) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Output preview */}
                  {finalM3u ? (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs text-slate-400">
                        <span>Generated #EXTM3U Preview</span>
                        <span className="font-mono tabular-nums">
                          {resolvedCount} channels
                        </span>
                      </div>
                      <pre className="max-h-52 overflow-auto rounded-lg border border-slate-800 bg-slate-950/90 p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                        {finalM3u}
                      </pre>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
                      {isRunning
                        ? 'Resolving stream URLs. Validated channels will appear here as they succeed.'
                        : phase === 'completed' || phase === 'cancelled'
                        ? 'No channels were successfully resolved in this run.'
                        : 'Ready for extraction.'}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Action Footer */}
          <div className="space-y-2.5 border-t border-slate-800 p-5">
            {phase === 'completed' && !isRunning && !ffmpegDone && resolvedCount > 0 && settings.ffmpegMode !== 'auto' && (
              <button
                type="button"
                onClick={onRunFfmpegFilter}
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-400 cursor-pointer"
              >
                Run FFmpeg Dead-Link Filter ({resolvedCount} Streams)
              </button>
            )}

            <button
              type="button"
              disabled={resolvedCount === 0 || isRunning}
              onClick={onDownloadM3u}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              Download Resolved_Playlist.m3u
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!finalM3u || isRunning}
                onClick={handleCopyM3u}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                {copiedM3u ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied M3U
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy M3U
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isRunning || phase === 'idle'}
                onClick={onReset}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Process Another
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
