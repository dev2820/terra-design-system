import { createOutsidePress, focusElement, isElementAvailableForFocus } from "../core";
import type { PopoverFocusTarget, PopoverInteractionType } from "./popover";

export interface PopoverLayer {
  id: string;
  ancestors: string[];
  content: HTMLElement;
  trigger: () => HTMLElement | null;
  dismiss: (
    event: Event,
    reason: "escape-key" | "outside-press" | "focus-outside",
    interaction: PopoverInteractionType,
  ) => void;
}

const focusableSelector =
  'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable]:not([contenteditable="false"]), audio[controls], video[controls]';

function getTabbableElements(content: HTMLElement) {
  const candidates = [...content.querySelectorAll<HTMLElement>(focusableSelector)].filter(
    (element) => getTabIndex(element) >= 0 && isElementAvailableForFocus(element),
  );

  return candidates
    .filter((element) => {
      if (!element.matches('input[type="radio"]')) return true;
      const radio = element as HTMLInputElement;
      if (!radio.name) return true;
      const group = candidates.filter(
        (candidate): candidate is HTMLInputElement =>
          candidate.matches('input[type="radio"]') &&
          (candidate as HTMLInputElement).name === radio.name &&
          (candidate as HTMLInputElement).form === radio.form,
      );
      return radio === (group.find((candidate) => candidate.checked) ?? group[0]);
    })
    .toSorted((first, second) => {
      const firstOrder = getTabIndex(first) || Infinity;
      const secondOrder = getTabIndex(second) || Infinity;
      return firstOrder === secondOrder
        ? first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1
        : firstOrder - secondOrder;
    });
}

function getTabIndex(element: HTMLElement) {
  if (
    !element.hasAttribute("tabindex") &&
    ((element.isContentEditable && !element.parentElement?.isContentEditable) ||
      element.matches("audio[controls], video[controls]"))
  )
    return 0;
  return element.tabIndex;
}

export function resolveFocusTarget(
  target: PopoverFocusTarget | undefined,
  interaction: PopoverInteractionType,
) {
  if (typeof target === "function") return target(interaction);
  if (target && typeof target === "object") return target.current;
  return target ?? true;
}

export function focusInitialElement(layer: PopoverLayer, interaction: PopoverInteractionType) {
  const { content } = layer;
  const active = content.ownerDocument.activeElement;
  if (
    active instanceof HTMLElement &&
    content.contains(active) &&
    isElementAvailableForFocus(active)
  )
    return;
  if (focusElement(content.querySelector<HTMLElement>("[autofocus]"))) return;
  const first = interaction === "touch" ? content : getTabbableElements(content)[0];
  if (!focusElement(first)) focusElement(content);
}

const managers = new WeakMap<Document, ReturnType<typeof createManager>>();

function createManager(document: Document) {
  const layers: PopoverLayer[] = [];
  let outsidePress: ReturnType<typeof createOutsidePress<PopoverLayer>> | null = null;

  function handleFocus(event: FocusEvent) {
    const layer = layers.at(-1);
    if (
      layer &&
      !outsidePress?.isPressing() &&
      event.target instanceof HTMLElement &&
      !layer.content.contains(event.target)
    ) {
      layer.dismiss(event, "focus-outside", "keyboard");
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    const layer = layers.at(-1);
    if (layer && !event.defaultPrevented && !event.isComposing && event.key === "Escape") {
      event.preventDefault();
      layer.dismiss(event, "escape-key", "keyboard");
    }
  }

  function listen() {
    document.addEventListener("focusin", handleFocus);
    document.addEventListener("keydown", handleKeyDown);
    outsidePress = createOutsidePress(document, {
      getTarget: () => layers.at(-1) ?? null,
      isInside: (layer, event) => event.composedPath().includes(layer.content),
      onOutsidePress(layer, event, interaction) {
        const trigger = layer.trigger();
        if (layer === layers.at(-1) && !(trigger && event.composedPath().includes(trigger)))
          layer.dismiss(event, "outside-press", interaction);
      },
    });
  }

  function unlisten() {
    document.removeEventListener("focusin", handleFocus);
    document.removeEventListener("keydown", handleKeyDown);
    outsidePress?.dispose();
    outsidePress = null;
  }

  return {
    add(layer: PopoverLayer) {
      if (layers.length === 0) listen();
      // A nested Content's layout effect can run before its parent's effect.
      const descendantIndex = layers.findIndex((item) => item.ancestors.includes(layer.id));
      layers.splice(descendantIndex < 0 ? layers.length : descendantIndex, 0, layer);
      return () => {
        layers.splice(layers.indexOf(layer), 1);
        if (layers.length === 0) unlisten();
      };
    },
    isTop(layer: PopoverLayer) {
      return layers.at(-1) === layer;
    },
  };
}

export function getPopoverManager(document: Document) {
  let manager = managers.get(document);
  if (!manager) {
    manager = createManager(document);
    managers.set(document, manager);
  }
  return manager;
}
