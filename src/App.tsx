import { useCallback, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { ChannelTable } from './components/ChannelTable';
import { ExtractorWorkspace } from './components/ExtractorWorkspace';
import { TermuxGuide } from './components/TermuxGuide';
import type {
  ExtractionPhase,
  ExtractionSettings,
  LogCategory,
  LogEntry,
  ParsedChannel,
} from './types/extractor';
import { buildM3uOutput, parseM3uPlaylist } from './utils/m3uParser';

type ActiveView = 'extractor' | 'channels' | 'termux';

function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `sess_${Math.random().toString(36).slice(2, 14)}`;
}

function formatTimeNow(): string {
  const now = new Date();
  return now.toTimeString().slice(0, 8);
}

function getDelayRange(settings: ExtractionSettings, isRetry: boolean): [number, number] {
  if (settings.delayPreset === 'custom') {
    const minMs = Math.max(0, Math.min(30000, Math.round(settings.customDelayMinSec * 1000)));
    const maxMs = Math.max(minMs, Math.min(30000, Math.round(settings.customDelayMaxSec * 1000)));
    return [minMs, maxMs];
  }
  if (settings.delayPreset === 'fast') {
    return isRetry ? [450, 850] : [300, 800];
  }
  if (settings.delayPreset === 'gentle') {
    return isRetry ? [3000, 5000] : [2500, 4500];
  }
  return isRetry ? [2000, 4000] : [1500, 3500];
}

function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('extractor');
  const [inputMode, setInputMode] = useState<'url' | 'raw'>('url');
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [rawM3uText, setRawM3uText] = useState('');
  const [settings, setSettings] = useState<ExtractionSettings>({
    maxRetryRounds: 3,
    delayPreset: 'standard',
    customDelayMinSec: 0.5,
    customDelayMaxSec: 1.5,
    ffmpegMode: 'ask',
    referer: '',
  });

  const [phase, setPhase] = useState<ExtractionPhase>('idle');
  const [currentRetryRound, setCurrentRetryRound] = useState(0);
  const [channels, setChannels] = useState<ParsedChannel[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [ffmpegDone, setFfmpegDone] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);
  const sessionIdRef = useRef<string>(createSessionId());

  const appendLog = useCallback((category: LogCategory, message: string) => {
    setLogs((prev) => [
      ...prev,
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        timestamp: formatTimeNow(),
        category,
        message,
      },
    ]);
  }, []);

  const sleepAbortable = useCallback((ms: number, signal: AbortSignal) => {
    return new Promise<void>((resolve, reject) => {
      if (signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }, []);

  const resolveSingleChannel = useCallback(
    async (
      url: string,
      signal: AbortSignal,
      refererOverride?: string
    ): Promise<{ success: boolean; url?: string; code: number; error?: string }> => {
      try {
        const res = await fetch('/api/resolve-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url,
            sessionId: sessionIdRef.current,
            referer: refererOverride !== undefined ? refererOverride : settings.referer,
          }),
          cache: 'no-store',
          signal,
        });

        if (!res.ok) {
          return {
            success: false,
            code: res.status,
            error: `HTTP ${res.status}`,
          };
        }

        const data = (await res.json()) as {
          success?: boolean;
          original?: string;
          code?: number;
          error?: string | null;
        };

        if (data.success && data.original) {
          return {
            success: true,
            url: data.original,
            code: data.code ?? 200,
          };
        }

        return {
          success: false,
          code: data.code ?? 0,
          error: data.error || 'URL resolution failed',
        };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        return {
          success: false,
          code: 0,
          error: err instanceof Error ? err.message : 'Request failed',
        };
      }
    },
    [settings.referer]
  );

  const runRetryRounds = useCallback(
    async (
      workingChannels: ParsedChannel[],
      rounds: number,
      signal: AbortSignal,
      refererOverride?: string
    ): Promise<ParsedChannel[]> => {
      let current = [...workingChannels];

      for (let round = 1; round <= rounds; round += 1) {
        const failedIndices = current
          .map((ch, idx) => (ch.status === 'failed' ? idx : -1))
          .filter((idx) => idx !== -1);

        if (failedIndices.length === 0 || cancelledRef.current) {
          break;
        }

        setPhase('retry_pass');
        setCurrentRetryRound(round);
        appendLog(
          'RETRY',
          `Starting retry round ${round}/${rounds} — ${failedIndices.length} channels failed`
        );

        for (let qIdx = 0; qIdx < failedIndices.length; qIdx += 1) {
          if (cancelledRef.current) break;

          const chIndex = failedIndices[qIdx];
          const ch = current[chIndex];

          current[chIndex] = { ...ch, status: 'extracting' };
          setChannels([...current]);

          appendLog(
            'RETRYING',
            `(${qIdx + 1}/${failedIndices.length}) ${ch.name}`
          );

          const [preMin, preMax] = getDelayRange(settings, true);
          await sleepAbortable(Math.min(preMin, 2000), signal);

          const result = await resolveSingleChannel(ch.originalUrl, signal, refererOverride);
          const nextAttempts = ch.attempts + 1;

          if (result.success && result.url) {
            current[chIndex] = {
              ...ch,
              status: 'recovered',
              resolvedUrl: result.url,
              httpCode: result.code,
              attempts: nextAttempts,
              error: null,
            };
            setChannels([...current]);
            appendLog('RECOVERED', `${ch.name} -> ${result.url}`);
          } else {
            current[chIndex] = {
              ...ch,
              status: 'failed',
              httpCode: result.code,
              attempts: nextAttempts,
              error: result.error || 'Retry failed',
            };
            setChannels([...current]);
            appendLog(
              'FAILED',
              `${ch.name} -> Retry ${round} failed (${result.error || 'Unknown error'})`
            );
          }

          if (qIdx < failedIndices.length - 1 && !cancelledRef.current) {
            await sleepAbortable(randomBetween(preMin, preMax), signal);
          }
        }

        const remainingFailed = current.filter((c) => c.status === 'failed').length;
        if (remainingFailed > 0 && round < rounds) {
          appendLog('RETRY', `${remainingFailed} channels remain unresolved.`);
        }
      }

      return current;
    },
    [appendLog, resolveSingleChannel, settings, sleepAbortable]
  );

  const runFfmpegVerification = useCallback(
    async (
      workingChannels: ParsedChannel[],
      signal: AbortSignal,
      refererOverride?: string
    ): Promise<ParsedChannel[]> => {
      const current = [...workingChannels];
      const targets = current
        .map((ch, idx) =>
          (ch.status === 'captured' || ch.status === 'recovered') && ch.resolvedUrl ? idx : -1
        )
        .filter((idx) => idx !== -1);

      if (targets.length === 0) {
        return current;
      }

      setPhase('ffmpeg_pass');
      appendLog('FFMPEG', `Verifying ${targets.length} resolved stream(s) with FFmpeg...`);
      let removedCount = 0;

      for (let i = 0; i < targets.length; i += 1) {
        if (cancelledRef.current) break;
        const chIdx = targets[i];
        const ch = current[chIdx];
        if (!ch.resolvedUrl) continue;

        appendLog('FFMPEG', `(${i + 1}/${targets.length}) Probing ${ch.name}`);
        try {
          const res = await fetch('/api/verify-ffmpeg', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: ch.resolvedUrl,
              referer: refererOverride !== undefined ? refererOverride : settings.referer,
            }),
            cache: 'no-store',
            signal,
          });
          const data = (await res.json()) as {
            playable?: boolean;
            ffmpegMissing?: boolean;
            error?: string | null;
          };
          if (data.ffmpegMissing) {
            appendLog('SYSTEM', 'FFmpeg is not available on this host; keeping HTTP-resolved links.');
            return current;
          }
          if (data.playable) {
            appendLog('SUCCESS', `FFmpeg verified: ${ch.name} -> ${ch.resolvedUrl}`);
          } else {
            removedCount += 1;
            current[chIdx] = {
              ...ch,
              status: 'failed',
              resolvedUrl: null,
              error: `FFmpeg failed: ${data.error || 'Unplayable stream'}`,
            };
            setChannels([...current]);
            appendLog('FAILED', `FFmpeg removed dead stream: ${ch.name} (${data.error || 'unplayable'})`);
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            throw err;
          }
          removedCount += 1;
          const msg = err instanceof Error ? err.message : 'Probe error';
          current[chIdx] = {
            ...ch,
            status: 'failed',
            resolvedUrl: null,
            error: `FFmpeg failed: ${msg}`,
          };
          setChannels([...current]);
          appendLog('FAILED', `FFmpeg removed dead stream: ${ch.name} (${msg})`);
        }
      }

      const aliveCount = current.filter(
        (c) => c.status === 'captured' || c.status === 'recovered'
      ).length;
      appendLog(
        'FFMPEG',
        `FFmpeg filter complete — ${aliveCount} playable, ${removedCount} dead stream(s) removed.`
      );
      return current;
    },
    [appendLog, settings.referer]
  );

  const handleStart = useCallback(async () => {
    if (isRunning) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    cancelledRef.current = false;
    sessionIdRef.current = createSessionId();

    setIsRunning(true);
    setFfmpegDone(false);
    setLogs([]);
    setChannels([]);
    setCurrentRetryRound(0);
    setPhase('fetching');

    try {
      appendLog('SYSTEM', 'Initialization started...');

      let playlistContent = '';
      let activeReferer = settings.referer.trim();

      if (inputMode === 'url') {
        const trimmedUrl = playlistUrl.trim();
        if (!trimmedUrl) {
          appendLog('ERROR', 'Please provide a playlist URL.');
          setPhase('error');
          setIsRunning(false);
          return;
        }

        appendLog('FETCHING', 'Downloading the master playlist...');

        const res = await fetch('/api/fetch-playlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: trimmedUrl,
            sessionId: sessionIdRef.current,
            referer: activeReferer,
          }),
          cache: 'no-store',
          signal: controller.signal,
        });

        const payload = (await res.json()) as {
          content?: string;
          error?: string;
          matchedReferer?: string;
        };
        if (!res.ok || !payload.content) {
          appendLog('ERROR', payload.error || `Failed to fetch playlist (HTTP ${res.status})`);
          setPhase('error');
          setIsRunning(false);
          return;
        }

        if (!activeReferer && payload.matchedReferer) {
          activeReferer = payload.matchedReferer;
          setSettings((prev) =>
            prev.referer.trim() ? prev : { ...prev, referer: payload.matchedReferer ?? '' }
          );
        }

        playlistContent = payload.content;
      } else {
        playlistContent = rawM3uText.trim();
        appendLog('FETCHING', 'Reading pasted M3U playlist...');
      }

      if (!playlistContent.includes('#EXT') && !/^EXTINF:/im.test(playlistContent)) {
        const snippet = playlistContent.replace(/\s+/g, ' ').trim().slice(0, 140);
        appendLog(
          'ERROR',
          `Response did not contain a valid #EXTM3U playlist. Received: ${snippet || '(empty)'}`
        );
        setPhase('error');
        setIsRunning(false);
        return;
      }

      const parsed = parseM3uPlaylist(playlistContent);
      if (parsed.length === 0) {
        appendLog('ERROR', 'No stream URLs were found in the playlist.');
        setPhase('error');
        setIsRunning(false);
        return;
      }

      appendLog('SUCCESS', `Found ${parsed.length} channels.`);
      let working = [...parsed];
      setChannels(working);

      setPhase('initial_pass');
      appendLog('SYSTEM', 'Starting the initial extraction pass...');

      for (let i = 0; i < working.length; i += 1) {
        if (cancelledRef.current) break;

        const ch = working[i];
        working[i] = { ...ch, status: 'extracting' };
        setChannels([...working]);

        appendLog('EXTRACTING', `(${i + 1}/${working.length}) ${ch.name}`);

        const result = await resolveSingleChannel(
          ch.originalUrl,
          controller.signal,
          activeReferer
        );

        if (result.success && result.url) {
          working[i] = {
            ...ch,
            status: 'captured',
            resolvedUrl: result.url,
            httpCode: result.code,
            attempts: 1,
            error: null,
          };
          setChannels([...working]);
          appendLog('CAPTURED', `${ch.name} -> ${result.url}`);
        } else {
          working[i] = {
            ...ch,
            status: 'failed',
            httpCode: result.code,
            attempts: 1,
            error: result.error || 'URL resolution failed',
          };
          setChannels([...working]);
          appendLog('FAILED', `${ch.name} -> ${result.error || 'URL resolution failed'}`);
        }

        if (i < working.length - 1 && !cancelledRef.current) {
          const [minMs, maxMs] = getDelayRange(settings, false);
          if (maxMs > 0) {
            await sleepAbortable(randomBetween(minMs, maxMs), controller.signal);
          }
        }
      }

      if (!cancelledRef.current && settings.maxRetryRounds > 0) {
        working = await runRetryRounds(
          working,
          settings.maxRetryRounds,
          controller.signal,
          activeReferer
        );
      }

      if (!cancelledRef.current && settings.ffmpegMode === 'auto') {
        working = await runFfmpegVerification(working, controller.signal, activeReferer);
        setFfmpegDone(true);
      }

      const finalSuccessCount = working.filter(
        (c) => c.status === 'captured' || c.status === 'recovered'
      ).length;
      const finalFailedCount = working.filter((c) => c.status === 'failed').length;

      if (cancelledRef.current) {
        setPhase('cancelled');
        appendLog('SYSTEM', 'Extraction stopped by user.');
      } else {
        setPhase('completed');
        appendLog('SYSTEM', 'All extraction and retry rounds have been completed.');
        appendLog('SUCCESS', `Recovered / Captured: ${finalSuccessCount}`);
        appendLog('FAILED', `Permanently failed: ${finalFailedCount}`);
        if (finalFailedCount > 0) {
          appendLog('SKIPPED', 'Failed channels were not added to the final playlist.');
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setPhase('cancelled');
        appendLog('SYSTEM', 'Extraction stopped.');
      } else {
        setPhase('error');
        appendLog('ERROR', err instanceof Error ? err.message : 'Unknown error');
      }
    } finally {
      setIsRunning(false);
      abortControllerRef.current = null;
    }
  }, [
    appendLog,
    inputMode,
    isRunning,
    playlistUrl,
    rawM3uText,
    resolveSingleChannel,
    runFfmpegVerification,
    runRetryRounds,
    settings,
    sleepAbortable,
  ]);

  const handleStop = useCallback(() => {
    cancelledRef.current = true;
    abortControllerRef.current?.abort();
  }, []);

  const handleReset = useCallback(() => {
    if (isRunning) return;
    setPhase('idle');
    setCurrentRetryRound(0);
    setFfmpegDone(false);
    setChannels([]);
    setLogs([]);
  }, [isRunning]);

  const handleRunFfmpegFilter = useCallback(async () => {
    if (isRunning) return;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    cancelledRef.current = false;
    setIsRunning(true);
    try {
      const updated = await runFfmpegVerification(channels, controller.signal);
      setChannels(updated);
      setFfmpegDone(true);
      setPhase('completed');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setPhase('cancelled');
      }
    } finally {
      setIsRunning(false);
      abortControllerRef.current = null;
    }
  }, [channels, isRunning, runFfmpegVerification]);

  const handleRetryFailedOnly = useCallback(async () => {
    if (isRunning) return;
    const failedCount = channels.filter((c) => c.status === 'failed').length;
    if (failedCount === 0) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    cancelledRef.current = false;
    setIsRunning(true);

    try {
      const updated = await runRetryRounds(channels, 1, controller.signal);
      setChannels(updated);
      setPhase('completed');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setPhase('cancelled');
      }
    } finally {
      setIsRunning(false);
      abortControllerRef.current = null;
    }
  }, [channels, isRunning, runRetryRounds]);

  const finalM3u = useMemo(() => {
    const resolved = channels.filter(
      (c) => (c.status === 'captured' || c.status === 'recovered') && c.resolvedUrl
    );
    if (resolved.length === 0) return '';
    return buildM3uOutput(channels);
  }, [channels]);

  const resolvedCount = useMemo(
    () =>
      channels.filter((c) => c.status === 'captured' || c.status === 'recovered').length,
    [channels]
  );

  const handleDownloadM3u = useCallback(() => {
    if (!finalM3u) return;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
      now.getHours()
    )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const randHex = Math.random().toString(16).slice(2, 8).padEnd(6, '0');
    const filename = `Resolved_Playlist_${stamp}_${randHex}.m3u`;

    const blob = new Blob([finalM3u], { type: 'audio/x-mpegurl' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }, [finalM3u]);

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100">
      {/* Top Bar Contract: [Brand] — [Nav links] — [1 primary action] */}
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-[#0B1120]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <a
            href="#extractor"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('extractor');
            }}
            className="text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          >
            FindOriginal
          </a>

          <nav className="hidden items-center gap-6 md:flex">
            <button
              type="button"
              onClick={() => setActiveView('extractor')}
              className={`border-b-2 py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'extractor'
                  ? 'border-cyan-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Extractor
            </button>
            <button
              type="button"
              onClick={() => setActiveView('channels')}
              className={`border-b-2 py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'channels'
                  ? 'border-cyan-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Channels ({channels.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveView('termux')}
              className={`border-b-2 py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'termux'
                  ? 'border-cyan-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Termux PHP Guide
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={resolvedCount === 0 || isRunning}
              onClick={handleDownloadM3u}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download M3U
            </button>
          </div>
        </div>

        {/* Compact Mobile Tab Switcher */}
        <div className="flex items-center gap-1 border-t border-slate-800/80 px-4 py-1.5 md:hidden">
          <button
            type="button"
            onClick={() => setActiveView('extractor')}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium whitespace-nowrap ${
              activeView === 'extractor'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400'
            }`}
          >
            Extractor
          </button>
          <button
            type="button"
            onClick={() => setActiveView('channels')}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium whitespace-nowrap ${
              activeView === 'channels'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400'
            }`}
          >
            Channels ({channels.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('termux')}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium whitespace-nowrap ${
              activeView === 'termux'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400'
            }`}
          >
            Termux Guide
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {activeView === 'extractor' && (
          <ExtractorWorkspace
            inputMode={inputMode}
            setInputMode={setInputMode}
            playlistUrl={playlistUrl}
            setPlaylistUrl={setPlaylistUrl}
            rawM3uText={rawM3uText}
            setRawM3uText={setRawM3uText}
            settings={settings}
            setSettings={setSettings}
            phase={phase}
            currentRetryRound={currentRetryRound}
            channels={channels}
            logs={logs}
            finalM3u={finalM3u}
            isRunning={isRunning}
            ffmpegDone={ffmpegDone}
            onStart={handleStart}
            onStop={handleStop}
            onReset={handleReset}
            onRunFfmpegFilter={handleRunFfmpegFilter}
            onDownloadM3u={handleDownloadM3u}
            onOpenChannelTable={() => setActiveView('channels')}
          />
        )}

        {activeView === 'channels' && (
          <ChannelTable
            channels={channels}
            isRunning={isRunning}
            onRetryFailed={handleRetryFailedOnly}
            onBackToExtractor={() => setActiveView('extractor')}
          />
        )}

        {activeView === 'termux' && <TermuxGuide />}

        <footer className="mt-10 border-t border-slate-800/80 pt-5 text-xs text-slate-400">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="space-y-1">
              <p className="font-medium text-slate-300">
                FindOriginal — M3U Stream Validator &amp; Redirect Resolver by{' '}
                <a
                  href="https://github.com/ratulxhasan"
                  target="_blank"
                  rel="noreferrer"
                  className="text-cyan-400 hover:underline"
                >
                  ratulxhasan
                </a>
              </p>
              <p>
                Purpose: Validates authorized M3U playlists, traces HTTP stream redirects, and removes dead links.
              </p>
              <p className="text-amber-300/90">
                Prohibited: Unauthorized/pirated streaming, bypassing DRM/paywalls, scraping paid sources, or redistributing restricted streams.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 shrink-0 font-mono">
              <a
                href="https://github.com/ratulxhasan/Findoriginal"
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 hover:text-cyan-400"
              >
                GitHub
              </a>
              <a
                href="https://t.me/itsmeratul"
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 hover:text-cyan-400"
              >
                t.me/itsmeratul
              </a>
              <a
                href="https://t.me/allonebd"
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 hover:text-cyan-400"
              >
                t.me/allonebd
              </a>
              <a
                href="https://rebornlive.pages.dev"
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 hover:text-cyan-400"
              >
                rebornlive.pages.dev
              </a>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
