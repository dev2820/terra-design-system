"use client";

import * as React from "react";

import {
  canStartSwipe,
  createPartContext,
  createSwipe,
  focusElement,
  useRender,
  visuallyHiddenStyle,
  type PropsWithRender,
  type SwipeDirection,
  type SwipeState,
} from "../core";
import {
  getToasterStore,
  type ToastCloseReason,
  type ToastObject,
  type Toaster,
  type ToasterStore,
} from "./toaster";

export { createToaster } from "./toaster";

export type ToastSwipeDirection = SwipeDirection;

const ANNOUNCEMENT_TIME = 1000;
const focusableSelector =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ProviderContextValue {
  store: ToasterStore;
}

const [ProviderContext, useProviderContext] = createPartContext<ProviderContextValue>(
  "Toast",
  "Provider",
);

export interface ToastProviderProps {
  toaster: Toaster;
  children?: React.ReactNode;
}

export function Provider(props: ToastProviderProps) {
  const { toaster, children } = props;
  const store = getToasterStore(toaster);
  const value = React.useMemo(() => ({ store }), [store]);
  return <ProviderContext value={value}>{children}</ProviderContext>;
}

interface ToastLayout {
  index: number;
  offset: number;
}

interface ViewportContextValue {
  paused: boolean;
  viewportRef: React.RefObject<HTMLElement | null>;
  previousFocusRef: React.RefObject<HTMLElement | null>;
  getLayout(id: string): ToastLayout;
  setHeight(id: string, height: number | undefined): void;
  announce(text: string, priority: ToastObject["priority"]): void;
}

const [ViewportContext, useViewportContext] = createPartContext<ViewportContextValue>(
  "Toast",
  "Viewport",
);

export interface ToastViewportProps extends PropsWithRender<
  Omit<React.ComponentProps<"section">, "children">
> {
  children: (toast: ToastObject) => React.ReactNode;
}

export function Viewport(props: ToastViewportProps) {
  const { children, render, ...rest } = props;

  const { store } = useProviderContext("Viewport");
  const toasts = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const viewportRef = React.useRef<HTMLElement>(null);
  const politeRef = React.useRef<HTMLDivElement>(null);
  const assertiveRef = React.useRef<HTMLDivElement>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const timers = React.useRef(new Set<ReturnType<typeof setTimeout>>());
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [documentHidden, setDocumentHidden] = React.useState(false);
  const [windowBlurred, setWindowBlurred] = React.useState(false);
  const [heights, setHeights] = React.useState<Readonly<Record<string, number>>>({});

  React.useEffect(() => {
    const document = viewportRef.current?.ownerDocument;
    const window = document?.defaultView;
    if (!document || !window) return;
    const pending = timers.current;
    const handleVisibility = () => setDocumentHidden(document.visibilityState === "hidden");
    const handleBlur = () => setWindowBlurred(true);
    const handleFocus = () => setWindowBlurred(false);
    handleVisibility();
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
      for (const timer of pending) clearTimeout(timer);
      pending.clear();
    };
  }, []);

  const active = toasts.filter((toast) => !toast.closing);
  const layouts = new Map<string, ToastLayout>();
  let offset = 0;
  for (const [index, toast] of active.entries()) {
    layouts.set(toast.id, { index, offset });
    offset += heights[toast.id] ?? 0;
  }

  const value: ViewportContextValue = {
    paused: hovered || focused || documentHidden || windowBlurred,
    viewportRef,
    previousFocusRef,
    getLayout: (id) => layouts.get(id) ?? { index: 0, offset: 0 },
    setHeight(id, height) {
      setHeights((current) => {
        if (current[id] === height) return current;
        const next = { ...current };
        if (height === undefined) delete next[id];
        else next[id] = height;
        return next;
      });
    },
    announce(text, priority) {
      const region = (priority === "high" ? assertiveRef : politeRef).current;
      if (!region || !text) return;
      // Replacing the text in a region that already exists is what assistive
      // technology announces; the copy is removed so it is not read twice.
      region.textContent = text;
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        if (region.textContent === text) region.textContent = "";
      }, ANNOUNCEMENT_TIME);
      timers.current.add(timer);
    },
  };

  const element = useRender({
    defaultTagName: "section",
    defaultProps: { tabIndex: -1 },
    render,
    props: rest,
    internalProps: {
      ref: viewportRef,
      "data-toast-viewport": "",
      "data-expanded": hovered || focused ? "" : undefined,
      style: { "--toast-count": active.length },
      onPointerEnter(event: React.PointerEvent) {
        if (event.pointerType !== "touch") setHovered(true);
      },
      onPointerLeave(event: React.PointerEvent) {
        if (event.pointerType !== "touch") setHovered(false);
      },
      onFocus(event: React.FocusEvent<HTMLElement>) {
        const from = event.relatedTarget;
        if (!(from instanceof Node) || !event.currentTarget.contains(from))
          previousFocusRef.current = from instanceof HTMLElement ? from : null;
        setFocused(true);
      },
      onBlur(event: React.FocusEvent<HTMLElement>) {
        const to = event.relatedTarget;
        if (!(to instanceof Node) || !event.currentTarget.contains(to)) setFocused(false);
      },
      children: (
        <>
          {toasts.map((toast) => (
            <React.Fragment key={toast.id}>{children(toast)}</React.Fragment>
          ))}
          <div ref={politeRef} role="status" style={visuallyHiddenStyle} />
          <div ref={assertiveRef} role="alert" style={visuallyHiddenStyle} />
        </>
      ),
    },
  });

  return <ViewportContext value={value}>{element}</ViewportContext>;
}

interface RootContextValue {
  toast: ToastObject;
  titleId: string;
  descriptionId: string;
  setTitleMounted: (mounted: boolean) => void;
  setDescriptionMounted: (mounted: boolean) => void;
  requestClose: (reason: ToastCloseReason, event?: Event) => boolean;
}

const [RootContext, useRootContext] = createPartContext<RootContextValue>("Toast");

export interface ToastRootProps extends PropsWithRender<React.ComponentProps<"div">> {
  toast: ToastObject;
  /** Directions that dismiss the toast by dragging. `[]` disables swiping. */
  swipeDirection?: ToastSwipeDirection | readonly ToastSwipeDirection[];
}

const DEFAULT_SWIPE_DIRECTIONS: readonly ToastSwipeDirection[] = ["down", "right"];
const IDLE_SWIPE: SwipeState = { dragging: false, direction: null, offset: { x: 0, y: 0 } };

function hasFiniteEnd(animation: Animation) {
  return Number.isFinite(Number(animation.effect?.getComputedTiming().endTime ?? 0));
}

export function Root(props: ToastRootProps) {
  const { toast, swipeDirection = DEFAULT_SWIPE_DIRECTIONS, render, ...rest } = props;

  const { store } = useProviderContext("Root");
  const viewport = useViewportContext("Root");
  const id = React.useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const rootRef = React.useRef<HTMLDivElement>(null);
  const [titleMounted, setTitleMounted] = React.useState(false);
  const [descriptionMounted, setDescriptionMounted] = React.useState(false);
  const [swipe, setSwipe] = React.useState<SwipeState>(IDLE_SWIPE);
  const [swiped, setSwiped] = React.useState<SwipeState | null>(null);
  const swipeRef = React.useRef<ReturnType<typeof createSwipe> | null>(null);
  const lastSwipe = React.useRef<SwipeState>(IDLE_SWIPE);
  const directions = typeof swipeDirection === "string" ? [swipeDirection] : swipeDirection;
  const directionKey = directions.join(" ");
  const settings = React.useRef({ directions, toast });
  const remaining = React.useRef(toast.duration);
  const timedToast = React.useRef<ToastObject | null>(null);
  const announced = React.useRef("");
  const layout = React.useRef<ToastLayout>(viewport.getLayout(toast.id));
  const [height, setHeight] = React.useState<number>();
  if (!toast.closing) layout.current = viewport.getLayout(toast.id);
  const paused = viewport.paused || swipe.dragging;

  function requestClose(reason: ToastCloseReason, event?: Event) {
    return store.requestClose(toast.id, reason, event);
  }

  React.useLayoutEffect(() => {
    settings.current = { directions, toast };
  });

  React.useLayoutEffect(() => store.mount(toast.id), [store, toast.id]);

  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const report = () => {
      setHeight(root.offsetHeight);
      viewport.setHeight(toast.id, root.offsetHeight);
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(root);
    return () => {
      observer.disconnect();
      viewport.setHeight(toast.id, undefined);
    };
  }, [toast.id]);

  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || toast.closing) return;
    const text = [titleMounted && titleId, descriptionMounted && descriptionId]
      .map((elementId) =>
        elementId ? root.ownerDocument.getElementById(elementId)?.textContent : "",
      )
      .filter(Boolean)
      .join(" ");
    if (text === announced.current) return;
    announced.current = text;
    viewport.announce(text, toast.priority);
  }, [toast, titleMounted, descriptionMounted]);

  React.useEffect(() => {
    if (timedToast.current !== toast) {
      timedToast.current = toast;
      remaining.current = toast.duration;
    }
    if (paused || toast.closing || !Number.isFinite(remaining.current)) return;
    const start = performance.now();
    const timer = setTimeout(
      () => {
        remaining.current = 0;
        // A canceled timeout keeps the toast until its next update.
        if (!store.requestClose(toast.id, "timeout")) remaining.current = Infinity;
      },
      Math.max(0, remaining.current),
    );
    return () => {
      clearTimeout(timer);
      if (Number.isFinite(remaining.current)) remaining.current -= performance.now() - start;
    };
  }, [paused, store, toast]);

  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || toast.closing) return;
    const instance = createSwipe(root, {
      getDirections: () => settings.current.directions,
      canStart: (event) => canStartSwipe(event, root),
      onChange(state) {
        if (state.dragging) lastSwipe.current = state;
        setSwipe(state);
      },
      onSwipe(event) {
        const last = lastSwipe.current;
        setSwiped({ ...last, dragging: false });
        if (!store.requestClose(settings.current.toast.id, "swipe", event)) setSwiped(null);
      },
    });
    swipeRef.current = instance;
    return () => {
      swipeRef.current = null;
      instance.dispose();
    };
  }, [store, toast.closing, directionKey]);

  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !toast.closing) return;
    const document = root.ownerDocument;
    if (root.contains(document.activeElement)) moveFocusFrom(root, viewport);
    let current = true;
    const animations = root.getAnimations().filter(hasFiniteEnd);
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (current) store.remove(toast.id);
    });
    return () => {
      current = false;
      store.remove(toast.id);
    };
  }, [toast.closing]);

  const offset = swipe.dragging ? swipe.offset : (swiped?.offset ?? IDLE_SWIPE.offset);
  const direction = swipe.direction ?? swiped?.direction ?? undefined;

  const element = useRender({
    defaultTagName: "div",
    defaultProps: { role: "group" },
    render,
    props: rest,
    internalProps: {
      ref: rootRef,
      inert: toast.closing || undefined,
      "aria-labelledby": titleMounted ? titleId : undefined,
      "aria-describedby": descriptionMounted ? descriptionId : undefined,
      "data-toast-root": "",
      "data-priority": toast.priority,
      "data-closing": toast.closing ? "" : undefined,
      "data-dragging": swipe.dragging ? "" : undefined,
      "data-swipe-direction": direction,
      style: {
        "--toast-index": layout.current.index,
        "--toast-offset": `${layout.current.offset}px`,
        "--toast-height": height === undefined ? undefined : `${height}px`,
        "--toast-swipe-offset-x": `${offset.x}px`,
        "--toast-swipe-offset-y": `${offset.y}px`,
        translate: "var(--toast-swipe-offset-x) var(--toast-swipe-offset-y)",
        ...(swipe.dragging ? { userSelect: "none" } : {}),
      },
      onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
        if (
          event.defaultPrevented ||
          event.key !== "Escape" ||
          event.nativeEvent.isComposing ||
          event.keyCode === 229
        )
          return;
        event.preventDefault();
        requestClose("escape-key", event.nativeEvent);
      },
      onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
        swipeRef.current?.start(event.nativeEvent);
      },
      onClickCapture(event: React.MouseEvent<HTMLDivElement>) {
        if (swipeRef.current?.consumeClick(event.nativeEvent)) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
    },
  });

  return (
    <RootContext
      value={{
        toast,
        titleId,
        descriptionId,
        setTitleMounted,
        setDescriptionMounted,
        requestClose,
      }}
    >
      {element}
    </RootContext>
  );
}

function moveFocusFrom(root: HTMLElement, viewport: ViewportContextValue) {
  const container = viewport.viewportRef.current;
  if (container) {
    const toasts = [
      ...container.querySelectorAll<HTMLElement>("[data-toast-root]:not([data-closing])"),
    ].filter((element) => element !== root);
    const next =
      toasts.find(
        (element) => root.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING,
      ) ?? toasts.at(-1);
    if (focusElement(next?.querySelector<HTMLElement>(focusableSelector))) return;
  }
  if (focusElement(viewport.previousFocusRef.current)) return;
  focusElement(container);
}

export interface ToastTitleProps extends PropsWithRender<React.ComponentProps<"div">> {}

export function Title(props: ToastTitleProps) {
  const { render, children, ...rest } = props;

  const root = useRootContext("Title");
  const { setTitleMounted } = root;
  React.useLayoutEffect(() => {
    setTitleMounted(true);
    return () => setTitleMounted(false);
  }, [setTitleMounted]);
  return useRender({
    defaultTagName: "div",
    render,
    props: { children: children ?? root.toast.title, ...rest },
    internalProps: { id: root.titleId, "data-toast-title": "" },
  });
}

export interface ToastDescriptionProps extends PropsWithRender<React.ComponentProps<"div">> {}

export function Description(props: ToastDescriptionProps) {
  const { render, children, ...rest } = props;

  const root = useRootContext("Description");
  const { setDescriptionMounted } = root;
  React.useLayoutEffect(() => {
    setDescriptionMounted(true);
    return () => setDescriptionMounted(false);
  }, [setDescriptionMounted]);
  return useRender({
    defaultTagName: "div",
    render,
    props: { children: children ?? root.toast.description, ...rest },
    internalProps: { id: root.descriptionId, "data-toast-description": "" },
  });
}

export interface ToastActionProps extends PropsWithRender<React.ComponentProps<"button">> {}

export function Action(props: ToastActionProps) {
  const { render, children, ...rest } = props;

  const root = useRootContext("Action");
  return useRender({
    defaultTagName: "button",
    defaultProps: render ? {} : { type: "button" },
    render,
    props: { children: children ?? root.toast.action?.label, ...rest },
    internalProps: {
      "data-toast-action": "",
      onClick(event: React.MouseEvent<HTMLButtonElement>) {
        if (event.defaultPrevented) return;
        root.toast.action?.onClick?.(event);
        if (!event.defaultPrevented) root.requestClose("action-press", event.nativeEvent);
      },
    },
  });
}

export interface ToastCloseProps extends PropsWithRender<React.ComponentProps<"button">> {}

export function Close(props: ToastCloseProps) {
  const { render, ...rest } = props;

  const root = useRootContext("Close");
  return useRender({
    defaultTagName: "button",
    defaultProps: render ? {} : { type: "button" },
    render,
    props: rest,
    internalProps: {
      "data-toast-close": "",
      onClick(event: React.MouseEvent<HTMLButtonElement>) {
        if (!event.defaultPrevented) root.requestClose("close-press", event.nativeEvent);
      },
    },
  });
}
