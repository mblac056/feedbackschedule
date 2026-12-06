import { STORAGE_KEYS } from './localStorage';

/** Routes that use the service worker (offline editing). */
export const EDITOR_PREFIXES = ['/create', '/preview', '/admin-guide'];

export function isEditorPath(pathname: string): boolean {
  return EDITOR_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** True if this browser has ever been used to build a schedule. */
export function hasEditorData(storage: Pick<Storage, 'getItem'> = window.localStorage): boolean {
  try {
    return [STORAGE_KEYS.JUDGES, STORAGE_KEYS.ENTRANTS, STORAGE_KEYS.SESSION_BLOCKS].some((key) => {
      const value = storage.getItem(key);
      return value !== null && value !== '[]';
    });
  } catch {
    // Can't tell: keep whatever is registered.
    return true;
  }
}
