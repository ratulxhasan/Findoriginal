import type { ParsedChannel } from '../types/extractor';

export const DEFAULT_CHANNEL_LOGO =
  'https://image.allinonereborn.workers.dev/file/e921ba10-1d16-4a9d-ab14-5cc6b089230e.jpg';

function stripUrlQueryAndHash(rawUrl: string): string {
  return rawUrl
    .trim()
    .split(/[?#]/)[0]
    .toLowerCase()
    .replace(/^https?:\/\/i\.imgur\.com\//, 'https://imgur.com/')
    .replace(/\.(png|jpe?g|webp|gif)$/i, '');
}

function extractAttr(extinfLine: string, attrName: string): string {
  const regex = new RegExp(`${attrName}\\s*=\\s*["']([^"']*)["']`, 'i');
  const match = extinfLine.match(regex);
  return match ? match[1].trim() : '';
}

function extractChannelName(extinfLine: string): string {
  let inQuotes: '"' | "'" | null = null;
  for (let i = 0; i < extinfLine.length; i += 1) {
    const ch = extinfLine[i];
    if ((ch === '"' || ch === "'") && extinfLine[i - 1] !== '\\') {
      if (inQuotes === ch) {
        inQuotes = null;
      } else if (!inQuotes) {
        inQuotes = ch;
      }
    } else if (ch === ',' && !inQuotes) {
      const name = extinfLine.slice(i + 1).trim();
      return name || 'Unknown';
    }
  }
  return 'Unknown';
}

function findMetadataSplitIndex(extinfLine: string): number {
  let inQuotes: '"' | "'" | null = null;
  for (let i = 0; i < extinfLine.length; i += 1) {
    const ch = extinfLine[i];
    if ((ch === '"' || ch === "'") && extinfLine[i - 1] !== '\\') {
      if (inQuotes === ch) {
        inQuotes = null;
      } else if (!inQuotes) {
        inQuotes = ch;
      }
    } else if (ch === ',' && !inQuotes) {
      return i;
    }
  }
  return -1;
}

function isPromoChannel(extinfLine: string, name: string, streamUrl: string): boolean {
  const groupTitle = extractAttr(extinfLine, 'group-title');
  if (/\b(promo|advert(?:isement)?|sponsor(?:ed)?|ads?|notice|official\s+promo)\b/i.test(groupTitle)) {
    return true;
  }
  if (
    /\b(promo|official\s*-\s*visit|visit\s+[a-z0-9.-]+\.[a-z]{2,}|join\s+telegram|subscribe\s+now)\b/i.test(
      name
    )
  ) {
    return true;
  }
  if (/\/promo(?:[-_/.]|$)/i.test(streamUrl)) {
    return true;
  }
  return false;
}

function shouldReplaceLogo(logoUrl: string, promoLogoBases: Set<string>): boolean {
  const trimmed = logoUrl.trim();
  if (!trimmed) return true;
  if (/imgur\.com\/79g2kma(?:\.[a-z0-9]+)?(?:[?#]|$)/i.test(trimmed)) return true;
  if (/[?&](ref|promo|via|source|src)=/i.test(trimmed)) return true;
  if (/(promo|advert|sponsor|banner)/i.test(trimmed)) return true;
  if (promoLogoBases.has(stripUrlQueryAndHash(trimmed))) return true;
  return false;
}

function normalizeExtinfLogo(
  extinfLine: string,
  channelName: string,
  promoLogoBases: Set<string>
): string {
  const baseInfo = extinfLine.trim() || `#EXTINF:-1,${channelName}`;
  const hasLogoAttr = /tvg-logo\s*=\s*["'][^"']*["']/i.test(baseInfo);

  if (hasLogoAttr) {
    const existingLogo = extractAttr(baseInfo, 'tvg-logo');
    if (shouldReplaceLogo(existingLogo, promoLogoBases)) {
      return baseInfo.replace(
        /tvg-logo\s*=\s*["'][^"']*["']/i,
        `tvg-logo="${DEFAULT_CHANNEL_LOGO}"`
      );
    }
    return baseInfo;
  }

  const splitIdx = findMetadataSplitIndex(baseInfo);
  if (splitIdx !== -1) {
    const meta = baseInfo.slice(0, splitIdx).trimEnd();
    const tail = baseInfo.slice(splitIdx);
    return `${meta} tvg-logo="${DEFAULT_CHANNEL_LOGO}"${tail}`;
  }

  return `${baseInfo} tvg-logo="${DEFAULT_CHANNEL_LOGO}",${channelName}`;
}

export function parseM3uPlaylist(content: string): ParsedChannel[] {
  const lines = content.split(/\r?\n/);
  let currentInfo = '';
  let channelName = 'Unknown';
  const rawEntries: Array<{ info: string; name: string; url: string }> = [];

  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;

    if (/^EXTINF:/i.test(line)) {
      line = `#${line}`;
    }

    if (line.startsWith('#EXTINF')) {
      currentInfo = line;
      channelName = extractChannelName(line);
    } else if (line.startsWith('http://') || line.startsWith('https://')) {
      rawEntries.push({
        info: currentInfo || `#EXTINF:-1,${channelName}`,
        name: channelName,
        url: line,
      });
      currentInfo = '';
      channelName = 'Unknown';
    }
  }

  const promoLogoBases = new Set<string>();
  const nonPromoEntries: Array<{ info: string; name: string; url: string }> = [];

  for (const entry of rawEntries) {
    if (isPromoChannel(entry.info, entry.name, entry.url)) {
      const promoLogo = extractAttr(entry.info, 'tvg-logo');
      if (promoLogo) {
        promoLogoBases.add(stripUrlQueryAndHash(promoLogo));
      }
      continue;
    }
    nonPromoEntries.push(entry);
  }

  return nonPromoEntries.map((entry, idx) => ({
    id: idx + 1,
    name: entry.name,
    info: normalizeExtinfLogo(entry.info, entry.name, promoLogoBases),
    originalUrl: entry.url,
    resolvedUrl: null,
    status: 'pending',
    httpCode: 0,
    attempts: 0,
    error: null,
  }));
}

export function buildM3uOutput(channels: ParsedChannel[]): string {
  const successful = channels.filter(
    (ch) => (ch.status === 'captured' || ch.status === 'recovered') && ch.resolvedUrl
  );

  let output = [
    '#EXTM3U',
    '# =====================================================================',
    '# Generated by FindOriginal — M3U Stream Validator & Redirect Resolver',
    '# Author: ratulxhasan',
    '# GitHub: https://github.com/ratulxhasan | https://github.com/ratulxhasan/Findoriginal',
    '# Telegram: https://t.me/itsmeratul | https://t.me/allonebd',
    '# Website: https://rebornlive.pages.dev',
    '# Purpose: Validates authorized M3U playlists, resolves HTTP stream redirects, and removes broken links.',
    '# Prohibited: Unauthorized/pirated streaming, bypassing DRM/paywalls, scraping protected paid sources, or redistributing restricted streams.',
    '# =====================================================================',
  ].join('\n') + '\n';
  for (const ch of successful) {
    if (ch.info && ch.resolvedUrl) {
      output += `${ch.info}\n${ch.resolvedUrl}\n`;
    }
  }
  return output;
}
