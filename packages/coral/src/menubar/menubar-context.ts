"use client";

import type * as React from "react";

import { createPartContext } from "../core";
import type { MenuChangeEventDetails } from "../menu/menu";

export interface MenubarMenu {
  open: boolean;
  triggerRef: React.RefObject<HTMLElement | null>;
  requestOpen: (
    open: boolean,
    event: Event,
    reason: MenuChangeEventDetails["reason"],
    options?: { focus?: "first" | "last" | "none" },
  ) => boolean;
}

export interface MenubarContextValue {
  register: (id: string, menu: React.RefObject<MenubarMenu | null>) => () => void;
  closeOthers: (id: string, event: Event) => boolean;
  hasOpenMenu: () => boolean;
  isTrigger: (target: Node | null) => boolean;
  move: (id: string, direction: -1 | 1 | "first" | "last", event: Event) => void;
}

export const [MenubarContext, useMenubarContext] =
  createPartContext<MenubarContextValue>("Menubar");
