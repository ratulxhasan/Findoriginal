import type { ParsedChannel } from '../types/extractor';

export function parseM3uPlaylist(content: string): ParsedChannel[] {
  const lines = content.split(/\r?\n/);
  let currentInfo = '';
  let channelName = 'Unknown';
  const channels: ParsedChannel[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF')) {
      currentInfo = line;
      const match = line.match(/,([^,]+)$/);
      channelName = match ? match[1].trim() : 'Unknown';
    } else if (line.startsWith('http://') || line.startsWith('https://')) {
      channels.push({
        id: channels.length + 1,
        name: channelName,
        info: currentInfo || `#EXTINF:-1,${channelName}`,
        originalUrl: line,
        resolvedUrl: null,
        status: 'pending',
        httpCode: 0,
        attempts: 0,
        error: null,
      });
      currentInfo = '';
      channelName = 'Unknown';
    }
  }

  return channels;
}

export function buildM3uOutput(channels: ParsedChannel[]): string {
  const successful = channels.filter(
    (ch) => (ch.status === 'captured' || ch.status === 'recovered') && ch.resolvedUrl
  );

  let output = '#EXTM3U\n';
  for (const ch of successful) {
    if (ch.info && ch.resolvedUrl) {
      output += `${ch.info}\n${ch.resolvedUrl}\n`;
    }
  }
  return output;
}
