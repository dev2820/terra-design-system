"use client";

import * as React from "react";

import { createPartContext, useRender, type PropsWithRender } from "../core";
import { Dialog, type DialogChangeEventDetails, type DialogContentProps } from "../dialog";
import { useDialogContext } from "../dialog/dialog-context";

export {
  Backdrop,
  Body,
  Close,
  Description,
  Footer,
  Header,
  Portal,
  Positioner,
  Title,
  Trigger,
} from "../dialog/dialog";

export type {
  DialogBackdropProps as DrawerBackdropProps,
  DialogBodyProps as DrawerBodyProps,
  DialogCloseProps as DrawerCloseProps,
  DialogDescriptionProps as DrawerDescriptionProps,
  DialogFocusTarget as DrawerFocusTarget,
  DialogFooterProps as DrawerFooterProps,
  DialogHeaderProps as DrawerHeaderProps,
  DialogInteractionType as DrawerInteractionType,
  DialogPortalProps as DrawerPortalProps,
  DialogPositionerProps as DrawerPositionerProps,
  DialogTitleProps as DrawerTitleProps,
  DialogTriggerProps as DrawerTriggerProps,
} from "../dialog";

export type DrawerSwipeDirection = "up" | "down" | "left" | "right";

export interface DrawerChangeEventDetails extends Omit<DialogChangeEventDetails, "reason"> {
  readonly reason: DialogChangeEventDetails["reason"] | "swipe";
}

export interface DrawerRootProps {
  children?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  modal?: boolean;
  swipeDirection?: DrawerSwipeDirection;
  onOpenChange?: (open: boolean, details: DrawerChangeEventDetails) => void;
}

interface DrawerContextValue {
  open: boolean;
  swipeDirection: DrawerSwipeDirection;
  requestClose: (event: PointerEvent, trigger: HTMLElement | null) => void;
}

const [DrawerContext, useDrawerContext] = createPartContext<DrawerContextValue>("Drawer");
const DRAG_START_DISTANCE = 6;
const CLOSE_DISTANCE_RATIO = 0.25;
const CLOSE_VELOCITY = 0.7; // CSS pixels per millisecond.
const interactiveSelector =
  'a[href], area[href], button, input, select, textarea, label, summary, iframe, img, audio[controls], video[controls], [tabindex], [contenteditable]:not([contenteditable="false"]), [draggable="true"], [role="button"], [role="slider"], [role="switch"], [role="checkbox"], [role="radio"], [role="listbox"], [role="combobox"], [data-no-drag]';

export function Root(props: DrawerRootProps) {
  const {
    children,
    open: openProp,
    defaultOpen = false,
    modal = true,
    swipeDirection = "down",
    onOpenChange,
  } = props;

  const [uncontrolledOpen, setOpen] = React.useState(defaultOpen);
  const open = openProp ?? uncontrolledOpen;

  function changeOpen(nextOpen: boolean, details: DrawerChangeEventDetails) {
    onOpenChange?.(nextOpen, details);
    if (!details.isCanceled && openProp === undefined) setOpen(nextOpen);
  }

  return (
    <DrawerContext
      value={{
        open,
        swipeDirection,
        requestClose(event, trigger) {
          if (!open) return;
          let canceled = false;
          changeOpen(false, {
            reason: "swipe",
            event,
            trigger,
            get isCanceled() {
              return canceled;
            },
            cancel() {
              canceled = true;
            },
          });
        },
      }}
    >
      <Dialog.Root open={open} modal={modal} onOpenChange={changeOpen}>
        {children}
      </Dialog.Root>
    </DrawerContext>
  );
}

function canStartDrag(event: PointerEvent, content: HTMLElement, draggable: boolean) {
  const target = event.target;
  if (
    !(target instanceof Element) ||
    target.closest('[role="dialog"]') !== content ||
    content.closest("[inert]")
  )
    return false;
  const grabber = target.closest("[data-drawer-grabber]");
  if (!draggable && !grabber) return false;
  for (let element: Element | null = target; element; element = element.parentElement) {
    if (element !== content && element.matches(interactiveSelector)) return false;
    const style = getComputedStyle(element);
    if (
      !grabber &&
      ((/(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight) ||
        (/(auto|scroll)/.test(style.overflowX) && element.scrollWidth > element.clientWidth))
    )
      return false;
    if (element === content) break;
  }
  if (
    !grabber &&
    event.pointerType === "mouse" &&
    getComputedStyle(target).userSelect !== "none" &&
    [...target.childNodes].some(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
    )
  )
    return false;
  return true;
}

interface Drag {
  id: number;
  pointerType: string;
  x: number;
  y: number;
  size: number;
  active: boolean;
  distance: number;
  velocity: number;
  time: number;
}

export interface DrawerContentProps extends DialogContentProps {
  draggable?: boolean;
}

export function Content(props: DrawerContentProps) {
  const { draggable = true, initialFocus, finalFocus, render, ...rest } = props;

  const drawer = useDrawerContext("Content");
  const dialog = useDialogContext("Content");
  const contentRef = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<Drag | null>(null);
  const [distance, setDistance] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const suppressClick = React.useRef(false);
  const vertical = drawer.swipeDirection === "up" || drawer.swipeDirection === "down";
  const sign = drawer.swipeDirection === "up" || drawer.swipeDirection === "left" ? -1 : 1;
  const settings = React.useRef({ drawer, dialog, vertical, sign });

  React.useLayoutEffect(() => {
    settings.current = { drawer, dialog, vertical, sign };
  });

  React.useLayoutEffect(() => {
    const content = contentRef.current;
    if (!drawer.open || !content) return;
    const document = content.ownerDocument;

    function reset() {
      const current = drag.current;
      drag.current = null;
      if (current && content!.hasPointerCapture(current.id))
        content!.releasePointerCapture(current.id);
      setDistance(0);
      setDragging(false);
    }

    function move(x: number, y: number, time: number, event: Event) {
      const current = drag.current;
      if (!current) return;
      if (event.defaultPrevented) {
        reset();
        return;
      }
      const axis = settings.current;
      const along = ((axis.vertical ? y : x) - (axis.vertical ? current.y : current.x)) * axis.sign;
      const across = Math.abs((axis.vertical ? x : y) - (axis.vertical ? current.x : current.y));
      if (!current.active) {
        if (Math.max(Math.abs(along), across) < DRAG_START_DISTANCE) return;
        if (along <= 0 || across > along) {
          reset();
          return;
        }
        current.active = true;
        suppressClick.current = true;
        setDragging(true);
        if (event.isTrusted) content!.setPointerCapture(current.id);
      }
      const nextDistance = Math.max(0, along);
      const elapsed = time - current.time;
      if (elapsed > 0) current.velocity = (nextDistance - current.distance) / elapsed;
      current.time = time;
      current.distance = nextDistance;
      setDistance(nextDistance);
      if (event.cancelable) event.preventDefault();
    }

    function handleMove(event: PointerEvent) {
      if (drag.current?.id === event.pointerId && event.pointerType !== "touch")
        move(event.clientX, event.clientY, event.timeStamp, event);
      else if (event.defaultPrevented) reset();
    }

    function handleUp(event: PointerEvent) {
      const current = drag.current;
      if (!current || current.id !== event.pointerId) return;
      const recent = event.timeStamp - current.time < 100;
      const close =
        !event.defaultPrevented &&
        current.active &&
        (current.distance >= current.size * CLOSE_DISTANCE_RATIO ||
          (current.distance >= DRAG_START_DISTANCE &&
            recent &&
            current.velocity >= CLOSE_VELOCITY));
      reset();
      if (close) {
        const latest = settings.current;
        latest.dialog.closeInteractionRef.current =
          event.pointerType as typeof latest.dialog.closeInteractionRef.current;
        latest.drawer.requestClose(event, latest.dialog.triggerRef.current);
      }
    }

    function handleCancel(event: PointerEvent) {
      if (
        drag.current?.id === event.pointerId &&
        (event.type !== "lostpointercapture" || event.target === content)
      )
        reset();
    }

    function handleDown(event: PointerEvent) {
      if (drag.current && drag.current.id !== event.pointerId) reset();
    }

    function handleTouchMove(event: TouchEvent) {
      if (drag.current?.pointerType !== "touch") return;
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
    content.addEventListener("lostpointercapture", handleCancel);
    // Content keeps touch-action:auto so descendants retain native scrolling.
    document.addEventListener("touchmove", handleTouchMove, { passive: false });
    document.defaultView?.addEventListener("blur", reset);
    return () => {
      document.removeEventListener("pointerdown", handleDown);
      document.removeEventListener("pointermove", handleMove);
      document.removeEventListener("pointerup", handleUp);
      document.removeEventListener("pointercancel", handleCancel);
      content.removeEventListener("lostpointercapture", handleCancel);
      document.removeEventListener("touchmove", handleTouchMove);
      document.defaultView?.removeEventListener("blur", reset);
      reset();
    };
  }, [drawer.open, drawer.swipeDirection, draggable]);

  const element = useRender({
    defaultTagName: "div",
    render,
    props: rest,
    internalProps: {
      ref: contentRef,
      "data-drawer-content": "",
      "data-swipe-direction": drawer.swipeDirection,
      "data-dragging": dragging ? "" : undefined,
      style: {
        "--drawer-swipe-offset": `${distance * sign}px`,
        translate: vertical ? "0 var(--drawer-swipe-offset)" : "var(--drawer-swipe-offset) 0",
        ...(dragging ? { userSelect: "none" } : {}),
      },
      onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
        suppressClick.current = false;
        if (
          event.defaultPrevented ||
          !event.isPrimary ||
          event.button !== 0 ||
          drag.current ||
          !canStartDrag(event.nativeEvent, event.currentTarget, draggable)
        )
          return;
        const rect = event.currentTarget.getBoundingClientRect();
        drag.current = {
          id: event.pointerId,
          pointerType: event.pointerType,
          x: event.clientX,
          y: event.clientY,
          size: vertical ? rect.height : rect.width,
          active: false,
          distance: 0,
          velocity: 0,
          time: event.timeStamp,
        };
      },
      onClickCapture(event: React.MouseEvent<HTMLDivElement>) {
        if (suppressClick.current && event.detail !== 0) {
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      },
    },
  });
  return (
    <Dialog.Content
      {...(initialFocus !== undefined ? { initialFocus } : {})}
      {...(finalFocus !== undefined ? { finalFocus } : {})}
      render={element}
    />
  );
}

export interface DrawerGrabberProps extends PropsWithRender<React.ComponentProps<"div">> {}

export function Grabber(props: DrawerGrabberProps) {
  const { render, ...rest } = props;

  const drawer = useDrawerContext("Grabber");
  return useRender({
    defaultTagName: "div",
    render,
    props: rest,
    internalProps: {
      "data-drawer-grabber": "",
      "data-swipe-direction": drawer.swipeDirection,
      style: { touchAction: "none", userSelect: "none" },
    },
  });
}

export interface DrawerGrabberIndicatorProps extends PropsWithRender<
  Omit<React.ComponentProps<"div">, "aria-hidden">
> {}

export function GrabberIndicator(props: DrawerGrabberIndicatorProps) {
  const { render, ...rest } = props;

  useDrawerContext("GrabberIndicator");
  return useRender({
    defaultTagName: "div",
    render,
    props: rest,
    internalProps: { "aria-hidden": true },
  });
}
