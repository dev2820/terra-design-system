"use client";

import * as React from "react";

import {
  createFocusRestoration,
  createPartContext,
  useRender,
  type PropsWithRender,
} from "../core";
import { Portal as BasePortal, type PortalProps } from "../portal";
import {
  Positioner as BasePositioner,
  type PositionerPlacement,
  type PositionerProps,
} from "../positioner";

export interface PreviewCardChangeEventDetails {
  readonly reason:
    | "trigger-hover"
    | "trigger-focus"
    | "pointer-leave"
    | "focus-outside"
    | "trigger-press"
    | "outside-press"
    | "escape-key";
  readonly event: Event;
  readonly trigger: HTMLElement | null;
  readonly isCanceled: boolean;
  cancel: () => void;
}

export interface PreviewCardRootProps {
  children?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean, details: PreviewCardChangeEventDetails) => void;
  openDelay?: number;
  closeDelay?: number;
  disabled?: boolean;
}

interface PreviewCardContextValue {
  open: boolean;
  disabled: boolean;
  triggerRef: React.RefObject<HTMLElement | null>;
  positionerRef: React.RefObject<HTMLDivElement | null>;
  contentRef: React.RefObject<HTMLDivElement | null>;
  placement: PositionerPlacement;
  setPlacement: React.Dispatch<React.SetStateAction<PositionerPlacement>>;
  arrowElement: HTMLDivElement | null;
  setArrowElement: React.Dispatch<React.SetStateAction<HTMLDivElement | null>>;
  enter: (source: "trigger" | "content", event: PointerEvent) => void;
  leave: (event: PointerEvent) => void;
  focus: (event: FocusEvent) => void;
  blur: (event: FocusEvent) => void;
  dismiss: (event: Event, reason: PreviewCardChangeEventDetails["reason"]) => void;
}

const [PreviewCardContext, usePreviewCardContext] =
  createPartContext<PreviewCardContextValue>("PreviewCard");
const openCards = new WeakMap<Document, Set<symbol>>();
const IME_PROCESS_KEY_CODE = 229;

function isInHoverBridge(event: PointerEvent, trigger: HTMLElement, content: HTMLElement) {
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

export function Root(props: PreviewCardRootProps) {
  const {
    children,
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    openDelay = 600,
    closeDelay = 300,
    disabled = false,
  } = props;

  const [uncontrolledOpen, setOpen] = React.useState(defaultOpen);
  const [arrowElement, setArrowElement] = React.useState<HTMLDivElement | null>(null);
  const [placement, setPlacement] = React.useState<PositionerPlacement>({
    side: "bottom",
    align: "center",
    arrowStyle: {},
  });
  const triggerRef = React.useRef<HTMLElement>(null);
  const positionerRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const hovered = React.useRef(false);
  const focused = React.useRef<FocusEvent | null>(null);
  const crossing = React.useRef(false);
  const pointerTarget = React.useRef<EventTarget | null>(null);
  const dismissed = React.useRef(false);
  const openTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const open = !disabled && (openProp ?? uncontrolledOpen);
  const wasOpen = React.useRef(open);

  function clearTimers() {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
    openTimer.current = undefined;
    closeTimer.current = undefined;
  }

  function requestOpen(
    nextOpen: boolean,
    event: Event,
    reason: PreviewCardChangeEventDetails["reason"],
  ) {
    if (
      nextOpen &&
      (disabled || !triggerRef.current?.isConnected || triggerRef.current.matches(":disabled"))
    )
      return false;
    if (nextOpen === open) return true;
    let canceled = false;
    const details: PreviewCardChangeEventDetails = {
      reason,
      event,
      trigger: triggerRef.current,
      get isCanceled() {
        return canceled;
      },
      cancel() {
        canceled = true;
      },
    };
    onOpenChange?.(nextOpen, details);
    if (canceled) return false;
    if (openProp === undefined) setOpen(nextOpen);
    return true;
  }

  function startOpening(event: Event, reason: "trigger-hover" | "trigger-focus") {
    clearTimeout(closeTimer.current);
    closeTimer.current = undefined;
    crossing.current = false;
    if (disabled || dismissed.current || open || openTimer.current !== undefined) return;
    openTimer.current = setTimeout(() => {
      openTimer.current = undefined;
      settings.current.requestOpen(true, event, reason);
    }, openDelay);
  }

  function startClosing(event: Event, reason: "pointer-leave" | "focus-outside") {
    if (focused.current?.target instanceof Node && !focused.current.target.isConnected)
      focused.current = null;
    if (hovered.current || focused.current) return;
    dismissed.current = false;
    clearTimeout(openTimer.current);
    openTimer.current = undefined;
    if (!open || closeTimer.current !== undefined) return;
    closeTimer.current = setTimeout(() => {
      closeTimer.current = undefined;
      settings.current.requestOpen(false, event, reason);
    }, closeDelay);
  }

  function dismiss(event: Event, reason: PreviewCardChangeEventDetails["reason"]) {
    clearTimers();
    crossing.current = false;
    if (requestOpen(false, event, reason)) dismissed.current = hovered.current || !!focused.current;
  }

  const context: PreviewCardContextValue = {
    open,
    disabled,
    triggerRef,
    positionerRef,
    contentRef,
    placement,
    setPlacement,
    arrowElement,
    setArrowElement,
    dismiss,
    enter(source, event) {
      hovered.current = true;
      if (source === "trigger") startOpening(event, "trigger-hover");
      else {
        crossing.current = false;
        clearTimeout(closeTimer.current);
        closeTimer.current = undefined;
      }
    },
    leave(event) {
      const target = event.relatedTarget;
      if (
        target instanceof Node &&
        (triggerRef.current?.contains(target) || contentRef.current?.contains(target))
      )
        return;
      hovered.current = false;
      if (
        open &&
        triggerRef.current &&
        contentRef.current &&
        isInHoverBridge(event, triggerRef.current, contentRef.current)
      ) {
        crossing.current = true;
        return;
      }
      startClosing(event, "pointer-leave");
    },
    focus(event) {
      focused.current = event;
      startOpening(event, "trigger-focus");
    },
    blur(event) {
      const target = event.relatedTarget;
      if (
        target instanceof Node &&
        (triggerRef.current?.contains(target) || contentRef.current?.contains(target))
      )
        return;
      focused.current = null;
      startClosing(event, "focus-outside");
    },
  };
  const settings = React.useRef({ ...context, requestOpen, startClosing });

  React.useLayoutEffect(() => {
    settings.current = { ...context, requestOpen, startClosing };
  });

  React.useLayoutEffect(() => {
    if (wasOpen.current && !open) {
      clearTimers();
      hovered.current = triggerRef.current?.matches(":hover") ?? false;
      dismissed.current = hovered.current || !!focused.current;
    }
    wasOpen.current = open;
    if (disabled) {
      hovered.current = false;
      focused.current = null;
      dismissed.current = false;
      if (openProp === undefined) setOpen(false);
    }
    return () => {
      clearTimers();
      crossing.current = false;
    };
  }, [open, disabled, openProp]);

  React.useEffect(() => {
    // StrictMode replays effects while the initially focused link stays focused.
    if (focused.current) startOpening(focused.current, "trigger-focus");
    return clearTimers;
  }, []);

  React.useEffect(() => {
    const document = triggerRef.current?.ownerDocument;
    if (!open || !document) return;
    const token = Symbol();
    const cards = openCards.get(document) ?? new Set<symbol>();
    openCards.set(document, cards);
    cards.add(token);
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === IME_PROCESS_KEY_CODE ||
        event.key !== "Escape" ||
        [...cards].at(-1) !== token
      )
        return;
      event.preventDefault();
      settings.current.dismiss(event, "escape-key");
    }
    function handleOutside(event: PointerEvent) {
      const current = settings.current;
      if (event.pointerType === "mouse") pointerTarget.current = event.target;
      if (
        event.defaultPrevented ||
        event.composedPath().includes(current.triggerRef.current!) ||
        event.composedPath().includes(current.positionerRef.current!)
      )
        return;
      current.dismiss(event, "outside-press");
    }
    function handlePointerMove(event: PointerEvent) {
      const current = settings.current;
      if (event.pointerType !== "mouse") return;
      const previousTarget = pointerTarget.current;
      pointerTarget.current = event.target;
      if (event.defaultPrevented) return;
      const trigger = current.triggerRef.current;
      const content = current.contentRef.current;
      // Removing the hovered child can skip React's synthesized pointerleave.
      if (previousTarget instanceof Node && !previousTarget.isConnected) {
        const path = event.composedPath();
        if (path.includes(trigger!) || path.includes(content!)) {
          current.enter(path.includes(trigger!) ? "trigger" : "content", event);
          return;
        }
        hovered.current = false;
        crossing.current = true;
      }
      if (!crossing.current) return;
      if (trigger && content && isInHoverBridge(event, trigger, content)) return;
      crossing.current = false;
      current.startClosing(event, "pointer-leave");
    }
    function handleFocus(event: FocusEvent) {
      if (
        !event.defaultPrevented &&
        focused.current?.target instanceof Node &&
        !focused.current.target.isConnected
      )
        settings.current.blur(event);
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("focusin", handleFocus);
    return () => {
      cards.delete(token);
      if (!cards.size) openCards.delete(document);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("focusin", handleFocus);
    };
  }, [open]);

  return <PreviewCardContext value={context}>{children}</PreviewCardContext>;
}

export interface PreviewCardTriggerProps extends PropsWithRender<React.ComponentProps<"a">> {}

export function Trigger(props: PreviewCardTriggerProps) {
  const { render, ...rest } = props;

  const preview = usePreviewCardContext("Trigger");
  return useRender({
    defaultTagName: "a",
    render,
    props: rest,
    internalProps: {
      ref: preview.triggerRef,
      "data-open": preview.open ? "" : undefined,
      "data-disabled": preview.disabled ? "" : undefined,
      onPointerEnter(event: React.PointerEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.pointerType === "mouse")
          preview.enter("trigger", event.nativeEvent);
      },
      onPointerLeave(event: React.PointerEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.pointerType === "mouse")
          preview.leave(event.nativeEvent);
      },
      onFocus(event: React.FocusEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.currentTarget.matches(":focus-visible"))
          preview.focus(event.nativeEvent);
      },
      onBlur(event: React.FocusEvent<HTMLElement>) {
        if (!event.defaultPrevented) preview.blur(event.nativeEvent);
      },
      onClick(event: React.MouseEvent<HTMLElement>) {
        if (!event.defaultPrevented) preview.dismiss(event.nativeEvent, "trigger-press");
      },
    },
  });
}

export interface PreviewCardPortalProps extends PortalProps {}

export function Portal(props: PreviewCardPortalProps) {
  return usePreviewCardContext("Portal").open ? <BasePortal {...props} /> : null;
}

export interface PreviewCardPositionerProps extends Omit<
  PositionerProps,
  "open" | "anchorRef" | "arrowElement" | "onPlacementChange"
> {}

export function Positioner(props: PreviewCardPositionerProps) {
  const {
    side = "bottom",
    align = "center",
    sideOffset = 0,
    collisionPadding = 8,
    render,
    ...rest
  } = props;

  const preview = usePreviewCardContext("Positioner");
  const handlePlacementChange = React.useCallback(
    (placement: PositionerPlacement | null) => {
      if (placement) preview.setPlacement(placement);
    },
    [preview.setPlacement],
  );
  const element = useRender({
    defaultTagName: "div",
    render,
    props: rest,
    defaultProps: { style: { pointerEvents: "none" } },
    internalProps: { ref: preview.positionerRef },
  });
  return (
    <BasePositioner
      open={preview.open}
      anchorRef={preview.triggerRef}
      side={side}
      align={align}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      arrowElement={preview.arrowElement}
      onPlacementChange={handlePlacementChange}
      render={element}
    />
  );
}

export interface PreviewCardContentProps extends PropsWithRender<
  Omit<React.ComponentProps<"div">, "tabIndex">
> {}

export function Content(props: PreviewCardContentProps) {
  const { render, ...rest } = props;

  const preview = usePreviewCardContext("Content");
  const { open, contentRef, triggerRef } = preview;

  React.useLayoutEffect(() => {
    const content = contentRef.current;
    if (!open || !content) return;
    const document = content.ownerDocument;
    const restoreFocus = createFocusRestoration(content);
    return () => {
      const hadFocus = content.contains(document.activeElement);
      if (!hadFocus) return;
      queueMicrotask(() => {
        if (content.isConnected) return;
        const active = document.activeElement;
        if (active && active !== document.body && !content.contains(active)) return;
        restoreFocus(true, triggerRef.current);
      });
    };
  }, [open, contentRef, triggerRef]);

  const element = useRender({
    defaultTagName: "div",
    render,
    props: rest,
    defaultProps: { style: { pointerEvents: "auto" } },
    internalProps: {
      ref: preview.contentRef,
      tabIndex: -1,
      "data-open": preview.open ? "" : undefined,
      "data-side": preview.placement.side,
      "data-align": preview.placement.align,
      onFocus(event: React.FocusEvent<HTMLElement>) {
        if (!event.defaultPrevented) preview.focus(event.nativeEvent);
      },
      onBlur(event: React.FocusEvent<HTMLElement>) {
        if (!event.defaultPrevented) preview.blur(event.nativeEvent);
      },
      onPointerEnter(event: React.PointerEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.pointerType === "mouse")
          preview.enter("content", event.nativeEvent);
      },
      onPointerLeave(event: React.PointerEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.pointerType === "mouse")
          preview.leave(event.nativeEvent);
      },
    },
  });
  return preview.open ? element : null;
}

export interface PreviewCardArrowProps extends PropsWithRender<
  Omit<React.ComponentProps<"div">, "aria-hidden">
> {}

export function Arrow(props: PreviewCardArrowProps) {
  const { render, ...rest } = props;

  const preview = usePreviewCardContext("Arrow");
  return useRender({
    defaultTagName: "div",
    render,
    props: rest,
    internalProps: {
      ref: preview.setArrowElement,
      "aria-hidden": true,
      "data-side": preview.placement.side,
      style: { position: "absolute", pointerEvents: "none", ...preview.placement.arrowStyle },
    },
  });
}
