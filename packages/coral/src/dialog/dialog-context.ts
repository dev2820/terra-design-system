"use client";

import type * as React from "react";

import { createPartContext } from "../core";
import type { DialogChangeEventDetails, DialogInteractionType } from "./dialog";

interface DialogContextValue {
  open: boolean;
  modal: boolean;
  contentId: string;
  ancestors: string[];
  triggerRef: React.RefObject<HTMLElement | null>;
  previousFocusRef: React.RefObject<HTMLElement | null>;
  backdropRef: React.RefObject<HTMLDivElement | null>;
  openInteractionRef: React.RefObject<DialogInteractionType>;
  closeInteractionRef: React.RefObject<DialogInteractionType>;
  requestOpen: (
    open: boolean,
    event: Event,
    reason: DialogChangeEventDetails["reason"],
    interaction: DialogInteractionType,
    trigger?: HTMLElement,
  ) => void;
}

export const [DialogContext, useDialogContext] = createPartContext<DialogContextValue>("Dialog");
