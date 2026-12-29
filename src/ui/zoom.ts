/** How much larger an element is drawn than its own CSS pixels (large screens zoom the page, see base.css). */
export function zoomOf(el: HTMLElement | null): number {
  const own = el?.offsetWidth ?? 0;
  return own > 0 ? el!.getBoundingClientRect().width / own || 1 : 1;
}
