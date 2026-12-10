// Durum cubugundaki git gostergesi icin paylasilan IPC sozlesmesi.

export const GIT_CHANNELS = {
  status: 'git:status'
} as const;

export interface GitStatus {
  /** Dal adi; ayrik HEAD'de kisa commit ozeti. */
  branch: string;
  detached: boolean;
  /** Calisma agacinda izlenen/izlenmeyen degisiklik var mi. */
  dirty: boolean;
  ahead: number;
  behind: number;
}
