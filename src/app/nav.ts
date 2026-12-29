import { create } from 'zustand';

export type Route =
  | 'landing'
  | 'home'
  | 'setup'
  | 'queue'
  | 'room'
  | 'career'
  | 'ranks'
  | 'settings'
  | 'howto'
  | 'privacy'
  | 'terms'
  | 'disclaimer'
  | 'game';

export interface Params {
  /** setup: how many people share this device */
  local?: 'solo' | 'device';
  code?: string;
}

interface Entry {
  route: Route;
  params: Params;
}

interface Nav extends Entry {
  stack: Entry[];
  go(route: Route, params?: Params): void;
  replace(route: Route, params?: Params): void;
  back(): void;
  reset(route: Route): void;
  pop(depth: number): void;
}

/** State routing: the address never changes, so it works from any folder on a portal. */
export const useNav = create<Nav>((set, get) => ({
  route: 'home',
  params: {},
  stack: [],
  go(route, params = {}) {
    const { route: from, params: fromParams, stack } = get();
    const next = [...stack, { route: from, params: fromParams }];
    set({ route, params, stack: next });
    history.pushState({ depth: next.length }, '');
  },
  replace: (route, params = {}) => set({ route, params }),
  back() {
    if (get().stack.length) history.back();
    else set({ route: 'home', params: {} });
  },
  reset(route) {
    set({ route, params: {}, stack: [] });
    history.replaceState({ depth: 0 }, '');
  },
  pop(depth) {
    const { stack } = get();
    if (depth >= stack.length) return;
    const target = stack[depth]!;
    set({ ...target, stack: stack.slice(0, depth) });
  },
}));
