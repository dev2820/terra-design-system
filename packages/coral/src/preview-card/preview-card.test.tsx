import axe from "axe-core";
import {
  createRef,
  StrictMode,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import {
  PreviewCard,
  type PreviewCardContentProps,
  type PreviewCardPositionerProps,
  type PreviewCardRootProps,
  type PreviewCardTriggerProps,
} from ".";
import { PreviewCard as RootExportPreviewCard } from "..";

const fixtures: Array<{ root: Root; container: HTMLDivElement }> = [];
const cleanups: Array<() => void> = [];
const originalViewport = { width: innerWidth, height: innerHeight };

beforeAll(() => page.viewport(800, 600));
afterAll(() => page.viewport(originalViewport.width, originalViewport.height));

afterEach(async () => {
  const outside = document.querySelector<HTMLElement>("[data-outside]");
  if (outside) await userEvent.hover(outside);
  for (const { root, container } of fixtures.splice(0).toReversed()) {
    flushSync(() => root.unmount());
    container.remove();
  }
  for (const cleanup of cleanups.splice(0).toReversed()) cleanup();
});

function render(children: ReactNode) {
  const container = document.createElement("div");
  const root = createRoot(container);
  const fixture = { root, container };
  fixtures.push(fixture);
  document.body.append(container);
  flushSync(() => root.render(children));
  return {
    container,
    rerender: (next: ReactNode) => flushSync(() => root.render(next)),
    unmount() {
      flushSync(() => root.unmount());
      container.remove();
      fixtures.splice(fixtures.indexOf(fixture), 1);
    },
  };
}

interface FixtureProps {
  rootProps?: PreviewCardRootProps;
  triggerProps?: PreviewCardTriggerProps;
  contentProps?: PreviewCardContentProps;
  positionerProps?: PreviewCardPositionerProps;
  portal?: boolean;
  body?: ReactNode;
}

function Fixture({
  rootProps,
  triggerProps,
  contentProps,
  positionerProps,
  portal = true,
  body,
}: FixtureProps) {
  // Geometry supports pointer movement and placement checks. Explicit tabIndex
  // opts fixture controls into macOS WebKit's keyboard navigation.
  const popup = (
    <PreviewCard.Positioner sideOffset={20} data-positioner="" {...positionerProps}>
      <PreviewCard.Content
        style={{ width: 180, height: 80, background: "white" }}
        data-content=""
        {...contentProps}
      >
        <PreviewCard.Arrow data-arrow="" style={{ width: 8, height: 8 }} />
        {body ?? <p>링크 목적지에 있는 보조 정보</p>}
      </PreviewCard.Content>
    </PreviewCard.Positioner>
  );
  return (
    <>
      <button tabIndex={0} data-before="">
        이전
      </button>
      <PreviewCard.Root openDelay={30} closeDelay={60} {...rootProps}>
        <PreviewCard.Trigger
          href="#preview-destination"
          tabIndex={0}
          data-trigger=""
          style={{ position: "fixed", left: "45%", top: "45%", width: 100, height: 30 }}
          {...triggerProps}
        >
          목적지
        </PreviewCard.Trigger>
        {portal ? <PreviewCard.Portal data-portal="">{popup}</PreviewCard.Portal> : popup}
      </PreviewCard.Root>
      <button tabIndex={0} data-after="">
        다음
      </button>
      <button tabIndex={0} data-outside="" style={{ position: "fixed", bottom: 8, left: 8 }}>
        바깥
      </button>
    </>
  );
}

const getTrigger = () => document.querySelector<HTMLAnchorElement>("[data-trigger]")!;
const getContent = () => document.querySelector<HTMLDivElement>("[data-content]");
const getPositioner = () => document.querySelector<HTMLDivElement>("[data-positioner]")!;
const getBefore = () => document.querySelector<HTMLButtonElement>("[data-before]")!;
const getAfter = () => document.querySelector<HTMLButtonElement>("[data-after]")!;
const getOutside = () => document.querySelector<HTMLButtonElement>("[data-outside]")!;
function dispatchPointer(
  target: Element,
  type: string,
  options: PointerEventInit = {},
  prevented = false,
) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    isPrimary: true,
    pointerId: 1,
    pointerType: "mouse",
    clientX: 5,
    clientY: 5,
    ...options,
  });
  if (prevented) event.preventDefault();
  target.dispatchEvent(event);
}

function dispatchGesture(
  inside: Element,
  outside: Element,
  gesture: "inside-drag" | "outside-drag" | "touch-scroll" | "secondary" | "cancel" | "prevented",
) {
  const target = gesture === "inside-drag" ? inside : outside;
  const options: PointerEventInit =
    gesture === "secondary"
      ? { button: 2 }
      : gesture === "touch-scroll"
        ? { pointerType: "touch" }
        : {};
  dispatchPointer(target, "pointerdown", options, gesture === "prevented");
  if (gesture === "cancel" || gesture === "touch-scroll")
    dispatchPointer(outside, "pointercancel", options);
  dispatchPointer(outside, "pointerup", {
    ...options,
    clientX: gesture === "outside-drag" || gesture === "touch-scroll" ? 50 : 5,
  });
  outside.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      detail: 1,
      button: options.button ?? 0,
    }),
  );
}

const gestures = [
  "inside-drag",
  "outside-drag",
  "touch-scroll",
  "secondary",
  "cancel",
  "prevented",
] as const;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function expectOpen() {
  await vi.waitFor(() => expect(getPositioner()?.matches(":popover-open")).toBe(true));
}

async function openPreview() {
  await userEvent.hover(getTrigger());
  await expectOpen();
}

async function focusTrigger() {
  getBefore().focus();
  await userEvent.tab();
  expect(document.activeElement).toBe(getTrigger());
}

function CustomLink(props: ComponentProps<"a">) {
  return <a {...props} data-custom-link="" />;
}

function CustomContainer(props: ComponentProps<"div">) {
  return <div {...props} data-custom-container="" />;
}

function InitiallyFocusedLink({ ref, ...props }: ComponentProps<"a">) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  useImperativeHandle(ref, () => linkRef.current!);

  useLayoutEffect(() => {
    linkRef.current?.focus();
  }, []);

  return <a {...props} ref={linkRef} />;
}

function ControlledFixture() {
  const [open, setOpen] = useState(false);
  return <Fixture rootProps={{ open, onOpenChange: setOpen }} />;
}

function InteractiveBody({ onLink }: { onLink?: () => void }) {
  const [following, setFollowing] = useState(false);
  return (
    <>
      <a
        href="#profile"
        tabIndex={0}
        data-card-link=""
        onClick={(event) => {
          event.preventDefault();
          onLink?.();
        }}
      >
        프로필 보기
      </a>
      <button
        type="button"
        tabIndex={0}
        data-card-button=""
        onClick={() => setFollowing(!following)}
      >
        {following ? "팔로잉" : "팔로우"}
      </button>
    </>
  );
}

function RemovableControl() {
  const [visible, setVisible] = useState(true);
  return visible ? (
    <button type="button" tabIndex={0} data-remove-control="" onClick={() => setVisible(false)}>
      작업 완료
    </button>
  ) : (
    <p>완료됨</p>
  );
}

const getCardLink = () => document.querySelector<HTMLAnchorElement>("[data-card-link]")!;
const getCardButton = () => document.querySelector<HTMLButtonElement>("[data-card-button]")!;

// Native link navigation belongs to the browser. These tests verify Coral's
// supplementary preview, timing, hover, focus and rendering contract.
describe("PreviewCard", () => {
  it("링크 의미와 목적지를 유지하고 닫힌 미리보기는 렌더링하지 않는다", async () => {
    render(<Fixture />);
    expect(RootExportPreviewCard.Root).toBe(PreviewCard.Root);
    expect(getTrigger().tagName).toBe("A");
    expect(getTrigger().getAttribute("href")).toBe("#preview-destination");
    await expect.element(getTrigger()).toHaveAccessibleName("목적지");
    for (const attribute of ["aria-haspopup", "aria-expanded", "aria-controls", "aria-describedby"])
      expect(getTrigger().hasAttribute(attribute)).toBe(false);
    expect(getContent()).toBeNull();
    expect(getPositioner()).toBeNull();
  });

  it("지연 후 표시하고 마우스 호버는 포커스를 옮기지 않는다", async () => {
    const onOpenChange = vi.fn();
    let entered = 0;
    render(
      <Fixture
        rootProps={{ openDelay: 180, onOpenChange }}
        triggerProps={{
          onPointerEnter: () => {
            entered = performance.now();
          },
        }}
      />,
    );
    getBefore().focus();
    await userEvent.hover(getTrigger());
    expect(getContent()).toBeNull();
    await expectOpen();
    expect(performance.now() - entered).toBeGreaterThanOrEqual(170);
    expect(document.activeElement).toBe(getBefore());
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({
        reason: "trigger-hover",
        event: expect.any(PointerEvent),
        trigger: getTrigger(),
      }),
    );
    expect(getTrigger().hasAttribute("data-open")).toBe(true);
  });

  it("열기 전에 포인터가 떠나면 예약을 취소한다", async () => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ openDelay: 600, onOpenChange }} />);
    await userEvent.hover(getTrigger());
    await userEvent.hover(getOutside());
    await wait(650);
    expect(getContent()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("포인터가 떠나면 닫기 지연 후 제거한다", async () => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ closeDelay: 180, onOpenChange }} />);
    await openPreview();
    await userEvent.hover(getOutside());
    expect(getContent()).not.toBeNull();
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "pointer-leave" }),
    );
  });

  it("카드 위의 호버는 표시를 유지하고 Trigger로 돌아오면 닫기 예약을 취소한다", async () => {
    render(<Fixture rootProps={{ closeDelay: 120 }} />);
    await openPreview();
    await userEvent.hover(getContent()!);
    await wait(160);
    expect(getContent()).not.toBeNull();
    await userEvent.hover(getOutside());
    await userEvent.hover(getTrigger());
    await wait(160);
    expect(getContent()).not.toBeNull();
  });

  it.each(["top", "right", "bottom", "left"] as const)(
    "%s 배치에서 간격을 천천히 건너도 카드를 유지한다",
    async (side) => {
      render(<Fixture rootProps={{ closeDelay: 40 }} positionerProps={{ side, sideOffset: 60 }} />);
      await openPreview();
      await vi.waitFor(() => expect(getPositioner().dataset.side).toBe(side));
      const trigger = getTrigger().getBoundingClientRect();
      const popup = getContent()!.getBoundingClientRect();
      const actualSide = getPositioner().dataset.side;
      const vertical = actualSide === "top" || actualSide === "bottom";
      const gap = document.createElement("div");
      const x = vertical
        ? (trigger.left + trigger.right) / 2
        : actualSide === "right"
          ? (trigger.right + popup.left) / 2
          : (popup.right + trigger.left) / 2;
      const y = vertical
        ? actualSide === "bottom"
          ? (trigger.bottom + popup.top) / 2
          : (popup.bottom + trigger.top) / 2
        : (trigger.top + trigger.bottom) / 2;
      Object.assign(gap.style, {
        position: "fixed",
        left: `${x - 2}px`,
        top: `${y - 2}px`,
        width: "4px",
        height: "4px",
      });
      document.body.append(gap);
      cleanups.push(() => gap.remove());
      await userEvent.hover(gap);
      await wait(100);
      expect(getContent()).not.toBeNull();
      await userEvent.hover(getContent()!);
      await wait(100);
      expect(getContent()).not.toBeNull();
      await userEvent.hover(getOutside());
      await vi.waitFor(() => expect(getContent()).toBeNull());
    },
  );

  it("이동 간격에서 경로를 벗어나면 닫는다", async () => {
    render(<Fixture positionerProps={{ sideOffset: 100 }} />);
    await openPreview();
    const trigger = getTrigger().getBoundingClientRect();
    const gap = document.createElement("div");
    Object.assign(gap.style, {
      position: "fixed",
      left: `${trigger.left + 40}px`,
      top: `${trigger.bottom + 40}px`,
      width: "4px",
      height: "4px",
    });
    document.body.append(gap);
    cleanups.push(() => gap.remove());
    await userEvent.hover(gap);
    await wait(100);
    expect(getContent()).not.toBeNull();
    await userEvent.hover(getOutside());
    await vi.waitFor(() => expect(getContent()).toBeNull());
  });

  it("키보드 포커스로 열고 Tab으로 다음 링크 순서를 유지하며 닫는다", async () => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ onOpenChange }} />);
    await focusTrigger();
    await expectOpen();
    expect(document.activeElement).toBe(getTrigger());
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "trigger-focus", event: expect.any(FocusEvent) }),
    );
    await userEvent.tab();
    expect(document.activeElement).toBe(getAfter());
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "focus-outside" }),
    );
  });

  it.each([false, true])(
    "Portal=%s에서 카드 내부 포커스를 유지하고 Tab으로 다음 요소까지 이동한다",
    async (portal) => {
      render(<Fixture portal={portal} body={<InteractiveBody />} />);
      await focusTrigger();
      await expectOpen();
      await userEvent.tab();
      expect(document.activeElement).toBe(getCardLink());
      await wait(120);
      expect(getContent()).not.toBeNull();
      await userEvent.tab();
      expect(document.activeElement).toBe(getCardButton());
      await wait(120);
      expect(getContent()).not.toBeNull();
      await userEvent.tab();
      expect(document.activeElement).toBe(getAfter());
      await vi.waitFor(() => expect(getContent()).toBeNull());
    },
  );

  it("Shift+Tab은 이전 요소로 이동하고 열기 예약을 취소한다", async () => {
    render(<Fixture rootProps={{ openDelay: 180 }} />);
    await focusTrigger();
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(getBefore());
    await wait(220);
    expect(getContent()).toBeNull();
  });

  it.each([false, true])(
    "Portal=%s에서 Shift+Tab으로 내부 컨트롤과 Trigger를 거쳐 이전 요소로 이동한다",
    async (portal) => {
      render(<Fixture portal={portal} body={<InteractiveBody />} />);
      await focusTrigger();
      await expectOpen();
      await userEvent.tab();
      await userEvent.tab();
      expect(document.activeElement).toBe(getCardButton());
      await userEvent.tab({ shift: true });
      expect(document.activeElement).toBe(getCardLink());
      await userEvent.tab({ shift: true });
      expect(document.activeElement).toBe(getTrigger());
      await wait(120);
      expect(getContent()).not.toBeNull();
      await userEvent.tab({ shift: true });
      expect(document.activeElement).toBe(getBefore());
      await vi.waitFor(() => expect(getContent()).toBeNull());
    },
  );

  it("내부 버튼을 클릭한 뒤 포인터가 떠나도 키보드 조작과 표시를 유지한다", async () => {
    render(<Fixture body={<InteractiveBody />} />);
    await openPreview();
    await userEvent.click(getCardButton());
    expect(getCardButton().textContent).toBe("팔로잉");
    await userEvent.hover(getOutside());
    await wait(120);
    expect(document.activeElement).toBe(getCardButton());
    expect(getContent()).not.toBeNull();
    await userEvent.keyboard(" ");
    expect(getCardButton().textContent).toBe("팔로우");
    await userEvent.keyboard("{Enter}");
    expect(getCardButton().textContent).toBe("팔로잉");
    expect(getContent()).not.toBeNull();
  });

  it("내부 링크를 포인터와 Enter로 실행하고 포커스를 유지한다", async () => {
    const onLink = vi.fn();
    render(<Fixture body={<InteractiveBody onLink={onLink} />} />);
    await openPreview();
    await userEvent.click(getCardLink());
    expect(onLink).toHaveBeenCalledTimes(1);
    await userEvent.hover(getOutside());
    await wait(120);
    expect(document.activeElement).toBe(getCardLink());
    await userEvent.keyboard("{Enter}");
    expect(onLink).toHaveBeenCalledTimes(2);
    expect(getContent()).not.toBeNull();
  });

  it("카드 안에서 Escape로 닫으면 Trigger로 포커스를 복원하고 다시 열지 않는다", async () => {
    render(<Fixture body={<InteractiveBody />} />);
    await focusTrigger();
    await expectOpen();
    await userEvent.tab();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(getTrigger()));
    await wait(120);
    expect(getContent()).toBeNull();
    await userEvent.tab();
    expect(document.activeElement).toBe(getAfter());
    await userEvent.tab({ shift: true });
    await expectOpen();
  });

  it("내부 버튼에 포커스가 있을 때 외부 클릭으로 닫아도 목적지 포커스를 유지한다", async () => {
    render(<Fixture body={<InteractiveBody />} />);
    await openPreview();
    await userEvent.click(getCardButton());
    await userEvent.click(getOutside());
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(document.activeElement).toBe(getOutside());
  });

  it("부모가 카드를 닫으면 내부 포커스를 Trigger로 돌려놓고 새 열기 요청을 만들지 않는다", async () => {
    const onOpenChange = vi.fn();
    const view = render(
      <Fixture body={<InteractiveBody />} rootProps={{ open: true, onOpenChange }} />,
    );
    await expectOpen();
    await userEvent.click(getCardButton());
    view.rerender(<Fixture body={<InteractiveBody />} rootProps={{ open: false, onOpenChange }} />);
    await vi.waitFor(() => expect(document.activeElement).toBe(getTrigger()));
    await wait(120);
    expect(getContent()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("내부 포커스가 있는 카드의 닫기를 취소하면 포커스와 표시를 유지한다", async () => {
    render(
      <Fixture
        body={<InteractiveBody />}
        rootProps={{
          onOpenChange: (open, details) => {
            if (!open) details.cancel();
          },
        }}
      />,
    );
    await openPreview();
    await userEvent.click(getCardButton());
    await userEvent.keyboard("{Escape}");
    expect(document.activeElement).toBe(getCardButton());
    expect(getContent()).not.toBeNull();
  });

  it("부모가 닫기 요청을 반영할 때까지 내부 포커스를 이동하지 않는다", async () => {
    const onOpenChange = vi.fn();
    render(<Fixture body={<InteractiveBody />} rootProps={{ open: true, onOpenChange }} />);
    await expectOpen();
    await userEvent.click(getCardButton());
    await userEvent.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "escape-key" }),
    );
    expect(document.activeElement).toBe(getCardButton());
    expect(getContent()).not.toBeNull();
  });

  it.each(["focus", "pointer"])(
    "포커스된 컨트롤을 제거한 뒤 %s가 외부로 이동하면 닫는다",
    async (interaction) => {
      render(<Fixture body={<RemovableControl />} />);
      if (interaction === "focus") {
        await focusTrigger();
        await expectOpen();
        await userEvent.tab();
        await userEvent.keyboard("{Enter}");
        getAfter().focus();
      } else {
        await openPreview();
        await userEvent.click(document.querySelector<HTMLButtonElement>("[data-remove-control]")!);
        await userEvent.hover(getOutside());
      }
      expect(document.querySelector("[data-remove-control]")).toBeNull();
      await vi.waitFor(() => expect(getContent()).toBeNull());
    },
  );

  it.each([false, true])(
    "StrictMode=%s에서 합성한 링크가 마운트 시 포커스를 받아도 지연 후 표시한다",
    async (strict) => {
      const keyboardButtons = [document.createElement("button"), document.createElement("button")];
      for (const button of keyboardButtons) button.tabIndex = 0;
      document.body.append(...keyboardButtons);
      cleanups.push(() => keyboardButtons.forEach((button) => button.remove()));
      keyboardButtons[0]!.focus();
      await userEvent.tab();
      expect(document.activeElement).toBe(keyboardButtons[1]);
      const fixture = <Fixture triggerProps={{ render: <InitiallyFocusedLink /> }} />;
      render(strict ? <StrictMode>{fixture}</StrictMode> : fixture);
      expect(document.activeElement).toBe(getTrigger());
      expect(getTrigger().matches(":focus-visible")).toBe(true);
      await expectOpen();
    },
  );

  it("키보드 포커스가 남아 있으면 포인터가 떠나도 표시를 유지한다", async () => {
    render(<Fixture />);
    await focusTrigger();
    await expectOpen();
    await userEvent.hover(getTrigger());
    await userEvent.hover(getOutside());
    await wait(100);
    expect(getContent()).not.toBeNull();
    await userEvent.tab();
    await vi.waitFor(() => expect(getContent()).toBeNull());
  });

  it("Escape로 닫고 포인터와 포커스의 위치를 유지한다", async () => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ onOpenChange }} />);
    getBefore().focus();
    await openPreview();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(document.activeElement).toBe(getBefore());
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "escape-key", event: expect.any(KeyboardEvent) }),
    );
    await wait(100);
    expect(getContent()).toBeNull();
    await userEvent.hover(getOutside());
    await openPreview();
  });

  it("키보드로 Escape를 누르면 같은 포커스에서 다시 열지 않는다", async () => {
    render(<Fixture />);
    await focusTrigger();
    await expectOpen();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(document.activeElement).toBe(getTrigger());
    await wait(100);
    expect(getContent()).toBeNull();
  });

  it("여러 카드에서 Escape는 마지막으로 열린 카드부터 닫는다", async () => {
    render(
      <>
        <Fixture rootProps={{ defaultOpen: true }} />
        <PreviewCard.Root defaultOpen>
          <PreviewCard.Trigger href="#second" style={{ position: "fixed", right: 8, top: 8 }}>
            다른 목적지
          </PreviewCard.Trigger>
          <PreviewCard.Portal>
            <PreviewCard.Positioner>
              <PreviewCard.Content data-second="">다른 미리보기</PreviewCard.Content>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        </PreviewCard.Root>
      </>,
    );
    await vi.waitFor(() => expect(document.querySelector("[data-second]")).not.toBeNull());
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(document.querySelector("[data-second]")).toBeNull());
    expect(getContent()).not.toBeNull();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
  });

  it("Trigger 클릭은 미리보기를 닫으며 링크 기본 동작을 허용한다", async () => {
    let prevented: boolean | undefined;
    const original = location.href;
    const listener = (event: MouseEvent) => {
      if (event.target === getTrigger()) prevented = event.defaultPrevented;
    };
    document.addEventListener("click", listener);
    cleanups.push(() => {
      document.removeEventListener("click", listener);
      history.replaceState(null, "", original);
    });
    render(<Fixture />);
    await openPreview();
    await userEvent.click(getTrigger());
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(prevented).toBe(false);
  });

  it("외부 클릭으로 닫고 목적지 포커스를 유지한다", async () => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ onOpenChange }} />);
    await openPreview();
    await userEvent.click(getOutside());
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(document.activeElement).toBe(getOutside());
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "outside-press" }),
    );
  });

  it.each(gestures)("%s 포인터 동작을 외부 클릭으로 처리하지 않는다", async (gesture) => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ onOpenChange }} body={<InteractiveBody />} />);
    await openPreview();
    onOpenChange.mockClear();
    dispatchGesture(
      page.getByRole("link", { name: "프로필 보기" }).element(),
      getOutside(),
      gesture,
    );
    await new Promise(requestAnimationFrame);
    expect(getContent()).not.toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it.each(["touch", "pen"])("%s 포인터로 호버 미리보기를 열지 않는다", async (pointerType) => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ onOpenChange }} />);
    getTrigger().dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType }));
    await wait(100);
    expect(getContent()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("Content와 내부 컨트롤을 접근성 트리에 노출하고 사용자 이름과 역할을 유지한다", async () => {
    render(
      <Fixture
        rootProps={{ defaultOpen: true }}
        body={<InteractiveBody />}
        contentProps={{ role: "group", "aria-label": "프로필 미리보기" }}
      />,
    );
    await expectOpen();
    expect(getContent()!.hasAttribute("aria-hidden")).toBe(false);
    expect(getContent()!.tabIndex).toBe(-1);
    await expect.element(getContent()!).toHaveAccessibleName("프로필 미리보기");
    await expect.element(page.getByRole("link", { name: "프로필 보기" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "팔로우", exact: true })).toBeVisible();
    expect(
      (await axe.run(document.body, { rules: { region: { enabled: false } } })).violations,
    ).toEqual([]);
  });

  it("제어 상태는 부모가 반영한 값으로 표시한다", async () => {
    const onOpenChange = vi.fn();
    const view = render(<Fixture rootProps={{ open: false, onOpenChange }} />);
    await userEvent.hover(getTrigger());
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything()));
    expect(getContent()).toBeNull();
    view.rerender(<Fixture rootProps={{ open: true, onOpenChange }} />);
    await expectOpen();
    await userEvent.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything());
    expect(getContent()).not.toBeNull();
    view.rerender(<Fixture rootProps={{ open: false, onOpenChange }} />);
    expect(getContent()).toBeNull();
  });

  it("제어 부모가 열기·닫기 요청을 반영한다", async () => {
    render(<ControlledFixture />);
    await openPreview();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
  });

  it("열기와 닫기 요청을 취소할 수 있다", async () => {
    const view = render(<Fixture rootProps={{ onOpenChange: (_, details) => details.cancel() }} />);
    await userEvent.hover(getTrigger());
    await wait(100);
    expect(getContent()).toBeNull();
    await userEvent.hover(getOutside());
    view.rerender(
      <Fixture
        rootProps={{
          onOpenChange: (open, details) => {
            if (!open) details.cancel();
          },
        }}
      />,
    );
    await openPreview();
    await userEvent.keyboard("{Escape}");
    expect(getContent()).not.toBeNull();
  });

  it("사용자 preventDefault를 호버·포커스·Escape 처리에 반영한다", async () => {
    const view = render(
      <Fixture
        triggerProps={{
          onPointerEnter: (event) => event.preventDefault(),
          onFocus: (event) => event.preventDefault(),
        }}
      />,
    );
    await userEvent.hover(getTrigger());
    await focusTrigger();
    await wait(100);
    expect(getContent()).toBeNull();
    await userEvent.hover(getOutside());
    view.rerender(<Fixture triggerProps={{ onKeyDown: (event) => event.preventDefault() }} />);
    await openPreview();
    getTrigger().focus();
    await userEvent.keyboard("{Escape}");
    expect(getContent()).not.toBeNull();
  });

  it.each([
    { isComposing: true, keyCode: 27 },
    { isComposing: false, keyCode: 229 },
  ])(
    "isComposing=$isComposing, keyCode=$keyCode인 IME Escape는 처리하지 않는다",
    async (keyboardState) => {
      render(<Fixture rootProps={{ defaultOpen: true }} />);
      await expectOpen();
      const event = new KeyboardEvent("keydown", {
        key: "Escape",
        ...keyboardState,
        cancelable: true,
        bubbles: true,
      });
      getTrigger().dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(getContent()).not.toBeNull();
    },
  );

  it("disabled는 미리보기와 예약을 중지하고 링크 목적지를 유지한다", async () => {
    const onOpenChange = vi.fn();
    const view = render(<Fixture rootProps={{ openDelay: 180, onOpenChange }} />);
    await userEvent.hover(getTrigger());
    view.rerender(<Fixture rootProps={{ disabled: true, open: true, onOpenChange }} />);
    await focusTrigger();
    await wait(220);
    expect(getContent()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(getTrigger().getAttribute("href")).toBe("#preview-destination");
    expect(getTrigger().hasAttribute("aria-disabled")).toBe(false);
  });

  it("비활성화 후 다시 활성화해도 이전 비제어 열림을 복원하지 않는다", async () => {
    const view = render(<Fixture rootProps={{ defaultOpen: true }} />);
    await expectOpen();
    view.rerender(<Fixture rootProps={{ disabled: true }} />);
    expect(getContent()).toBeNull();
    view.rerender(<Fixture />);
    expect(getContent()).toBeNull();
  });

  it.each([false, true])("Portal=%s에서 공통 배치·화살표·크기 변수를 연결한다", async (portal) => {
    const view = render(<Fixture portal={portal} rootProps={{ defaultOpen: true }} />);
    await expectOpen();
    const positioner = getPositioner();
    const arrow = document.querySelector<HTMLElement>("[data-arrow]")!;
    expect(view.container.contains(getContent())).toBe(!portal);
    expect(positioner.getAttribute("popover")).toBe("manual");
    expect(positioner.getBoundingClientRect().top).toBeCloseTo(
      getTrigger().getBoundingClientRect().bottom + 20,
      0,
    );
    expect(getComputedStyle(positioner).getPropertyValue("--anchor-width")).not.toBe("");
    expect(arrow.dataset.side).toBe(positioner.dataset.side);
    expect(arrow.style.position).toBe("absolute");
    expect(arrow.getAttribute("aria-hidden")).toBe("true");
  });

  it("화면 경계에서 뒤집힌 방향을 Content와 Arrow에 전달한다", async () => {
    render(
      <Fixture
        rootProps={{ defaultOpen: true }}
        triggerProps={{
          style: { position: "fixed", bottom: 0, left: "45%", width: 100, height: 30 },
        }}
      />,
    );
    await expectOpen();
    await vi.waitFor(() => expect(getPositioner().dataset.side).toBe("top"));
    expect(getContent()!.dataset.side).toBe("top");
    expect(document.querySelector<HTMLElement>("[data-arrow]")!.dataset.side).toBe("top");
  });

  it("render 요소·Props·이벤트·Ref를 실제 DOM에 합성한다", async () => {
    const triggerRef = createRef<HTMLAnchorElement>();
    const contentRef = createRef<HTMLDivElement>();
    const positionerRef = createRef<HTMLDivElement>();
    const portalRef = createRef<HTMLDivElement>();
    const arrowRef = createRef<HTMLDivElement>();
    const calls: Array<{ source: string; event: Event }> = [];
    render(
      <PreviewCard.Root openDelay={0}>
        <PreviewCard.Trigger
          render={
            <CustomLink
              className="custom"
              onPointerEnter={(event) => calls.push({ source: "render", event: event.nativeEvent })}
            />
          }
          ref={triggerRef}
          href="#custom"
          className="part"
          onPointerEnter={(event) => calls.push({ source: "part", event: event.nativeEvent })}
        >
          사용자 링크
        </PreviewCard.Trigger>
        <PreviewCard.Portal ref={portalRef} render={<CustomContainer />}>
          <PreviewCard.Positioner ref={positionerRef} render={<CustomContainer />}>
            <PreviewCard.Content
              data-content=""
              ref={contentRef}
              render={<CustomContainer />}
              style={{ width: 180, height: 80 }}
            >
              <PreviewCard.Arrow ref={arrowRef} render={<CustomContainer />} />
              보조 정보
            </PreviewCard.Content>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>,
    );
    await userEvent.hover(triggerRef.current!);
    await vi.waitFor(() => expect(positionerRef.current?.matches(":popover-open")).toBe(true));
    expect(triggerRef.current!.getAttribute("data-custom-link")).toBe("");
    expect(triggerRef.current!.className).toBe("custom part");
    const events = [...new Set(calls.map((call) => call.event))];
    expect(events.length).toBeGreaterThan(0);
    for (const event of events)
      expect(calls.filter((call) => call.event === event).map((call) => call.source)).toEqual([
        "render",
        "part",
      ]);
    for (const ref of [contentRef, positionerRef, portalRef, arrowRef])
      expect(ref.current!.hasAttribute("data-custom-container")).toBe(true);
  });

  it("Portal의 지정 컨테이너를 사용한다", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    cleanups.push(() => container.remove());
    render(
      <PreviewCard.Root defaultOpen>
        <PreviewCard.Trigger href="#container" data-trigger="">
          목적지
        </PreviewCard.Trigger>
        <PreviewCard.Portal container={container}>
          <PreviewCard.Positioner data-positioner="">
            <PreviewCard.Content data-content="">보조 정보</PreviewCard.Content>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>,
    );
    await expectOpen();
    expect(container.contains(getContent())).toBe(true);
  });

  it("언마운트 후 예약된 열기 콜백을 실행하지 않는다", async () => {
    const onOpenChange = vi.fn();
    const view = render(<Fixture rootProps={{ openDelay: 180, onOpenChange }} />);
    await userEvent.hover(getTrigger());
    view.unmount();
    await wait(220);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("StrictMode에서 열기·닫기 콜백을 중복 실행하지 않는다", async () => {
    const onOpenChange = vi.fn();
    render(
      <StrictMode>
        <Fixture rootProps={{ onOpenChange }} />
      </StrictMode>,
    );
    await openPreview();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
  });

  it("서버 렌더링 후 Portal을 hydration 오류 없이 표시한다", async () => {
    const errors: unknown[] = [];
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Fixture rootProps={{ defaultOpen: true }} />);
    document.body.append(container);
    expect(container.querySelector("[data-content]")).toBeNull();
    let root!: Root;
    flushSync(() => {
      root = hydrateRoot(container, <Fixture rootProps={{ defaultOpen: true }} />, {
        onRecoverableError: (error) => errors.push(error),
      });
    });
    fixtures.push({ root, container });
    await expectOpen();
    expect(errors).toEqual([]);
  });
});
