export type OutsidePressInteraction = "mouse" | "touch" | "pen" | "";

export interface OutsidePressOptions<Target> {
  /** Resolves what the press would dismiss when it starts. `null` ignores the press. */
  getTarget: (event: PointerEvent) => Target | null;
  /** Whether the event belongs to the target, for example its content or trigger. */
  isInside: (target: Target, event: Event) => boolean;
  onOutsidePress: (target: Target, event: MouseEvent, interaction: OutsidePressInteraction) => void;
}

interface PointerStart<Target> {
  target: Target;
  id: number;
  x: number;
  y: number;
  interaction: OutsidePressInteraction;
  released: boolean;
}

const MAX_PRESS_DISTANCE = 10;

function isScrollbarPress(event: PointerEvent) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  const rect = target.getBoundingClientRect();
  const style = getComputedStyle(target);
  const verticalScrollbar =
    target.offsetWidth -
    target.clientWidth -
    parseFloat(style.borderLeftWidth) -
    parseFloat(style.borderRightWidth);
  const horizontalScrollbar =
    target.offsetHeight -
    target.clientHeight -
    parseFloat(style.borderTopWidth) -
    parseFloat(style.borderBottomWidth);
  return (
    (verticalScrollbar > 0 &&
      (event.clientX < rect.left + target.clientLeft ||
        event.clientX >= rect.left + target.clientLeft + target.clientWidth)) ||
    (horizontalScrollbar > 0 && event.clientY >= rect.top + target.clientTop + target.clientHeight)
  );
}

/**
 * Detects a primary-button press that starts and ends outside the target without moving
 * more than 10px. Drags, scroll gestures, scrollbar presses, secondary buttons, cancelled
 * pointers and prevented events are not outside presses.
 */
export function createOutsidePress<Target>(
  document: Document,
  options: OutsidePressOptions<Target>,
) {
  let pointerStart: PointerStart<Target> | null = null;

  function handlePointerDown(event: PointerEvent) {
    pointerStart = null;
    if (event.defaultPrevented || event.button !== 0 || !event.isPrimary) return;
    const target = options.getTarget(event);
    if (target === null || options.isInside(target, event) || isScrollbarPress(event)) return;
    pointerStart = {
      target,
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      interaction: event.pointerType as OutsidePressInteraction,
      released: false,
    };
  }

  function handlePointerUp(event: PointerEvent) {
    if (!pointerStart) return;
    pointerStart.released =
      !event.defaultPrevented &&
      event.pointerId === pointerStart.id &&
      !options.isInside(pointerStart.target, event) &&
      Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) <=
        MAX_PRESS_DISTANCE;
  }

  function handleClick(event: MouseEvent) {
    const start = pointerStart;
    pointerStart = null;
    if (start?.released && !event.defaultPrevented && !options.isInside(start.target, event))
      options.onOutsidePress(start.target, event, start.interaction);
  }

  function handlePointerCancel() {
    pointerStart = null;
  }

  document.addEventListener("pointerdown", handlePointerDown);
  document.addEventListener("pointerup", handlePointerUp);
  document.addEventListener("pointercancel", handlePointerCancel);
  document.addEventListener("click", handleClick);

  return {
    /** Whether a press that may become an outside press is in progress. */
    isPressing() {
      return pointerStart !== null;
    },
    dispose() {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("pointercancel", handlePointerCancel);
      document.removeEventListener("click", handleClick);
      pointerStart = null;
    },
  };
}
