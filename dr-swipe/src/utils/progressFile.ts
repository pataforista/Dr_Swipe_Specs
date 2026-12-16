import { safeStorage } from './safeStorage';

/**
 * Progress lives only in this device's localStorage (DEFICIENCIAS F1): a new
 * phone or a cleared browser lost everything. These helpers move it as a file.
 * The file carries the persisted Códex store verbatim, so the store's own
 * version/migrate logic applies on the next load.
 */
export const CODEX_STORAGE_KEY = 'dr-swipe-codex';
const FILE_APP = 'dr-swipe';
const FILE_FORMAT = 1;

export interface ProgressFile {
  app: typeof FILE_APP;
  format: number;
  exportedAt: string;
  codex: unknown;
}

export function buildProgressFile(raw: string | null, now = new Date()): ProgressFile | null {
  if (!raw) return null;
  try {
    return { app: FILE_APP, format: FILE_FORMAT, exportedAt: now.toISOString(), codex: JSON.parse(raw) };
  } catch {
    return null;
  }
}

/** Returns the store JSON to write, or an error message in Spanish for the player. */
export function parseProgressFile(text: string): { ok: true; codex: string } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El archivo no es un respaldo válido de Dr. Swipe.' };
  }
  const file = data as Partial<ProgressFile>;
  if (!file || file.app !== FILE_APP || typeof file.format !== 'number') {
    return { ok: false, error: 'El archivo no es un respaldo válido de Dr. Swipe.' };
  }
  if (file.format > FILE_FORMAT) {
    return { ok: false, error: 'Este respaldo es de una versión más nueva. Actualiza la app e inténtalo de nuevo.' };
  }
  const codex = file.codex as { state?: { stats?: Record<string, unknown> }; version?: unknown } | undefined;
  const stats = codex?.state?.stats;
  if (!stats || typeof stats.xp !== 'number' || typeof stats.coins !== 'number') {
    return { ok: false, error: 'El respaldo está incompleto: no trae tu progreso.' };
  }
  return { ok: true, codex: JSON.stringify(codex) };
}

export function exportProgress(): boolean {
  const file = buildProgressFile(safeStorage.getItem(CODEX_STORAGE_KEY));
  if (!file) return false;
  const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dr-swipe-progreso-${file.exportedAt.slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/** Writes an imported store; the caller reloads so the store rehydrates from it. */
export function importProgress(text: string): { ok: true } | { ok: false; error: string } {
  const parsed = parseProgressFile(text);
  if (!parsed.ok) return parsed;
  safeStorage.setItem(CODEX_STORAGE_KEY, parsed.codex);
  safeStorage.setItem('dr_swipe_tutorial_seen', '1');
  return { ok: true };
}
