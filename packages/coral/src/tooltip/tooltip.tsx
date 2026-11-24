"use client";

import * as React from "react";

import {
  createPartContext,
  isInHoverBridge,
  joinIds,
  useRender,
  type PropsWithRender,
} from "../core";
import { Portal as BasePortal, type PortalProps } from "../portal";
import {
  Positioner as BasePositioner,
  type PositionerPlacement,
  type PositionerProps,
} from "../positioner";

export interface TooltipChangeEventDetails {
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

export interface TooltipRootProps {
  children?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean, details: TooltipChangeEventDetails) => void;
  openDelay?: number;
  closeDelay?: number;
  disabled?: boolean;
}

interface TooltipContextValue {
  open: boolean;
  disabled: boolean;
  defaultContentId: string;
  contentId: string | undefined;
  setContentId: React.Dispatch<React.SetStateAction<string | undefined>>;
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
  dismiss: (event: Event, reason: TooltipChangeEventDetails["reason"]) => void;
}

const [TooltipContext, useTooltipContext] = createPartContext<TooltipContextValue>("Tooltip");
const openTooltips = new WeakMap<Document, Set<symbol>>();
const IME_PROCESS_KEY_CODE = 229;

export function Root(props: TooltipRootProps) {
  const {
    children,
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    openDelay = 400,
    closeDelay = 150,
    disabled = false,
  } = props;

  const [uncontrolledOpen, setOpen] = React.useState(defaultOpen);
  const [contentId, setContentId] = React.useState<string>();
  const defaultContentId = `${React.useId()}-tooltip`;
  const triggerRef = React.useRef<HTMLElement>(null);
  const positionerRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const [arrowElement, setArrowElement] = React.useState<HTMLDivElement | null>(null);
  const [placement, setPlacement] = React.useState<PositionerPlacement>({
    side: "top",
    align: "center",
    arrowStyle: {},
  });
  const hovered = React.useRef(false);
  const focused = React.useRef(false);
  const crossing = React.useRef(false);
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
    reason: TooltipChangeEventDetails["reason"],
  ) {
    if (
      nextOpen &&
      (disabled || !triggerRef.current?.isConnected || triggerRef.current.matches(":disabled"))
    )
      return false;
    if (nextOpen === open) return true;
    let canceled = false;
    const details: TooltipChangeEventDetails = {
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

  function startClosing(event: Event, reason: "pointer-leave" | "focus-outside") {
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

  const context: TooltipContextValue = {
    open,
    disabled,
    contentId,
    defaultContentId,
    setContentId,
    triggerRef,
    positionerRef,
    contentRef,
    placement,
    setPlacement,
    arrowElement,
    setArrowElement,
    enter(source, event) {
      hovered.current = true;
      crossing.current = false;
      clearTimeout(closeTimer.current);
      closeTimer.current = undefined;
      if (
        source === "content" ||
        disabled ||
        dismissed.current ||
        open ||
        openTimer.current !== undefined
      )
        return;
      openTimer.current = setTimeout(() => {
        openTimer.current = undefined;
        settings.current.requestOpen(true, event, "trigger-hover");
      }, openDelay);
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
      focused.current = true;
      clearTimers();
      crossing.current = false;
      if (!dismissed.current) requestOpen(true, event, "trigger-focus");
    },
    blur(event) {
      focused.current = false;
      startClosing(event, "focus-outside");
    },
    dismiss(event, reason) {
      clearTimers();
      crossing.current = false;
      if (requestOpen(false, event, reason)) dismissed.current = hovered.current || focused.current;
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
      dismissed.current = hovered.current || focused.current;
    }
    wasOpen.current = open;
    if (disabled) {
      hovered.current = false;
      focused.current = false;
      dismissed.current = false;
      if (openProp === undefined) setOpen(false);
    }
    return () => {
      clearTimers();
      crossing.current = false;
    };
  }, [open, disabled, openProp]);

  React.useEffect(() => {
    const document = triggerRef.current?.ownerDocument;
    if (!open || !document) return;
    const token = Symbol();
    const tooltips = openTooltips.get(document) ?? new Set<symbol>();
    openTooltips.set(document, tooltips);
    tooltips.add(token);

    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === IME_PROCESS_KEY_CODE ||
        event.key !== "Escape" ||
        [...tooltips].at(-1) !== token
      )
        return;
      event.preventDefault();
      settings.current.dismiss(event, "escape-key");
    }

    function handleOutside(event: PointerEvent) {
      const current = settings.current;
      if (
        !event.defaultPrevented &&
        !event.composedPath().includes(current.triggerRef.current!) &&
        !event.composedPath().includes(current.positionerRef.current!)
      )
        current.dismiss(event, "outside-press");
    }

    function handlePointerMove(event: PointerEvent) {
      if (!crossing.current || event.pointerType !== "mouse" || event.defaultPrevented) return;
      const current = settings.current;
      if (
        current.triggerRef.current &&
        current.contentRef.current &&
        isInHoverBridge(event, current.triggerRef.current, current.contentRef.current)
      )
        return;
      crossing.current = false;
      current.startClosing(event, "pointer-leave");
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("pointermove", handlePointerMove);

    return () => {
      tooltips.delete(token);
      if (!tooltips.size) openTooltips.delete(document);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("pointermove", handlePointerMove);
    };
  }, [open]);

  return <TooltipContext value={context}>{children}</TooltipContext>;
}

export interface TooltipTriggerProps extends PropsWithRender<React.ComponentProps<"button">> {}

export function Trigger(props: TooltipTriggerProps) {
  const { render, ...rest } = props;

  const tooltip = useTooltipContext("Trigger");

  return useRender({
    defaultTagName: "button",
    render,
    props: render ? rest : { ...rest, type: rest.type ?? "button" },
    internalProps: {
      ref: tooltip.triggerRef,
      "aria-describedby": joinIds(
        rest["aria-describedby"],
        (render?.props as React.ComponentProps<"button">)?.["aria-describedby"],
        tooltip.open ? tooltip.contentId : undefined,
      ),
      "data-open": tooltip.open ? "" : undefined,
      "data-disabled": tooltip.disabled ? "" : undefined,
      onPointerEnter(event: React.PointerEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.pointerType === "mouse")
          tooltip.enter("trigger", event.nativeEvent);
      },
      onPointerLeave(event: React.PointerEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.pointerType === "mouse")
          tooltip.leave(event.nativeEvent);
      },
      onFocus(event: React.FocusEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.currentTarget.matches(":focus-visible"))
          tooltip.focus(event.nativeEvent);
      },
      onBlur(event: React.FocusEvent<HTMLElement>) {
        if (!event.defaultPrevented) tooltip.blur(event.nativeEvent);
      },
      onPointerDown(event: React.PointerEvent<HTMLElement>) {
        if (!event.defaultPrevented) tooltip.dismiss(event.nativeEvent, "trigger-press");
      },
      onClick(event: React.MouseEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.detail === 0)
          tooltip.dismiss(event.nativeEvent, "trigger-press");
      },
      onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
        if (
          !event.defaultPrevented &&
          !tooltip.open &&
          !event.nativeEvent.isComposing &&
          event.keyCode !== IME_PROCESS_KEY_CODE &&
          event.key === "Escape"
        )
          tooltip.dismiss(event.nativeEvent, "escape-key");
      },
    },
  });
}

export interface TooltipPortalProps extends PortalProps {}

export function Portal(props: TooltipPortalProps) {
  return useTooltipContext("Portal").open ? <BasePortal {...props} /> : null;
}

export interface TooltipPositionerProps extends Omit<
  PositionerProps,
  "open" | "anchorRef" | "arrowElement" | "onPlacementChange"
> {}

export function Positioner(props: TooltipPositionerProps) {
  const {
    side = "top",
    align = "center",
    sideOffset = 0,
    collisionPadding = 8,
    render,
    ...rest
  } = props;

  const tooltip = useTooltipContext("Positioner");
  const handlePlacementChange = React.useCallback(
    (placement: PositionerPlacement | null) => {
      if (placement) tooltip.setPlacement(placement);
    },
    [tooltip.setPlacement],
  );

  const element = useRender({
    defaultTagName: "div",
    render,
    props: rest,
    defaultProps: { style: { pointerEvents: "none" } },
    internalProps: { ref: tooltip.positionerRef },
  });

  return (
    <BasePositioner
      open={tooltip.open}
      anchorRef={tooltip.triggerRef}
      side={side}
      align={align}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      arrowElement={tooltip.arrowElement}
      onPlacementChange={handlePlacementChange}
      render={element}
    />
  );
}

export interface TooltipContentProps extends PropsWithRender<
  Omit<React.ComponentProps<"div">, "role" | "tabIndex">
> {}

export function Content(props: TooltipContentProps) {
  const { render, ...rest } = props;

  const tooltip = useTooltipContext("Content");
  const id =
    rest.id ?? (render?.props as React.ComponentProps<"div">)?.id ?? tooltip.defaultContentId;

  React.useLayoutEffect(() => {
    if (!tooltip.open || !tooltip.contentRef.current) return;
    tooltip.setContentId(id);
    return () => tooltip.setContentId(undefined);
  }, [tooltip.open, tooltip.contentRef, tooltip.setContentId, id]);

  const element = useRender({
    defaultTagName: "div",
    render,
    props: rest,
    defaultProps: { style: { pointerEvents: "auto" } },
    internalProps: {
      id,
      ref: tooltip.contentRef,
      role: "tooltip",
      tabIndex: undefined,
      "data-open": tooltip.open ? "" : undefined,
      "data-side": tooltip.placement.side,
      "data-align": tooltip.placement.align,
      onPointerEnter(event: React.PointerEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.pointerType === "mouse")
          tooltip.enter("content", event.nativeEvent);
      },
      onPointerLeave(event: React.PointerEvent<HTMLElement>) {
        if (!event.defaultPrevented && event.pointerType === "mouse")
          tooltip.leave(event.nativeEvent);
      },
    },
  });

  return tooltip.open ? element : null;
}

export interface TooltipArrowProps extends PropsWithRender<
  Omit<React.ComponentProps<"div">, "aria-hidden">
> {}

export function Arrow(props: TooltipArrowProps) {
  const { render, ...rest } = props;

  const tooltip = useTooltipContext("Arrow");

  return useRender({
    defaultTagName: "div",
    render,
    props: rest,
    internalProps: {
      ref: tooltip.setArrowElement,
      "aria-hidden": true,
      "data-side": tooltip.placement.side,
      style: { position: "absolute", pointerEvents: "none", ...tooltip.placement.arrowStyle },
    },
  });
}
