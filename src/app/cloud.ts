import { ApiError } from '../api/client';
import { EMPTY_CAREER, useCareer, type CareerData } from '../store/career';
import { api } from './services';

/** Whichever side has played more wins; achievements from both are kept. */
export function mergeCareer(a: CareerData, b: CareerData): CareerData {
  const [main, other] = a.games >= b.games ? [a, b] : [b, a];
  return { ...main, achievements: { ...other.achievements, ...main.achievements } };
}

export async function syncCareer(): Promise<void> {
  if (!api().enabled) return;
  try {
    const remote = await api()
      .get<{ version: number; data: { career?: CareerData } | null }>('/stats/save')
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 404) return { version: 0, data: null };
        throw e;
      });
    const local = useCareer.getState().career;
    const merged = mergeCareer(local, { ...EMPTY_CAREER, ...remote.data?.career });
    useCareer.getState().replace(merged);
    if (merged.games > 0) await api().put('/stats/save', { version: remote.version, data: { career: merged } });
  } catch {
    /* offline: the device copy is still there */
  }
}
