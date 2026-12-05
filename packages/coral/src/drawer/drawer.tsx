"use client";

import * as React from "react";

import {
  canStartSwipe,
  createPartContext,
  createSwipe,
  useRender,
  type PropsWithRender,
  type Swipe,
} from "../core";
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
  return canStartSwipe(event, content, grabber !== null);
}

export interface DrawerContentProps extends DialogContentProps {
  draggable?: boolean;
}

export function Content(props: DrawerContentProps) {
  const { draggable = true, initialFocus, finalFocus, render, ...rest } = props;

  const drawer = useDrawerContext("Content");
  const dialog = useDialogContext("Content");
  const contentRef = React.useRef<HTMLDivElement>(null);
  const swipe = React.useRef<Swipe | null>(null);
  const [distance, setDistance] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const vertical = drawer.swipeDirection === "up" || drawer.swipeDirection === "down";
  const sign = drawer.swipeDirection === "up" || drawer.swipeDirection === "left" ? -1 : 1;
  const settings = React.useRef({ drawer, dialog, draggable });

  React.useLayoutEffect(() => {
    settings.current = { drawer, dialog, draggable };
  });

  React.useLayoutEffect(() => {
    const content = contentRef.current;
    if (!drawer.open || !content) return;
    const instance = createSwipe(content, {
      getDirections: () => [settings.current.drawer.swipeDirection],
      canStart: (event) => canStartDrag(event, content, settings.current.draggable),
      onChange(state) {
        setDistance(Math.abs(state.offset.x + state.offset.y));
        setDragging(state.dragging);
      },
      onSwipe(event) {
        const latest = settings.current;
        latest.dialog.closeInteractionRef.current =
          event.pointerType as typeof latest.dialog.closeInteractionRef.current;
        latest.drawer.requestClose(event, latest.dialog.triggerRef.current);
      },
    });
    swipe.current = instance;
    return () => {
      swipe.current = null;
      instance.dispose();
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
        swipe.current?.start(event.nativeEvent);
      },
      onClickCapture(event: React.MouseEvent<HTMLDivElement>) {
        if (swipe.current?.consumeClick(event.nativeEvent)) {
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
