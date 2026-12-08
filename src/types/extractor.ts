export type ChannelStatus = 'pending' | 'extracting' | 'captured' | 'recovered' | 'failed';

export interface ParsedChannel {
  id: number;
  name: string;
  info: string;
  originalUrl: string;
  resolvedUrl: string | null;
  status: ChannelStatus;
  httpCode: number;
  attempts: number;
  error: string | null;
}

export type LogCategory =
  | 'SYSTEM'
  | 'FETCHING'
  | 'SUCCESS'
  | 'EXTRACTING'
  | 'CAPTURED'
  | 'RETRY'
  | 'RETRYING'
  | 'RECOVERED'
  | 'FAILED'
  | 'SKIPPED'
  | 'ERROR';

export interface LogEntry {
  id: string;
  timestamp: string;
  category: LogCategory;
  message: string;
}

export type DelayPreset = 'fast' | 'standard' | 'gentle';

export interface ExtractionSettings {
  maxRetryRounds: number;
  delayPreset: DelayPreset;
  referer: string;
}

export type ExtractionPhase =
  | 'idle'
  | 'fetching'
  | 'initial_pass'
  | 'retry_pass'
  | 'completed'
  | 'cancelled'
  | 'error';
