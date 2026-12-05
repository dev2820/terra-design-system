export type SwipeDirection = "up" | "down" | "left" | "right";

export interface SwipeState {
  dragging: boolean;
  /** Locked direction of the current drag, `null` before the drag starts. */
  direction: SwipeDirection | null;
  /** Signed movement along the locked axis, in CSS pixels. */
  offset: { x: number; y: number };
}

export interface SwipeOptions {
  getDirections: () => readonly SwipeDirection[];
  /** Additional checks for the pointerdown target, such as interactive descendants. */
  canStart: (event: PointerEvent) => boolean;
  onChange: (state: SwipeState) => void;
  /** Called after the drag is reset, when the release passes the distance or velocity threshold. */
  onSwipe: (event: PointerEvent, direction: SwipeDirection) => void;
}

export interface Swipe {
  /** Starts tracking from a pointerdown that the element's own handlers did not prevent. */
  start(event: PointerEvent): void;
  /** Whether a click should be suppressed because a drag produced it. Consumes the flag. */
  consumeClick(event: MouseEvent): boolean;
  dispose(): void;
}

interface Drag {
  id: number;
  pointerType: string;
  x: number;
  y: number;
  width: number;
  height: number;
  direction: SwipeDirection | null;
  distance: number;
  velocity: number;
  time: number;
}

const DRAG_START_DISTANCE = 6;
const CLOSE_DISTANCE_RATIO = 0.25;
const CLOSE_VELOCITY = 0.7; // CSS pixels per millisecond.
const RECENT_MOVE_TIME = 100;
const IDLE: SwipeState = { dragging: false, direction: null, offset: { x: 0, y: 0 } };

const interactiveSelector =
  'a[href], area[href], button, input, select, textarea, label, summary, iframe, img, audio[controls], video[controls], [tabindex], [contenteditable]:not([contenteditable="false"]), [draggable="true"], [role="button"], [role="slider"], [role="switch"], [role="checkbox"], [role="radio"], [role="listbox"], [role="combobox"], [data-no-drag]';

const isVertical = (direction: SwipeDirection) => direction === "up" || direction === "down";
const signOf = (direction: SwipeDirection) => (direction === "up" || direction === "left" ? -1 : 1);

/**
 * Whether a pointerdown target inside `container` may start a swipe. Interactive
 * descendants keep their own input. Unless `handle` is set, scrollable areas keep
 * native scrolling and mouse presses on text keep selection.
 */
export function canStartSwipe(event: PointerEvent, container: Element, handle = false) {
  const target = event.target;
  if (!(target instanceof Element) || !container.contains(target)) return false;
  for (let element: Element | null = target; element; element = element.parentElement) {
    if (element !== container && element.matches(interactiveSelector)) return false;
    const style = getComputedStyle(element);
    if (
      !handle &&
      ((/(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight) ||
        (/(auto|scroll)/.test(style.overflowX) && element.scrollWidth > element.clientWidth))
    )
      return false;
    if (element === container) break;
  }
  return !(
    !handle &&
    event.pointerType === "mouse" &&
    getComputedStyle(target).userSelect !== "none" &&
    [...target.childNodes].some(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
    )
  );
}

/**
 * Tracks a single-pointer drag on `element` in the allowed directions and decides
 * whether its release dismisses: 25% of the element's size along the axis, or
 * 0.7px/ms within the last 100ms. The drag starts after 6px when the movement
 * along an allowed direction is positive and not smaller than the movement across it.
 */
export function createSwipe(element: HTMLElement, options: SwipeOptions): Swipe {
  const document = element.ownerDocument;
  let drag: Drag | null = null;
  let suppressClick = false;

  function reset() {
    const current = drag;
    drag = null;
    if (current && element.hasPointerCapture(current.id)) element.releasePointerCapture(current.id);
    if (current?.direction) options.onChange(IDLE);
  }

  function lockDirection(dx: number, dy: number) {
    for (const direction of options.getDirections()) {
      const vertical = isVertical(direction);
      const along = (vertical ? dy : dx) * signOf(direction);
      const across = Math.abs(vertical ? dx : dy);
      if (along > 0 && across <= along) return direction;
    }
    return null;
  }

  function move(x: number, y: number, time: number, event: Event) {
    const current = drag;
    if (!current) return;
    if (event.defaultPrevented) {
      reset();
      return;
    }
    const dx = x - current.x;
    const dy = y - current.y;
    if (!current.direction) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_START_DISTANCE) return;
      const direction = lockDirection(dx, dy);
      if (!direction) {
        reset();
        return;
      }
      current.direction = direction;
      suppressClick = true;
      if (event.isTrusted) element.setPointerCapture(current.id);
    }
    const direction = current.direction;
    const vertical = isVertical(direction);
    const distance = Math.max(0, (vertical ? dy : dx) * signOf(direction));
    const elapsed = time - current.time;
    if (elapsed > 0) current.velocity = (distance - current.distance) / elapsed;
    current.time = time;
    current.distance = distance;
    const signed = distance * signOf(direction);
    options.onChange({
      dragging: true,
      direction,
      offset: vertical ? { x: 0, y: signed } : { x: signed, y: 0 },
    });
    if (event.cancelable) event.preventDefault();
  }

  function handleMove(event: PointerEvent) {
    if (drag?.id === event.pointerId && event.pointerType !== "touch")
      move(event.clientX, event.clientY, event.timeStamp, event);
    else if (event.defaultPrevented) reset();
  }

  function handleUp(event: PointerEvent) {
    const current = drag;
    if (!current || current.id !== event.pointerId) return;
    const direction = current.direction;
    const size = direction && isVertical(direction) ? current.height : current.width;
    const recent = event.timeStamp - current.time < RECENT_MOVE_TIME;
    const swiped =
      !event.defaultPrevented &&
      direction !== null &&
      (current.distance >= size * CLOSE_DISTANCE_RATIO ||
        (current.distance >= DRAG_START_DISTANCE && recent && current.velocity >= CLOSE_VELOCITY));
    reset();
    if (swiped) options.onSwipe(event, direction);
  }

  function handleCancel(event: PointerEvent) {
    if (
      drag?.id === event.pointerId &&
      (event.type !== "lostpointercapture" || event.target === element)
    )
      reset();
  }

  function handleDown(event: PointerEvent) {
    if (drag && drag.id !== event.pointerId) reset();
  }

  function handleTouchMove(event: TouchEvent) {
    if (drag?.pointerType !== "touch") return;
    if (event.touches.length !== 1) {
      reset();
      return;
    }
    const touch = event.touches[0]!;
    move(touch.clientX, touch.clientY, event.timeStamp, event);
  }

  document.addEventListener("pointerdown", handleDown);
  document.addEventListener("pointermove", handleMove);
  document.addEventListener("pointerup", handleUp);
  document.addEventListener("pointercancel", handleCancel);
  element.addEventListener("lostpointercapture", handleCancel);
  // The element keeps touch-action:auto so descendants retain native scrolling.
  document.addEventListener("touchmove", handleTouchMove, { passive: false });
  document.defaultView?.addEventListener("blur", reset);

  return {
    start(event) {
      suppressClick = false;
      if (
        event.defaultPrevented ||
        !event.isPrimary ||
        event.button !== 0 ||
        drag ||
        options.getDirections().length === 0 ||
        !options.canStart(event)
      )
        return;
      const rect = element.getBoundingClientRect();
      drag = {
        id: event.pointerId,
        pointerType: event.pointerType,
        x: event.clientX,
        y: event.clientY,
        width: rect.width,
        height: rect.height,
        direction: null,
        distance: 0,
        velocity: 0,
        time: event.timeStamp,
      };
    },
    consumeClick(event) {
      if (!suppressClick || event.detail === 0) return false;
      suppressClick = false;
      return true;
    },
    dispose() {
      document.removeEventListener("pointerdown", handleDown);
      document.removeEventListener("pointermove", handleMove);
      document.removeEventListener("pointerup", handleUp);
      document.removeEventListener("pointercancel", handleCancel);
      element.removeEventListener("lostpointercapture", handleCancel);
      document.removeEventListener("touchmove", handleTouchMove);
      document.defaultView?.removeEventListener("blur", reset);
      reset();
    },
  };
}
