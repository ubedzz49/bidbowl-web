const PREFIX = 'bidbowl.';
const memory = new Map<string, string>();

/** localStorage that survives private mode and blocked storage. */
export const local = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(PREFIX + key) ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  },
  set(key: string, value: string | null): void {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
    try {
      if (value === null) window.localStorage.removeItem(PREFIX + key);
      else window.localStorage.setItem(PREFIX + key, value);
    } catch {
      /* kept in memory for this visit */
    }
  },
};

export const ROOM_CODE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;
export const cleanRoomCode = (raw: unknown): string | null => {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return ROOM_CODE.test(code) ? code : null;
};

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
