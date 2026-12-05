import type * as React from "react";

export type ToastPriority = "low" | "high";

export type ToastCloseReason =
  | "timeout"
  | "close-press"
  | "action-press"
  | "escape-key"
  | "swipe"
  | "limit"
  | "programmatic";

export interface ToastCloseDetails {
  readonly reason: ToastCloseReason;
  readonly event: Event | undefined;
  readonly isCanceled: boolean;
  cancel(): void;
}

export interface ToastAction {
  label: React.ReactNode;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export interface ToastOptions<Data = unknown> {
  /** Creating with the id of a displayed toast replaces it with a new toast. */
  id?: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
  priority?: ToastPriority;
  /** Milliseconds until the toast closes. `Infinity` keeps it until closed. */
  duration?: number;
  action?: ToastAction;
  data?: Data;
  onClose?: (details: ToastCloseDetails) => void;
}

export interface ToastObject<Data = unknown> extends ToastOptions<Data> {
  readonly id: string;
  readonly priority: ToastPriority;
  readonly duration: number;
  /** The close was accepted and the toast waits for its exit animations. */
  readonly closing: boolean;
}

export interface ToasterOptions {
  /** Default milliseconds until a toast closes. Defaults to 5000. */
  duration?: number;
  /** Maximum number of toasts that are not closing. Defaults to 3. */
  limit?: number;
}

export interface Toaster<Data = unknown> {
  create(options: ToastOptions<Data>): string;
  update(id: string, options: Omit<ToastOptions<Data>, "id">): void;
  close(id?: string): void;
}

/** @internal Store access for the Toast parts. */
export interface ToasterStore<Data = unknown> {
  subscribe(listener: () => void): () => void;
  getSnapshot(): readonly ToastObject<Data>[];
  requestClose(id: string, reason: ToastCloseReason, event?: Event): boolean;
  remove(id: string): void;
  mount(id: string): () => void;
}

const stores = new WeakMap<Toaster<never>, ToasterStore<never>>();
let nextId = 0;

/** @internal */
export function getToasterStore<Data>(toaster: Toaster<Data>) {
  const store = stores.get(toaster as Toaster<never>);
  if (!store) throw new Error("Coral: Toast.Provider needs a toaster from Toast.createToaster().");
  return store as unknown as ToasterStore<Data>;
}

export function createToaster<Data = unknown>(options: ToasterOptions = {}): Toaster<Data> {
  const { duration: defaultDuration = 5000, limit = 3 } = options;
  const listeners = new Set<() => void>();
  const mounted = new Map<string, number>();
  let toasts: readonly ToastObject<Data>[] = [];

  function commit(next: readonly ToastObject<Data>[]) {
    toasts = next;
    for (const listener of listeners) listener();
  }

  function remove(id: string) {
    if (toasts.some((toast) => toast.id === id)) commit(toasts.filter((toast) => toast.id !== id));
  }

  function requestClose(id: string, reason: ToastCloseReason, event?: Event) {
    const toast = toasts.find((item) => item.id === id);
    if (!toast || toast.closing) return false;
    let canceled = false;
    toast.onClose?.({
      reason,
      event,
      get isCanceled() {
        return canceled;
      },
      cancel() {
        canceled = true;
      },
    });
    if (canceled) return false;
    // Without a mounted Root nothing waits for exit animations.
    if (!mounted.has(id)) remove(id);
    else commit(toasts.map((item) => (item.id === id ? { ...item, closing: true } : item)));
    return true;
  }

  const toaster: Toaster<Data> = {
    create(toastOptions) {
      const id = toastOptions.id ?? `coral-toast-${++nextId}`;
      const toast: ToastObject<Data> = {
        ...toastOptions,
        id,
        priority: toastOptions.priority ?? "low",
        duration: toastOptions.duration ?? defaultDuration,
        closing: false,
      };
      // A replaced toast leaves immediately so the id identifies a single element.
      commit([toast, ...toasts.filter((item) => item.id !== id)]);
      const overflow = toasts.filter((item) => !item.closing).slice(limit);
      for (const item of overflow.toReversed()) requestClose(item.id, "limit");
      return id;
    },
    update(id, toastOptions) {
      const { id: _ignored, ...changes } = toastOptions as ToastOptions<Data>;
      void _ignored;
      if (!toasts.some((toast) => toast.id === id && !toast.closing)) return;
      commit(
        toasts.map((toast) =>
          toast.id === id
            ? {
                ...toast,
                ...changes,
                priority: changes.priority ?? toast.priority,
                duration: changes.duration ?? toast.duration,
              }
            : toast,
        ),
      );
    },
    close(id) {
      const targets = id === undefined ? toasts.map((toast) => toast.id) : [id];
      for (const target of targets) requestClose(target, "programmatic");
    },
  };

  stores.set(
    toaster as Toaster<never>,
    {
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      getSnapshot: () => toasts,
      requestClose,
      remove,
      mount(id) {
        mounted.set(id, (mounted.get(id) ?? 0) + 1);
        return () => {
          const count = (mounted.get(id) ?? 1) - 1;
          if (count > 0) mounted.set(id, count);
          else mounted.delete(id);
        };
      },
    } satisfies ToasterStore<Data> as unknown as ToasterStore<never>,
  );

  return toaster;
}
