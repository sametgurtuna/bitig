export const UPDATER_CHANNELS = {
  check: 'updater:check',
  download: 'updater:download',
  install: 'updater:install',
  statusChanged: 'updater:status-changed',
  getStatus: 'updater:get-status'
} as const;

export type UpdateStatusType =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdateProgress {
  bytesPerSecond: number;
  percent: number;
  total: number;
  transferred: number;
}

export interface UpdateStatus {
  status: UpdateStatusType;
  version?: string;
  releaseNotes?: string;
  progress?: UpdateProgress;
  error?: string;
}
