"use client";

import * as React from "react";

import {
  focusElement,
  isElementAvailableForFocus,
  useRender,
  useRovingFocus,
  type PropsWithRender,
} from "../core";
import { MenubarContext, type MenubarMenu } from "./menubar-context";

export interface MenubarRootProps extends PropsWithRender<
  Omit<React.ComponentProps<"div">, "role" | "tabIndex" | "aria-orientation">
> {
  loopFocus?: boolean;
}

export function Root(props: MenubarRootProps) {
  const { loopFocus = true, render, ...rest } = props;

  const focusProps = useRovingFocus({
    rootSelector: "[data-menubar-root]",
    itemSelector: "[data-menubar-item]",
    orientation: "horizontal",
    loopFocus,
  });
  const menus = React.useRef(new Map<string, React.RefObject<MenubarMenu | null>>());
  const search = React.useRef("");
  const searchTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const register = React.useCallback((id: string, menu: React.RefObject<MenubarMenu | null>) => {
    menus.current.set(id, menu);
    return () => {
      menus.current.delete(id);
    };
  }, []);

  React.useEffect(() => () => clearTimeout(searchTimer.current), []);

  function getTriggers() {
    return [
      ...(focusProps.ref.current?.querySelectorAll<HTMLElement>("[data-menubar-item]") ?? []),
    ].filter(
      (item) =>
        item.closest("[data-menubar-root]") === focusProps.ref.current &&
        isElementAvailableForFocus(item),
    );
  }

  function hasOpenMenu() {
    return [...menus.current.values()].some((menu) => menu.current?.open);
  }

  function closeOthers(id: string, event: Event) {
    for (const [otherId, ref] of menus.current) {
      if (
        otherId !== id &&
        ref.current?.open &&
        !ref.current.requestOpen(false, event, "sibling-open")
      )
        return false;
    }
    return true;
  }

  function switchTo(id: string, trigger: HTMLElement | undefined, event: Event) {
    const current = menus.current.get(id)?.current;
    if (!trigger || trigger === current?.triggerRef.current) return;
    const reopen = hasOpenMenu();
    const targetId = trigger.dataset.menubarItem!;
    if (!closeOthers(targetId, event)) return;
    focusElement(trigger);
    if (reopen && trigger.getAttribute("aria-disabled") !== "true")
      menus.current.get(targetId)?.current?.requestOpen(true, event, "keyboard", { focus: "none" });
  }

  function move(id: string, direction: -1 | 1 | "first" | "last", event: Event) {
    const triggers = getTriggers();
    const index = triggers.findIndex((trigger) => trigger.dataset.menubarItem === id);
    let next =
      direction === "first" ? 0 : direction === "last" ? triggers.length - 1 : index + direction;
    if (loopFocus && typeof direction === "number")
      next = (next + triggers.length) % triggers.length;
    switchTo(id, triggers[next], event);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    const trigger =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-menubar-item]")
        : null;
    if (!trigger || trigger.closest("[data-menubar-root]") !== event.currentTarget) return;
    const id = trigger.dataset.menubarItem!;
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      move(id, event.key === (rtl ? "ArrowLeft" : "ArrowRight") ? 1 : -1, event.nativeEvent);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      move(id, event.key === "Home" ? "first" : "last", event.nativeEvent);
    } else if (event.key.length === 1 && event.key !== " ") {
      event.preventDefault();
      clearTimeout(searchTimer.current);
      search.current += event.key.toLocaleLowerCase();
      const query = [...search.current].every((character) => character === search.current[0])
        ? search.current[0]!
        : search.current;
      const triggers = getTriggers();
      const index = triggers.indexOf(trigger);
      const start = query.length === 1 ? index + 1 : index;
      const next = Array.from(
        { length: triggers.length },
        (_, offset) => triggers[(start + offset) % triggers.length]!,
      ).find((item) =>
        (item.getAttribute("aria-label") ?? item.textContent ?? "")
          .trim()
          .toLocaleLowerCase()
          .startsWith(query),
      );
      switchTo(id, next, event.nativeEvent);
      searchTimer.current = setTimeout(() => {
        search.current = "";
      }, 500);
    }
  }

  const element = useRender({
    defaultTagName: "div",
    render,
    props: rest,
    internalProps: {
      ...focusProps,
      role: "menubar",
      "data-menubar-root": "",
      onKeyDown: handleKeyDown,
    },
  });

  return (
    <MenubarContext
      value={{
        register,
        closeOthers,
        hasOpenMenu,
        isTrigger(target) {
          return (
            target instanceof Element &&
            target.closest("[data-menubar-item]")?.closest("[data-menubar-root]") ===
              focusProps.ref.current
          );
        },
        move,
      }}
    >
      {element}
    </MenubarContext>
  );
}
