import { useCallback, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { ChannelTable } from './components/ChannelTable';
import { ExtractorWorkspace } from './components/ExtractorWorkspace';
import { TermuxGuide } from './components/TermuxGuide';
import { CLEAN_PHP_SOURCE } from './data/phpSource';
import type {
  DelayPreset,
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

function getDelayRange(preset: DelayPreset, isRetry: boolean): [number, number] {
  if (preset === 'fast') {
    return isRetry ? [450, 850] : [300, 650];
  }
  if (preset === 'gentle') {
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
    referer: 'https://skym3u.dev/',
  });

  const [phase, setPhase] = useState<ExtractionPhase>('idle');
  const [currentRetryRound, setCurrentRetryRound] = useState(0);
  const [channels, setChannels] = useState<ParsedChannel[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isRunning, setIsRunning] = useState(false);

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
      signal: AbortSignal
    ): Promise<{ success: boolean; url?: string; code: number; error?: string }> => {
      try {
        const res = await fetch('/api/resolve-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url,
            sessionId: sessionIdRef.current,
            referer: settings.referer,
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
      signal: AbortSignal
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

          const [preMin, preMax] = getDelayRange(settings.delayPreset, true);
          await sleepAbortable(Math.min(preMin, 2000), signal);

          const result = await resolveSingleChannel(ch.originalUrl, signal);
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
    [appendLog, resolveSingleChannel, settings.delayPreset, sleepAbortable]
  );

  const handleStart = useCallback(async () => {
    if (isRunning) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    cancelledRef.current = false;
    sessionIdRef.current = createSessionId();

    setIsRunning(true);
    setLogs([]);
    setChannels([]);
    setCurrentRetryRound(0);
    setPhase('fetching');

    try {
      appendLog('SYSTEM', 'Initialization started...');

      let playlistContent = '';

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
            referer: settings.referer,
          }),
          cache: 'no-store',
          signal: controller.signal,
        });

        const payload = (await res.json()) as { content?: string; error?: string };
        if (!res.ok || !payload.content) {
          appendLog('ERROR', payload.error || `Failed to fetch playlist (HTTP ${res.status})`);
          setPhase('error');
          setIsRunning(false);
          return;
        }

        playlistContent = payload.content;
      } else {
        playlistContent = rawM3uText.trim();
        appendLog('FETCHING', 'Reading pasted M3U playlist...');
      }

      if (!playlistContent.includes('#EXT')) {
        appendLog('ERROR', 'Failed to retrieve a valid M3U playlist (#EXT header missing).');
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

        const result = await resolveSingleChannel(ch.originalUrl, controller.signal);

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
          const [minMs, maxMs] = getDelayRange(settings.delayPreset, false);
          await sleepAbortable(randomBetween(minMs, maxMs), controller.signal);
        }
      }

      if (!cancelledRef.current && settings.maxRetryRounds > 0) {
        working = await runRetryRounds(working, settings.maxRetryRounds, controller.signal);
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
    runRetryRounds,
    settings.delayPreset,
    settings.maxRetryRounds,
    settings.referer,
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
    setChannels([]);
    setLogs([]);
  }, [isRunning]);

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
    const blob = new Blob([finalM3u], { type: 'audio/x-mpegurl' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SkyM3U_Original.m3u';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }, [finalM3u]);

  const handleDownloadPhp = useCallback(() => {
    const blob = new Blob([CLEAN_PHP_SOURCE], { type: 'application/x-httpd-php' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'index.php';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }, []);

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
            SkyM3U Extractor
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
            {resolvedCount > 0 && activeView !== 'termux' ? (
              <button
                type="button"
                disabled={isRunning}
                onClick={handleDownloadM3u}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download M3U
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDownloadPhp}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download index.php
              </button>
            )}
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
            onStart={handleStart}
            onStop={handleStop}
            onReset={handleReset}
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

        {activeView === 'termux' && <TermuxGuide onDownloadPhp={handleDownloadPhp} />}
      </main>
    </div>
  );
}
