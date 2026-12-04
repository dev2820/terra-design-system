"use client";

import * as React from "react";

import {
  createOutsidePress,
  createPartContext,
  focusElement,
  isElementAvailableForFocus,
  useRender,
  type PropsWithRender,
} from "../core";
import { Positioner as BasePositioner, type PositionerProps } from "../positioner";

export interface NavigationMenuChangeEventDetails {
  readonly reason:
    | "trigger-press"
    | "link-press"
    | "escape-key"
    | "outside-press"
    | "focus-outside";
  readonly event: Event;
  readonly trigger: HTMLElement | null;
  readonly isCanceled: boolean;
  cancel: () => void;
}

export interface NavigationMenuRootProps extends PropsWithRender<
  Omit<React.ComponentProps<"nav">, "defaultValue">
> {
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null, eventDetails: NavigationMenuChangeEventDetails) => void;
}

interface NavigationMenuRootContextValue {
  value: string | null;
  getOpenTrigger: () => HTMLElement | null;
  register: (value: string, trigger: React.RefObject<HTMLElement | null>) => () => void;
  requestValue: (
    value: string | null,
    event: Event,
    reason: NavigationMenuChangeEventDetails["reason"],
    trigger: HTMLElement | null,
  ) => boolean;
}

interface NavigationMenuItemContextValue {
  value: string;
  open: boolean;
  contentId: string;
  contentMounted: boolean;
  setContentMounted: React.Dispatch<React.SetStateAction<boolean>>;
  triggerRef: React.RefObject<HTMLElement | null>;
  contentRef: React.RefObject<HTMLDivElement | null>;
}

const [RootContext, useRootContext] =
  createPartContext<NavigationMenuRootContextValue>("NavigationMenu");
const [ItemContext, useItemContext] = createPartContext<NavigationMenuItemContextValue>(
  "NavigationMenu",
  "Item",
);

const IME_PROCESS_KEY_CODE = 229;
const ROOT = "data-navigation-menu-root";
const CONTENT = "data-navigation-menu-content";
const TOP_LEVEL_SELECTOR = "[data-navigation-menu-trigger], [data-navigation-menu-link]";
const LINK_SELECTOR = "a[href], [data-navigation-menu-link]";

function getDirection(element: Element) {
  return getComputedStyle(element).direction === "rtl" ? "rtl" : "ltr";
}

function getStep(event: React.KeyboardEvent<HTMLElement>, element: Element) {
  const rtl = getDirection(element) === "rtl";
  if (event.key === "ArrowDown" || event.key === (rtl ? "ArrowLeft" : "ArrowRight")) return 1;
  if (event.key === "ArrowUp" || event.key === (rtl ? "ArrowRight" : "ArrowLeft")) return -1;
  if (event.key === "Home") return "first";
  if (event.key === "End") return "last";
  return null;
}

function isIgnoredKey(event: React.KeyboardEvent<HTMLElement>) {
  return (
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    event.keyCode === IME_PROCESS_KEY_CODE ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  );
}

// APG Disclosure Navigation does not wrap at either end.
function moveFocus(items: HTMLElement[], current: Element, step: 1 | -1 | "first" | "last") {
  const index = items.indexOf(current as HTMLElement);
  const next =
    step === "first" ? 0 : step === "last" ? items.length - 1 : index < 0 ? -1 : index + step;
  return focusElement(items[next]);
}

export function Root(props: NavigationMenuRootProps) {
  const {
    value: valueProp,
    defaultValue = null,
    onValueChange,
    render,
    ref,
    onKeyDown,
    onBlur,
    ...rest
  } = props;

  const [uncontrolledValue, setUncontrolledValue] = React.useState(defaultValue);
  const rootRef = React.useRef<HTMLElement>(null);
  const triggers = React.useRef(new Map<string, React.RefObject<HTMLElement | null>>());
  // The item whose Trigger receives focus once an Escape close is actually applied.
  const escapedValue = React.useRef<string | null>(null);
  const previousValue = React.useRef<string | null>(null);
  const outsidePressRef = React.useRef<ReturnType<typeof createOutsidePress> | null>(null);
  const value = valueProp === undefined ? uncontrolledValue : valueProp;

  function requestValue(
    nextValue: string | null,
    event: Event,
    reason: NavigationMenuChangeEventDetails["reason"],
    trigger: HTMLElement | null,
  ) {
    escapedValue.current = null;
    if (nextValue === value) return true;
    let canceled = false;
    const details: NavigationMenuChangeEventDetails = {
      reason,
      event,
      trigger,
      get isCanceled() {
        return canceled;
      },
      cancel() {
        canceled = true;
      },
    };
    // Set before notifying, so a parent that commits synchronously still restores focus.
    if (reason === "escape-key") escapedValue.current = value;
    onValueChange?.(nextValue, details);
    if (canceled) {
      escapedValue.current = null;
      return false;
    }
    if (valueProp === undefined) setUncontrolledValue(nextValue);
    return true;
  }

  const register = React.useCallback(
    (itemValue: string, trigger: React.RefObject<HTMLElement | null>) => {
      triggers.current.set(itemValue, trigger);
      return () => {
        if (triggers.current.get(itemValue) === trigger) triggers.current.delete(itemValue);
      };
    },
    [],
  );

  function getOpenTrigger() {
    return value === null ? null : (triggers.current.get(value)?.current ?? null);
  }

  const settings = React.useRef({ value, requestValue, getOpenTrigger });
  React.useLayoutEffect(() => {
    settings.current = { value, requestValue, getOpenTrigger };
  });

  React.useLayoutEffect(() => {
    const previous = previousValue.current;
    previousValue.current = value;
    if (previous === null || previous === value || escapedValue.current !== previous) return;
    escapedValue.current = null;
    focusElement(triggers.current.get(previous)?.current);
  }, [value]);

  React.useEffect(() => {
    const root = rootRef.current;
    if (value === null || !root) return;
    const document = root.ownerDocument;
    const outsidePress = createOutsidePress(document, {
      getTarget: () => root,
      isInside: (target, event) => event.composedPath().includes(target),
      onOutsidePress(_, event) {
        const current = settings.current;
        current.requestValue(null, event, "outside-press", current.getOpenTrigger());
      },
    });
    outsidePressRef.current = outsidePress;
    // Listen on the document: Safari does not focus a clicked button, so focus can be
    // outside the navigation while a panel opened by pointer is still open.
    function handleEscape(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === IME_PROCESS_KEY_CODE ||
        event.key !== "Escape"
      )
        return;
      event.preventDefault();
      const current = settings.current;
      current.requestValue(null, event, "escape-key", current.getOpenTrigger());
    }
    // A pending Escape restoration is stale once the user moves focus elsewhere.
    function handleFocusIn() {
      escapedValue.current = null;
    }
    document.addEventListener("keydown", handleEscape);
    document.addEventListener("focusin", handleFocusIn);
    return () => {
      outsidePress.dispose();
      outsidePressRef.current = null;
      document.removeEventListener("keydown", handleEscape);
      document.removeEventListener("focusin", handleFocusIn);
    };
  }, [value]);

  function getTopLevelItems(root: HTMLElement) {
    return [...root.querySelectorAll<HTMLElement>(TOP_LEVEL_SELECTOR)].filter(
      (item) =>
        item.closest(`[${ROOT}]`) === root &&
        !item.closest(`[${CONTENT}]`) &&
        isElementAvailableForFocus(item),
    );
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    onKeyDown?.(event);
    if (isIgnoredKey(event)) return;
    const root = event.currentTarget;
    const target = event.target as Element;
    const item = target.closest?.<HTMLElement>(TOP_LEVEL_SELECTOR);
    if (!item || item !== target || !getTopLevelItems(root).includes(item)) return;
    const step = getStep(event, root);
    if (step === null) return;
    event.preventDefault();
    moveFocus(getTopLevelItems(root), item, step);
  }

  function handleBlur(event: React.FocusEvent<HTMLElement>) {
    onBlur?.(event);
    const next = event.relatedTarget;
    // A null relatedTarget means focus left the document or went to a non-focusable
    // area. During a pointer press, the outside press decides whether to close.
    if (
      event.defaultPrevented ||
      value === null ||
      !(next instanceof Node) ||
      outsidePressRef.current?.isPressing()
    )
      return;
    if (event.currentTarget.contains(next)) return;
    requestValue(null, event.nativeEvent, "focus-outside", getOpenTrigger());
  }

  const element = useRender({
    defaultTagName: "nav",
    render,
    props: { ...rest, ref },
    internalProps: {
      ref: rootRef,
      [ROOT]: "",
      "data-open": value !== null ? "" : undefined,
      onKeyDown: handleKeyDown,
      onBlur: handleBlur,
    },
  });

  return (
    <RootContext value={{ value, getOpenTrigger, register, requestValue }}>{element}</RootContext>
  );
}

export interface NavigationMenuListProps extends PropsWithRender<React.ComponentProps<"ul">> {}

export function List(props: NavigationMenuListProps) {
  const { render, ...rest } = props;
  useRootContext("List");
  return useRender({ defaultTagName: "ul", render, props: rest });
}

export interface NavigationMenuItemProps extends PropsWithRender<React.ComponentProps<"li">> {
  value?: string;
}

export function Item(props: NavigationMenuItemProps) {
  const { value: valueProp, render, ...rest } = props;

  const root = useRootContext("Item");
  const generatedId = React.useId();
  const value = valueProp ?? generatedId;
  const [contentMounted, setContentMounted] = React.useState(false);
  const triggerRef = React.useRef<HTMLElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const open = root.value === value;
  const { register } = root;

  React.useLayoutEffect(() => register(value, triggerRef), [register, value]);

  const element = useRender({
    defaultTagName: "li",
    render,
    props: rest,
    internalProps: { "data-open": open ? "" : undefined },
  });

  return (
    <ItemContext
      value={{
        value,
        open,
        contentId: `${generatedId}-content`,
        contentMounted,
        setContentMounted,
        triggerRef,
        contentRef,
      }}
    >
      {element}
    </ItemContext>
  );
}

export interface NavigationMenuTriggerProps extends PropsWithRender<
  Omit<React.ComponentProps<"button">, "aria-expanded" | "aria-controls">
> {}

export function Trigger(props: NavigationMenuTriggerProps) {
  const { render, ...rest } = props;

  const root = useRootContext("Trigger");
  const item = useItemContext("Trigger");

  return useRender({
    defaultTagName: "button",
    render,
    props: render ? rest : { ...rest, type: rest.type ?? "button" },
    internalProps: {
      ref: item.triggerRef,
      "aria-expanded": item.open,
      "aria-controls": item.contentMounted ? item.contentId : undefined,
      "data-navigation-menu-trigger": "",
      "data-open": item.open ? "" : undefined,
      onClick(event: React.MouseEvent<HTMLElement>) {
        if (event.defaultPrevented || event.currentTarget.matches(":disabled")) return;
        root.requestValue(
          item.open ? null : item.value,
          event.nativeEvent,
          "trigger-press",
          event.currentTarget,
        );
      },
      onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
        if (isIgnoredKey(event) || !item.open || !item.contentRef.current) return;
        if (getStep(event, event.currentTarget) !== 1) return;
        const links = getLinks(item.contentRef.current);
        if (!links.length) return;
        event.preventDefault();
        focusElement(links[0]);
      },
    },
  });
}

function getLinks(content: HTMLElement) {
  return [...content.querySelectorAll<HTMLElement>(LINK_SELECTOR)].filter(
    (link) => link.closest(`[${CONTENT}]`) === content && isElementAvailableForFocus(link),
  );
}

export interface NavigationMenuPositionerProps extends Omit<
  PositionerProps,
  "open" | "keepMounted" | "anchorRef" | "arrowElement" | "onPlacementChange"
> {}

export function Positioner(props: NavigationMenuPositionerProps) {
  const {
    side = "bottom",
    align = "start",
    sideOffset = 0,
    collisionPadding = 8,
    render,
    ...rest
  } = props;

  const item = useItemContext("Positioner");
  const element = useRender({
    defaultTagName: "div",
    render,
    props: rest,
    defaultProps: { style: { pointerEvents: "none" } },
  });

  return (
    <BasePositioner
      open={item.open}
      // Closed panels stay in the DOM like inline Content, so their links remain in
      // server HTML and aria-controls always has a target.
      keepMounted
      anchorRef={item.triggerRef}
      side={side}
      align={align}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      render={element}
    />
  );
}

export interface NavigationMenuContentProps extends PropsWithRender<
  Omit<React.ComponentProps<"div">, "id" | "hidden">
> {}

export function Content(props: NavigationMenuContentProps) {
  const { render, ...rest } = props;

  const item = useItemContext("Content");
  const { setContentMounted } = item;

  React.useLayoutEffect(() => {
    setContentMounted(true);
    return () => setContentMounted(false);
  }, [setContentMounted]);

  return useRender({
    defaultTagName: "div",
    render,
    props: rest,
    defaultProps: { style: { pointerEvents: "auto" } },
    internalProps: {
      ref: item.contentRef,
      id: item.contentId,
      hidden: !item.open,
      [CONTENT]: "",
      "data-open": item.open ? "" : undefined,
      onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
        if (isIgnoredKey(event)) return;
        const content = event.currentTarget;
        const link = (event.target as Element).closest?.<HTMLElement>(LINK_SELECTOR);
        if (!link || link !== event.target || link.closest(`[${CONTENT}]`) !== content) return;
        const step = getStep(event, content);
        if (step === null) return;
        event.preventDefault();
        moveFocus(getLinks(content), link, step);
      },
    },
  });
}

export interface NavigationMenuLinkProps extends PropsWithRender<
  Omit<React.ComponentProps<"a">, "aria-current">
> {
  current?: boolean;
}

export function Link(props: NavigationMenuLinkProps) {
  const { current = false, render, ...rest } = props;

  const root = useRootContext("Link");

  return useRender({
    defaultTagName: "a",
    render,
    props: rest,
    internalProps: {
      "aria-current": current ? "page" : undefined,
      "data-navigation-menu-link": "",
      "data-current": current ? "" : undefined,
      onClick(event: React.MouseEvent<HTMLElement>) {
        // Modified clicks open the destination elsewhere and keep the current page.
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey
        )
          return;
        root.requestValue(null, event.nativeEvent, "link-press", root.getOpenTrigger());
      },
    },
  });
}
