export type ToastTone = 'info' | 'good' | 'bad';
export interface Toast {
  id: number;
  msg: string;
  tone: ToastTone;
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<(t: Toast[]) => void>();
const publish = () => listeners.forEach((l) => l(toasts));

export const currentToasts = () => toasts;
export function subscribeToasts(cb: (t: Toast[]) => void): () => void {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

export function toast(msg: string, tone: ToastTone = 'info'): void {
  if (toasts.some((t) => t.msg === msg)) return;
  const id = nextId++;
  toasts = [...toasts.slice(-2), { id, msg, tone }];
  publish();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    publish();
  }, 3200);
}
