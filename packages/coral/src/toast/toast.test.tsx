import axe from "axe-core";
import { createRef, StrictMode, type ComponentProps, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cdp, page, server, userEvent } from "vitest/browser";

import { Toast, type Toaster, type ToastCloseDetails, type ToastRootProps } from ".";
import { Toast as RootExportToast } from "..";

const fixtures: Array<{ root: Root; container: HTMLDivElement }> = [];
const styles: HTMLStyleElement[] = [];

// A pointer left over a toast from a previous test pauses its timer.
beforeEach(async () => {
  const parking = document.createElement("div");
  parking.style.cssText = "position: fixed; left: 0; top: 0; width: 8px; height: 8px";
  document.body.append(parking);
  await userEvent.hover(parking);
  parking.remove();
});

afterEach(() => {
  for (const { root, container } of fixtures.splice(0).toReversed()) {
    flushSync(() => root.unmount());
    container.remove();
  }
  for (const style of styles.splice(0)) style.remove();
});

function render(children: ReactNode) {
  const container = document.createElement("div");
  const root = createRoot(container);
  fixtures.push({ root, container });
  document.body.append(container);
  flushSync(() => root.render(children));
  return { container, rerender: (next: ReactNode) => flushSync(() => root.render(next)) };
}

function addStyle(css: string) {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  styles.push(style);
}

interface FixtureProps {
  toaster: Toaster;
  rootProps?: Partial<ToastRootProps> | undefined;
}

// Explicit tabIndex opts buttons into macOS WebKit's keyboard navigation.
function Fixture({ toaster, rootProps }: FixtureProps) {
  return (
    <>
      <button type="button" tabIndex={0} data-outside="">
        밖
      </button>
      <Toast.Provider toaster={toaster}>
        <Toast.Viewport
          aria-label="알림"
          data-viewport=""
          style={{ position: "fixed", right: 16, bottom: 16, width: 300 }}
        >
          {(toast) => (
            <Toast.Root
              toast={toast}
              data-toast={toast.id}
              style={{ height: 80, padding: 8, boxSizing: "border-box", background: "white" }}
              {...rootProps}
            >
              <Toast.Title />
              <Toast.Description />
              {toast.action && <Toast.Action tabIndex={0} />}
              <Toast.Close tabIndex={0} aria-label="닫기">
                ×
              </Toast.Close>
            </Toast.Root>
          )}
        </Toast.Viewport>
      </Toast.Provider>
    </>
  );
}

function setup(
  rootProps?: Partial<ToastRootProps>,
  options?: Parameters<typeof Toast.createToaster>[0],
) {
  const toaster = Toast.createToaster(options);
  const view = render(<Fixture toaster={toaster} rootProps={rootProps} />);
  return { toaster, ...view };
}

const act = <T,>(callback: () => T) => {
  let result!: T;
  flushSync(() => {
    result = callback();
  });
  return result;
};
const getToast = (id: string) => document.querySelector<HTMLElement>(`[data-toast="${id}"]`);
const getToasts = () => [...document.querySelectorAll<HTMLElement>("[data-toast]")];
const viewport = () => document.querySelector<HTMLElement>("[data-viewport]")!;
const politeRegion = () => viewport().querySelector<HTMLElement>('[role="status"]')!;
const assertiveRegion = () => viewport().querySelector<HTMLElement>('[role="alert"]')!;
const closeButton = (id: string) =>
  getToast(id)!.querySelector<HTMLButtonElement>("[data-toast-close]")!;
const nextFrame = () => new Promise(requestAnimationFrame);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function pointer(target: HTMLElement, type: string, x: number, y: number, time: number) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 41,
    pointerType: "mouse",
    isPrimary: true,
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
    clientX: x,
    clientY: y,
  });
  Object.defineProperty(event, "timeStamp", { value: time + 1000 });
  flushSync(() => target.dispatchEvent(event));
  return event;
}

function swipe(target: HTMLElement, dx: number, dy: number, duration = 500) {
  const rect = target.getBoundingClientRect();
  const x = rect.left + 4;
  const y = rect.top + 4;
  pointer(target, "pointerdown", x, y, 0);
  pointer(target, "pointermove", x + dx, y + dy, duration);
  return () => pointer(target, "pointerup", x + dx, y + dy, duration + 300);
}

function CustomSection(props: ComponentProps<"section">) {
  return <section {...props} />;
}

describe("Toast", () => {
  it("루트와 하위 경로에서 같은 파츠를 제공한다", () => {
    expect(RootExportToast).toBe(Toast);
    expect(Toast.createToaster).toBeTypeOf("function");
  });

  it("Viewport를 이름 있는 region으로 항상 렌더링하고 알림 영역을 미리 둔다", () => {
    setup();
    expect(viewport().tagName).toBe("SECTION");
    expect(viewport().getAttribute("aria-label")).toBe("알림");
    expect(viewport().tabIndex).toBe(-1);
    expect(politeRegion().textContent).toBe("");
    expect(assertiveRegion().textContent).toBe("");
    expect(getToasts()).toHaveLength(0);
  });

  it("create로 Toast를 추가하고 제목·설명을 연결한다", () => {
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "저장했습니다", description: "문서 1개" }));
    const toast = getToast(id)!;
    expect(toast.getAttribute("role")).toBe("group");
    expect(document.getElementById(toast.getAttribute("aria-labelledby")!)!.textContent).toBe(
      "저장했습니다",
    );
    expect(document.getElementById(toast.getAttribute("aria-describedby")!)!.textContent).toBe(
      "문서 1개",
    );
    expect(toast.dataset.priority).toBe("low");
  });

  it("Title·Description이 없으면 aria 연결을 생략하고 children을 우선한다", () => {
    const toaster = Toast.createToaster();
    render(
      <Toast.Provider toaster={toaster}>
        <Toast.Viewport aria-label="알림">
          {(toast) => (
            <Toast.Root toast={toast} data-toast={toast.id}>
              <Toast.Title>직접 쓴 제목</Toast.Title>
            </Toast.Root>
          )}
        </Toast.Viewport>
      </Toast.Provider>,
    );
    const id = act(() => toaster.create({ title: "무시" }));
    expect(getToast(id)!.textContent).toBe("직접 쓴 제목");
    expect(getToast(id)!.hasAttribute("aria-describedby")).toBe(false);
  });

  it("우선순위에 맞는 알림 영역에 텍스트를 전달하고 잠시 뒤 비운다", async () => {
    const { toaster } = setup();
    act(() => toaster.create({ title: "저장", description: "완료" }));
    expect(politeRegion().textContent).toBe("저장 완료");
    act(() => toaster.create({ title: "실패", priority: "high" }));
    expect(assertiveRegion().textContent).toBe("실패");
    expect(document.querySelector("[data-priority=high]")).not.toBeNull();
    await vi.waitFor(() => expect(politeRegion().textContent).toBe(""), { timeout: 2000 });
    await vi.waitFor(() => expect(assertiveRegion().textContent).toBe(""), { timeout: 2000 });
  });

  it("update로 내용이 바뀌면 다시 알리고 같은 내용이면 알리지 않는다", () => {
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "저장 중", duration: Infinity }));
    act(() => toaster.update(id, { title: "저장했습니다", duration: 5000 }));
    expect(getToast(id)!.textContent).toContain("저장했습니다");
    expect(politeRegion().textContent).toBe("저장했습니다");
    politeRegion().textContent = "";
    act(() => toaster.update(id, { duration: 6000 }));
    expect(politeRegion().textContent).toBe("");
  });

  it("duration이 지나면 timeout으로 닫고 Infinity는 유지한다", async () => {
    const onClose = vi.fn();
    const { toaster } = setup();
    const short = act(() => toaster.create({ title: "짧게", duration: 100, onClose }));
    const forever = act(() => toaster.create({ title: "계속", duration: Infinity }));
    await vi.waitFor(() => expect(getToast(short)).toBeNull());
    expect(onClose.mock.lastCall?.[0]).toMatchObject({ reason: "timeout", event: undefined });
    expect(getToast(forever)).not.toBeNull();
  });

  it("호버와 포커스 중에는 타이머를 멈춘다", async () => {
    const { toaster } = setup();
    // The duration leaves room for the time userEvent.hover takes to arrive.
    const id = act(() => toaster.create({ title: "알림", duration: 1000 }));
    await userEvent.hover(getToast(id)!);
    expect(viewport().hasAttribute("data-expanded")).toBe(true);
    await sleep(1300);
    expect(getToast(id)).not.toBeNull();
    await userEvent.unhover(getToast(id)!);
    expect(viewport().hasAttribute("data-expanded")).toBe(false);
    await vi.waitFor(() => expect(getToast(id)).toBeNull(), { timeout: 2000 });

    const next = act(() => toaster.create({ title: "포커스", duration: 300 }));
    closeButton(next).focus();
    await sleep(500);
    expect(getToast(next)).not.toBeNull();
    document.querySelector<HTMLElement>("[data-outside]")!.focus();
    await vi.waitFor(() => expect(getToast(next)).toBeNull());
  });

  it("update는 타이머를 다시 시작하고 없는 id는 무시한다", async () => {
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "알림", duration: 300 }));
    await new Promise((resolve) => setTimeout(resolve, 200));
    act(() => toaster.update(id, { title: "갱신" }));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(getToast(id)).not.toBeNull();
    await vi.waitFor(() => expect(getToast(id)).toBeNull());
    expect(() => act(() => toaster.update("missing", { title: "x" }))).not.toThrow();
  });

  it("같은 id로 create하면 기존 Toast를 바로 새 Toast로 바꾼다", () => {
    const onClose = vi.fn();
    const { toaster } = setup();
    act(() => toaster.create({ id: "save", title: "첫 번째", onClose }));
    act(() => toaster.create({ id: "other", title: "다른" }));
    act(() => toaster.create({ id: "save", title: "두 번째" }));
    expect(getToasts().map((toast) => toast.dataset.toast)).toEqual(["save", "other"]);
    expect(getToast("save")!.textContent).toContain("두 번째");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("close(id)와 close()는 programmatic으로 닫는다", async () => {
    const onClose = vi.fn();
    const { toaster } = setup();
    const first = act(() => toaster.create({ title: "1", onClose }));
    act(() => toaster.create({ title: "2", onClose }));
    act(() => toaster.create({ title: "3", onClose }));
    act(() => toaster.close(first));
    await vi.waitFor(() => expect(getToasts()).toHaveLength(2));
    expect(onClose.mock.lastCall?.[0]).toMatchObject({ reason: "programmatic" });
    act(() => toaster.close());
    await vi.waitFor(() => expect(getToasts()).toHaveLength(0));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("limit을 넘으면 가장 오래된 Toast를 limit으로 닫는다", async () => {
    const onClose = vi.fn();
    const { toaster } = setup(undefined, { limit: 2 });
    const oldest = act(() => toaster.create({ title: "1", onClose }));
    act(() => toaster.create({ title: "2" }));
    act(() => toaster.create({ title: "3" }));
    expect(onClose.mock.lastCall?.[0]).toMatchObject({ reason: "limit" });
    await vi.waitFor(() => expect(getToast(oldest)).toBeNull());
    expect(getToasts()).toHaveLength(2);
  });

  it("Close와 Action은 이유와 이벤트를 전달하고 cancel하면 유지한다", async () => {
    const onClose = vi.fn();
    const actionClick = vi.fn();
    const { toaster } = setup();
    const id = act(() =>
      toaster.create({
        title: "삭제함",
        action: { label: "실행 취소", onClick: actionClick },
        onClose,
      }),
    );
    const action = getToast(id)!.querySelector<HTMLButtonElement>("[data-toast-action]")!;
    expect(action.type).toBe("button");
    expect(action.textContent).toBe("실행 취소");
    await userEvent.click(action);
    expect(actionClick).toHaveBeenCalledOnce();
    expect(onClose.mock.lastCall?.[0]).toMatchObject({ reason: "action-press" });
    expect(onClose.mock.lastCall?.[0].event).toBeInstanceOf(MouseEvent);
    await vi.waitFor(() => expect(getToast(id)).toBeNull());

    const kept = act(() =>
      toaster.create({
        title: "유지",
        onClose: (details: ToastCloseDetails) => details.cancel(),
      }),
    );
    await userEvent.click(closeButton(kept));
    await nextFrame();
    expect(getToast(kept)).not.toBeNull();
    expect(getToast(kept)!.hasAttribute("data-closing")).toBe(false);
  });

  it("Action onClick에서 preventDefault하면 닫지 않는다", async () => {
    const onClose = vi.fn();
    const { toaster } = setup();
    const id = act(() =>
      toaster.create({
        title: "보기",
        action: { label: "열기", onClick: (event) => event.preventDefault() },
        onClose,
      }),
    );
    await userEvent.click(getToast(id)!.querySelector<HTMLElement>("[data-toast-action]")!);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("Escape는 포커스한 Toast를 닫고 다음 Toast로 포커스를 옮긴다", async () => {
    const onClose = vi.fn();
    const { toaster } = setup();
    const older = act(() => toaster.create({ title: "이전", duration: Infinity }));
    const newer = act(() => toaster.create({ title: "최신", duration: Infinity, onClose }));
    document.querySelector<HTMLElement>("[data-outside]")!.focus();
    closeButton(newer).focus();
    await userEvent.keyboard("{Escape}");
    expect(onClose.mock.lastCall?.[0]).toMatchObject({ reason: "escape-key" });
    expect(document.activeElement).toBe(closeButton(older));
    await vi.waitFor(() => expect(getToast(newer)).toBeNull());

    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getToast(older)).toBeNull());
    expect(document.activeElement).toBe(document.querySelector("[data-outside]"));
  });

  it("IME 조합 중의 Escape는 닫지 않는다", () => {
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "알림", duration: Infinity }));
    flushSync(() =>
      closeButton(id).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, isComposing: true }),
      ),
    );
    expect(getToast(id)!.hasAttribute("data-closing")).toBe(false);
  });

  it("종료 애니메이션이 끝날 때까지 data-closing·inert로 유지한 뒤 제거한다", async () => {
    addStyle("[data-toast][data-closing] { opacity: 0; transition: opacity 200ms linear; }");
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "알림", duration: Infinity }));
    act(() => toaster.close(id));
    const toast = getToast(id)!;
    expect(toast.hasAttribute("data-closing")).toBe(true);
    expect(toast.inert).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(getToast(id)).not.toBeNull();
    await vi.waitFor(() => expect(getToast(id)).toBeNull());
  });

  it("무한 애니메이션은 기다리지 않는다", async () => {
    addStyle(
      "@keyframes coral-toast-spin { to { rotate: 1turn; } } [data-toast] { animation: coral-toast-spin 1s infinite; }",
    );
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "알림", duration: Infinity }));
    act(() => toaster.close(id));
    await vi.waitFor(() => expect(getToast(id)).toBeNull());
  });

  it("쌓기 순서와 높이를 CSS 변수로 제공하고 닫히는 Toast는 제외한다", async () => {
    const { toaster } = setup();
    const first = act(() => toaster.create({ title: "1", duration: Infinity }));
    const second = act(() => toaster.create({ title: "2", duration: Infinity }));
    const third = act(() => toaster.create({ title: "3", duration: Infinity }));
    const vars = (id: string) => {
      const style = getToast(id)!.style;
      return [
        style.getPropertyValue("--toast-index"),
        style.getPropertyValue("--toast-offset"),
        style.getPropertyValue("--toast-height"),
      ];
    };
    expect(vars(third)).toEqual(["0", "0px", "80px"]);
    expect(vars(second)).toEqual(["1", "80px", "80px"]);
    expect(vars(first)).toEqual(["2", "160px", "80px"]);
    expect(viewport().style.getPropertyValue("--toast-count")).toBe("3");
    act(() => toaster.close(second));
    await vi.waitFor(() => expect(getToast(second)).toBeNull());
    expect(vars(first)).toEqual(["1", "80px", "80px"]);
    expect(viewport().style.getPropertyValue("--toast-count")).toBe("2");
  });

  it("허용한 방향으로 밀면 swipe로 닫고 이동 거리를 유지한다", () => {
    const onClose = vi.fn();
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "알림", duration: Infinity, onClose }));
    const toast = getToast(id)!;
    const release = swipe(toast, 120, 0);
    expect(toast.hasAttribute("data-dragging")).toBe(true);
    expect(toast.dataset.swipeDirection).toBe("right");
    expect(toast.style.getPropertyValue("--toast-swipe-offset-x")).toBe("120px");
    release();
    expect(onClose.mock.lastCall?.[0]).toMatchObject({ reason: "swipe" });
    expect(onClose.mock.lastCall?.[0].event).toBeInstanceOf(PointerEvent);
    expect(toast.hasAttribute("data-closing")).toBe(true);
    expect(toast.dataset.swipeDirection).toBe("right");
    expect(toast.style.getPropertyValue("--toast-swipe-offset-x")).toBe("120px");
  });

  it("짧은 이동은 원위치로 돌아가고 허용하지 않은 방향은 시작하지 않는다", () => {
    const onClose = vi.fn();
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "알림", duration: Infinity, onClose }));
    const toast = getToast(id)!;
    swipe(toast, 20, 0)();
    expect(toast.style.getPropertyValue("--toast-swipe-offset-x")).toBe("0px");
    expect(toast.hasAttribute("data-dragging")).toBe(false);
    swipe(toast, -120, 0)();
    swipe(toast, 0, -60)();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("swipeDirection으로 방향을 바꾸고 빈 배열이면 끈다", () => {
    const onClose = vi.fn();
    const { toaster, rerender } = setup({ swipeDirection: "left" });
    const id = act(() => toaster.create({ title: "알림", duration: Infinity, onClose }));
    swipe(getToast(id)!, 120, 0)();
    expect(onClose).not.toHaveBeenCalled();
    rerender(<Fixture toaster={toaster} rootProps={{ swipeDirection: [] }} />);
    swipe(getToast(id)!, -120, 0)();
    expect(onClose).not.toHaveBeenCalled();
    rerender(<Fixture toaster={toaster} rootProps={{ swipeDirection: "left" }} />);
    swipe(getToast(id)!, -120, 0)();
    expect(onClose.mock.lastCall?.[0]).toMatchObject({ reason: "swipe" });
  });

  it("swipe를 cancel하면 원위치로 돌아가고 드래그 중에는 타이머를 멈춘다", async () => {
    const { toaster } = setup();
    const id = act(() =>
      toaster.create({
        title: "알림",
        duration: 200,
        onClose: (details) => {
          if (details.reason === "swipe") details.cancel();
        },
      }),
    );
    const toast = getToast(id)!;
    const release = swipe(toast, 30, 0);
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(getToast(id)).not.toBeNull();
    pointer(toast, "pointermove", toast.getBoundingClientRect().left + 154, 0, 900);
    release();
    expect(toast.style.getPropertyValue("--toast-swipe-offset-x")).toBe("0px");
    expect(toast.hasAttribute("data-closing")).toBe(false);
  });

  it("버튼에서 시작한 드래그는 스와이프로 처리하지 않는다", () => {
    const onClose = vi.fn();
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "알림", duration: Infinity, onClose }));
    swipe(closeButton(id), 120, 0)();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("모든 DOM 파츠에 render·Props·Ref를 합성한다", async () => {
    const toaster = Toast.createToaster();
    const refs = {
      viewport: createRef<HTMLElement>(),
      root: createRef<HTMLDivElement>(),
      close: createRef<HTMLButtonElement>(),
    };
    const click = vi.fn();
    render(
      <Toast.Provider toaster={toaster}>
        <Toast.Viewport
          aria-label="알림"
          ref={refs.viewport}
          render={<CustomSection className="custom" />}
          className="extra"
        >
          {(toast) => (
            <Toast.Root toast={toast} ref={refs.root} role="status" render={<article />}>
              <Toast.Title render={<h2 />} />
              <Toast.Description render={<p />} />
              <Toast.Action render={<a href="#undo" />}>링크</Toast.Action>
              <Toast.Close ref={refs.close} onClick={click} render={<button type="button" />}>
                닫기
              </Toast.Close>
            </Toast.Root>
          )}
        </Toast.Viewport>
      </Toast.Provider>,
    );
    const id = act(() =>
      toaster.create({ title: "제목", description: "설명", duration: Infinity }),
    );
    expect(refs.viewport.current?.className).toBe("custom extra");
    expect(refs.root.current?.tagName).toBe("ARTICLE");
    expect(refs.root.current?.getAttribute("role")).toBe("status");
    expect(refs.root.current?.querySelector("h2")?.textContent).toBe("제목");
    expect(refs.root.current?.querySelector("p")?.textContent).toBe("설명");
    expect(refs.root.current?.querySelector("a")?.hasAttribute("type")).toBe(false);
    await userEvent.click(refs.close.current!);
    expect(click).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(document.querySelector("article")).toBeNull());
    void id;
  });

  it("Provider에 createToaster가 아닌 값을 넘기면 알린다", () => {
    expect(() =>
      renderToString(
        <Toast.Provider toaster={{ create: () => "", update() {}, close() {} }}>
          {null}
        </Toast.Provider>,
      ),
    ).toThrow(/createToaster/);
  });

  it("SSR hydration 후 Toast를 추가하고 닫는다", async () => {
    const toaster = Toast.createToaster();
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = renderToString(<Fixture toaster={toaster} />);
    expect(container.querySelector("section[aria-label]")).not.toBeNull();
    const errors = vi.fn();
    let root!: Root;
    flushSync(() => {
      root = hydrateRoot(container, <Fixture toaster={toaster} />, {
        onRecoverableError: errors,
      });
    });
    fixtures.push({ root, container });
    const id = act(() => toaster.create({ title: "알림", duration: Infinity }));
    await userEvent.click(closeButton(id));
    await vi.waitFor(() => expect(getToast(id)).toBeNull());
    expect(errors).not.toHaveBeenCalled();
  });

  it("StrictMode에서도 닫기 요청을 한 번만 전달한다", async () => {
    const onClose = vi.fn();
    const toaster = Toast.createToaster();
    render(
      <StrictMode>
        <Fixture toaster={toaster} />
      </StrictMode>,
    );
    const id = act(() => toaster.create({ title: "알림", duration: 150, onClose }));
    expect(politeRegion().textContent).toBe("알림");
    await vi.waitFor(() => expect(getToast(id)).toBeNull());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("문서가 숨겨지거나 창이 포커스를 잃은 동안 타이머를 멈춘다", async () => {
    const { toaster } = setup();
    const hidden = act(() => toaster.create({ title: "숨김", duration: 300 }));
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    try {
      flushSync(() => document.dispatchEvent(new Event("visibilitychange")));
      await sleep(500);
      expect(getToast(hidden)).not.toBeNull();
    } finally {
      delete (document as { visibilityState?: string }).visibilityState;
      flushSync(() => document.dispatchEvent(new Event("visibilitychange")));
    }
    await vi.waitFor(() => expect(getToast(hidden)).toBeNull());

    const blurred = act(() => toaster.create({ title: "창", duration: 300 }));
    flushSync(() => window.dispatchEvent(new Event("blur")));
    await sleep(500);
    expect(getToast(blurred)).not.toBeNull();
    flushSync(() => window.dispatchEvent(new Event("focus")));
    await vi.waitFor(() => expect(getToast(blurred)).toBeNull());
  });

  it("일시 정지가 끝나면 처음이 아니라 남은 시간부터 이어간다", async () => {
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "알림", duration: 800 }));
    await sleep(500);
    flushSync(() => window.dispatchEvent(new Event("blur")));
    await sleep(400);
    expect(getToast(id)).not.toBeNull();
    const resumed = performance.now();
    flushSync(() => window.dispatchEvent(new Event("focus")));
    await vi.waitFor(() => expect(getToast(id)).toBeNull(), { interval: 10 });
    expect(performance.now() - resumed).toBeLessThan(600);
  });

  it("다음 Toast가 없으면 이전 Toast, 그다음 Viewport로 포커스를 옮긴다", async () => {
    const { toaster } = setup();
    const newer = act(() => toaster.create({ title: "최신", duration: Infinity }));
    act(() => toaster.create({ title: "가장 최신", duration: Infinity }));
    const older = act(() => toaster.create({ id: "older", title: "이전", duration: Infinity }));
    void older;
    // DOM order is newest first, so the oldest toast is last.
    const last = getToasts().at(-1)!.dataset.toast!;
    expect(last).toBe(newer);
    (document.activeElement as HTMLElement | null)?.blur();
    closeButton(last).focus();
    await userEvent.keyboard("{Escape}");
    const previous = getToasts()
      .filter((toast) => !toast.hasAttribute("data-closing"))
      .at(-1)!;
    expect(document.activeElement).toBe(previous.querySelector("[data-toast-close]"));

    act(() => toaster.close());
    await vi.waitFor(() => expect(getToasts()).toHaveLength(0));
    const only = act(() => toaster.create({ title: "하나", duration: Infinity }));
    (document.activeElement as HTMLElement | null)?.blur();
    closeButton(only).focus();
    await userEvent.keyboard("{Escape}");
    expect(document.activeElement).toBe(viewport());
  });

  it("기본 방향인 아래로 밀어도 닫는다", () => {
    const onClose = vi.fn();
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "알림", duration: Infinity, onClose }));
    const toast = getToast(id)!;
    const release = swipe(toast, 0, 40);
    expect(toast.dataset.swipeDirection).toBe("down");
    expect(toast.style.getPropertyValue("--toast-swipe-offset-y")).toBe("40px");
    release();
    expect(onClose.mock.lastCall?.[0]).toMatchObject({ reason: "swipe" });
  });

  it("드래그가 만든 클릭을 막고 다음 일반 클릭은 전달한다", () => {
    const click = vi.fn();
    const { toaster } = setup({ onClick: click });
    const id = act(() =>
      toaster.create({
        title: "알림",
        duration: Infinity,
        onClose: (details) => details.cancel(),
      }),
    );
    const toast = getToast(id)!;
    swipe(toast, 120, 0)();
    const init = { bubbles: true, cancelable: true, detail: 1 };
    flushSync(() => toast.dispatchEvent(new MouseEvent("click", init)));
    expect(click).not.toHaveBeenCalled();
    flushSync(() => toast.dispatchEvent(new MouseEvent("click", init)));
    expect(click).toHaveBeenCalledOnce();
  });

  it("스크롤 영역과 마우스로 선택할 텍스트에서 시작한 드래그는 처리하지 않는다", () => {
    const onClose = vi.fn();
    const toaster = Toast.createToaster();
    render(
      <Toast.Provider toaster={toaster}>
        <Toast.Viewport
          aria-label="알림"
          style={{ position: "fixed", left: 16, top: 16, width: 300 }}
        >
          {(toast) => (
            <Toast.Root toast={toast} data-toast={toast.id} style={{ padding: 8 }}>
              <Toast.Title data-title="" />
              <div data-scroll="" style={{ height: 40, overflow: "auto" }}>
                <div style={{ height: 200 }} />
              </div>
            </Toast.Root>
          )}
        </Toast.Viewport>
      </Toast.Provider>,
    );
    const id = act(() => toaster.create({ title: "선택할 텍스트", duration: Infinity, onClose }));
    const toast = getToast(id)!;
    swipe(toast.querySelector<HTMLElement>("[data-title]")!, 120, 0)();
    swipe(toast.querySelector<HTMLElement>("[data-scroll]")!, 120, 0)();
    expect(onClose).not.toHaveBeenCalled();
    expect(toast.hasAttribute("data-dragging")).toBe(false);
  });

  it("하위 요소의 종료 애니메이션은 기다리지 않는다", async () => {
    addStyle(
      "[data-toast][data-closing] [data-toast-title] { opacity: 0; transition: opacity 5s; }",
    );
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "알림", duration: Infinity }));
    act(() => toaster.close(id));
    await vi.waitFor(() => expect(getToast(id)).toBeNull());
  });

  it("마운트된 Root가 없는 Toast는 닫을 때 바로 제거한다", () => {
    const toaster = Toast.createToaster();
    const onClose = vi.fn();
    const id = toaster.create({ title: "미표시", onClose });
    toaster.close(id);
    expect(onClose.mock.lastCall?.[0]).toMatchObject({ reason: "programmatic" });
    render(<Fixture toaster={toaster} />);
    expect(getToasts()).toHaveLength(0);
  });

  it("닫히는 중인 Toast의 update는 무시한다", async () => {
    addStyle("[data-toast][data-closing] { opacity: 0; transition: opacity 300ms linear; }");
    const { toaster } = setup();
    const id = act(() => toaster.create({ title: "원래", duration: Infinity }));
    act(() => toaster.close(id));
    act(() => toaster.update(id, { title: "바뀜" }));
    expect(getToast(id)!.textContent).toContain("원래");
    expect(getToast(id)!.hasAttribute("data-closing")).toBe(true);
    await vi.waitFor(() => expect(getToast(id)).toBeNull());
  });

  it.skipIf(server.browser !== "chromium")("실제 터치로 밀어 닫는다", async () => {
    // Touch coordinates map to the page only while the test frame is not scaled.
    const original = { width: innerWidth, height: innerHeight };
    await page.viewport(800, 700);
    const session = cdp();
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    const frame = window.frameElement?.getBoundingClientRect();
    let touching = false;
    async function touch(type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) {
      await session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          type === "touchEnd"
            ? []
            : [{ x: x + (frame?.left ?? 0), y: y + (frame?.top ?? 0), id: 1 }],
      });
      touching = type !== "touchEnd";
    }
    try {
      const onClose = vi.fn();
      const { toaster } = setup();
      const id = act(() => toaster.create({ title: "알림", duration: Infinity, onClose }));
      const rect = getToast(id)!.getBoundingClientRect();
      // The padding keeps the press on the Root instead of its text or buttons.
      const y = rect.top + 4;
      await touch("touchStart", rect.left + 4, y);
      for (const dx of [10, 30, 60, 100]) await touch("touchMove", rect.left + 4 + dx, y);
      await vi.waitFor(() => expect(getToast(id)!.hasAttribute("data-dragging")).toBe(true));
      await touch("touchEnd", rect.left + 104, y);
      await vi.waitFor(() => expect(onClose.mock.lastCall?.[0]).toMatchObject({ reason: "swipe" }));
      await vi.waitFor(() => expect(getToast(id)).toBeNull());
    } finally {
      if (touching) await touch("touchEnd", 0, 0);
      await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
      await page.viewport(original.width, original.height);
    }
  });

  it("axe 위반 없이 렌더링한다", async () => {
    const { toaster } = setup();
    act(() => toaster.create({ title: "저장", description: "완료", duration: Infinity }));
    act(() =>
      toaster.create({
        title: "삭제",
        action: { label: "취소" },
        priority: "high",
        duration: Infinity,
      }),
    );
    expect((await axe.run(document.body)).violations).toEqual([]);
  });
});
