import express from 'express';
import type { Request, Response } from 'express';
import { execFile } from 'node:child_process';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36';
const PLAYER_USER_AGENTS = [
  'VLC/3.0.20 LibVLC/3.0.20',
  'OTT Navigator/1.6.9 (Linux;Android 13)',
  'Lavf/60.16.100',
];
const MAX_PLAYLIST_BYTES = 10 * 1024 * 1024; // 10 MB
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_SESSIONS = 500;

interface CookieSession {
  cookies: Map<string, string>;
  updatedAt: number;
}

const sessionJars = new Map<string, CookieSession>();

function pruneOldSessions(): void {
  const now = Date.now();
  for (const [id, entry] of sessionJars.entries()) {
    if (now - entry.updatedAt > SESSION_TTL_MS) {
      sessionJars.delete(id);
    }
  }
  if (sessionJars.size > MAX_SESSIONS) {
    const oldestKey = sessionJars.keys().next().value;
    if (oldestKey) {
      sessionJars.delete(oldestKey);
    }
  }
}

function getSessionCookies(sessionId: string): Map<string, string> {
  pruneOldSessions();
  let session = sessionJars.get(sessionId);
  if (!session) {
    session = { cookies: new Map<string, string>(), updatedAt: Date.now() };
    sessionJars.set(sessionId, session);
  } else {
    session.updatedAt = Date.now();
  }
  return session.cookies;
}

function formatCookieHeader(cookies: Map<string, string>): string | undefined {
  if (cookies.size === 0) return undefined;
  return Array.from(cookies.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function absorbSetCookies(headers: Headers, jar: Map<string, string>): void {
  const getSetCookie = (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  const setCookieLines = typeof getSetCookie === 'function' ? getSetCookie.call(headers) : [];
  if (setCookieLines.length === 0) {
    const single = headers.get('set-cookie');
    if (single) setCookieLines.push(single);
  }
  for (const line of setCookieLines) {
    const firstPart = line.split(';')[0]?.trim();
    if (!firstPart) continue;
    const eqIndex = firstPart.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = firstPart.slice(0, eqIndex).trim();
    const value = firstPart.slice(eqIndex + 1).trim();
    if (name) {
      jar.set(name, value);
    }
  }
}

function isPrivateOrDisallowedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrDisallowedIp(normalized.slice(7));
  }

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    // 0.0.0.0/8 (this network)
    if (a === 0) return true;
    // 10.0.0.0/8 (private)
    if (a === 10) return true;
    // 100.64.0.0/10 (carrier-grade NAT)
    if (a === 100 && b >= 64 && b <= 127) return true;
    // 127.0.0.0/8 (loopback)
    if (a === 127) return true;
    // 169.254.0.0/16 (link-local / cloud metadata)
    if (a === 169 && b === 254) return true;
    // 172.16.0.0/12 (private)
    if (a === 172 && b >= 16 && b <= 31) return true;
    // 192.0.0.0/24, 192.0.2.0/24
    if (a === 192 && b === 0) return true;
    // 192.168.0.0/16 (private)
    if (a === 192 && b === 168) return true;
    // 198.18.0.0/15 (benchmarking)
    if (a === 198 && (b === 18 || b === 19)) return true;
    // 224.0.0.0/4 (multicast) and 240.0.0.0/4 (reserved)
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    // Unique local (fc00::/7)
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    // Link-local (fe80::/10)
    if (/^fe[89ab]/i.test(normalized)) return true;
    // Multicast (ff00::/8)
    if (normalized.startsWith('ff')) return true;
    return false;
  }

  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are supported');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing credentials are not permitted');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Local or internal hostnames are not permitted');
  }

  if (net.isIP(host)) {
    if (isPrivateOrDisallowedIp(host)) {
      throw new Error('Private or reserved IP addresses are not permitted');
    }
    return parsed;
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw new Error(`Unable to resolve hostname: ${host}`);
  }

  if (!addresses || addresses.length === 0) {
    throw new Error(`No DNS records found for hostname: ${host}`);
  }

  for (const record of addresses) {
    if (isPrivateOrDisallowedIp(record.address)) {
      throw new Error('Target resolves to a private or restricted network address');
    }
  }

  return parsed;
}

function sanitizeReferer(rawReferer: unknown): string | undefined {
  if (typeof rawReferer !== 'string' || !rawReferer.trim()) {
    return undefined;
  }
  try {
    const parsed = new URL(rawReferer.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid referer
  }
  return undefined;
}

function getRefererCandidates(rawUrl: string, explicitReferer?: string): Array<string | undefined> {
  if (explicitReferer) {
    return [explicitReferer];
  }
  try {
    const parsed = new URL(rawUrl);
    const candidates: Array<string | undefined> = [undefined, `${parsed.protocol}//${parsed.host}/`];
    if (!net.isIP(parsed.hostname)) {
      const labels = parsed.hostname.split('.');
      if (labels.length >= 3) {
        const parentHost = labels.slice(1).join('.');
        candidates.push(`${parsed.protocol}//${parentHost}/`);
        if (!parentHost.startsWith('www.')) {
          candidates.push(`${parsed.protocol}//www.${parentHost}/`);
        }
      }
    }
    return Array.from(new Set(candidates));
  } catch {
    return [undefined];
  }
}

function sanitizeSessionId(rawSessionId: unknown): string {
  if (typeof rawSessionId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(rawSessionId)) {
    return rawSessionId;
  }
  return 'default';
}

async function fetchWithSafeRedirects(
  initialUrl: string,
  jar: Map<string, string>,
  referer: string | undefined,
  timeoutMs: number,
  maxRedirects = 5,
  userAgent = DEFAULT_USER_AGENT
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const headers: Record<string, string> = {
      'User-Agent': userAgent,
      Accept: '*/*',
    };
    if (referer) {
      headers.Referer = referer;
    }
    const cookieHeader = formatCookieHeader(jar);
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }

    let response: globalThis.Response;
    try {
      response = await fetch(safeUrl.toString(), {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    absorbSetCookies(response.headers, jar);

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location) {
        return { response, finalUrl: currentUrl };
      }
      await response.body?.cancel();
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    return { response, finalUrl: currentUrl };
  }

  throw new Error('Too many redirects while fetching playlist');
}

async function resolveSingleLink(
  rawUrl: string,
  jar: Map<string, string>,
  referer: string | undefined
): Promise<{ success: boolean; original: string; code: number; error: string | null }> {
  let safeUrl: URL;
  try {
    safeUrl = await assertSafePublicUrl(rawUrl);
  } catch (err) {
    return {
      success: false,
      original: rawUrl,
      code: 0,
      error: err instanceof Error ? err.message : 'Invalid URL',
    };
  }

  const candidates = getRefererCandidates(rawUrl, referer);
  let lastResult: { success: boolean; original: string; code: number; error: string | null } = {
    success: false,
    original: rawUrl,
    code: 0,
    error: 'URL resolution failed',
  };

  const runProbe = async (method: 'HEAD' | 'GET', ref?: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const headers: Record<string, string> = {
      'User-Agent': DEFAULT_USER_AGENT,
      Accept: '*/*',
    };
    if (method === 'GET') {
      headers.Range = 'bytes=0-0';
    }
    if (ref) {
      headers.Referer = ref;
    }
    const cookieHeader = formatCookieHeader(jar);
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }

    try {
      const res = await fetch(safeUrl.toString(), {
        method,
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
      absorbSetCookies(res.headers, jar);
      await res.body?.cancel();
      return res;
    } finally {
      clearTimeout(timer);
    }
  };

  for (const candidateRef of candidates) {
    try {
      let res = await runProbe('HEAD', candidateRef);

      if ([400, 403, 405, 501].includes(res.status)) {
        res = await runProbe('GET', candidateRef);
      }

      const code = res.status;

      if ([301, 302, 303, 307, 308].includes(code)) {
        const locationRaw = res.headers.get('location')?.trim();
        if (locationRaw) {
          try {
            const resolvedUrl = new URL(locationRaw, safeUrl);
            if (resolvedUrl.protocol === 'http:' || resolvedUrl.protocol === 'https:') {
              return {
                success: true,
                original: resolvedUrl.toString(),
                code,
                error: null,
              };
            }
          } catch {
            // Fall through
          }
        }

        lastResult = {
          success: false,
          original: rawUrl,
          code,
          error: 'Redirect detected, but the Location header is missing or invalid',
        };
        continue;
      }

      if (code >= 200 && code < 300) {
        return {
          success: true,
          original: rawUrl,
          code,
          error: null,
        };
      }

      lastResult = {
        success: false,
        original: rawUrl,
        code,
        error: `HTTP ${code}`,
      };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'Request timed out (15s)'
            : err.message
          : 'Network request failed';
      lastResult = {
        success: false,
        original: rawUrl,
        code: 0,
        error: message,
      };
    }
  }

  return lastResult;
}

async function readTextLimited(response: globalThis.Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    return '';
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new Error('Playlist exceeds maximum allowed size (10 MB)');
      }
      chunks.push(value);
    }
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(combined);
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/fetch-playlist', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const sessionId = sanitizeSessionId(req.body?.sessionId);
    const referer = sanitizeReferer(req.body?.referer);

    if (!rawUrl) {
      res.status(400).json({ error: 'Please provide a playlist URL.' });
      return;
    }

    const jar = getSessionCookies(sessionId);

    try {
      const candidates = getRefererCandidates(rawUrl, referer);
      const attempts: Array<{ ref: string | undefined; ua: string }> = candidates.map((ref) => ({
        ref,
        ua: DEFAULT_USER_AGENT,
      }));
      for (const playerUa of PLAYER_USER_AGENTS) {
        attempts.push({ ref: referer, ua: playerUa });
      }

      let lastErrorStatus = 0;
      let lastErrorReason = '';
      let lastContent = '';
      let lastFinalUrl = rawUrl;

      for (const attempt of attempts) {
        const { response, finalUrl } = await fetchWithSafeRedirects(
          rawUrl,
          jar,
          attempt.ref,
          20000,
          5,
          attempt.ua
        );
        lastFinalUrl = finalUrl;
        if (!response.ok) {
          lastErrorStatus = response.status;
          try {
            const reader = response.body?.getReader();
            if (reader) {
              const chunks: Uint8Array[] = [];
              let bytes = 0;
              while (bytes < 1024) {
                const { done, value } = await reader.read();
                if (done) break;
                if (value) {
                  chunks.push(value.subarray(0, 1024 - bytes));
                  bytes += value.byteLength;
                }
              }
              await reader.cancel().catch(() => {});
              const combined = new Uint8Array(bytes > 1024 ? 1024 : bytes);
              let off = 0;
              for (const chunk of chunks) {
                combined.set(chunk, off);
                off += chunk.byteLength;
              }
              const errText = new TextDecoder('utf-8').decode(combined).trim();
              if (errText && !/^<\s*(!doctype|html|head|body)/i.test(errText)) {
                const stripped = errText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                if (stripped) {
                  lastErrorReason = stripped.slice(0, 140);
                }
              }
            }
          } catch {
            // Ignore body read error on failed upstream response
          }
          continue;
        }
        const content = await readTextLimited(response, MAX_PLAYLIST_BYTES);
        lastContent = content;
        if (content.includes('#EXT')) {
          res.json({
            content,
            finalUrl,
            matchedReferer: attempt.ref ?? '',
          });
          return;
        }
      }

      if (lastContent) {
        res.json({
          content: lastContent,
          finalUrl: lastFinalUrl,
        });
        return;
      }

      res.status(502).json({
        error: lastErrorReason
          ? `Remote server returned HTTP ${lastErrorStatus || 502}: ${lastErrorReason}`
          : `Remote server returned HTTP ${lastErrorStatus || 502}`,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'Playlist fetch timed out (20s)'
            : err.message
          : 'Failed to fetch playlist';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/resolve-link', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const sessionId = sanitizeSessionId(req.body?.sessionId);
    const referer = sanitizeReferer(req.body?.referer);

    if (!rawUrl) {
      res.status(400).json({
        success: false,
        original: '',
        code: 0,
        error: 'URL is required',
      });
      return;
    }

    const jar = getSessionCookies(sessionId);
    const result = await resolveSingleLink(rawUrl, jar, referer);
    res.json(result);
  });

  app.post('/api/verify-ffmpeg', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const referer = sanitizeReferer(req.body?.referer);

    if (!rawUrl) {
      res.status(400).json({
        playable: false,
        ffmpegMissing: false,
        error: 'URL is required',
      });
      return;
    }

    try {
      const safeUrl = await assertSafePublicUrl(rawUrl);
      const args = [
        '-hide_banner',
        '-loglevel',
        'error',
        '-nostdin',
        '-rw_timeout',
        '8000000',
        '-analyzeduration',
        '5000000',
        '-probesize',
        '5000000',
        '-user_agent',
        DEFAULT_USER_AGENT,
      ];
      if (referer) {
        const cleanRef = referer.replace(/[\r\n]/g, '');
        if (cleanRef) {
          args.push('-headers', `Referer: ${cleanRef}\r\n`);
        }
      }
      args.push('-i', safeUrl.toString(), '-t', '1', '-c', 'copy', '-f', 'null', '-');

      await execFileAsync('ffmpeg', args, {
        timeout: 12000,
        maxBuffer: 512 * 1024,
      });

      res.json({
        playable: true,
        ffmpegMissing: false,
        error: null,
      });
    } catch (err) {
      const e = err as Error & { code?: string | number; killed?: boolean; stderr?: string };
      if (e?.code === 'ENOENT') {
        res.json({
          playable: false,
          ffmpegMissing: true,
          error: 'ffmpeg binary not found on system',
        });
        return;
      }
      if (e?.killed) {
        res.json({
          playable: false,
          ffmpegMissing: false,
          error: 'FFmpeg probe timed out (12s)',
        });
        return;
      }
      const stderrClean = typeof e?.stderr === 'string' ? e.stderr.replace(/\s+/g, ' ').trim() : '';
      res.json({
        playable: false,
        ffmpegMissing: false,
        error: (stderrClean || e?.message || 'Unplayable stream').slice(0, 120),
      });
    }
  });

  // Block direct HTTP access to PHP files, server code, dotfiles, and raw artifacts
  app.use((req: Request, res: Response, next) => {
    const reqPath = req.path.toLowerCase();
    if (
      reqPath.endsWith('.php') ||
      reqPath.startsWith('/.env') ||
      reqPath.startsWith('/.git') ||
      reqPath.startsWith('/private-engine') ||
      reqPath.startsWith('/assets/aistudio') ||
      reqPath === '/install.sh' ||
      reqPath === '/server.ts' ||
      reqPath === '/package.json' ||
      reqPath === '/package-lock.json' ||
      reqPath === '/readme.md' ||
      reqPath === '/readme.bn.md'
    ) {
      res.status(404).send('Not found');
      return;
    }
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`FindOriginal M3U Validator listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
