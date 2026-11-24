export function isInHoverBridge(event: PointerEvent, trigger: HTMLElement, content: HTMLElement) {
  const anchor = trigger.getBoundingClientRect();
  const popup = content.getBoundingClientRect();

  const vertical = popup.top >= anchor.bottom || popup.bottom <= anchor.top;
  const forward = vertical ? popup.top >= anchor.bottom : popup.left >= anchor.right;

  const start = vertical
    ? forward
      ? anchor.bottom
      : anchor.top
    : forward
      ? anchor.right
      : anchor.left;
  const end = vertical ? (forward ? popup.top : popup.bottom) : forward ? popup.left : popup.right;
  const position = vertical ? event.clientY : event.clientX;
  const progress = (position - start) / (end - start);

  if (progress < 0 || progress > 1 || !Number.isFinite(progress)) return false;

  const first = vertical ? anchor.left : anchor.top;
  const last = vertical ? anchor.right : anchor.bottom;
  const nextFirst = vertical ? popup.left : popup.top;
  const nextLast = vertical ? popup.right : popup.bottom;
  const cross = vertical ? event.clientX : event.clientY;

  return (
    cross >= first + (nextFirst - first) * progress && cross <= last + (nextLast - last) * progress
  );
}
