/** Scrolls only `container` (never the page) so that `el` is visible inside it. */
export function revealIn(container: Element | null | undefined, el: Element | null | undefined, axis: 'y' | 'x' = 'y') {
  if (!container || !el) return;
  const c = container.getBoundingClientRect(), r = el.getBoundingClientRect();
  if (axis === 'y') {
    if (r.top < c.top) container.scrollTop -= c.top - r.top + 8;
    else if (r.bottom > c.bottom) container.scrollTop += r.bottom - c.bottom + 8;
  } else {
    if (r.left < c.left) container.scrollLeft -= c.left - r.left + 16;
    else if (r.right > c.right) container.scrollLeft += r.right - c.right + 16;
  }
}
