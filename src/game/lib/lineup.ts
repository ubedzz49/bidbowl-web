export function toggle(order: number[], id: number, size: number): number[] {
  if (order.includes(id)) return order.filter((x) => x !== id);
  return order.length >= size ? order : [...order, id];
}

export function move(order: number[], from: number, to: number): number[] {
  if (from === to || from < 0 || from >= order.length) return order;
  const next = [...order];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(order.length - 1, to)), 0, item!);
  return next;
}
