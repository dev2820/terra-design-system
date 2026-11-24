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
  Tooltip,
  type TooltipContentProps,
  type TooltipPositionerProps,
  type TooltipRootProps,
  type TooltipTriggerProps,
} from ".";
import { Tooltip as RootExportTooltip } from "..";

const fixtures: Array<{ root: Root; container: HTMLDivElement }> = [];
const cleanups: Array<() => void> = [];
const originalViewport = { width: innerWidth, height: innerHeight };

beforeAll(() => page.viewport(800, 600));
afterAll(() => page.viewport(originalViewport.width, originalViewport.height));
afterEach(async () => {
  const outside = [...document.querySelectorAll<HTMLElement>("[data-outside]")].at(-1);
  try {
    if (outside) await userEvent.hover(outside);
  } finally {
    for (const { root, container } of fixtures.splice(0).toReversed()) {
      flushSync(() => root.unmount());
      container.remove();
    }
    for (const cleanup of cleanups.splice(0).toReversed()) cleanup();
  }
});

function render(children: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const entry = { root, container };
  fixtures.push(entry);
  flushSync(() => root.render(children));
  return {
    container,
    rerender: (next: ReactNode) => flushSync(() => root.render(next)),
    unmount() {
      flushSync(() => root.unmount());
      container.remove();
      fixtures.splice(fixtures.indexOf(entry), 1);
    },
  };
}

interface FixtureProps {
  rootProps?: TooltipRootProps;
  triggerProps?: TooltipTriggerProps;
  contentProps?: TooltipContentProps;
  positionerProps?: TooltipPositionerProps;
  portal?: boolean;
  content?: boolean;
}

function Fixture({
  rootProps,
  triggerProps,
  contentProps,
  positionerProps,
  portal = true,
  content = true,
}: FixtureProps) {
  // Geometry supports pointer hit testing. Explicit tabIndex opts fixture buttons
  // into keyboard navigation on macOS WebKit.
  const popup = (
    <Tooltip.Positioner sideOffset={12} data-positioner="" {...positionerProps}>
      {content && (
        <Tooltip.Content
          data-content=""
          style={{ width: 180, height: 50, background: "white" }}
          {...contentProps}
        >
          <Tooltip.Arrow data-arrow="" style={{ width: 8, height: 8 }} />
          문서를 저장합니다.
        </Tooltip.Content>
      )}
    </Tooltip.Positioner>
  );
  return (
    <>
      <button tabIndex={0} data-before="">
        이전
      </button>
      <Tooltip.Root openDelay={30} closeDelay={50} {...rootProps}>
        <Tooltip.Trigger
          tabIndex={0}
          data-trigger=""
          style={{ position: "fixed", left: "45%", top: "45%", width: 100, height: 30 }}
          {...triggerProps}
        >
          저장
        </Tooltip.Trigger>
        {portal ? <Tooltip.Portal data-portal="">{popup}</Tooltip.Portal> : popup}
      </Tooltip.Root>
      <button tabIndex={0} data-after="">
        다음
      </button>
      <button tabIndex={0} data-outside="" style={{ position: "fixed", bottom: 8, left: 8 }}>
        바깥
      </button>
    </>
  );
}

const getTrigger = () => document.querySelector<HTMLButtonElement>("[data-trigger]")!;
const getContent = () => document.querySelector<HTMLDivElement>("[data-content]");
const getPositioner = () => document.querySelector<HTMLDivElement>("[data-positioner]");
const getBefore = () => document.querySelector<HTMLButtonElement>("[data-before]")!;
const getAfter = () => document.querySelector<HTMLButtonElement>("[data-after]")!;
const getOutside = () => document.querySelector<HTMLButtonElement>("[data-outside]")!;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function expectOpen() {
  await vi.waitFor(() => expect(getPositioner()?.matches(":popover-open")).toBe(true));
  await vi.waitFor(() =>
    expect(getTrigger().getAttribute("aria-describedby")?.split(" ")).toContain(getContent()?.id),
  );
}
async function openTooltip() {
  await userEvent.hover(getTrigger());
  await expectOpen();
}
async function focusTrigger() {
  getBefore().focus();
  await userEvent.tab();
  expect(document.activeElement).toBe(getTrigger());
}

function CustomButton(props: ComponentProps<"button">) {
  return <button {...props} data-custom-button="" />;
}
function CustomContainer(props: ComponentProps<"div">) {
  return <div {...props} data-custom-container="" />;
}
function InitiallyFocusedButton({ ref, ...props }: ComponentProps<"button">) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => buttonRef.current!);

  useLayoutEffect(() => {
    buttonRef.current?.focus();
  }, []);

  return <button {...props} ref={buttonRef} />;
}
function ControlledFixture() {
  const [open, setOpen] = useState(false);
  return <Fixture rootProps={{ open, onOpenChange: setOpen }} />;
}

// Tooltip owns its description relationship, transient visibility and focus
// preservation. Native activation, link navigation and form algorithms belong
// to the browser. IME/touch filtering uses dispatched events, not a real OS IME.
describe("Tooltip", () => {
  it("닫힌 상태는 설명 ID를 만들지 않고 기본 버튼의 의미와 이름을 유지한다", async () => {
    render(<Fixture />);
    expect(RootExportTooltip.Root).toBe(Tooltip.Root);
    expect(getTrigger().tagName).toBe("BUTTON");
    expect(getTrigger().type).toBe("button");
    await expect.element(getTrigger()).toHaveAccessibleName("저장");
    expect(getTrigger().hasAttribute("aria-describedby")).toBe(false);
    expect(getTrigger().hasAttribute("aria-haspopup")).toBe(false);
    expect(getTrigger().hasAttribute("aria-expanded")).toBe(false);
    expect(getContent()).toBeNull();
    expect(getPositioner()).toBeNull();
  });

  it("호버 지연 후 설명을 연결하고 포커스는 이동하지 않는다", async () => {
    const onOpenChange = vi.fn();
    let entered = 0;
    render(
      <Fixture
        rootProps={{ openDelay: 600, onOpenChange }}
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
    expect(performance.now() - entered).toBeGreaterThanOrEqual(590);
    expect(document.activeElement).toBe(getBefore());
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({
        reason: "trigger-hover",
        event: expect.any(PointerEvent),
        trigger: getTrigger(),
      }),
    );
    await expect.element(getTrigger()).toHaveAccessibleName("저장");
    await expect.element(getTrigger()).toHaveAccessibleDescription("문서를 저장합니다.");
  });

  it("키보드 포커스는 호버 지연 없이 표시하고 Tab은 다음 요소로 이동한다", async () => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ openDelay: 1000, onOpenChange }} />);
    await focusTrigger();
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "trigger-focus", event: expect.any(FocusEvent) }),
    );
    await expectOpen();
    expect(document.activeElement).toBe(getTrigger());
    expect(getContent()!.tabIndex).toBe(-1);
    expect(getContent()!.hasAttribute("tabindex")).toBe(false);
    await userEvent.tab();
    expect(document.activeElement).toBe(getAfter());
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(getTrigger().hasAttribute("aria-describedby")).toBe(false);
  });

  it("Shift+Tab으로 이전 요소에 이동하고 포커스를 복원하지 않는다", async () => {
    render(<Fixture />);
    await focusTrigger();
    await expectOpen();
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(getBefore());
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(document.activeElement).toBe(getBefore());
  });

  it("열기 전에 떠나면 예약을 취소한다", async () => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ openDelay: 600, onOpenChange }} />);
    await userEvent.hover(getTrigger());
    await userEvent.hover(getOutside());
    await wait(650);
    expect(getContent()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("호버 예약 중 키보드 포커스를 받으면 즉시 표시한다", async () => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ openDelay: 1000, onOpenChange }} />);
    await userEvent.hover(getTrigger());
    await focusTrigger();
    await expectOpen();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "trigger-focus" }),
    );
  });

  it("포인터가 떠나면 닫기 지연 후 설명을 제거한다", async () => {
    render(<Fixture rootProps={{ closeDelay: 600 }} />);
    await openTooltip();
    await userEvent.hover(getOutside());
    expect(getContent()).not.toBeNull();
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(getTrigger().hasAttribute("aria-describedby")).toBe(false);
  });

  it("Tooltip 위의 호버와 Trigger 재진입은 표시를 유지한다", async () => {
    render(<Fixture rootProps={{ closeDelay: 300 }} />);
    getBefore().focus();
    await openTooltip();
    await userEvent.hover(getContent()!);
    await wait(350);
    expect(getContent()).not.toBeNull();
    expect(document.activeElement).toBe(getBefore());
    await userEvent.hover(getOutside());
    await userEvent.hover(getTrigger());
    await wait(350);
    expect(getContent()).not.toBeNull();
  });

  it.each(["top", "right", "bottom", "left"] as const)(
    "%s 배치에서 이동 영역을 천천히 건너도 표시를 유지한다",
    async (side) => {
      render(<Fixture rootProps={{ closeDelay: 0 }} positionerProps={{ side, sideOffset: 60 }} />);
      await openTooltip();
      const trigger = getTrigger().getBoundingClientRect();
      const popup = getContent()!.getBoundingClientRect();
      expect(getPositioner()!.dataset.side).toBe(side);
      const vertical = side === "top" || side === "bottom";
      const x = vertical
        ? (trigger.left + trigger.right) / 2
        : side === "right"
          ? (trigger.right + popup.left) / 2
          : (popup.right + trigger.left) / 2;
      const y = vertical
        ? side === "bottom"
          ? (trigger.bottom + popup.top) / 2
          : (popup.bottom + trigger.top) / 2
        : (trigger.top + trigger.bottom) / 2;
      const gap = document.createElement("div");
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

  it("키보드 포커스가 남으면 포인터가 떠나도 표시를 유지한다", async () => {
    render(<Fixture />);
    await focusTrigger();
    await expectOpen();
    await userEvent.hover(getTrigger());
    await userEvent.hover(getOutside());
    await wait(100);
    expect(getContent()).not.toBeNull();
  });

  it("Escape로 닫고 같은 포커스에서 다시 열지 않는다", async () => {
    render(<Fixture />);
    await focusTrigger();
    await expectOpen();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(document.activeElement).toBe(getTrigger());
    expect(getTrigger().hasAttribute("aria-describedby")).toBe(false);
    await wait(100);
    expect(getContent()).toBeNull();
    await userEvent.tab();
    await userEvent.tab({ shift: true });
    await expectOpen();
  });

  it("호버 Tooltip의 Escape는 외부 포커스를 유지하고 재진입 후 다시 연다", async () => {
    render(<Fixture />);
    getBefore().focus();
    await openTooltip();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(document.activeElement).toBe(getBefore());
    await userEvent.hover(getOutside());
    await openTooltip();
  });

  it.each([
    { isComposing: true, keyCode: 27 },
    { isComposing: false, keyCode: 229 },
  ])("IME Escape $keyCode는 닫지 않는다", async (keyboardState) => {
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
  });

  it("Trigger 활성화는 사용자 클릭과 명시적 submit 동작을 보존한다", async () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Fixture triggerProps={{ type: "submit", onClick }} />
      </form>,
    );
    await openTooltip();
    await userEvent.click(getTrigger());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(getContent()).toBeNull());
  });

  it("키보드 Enter 활성화로 닫고 같은 포커스에서 다시 열지 않는다", async () => {
    const onClick = vi.fn();
    render(<Fixture triggerProps={{ onClick }} />);
    await focusTrigger();
    await expectOpen();
    await userEvent.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(getContent()).toBeNull());
    await wait(100);
    expect(getContent()).toBeNull();
  });

  it("외부 포인터 누름으로 닫고 목적지 포커스를 유지한다", async () => {
    render(<Fixture />);
    await openTooltip();
    await userEvent.click(getOutside());
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(document.activeElement).toBe(getOutside());
  });

  it("role·설명·고유 ID를 노출하고 접근성 검사를 통과한다", async () => {
    render(<Fixture rootProps={{ defaultOpen: true }} />);
    await expectOpen();
    expect(getContent()!.getAttribute("role")).toBe("tooltip");
    expect(getContent()!.hasAttribute("aria-hidden")).toBe(false);
    await expect.element(getTrigger()).toHaveAccessibleDescription("문서를 저장합니다.");
    expect(
      (await axe.run(document.body, { rules: { region: { enabled: false } } })).violations,
    ).toEqual([]);
  });

  it("기존 Props·render의 설명 ID를 중복 없이 합치고 닫은 뒤 유지한다", async () => {
    render(
      <>
        <p id="part-help">파트 설명</p>
        <p id="render-help">렌더 설명</p>
        <Fixture
          triggerProps={{
            "aria-describedby": "part-help render-help",
            render: <CustomButton aria-describedby="render-help" />,
          }}
        />
      </>,
    );
    expect(getTrigger().getAttribute("aria-describedby")).toBe("part-help render-help");
    await openTooltip();
    expect(getTrigger().getAttribute("aria-describedby")).toBe(
      `part-help render-help ${getContent()!.id}`,
    );
    await expect
      .element(getTrigger())
      .toHaveAccessibleDescription("파트 설명 렌더 설명 문서를 저장합니다.");
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(getTrigger().getAttribute("aria-describedby")).toBe("part-help render-help");
  });

  it("Content의 사용자 ID·변경·제거·재마운트에 맞춰 설명 참조를 갱신한다", async () => {
    const view = render(
      <Fixture rootProps={{ defaultOpen: true }} contentProps={{ id: "first-tip" }} />,
    );
    await expectOpen();
    expect(getTrigger().getAttribute("aria-describedby")).toBe("first-tip");
    view.rerender(
      <Fixture
        rootProps={{ defaultOpen: true }}
        contentProps={{ render: <CustomContainer id="next-tip" /> }}
      />,
    );
    expect(getTrigger().getAttribute("aria-describedby")).toBe("next-tip");
    expect(document.getElementById("first-tip")).toBeNull();
    view.rerender(<Fixture rootProps={{ defaultOpen: true }} content={false} />);
    expect(getTrigger().hasAttribute("aria-describedby")).toBe(false);
    view.rerender(
      <Fixture rootProps={{ defaultOpen: true }} contentProps={{ id: "restored-tip" }} />,
    );
    expect(getTrigger().getAttribute("aria-describedby")).toBe("restored-tip");
  });

  it("여러 Tooltip의 ID를 구분하고 Escape로 마지막 것부터 닫는다", async () => {
    render(
      <>
        <Fixture rootProps={{ defaultOpen: true }} />
        <Fixture rootProps={{ defaultOpen: true }} />
      </>,
    );
    const triggers = [...document.querySelectorAll<HTMLElement>("[data-trigger]")];
    await vi.waitFor(() =>
      expect(triggers.every((trigger) => trigger.hasAttribute("aria-describedby"))).toBe(true),
    );
    expect(triggers[0]!.getAttribute("aria-describedby")).not.toBe(
      triggers[1]!.getAttribute("aria-describedby"),
    );
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1));
    expect(triggers[1]!.hasAttribute("aria-describedby")).toBe(false);
    expect(triggers[0]!.hasAttribute("aria-describedby")).toBe(true);
  });

  it("제어 open은 부모가 반영하며 닫기 요청만으로 설명을 제거하지 않는다", async () => {
    const onOpenChange = vi.fn();
    const view = render(<Fixture rootProps={{ open: false, onOpenChange }} />);
    await focusTrigger();
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything());
    expect(getContent()).toBeNull();
    expect(getTrigger().hasAttribute("aria-describedby")).toBe(false);
    view.rerender(<Fixture rootProps={{ open: true, onOpenChange }} />);
    await expectOpen();
    await userEvent.keyboard("{Escape}");
    expect(getContent()).not.toBeNull();
    expect(getTrigger().getAttribute("aria-describedby")).toBe(getContent()!.id);
    view.rerender(<Fixture rootProps={{ open: false, onOpenChange }} />);
    expect(getTrigger().hasAttribute("aria-describedby")).toBe(false);
  });

  it("제어 부모가 열기·닫기 요청을 반영한다", async () => {
    render(<ControlledFixture />);
    await focusTrigger();
    await expectOpen();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
  });

  it("열기와 닫기 요청을 취소할 수 있다", async () => {
    const view = render(<Fixture rootProps={{ onOpenChange: (_, details) => details.cancel() }} />);
    await focusTrigger();
    expect(getContent()).toBeNull();
    await userEvent.tab();
    view.rerender(
      <Fixture
        rootProps={{
          onOpenChange: (open, details) => {
            if (!open) details.cancel();
          },
        }}
      />,
    );
    await userEvent.tab({ shift: true });
    await expectOpen();
    await userEvent.keyboard("{Escape}");
    expect(getContent()).not.toBeNull();
    expect(document.activeElement).toBe(getTrigger());
  });

  it("사용자 preventDefault를 호버·포커스·키보드에 반영한다", async () => {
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
    await userEvent.tab();
    view.rerender(<Fixture triggerProps={{ onKeyDown: (event) => event.preventDefault() }} />);
    await userEvent.tab({ shift: true });
    await expectOpen();
    await userEvent.keyboard("{Escape}");
    expect(getContent()).not.toBeNull();
  });

  it("Content의 pointerleave 취소를 유지한다", async () => {
    render(<Fixture contentProps={{ onPointerLeave: (event) => event.preventDefault() }} />);
    await openTooltip();
    await userEvent.hover(getContent()!);
    await userEvent.hover(getOutside());
    await wait(100);
    expect(getContent()).not.toBeNull();
  });

  it.each(["touch", "pen"])("%s 호버로 열지 않는다", async (pointerType) => {
    render(<Fixture />);
    getTrigger().dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType }));
    await wait(100);
    expect(getContent()).toBeNull();
  });

  it("disabled는 표시·예약을 중지하고 버튼 동작은 유지한다", async () => {
    const onOpenChange = vi.fn();
    const onClick = vi.fn();
    const view = render(
      <Fixture rootProps={{ openDelay: 600, onOpenChange }} triggerProps={{ onClick }} />,
    );
    await userEvent.hover(getTrigger());
    view.rerender(
      <Fixture
        rootProps={{ disabled: true, open: true, onOpenChange }}
        triggerProps={{ onClick }}
      />,
    );
    await userEvent.click(getTrigger());
    await wait(650);
    expect(getContent()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(getTrigger().disabled).toBe(false);
  });

  it("native disabled Trigger는 호버 열기 요청을 만들지 않는다", async () => {
    const onOpenChange = vi.fn();
    render(<Fixture rootProps={{ onOpenChange }} triggerProps={{ disabled: true }} />);
    await userEvent.hover(getTrigger());
    await wait(100);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(getContent()).toBeNull();
  });

  it("다시 활성화해도 이전 비제어 표시를 복원하지 않는다", async () => {
    const view = render(<Fixture rootProps={{ defaultOpen: true }} />);
    await expectOpen();
    view.rerender(<Fixture rootProps={{ disabled: true }} />);
    expect(getContent()).toBeNull();
    view.rerender(<Fixture />);
    expect(getContent()).toBeNull();
  });

  it.each([false, true])("Portal=%s에서 배치·화살표·크기 변수를 제공한다", async (portal) => {
    const view = render(<Fixture portal={portal} rootProps={{ defaultOpen: true }} />);
    await expectOpen();
    expect(view.container.contains(getContent())).toBe(!portal);
    expect(getPositioner()!.getAttribute("popover")).toBe("manual");
    expect(getPositioner()!.getBoundingClientRect().bottom).toBeCloseTo(
      getTrigger().getBoundingClientRect().top - 12,
      0,
    );
    expect(getComputedStyle(getPositioner()!).getPropertyValue("--anchor-width")).not.toBe("");
    const arrow = document.querySelector<HTMLElement>("[data-arrow]")!;
    expect(arrow.dataset.side).toBe(getPositioner()!.dataset.side);
    expect(arrow.getAttribute("aria-hidden")).toBe("true");
  });

  it("충돌로 뒤집힌 배치를 Content와 Arrow에 전달한다", async () => {
    render(
      <Fixture
        rootProps={{ defaultOpen: true }}
        triggerProps={{ style: { position: "fixed", left: "45%", top: 0, width: 100, height: 30 } }}
      />,
    );
    await expectOpen();
    await vi.waitFor(() => expect(getPositioner()!.dataset.side).toBe("bottom"));
    expect(getContent()!.dataset.side).toBe("bottom");
    expect(document.querySelector<HTMLElement>("[data-arrow]")!.dataset.side).toBe("bottom");
  });

  it("render·Props·이벤트·Ref를 모든 DOM Part에 합성한다", async () => {
    const trigger = createRef<HTMLButtonElement>();
    const portal = createRef<HTMLDivElement>();
    const positioner = createRef<HTMLDivElement>();
    const content = createRef<HTMLDivElement>();
    const arrow = createRef<HTMLDivElement>();
    const calls: string[] = [];
    render(
      <Tooltip.Root defaultOpen>
        <Tooltip.Trigger
          ref={trigger}
          data-trigger=""
          render={<CustomButton onClick={() => calls.push("render")} />}
          onClick={() => calls.push("part")}
        >
          저장
        </Tooltip.Trigger>
        <Tooltip.Portal ref={portal} render={<CustomContainer />}>
          <Tooltip.Positioner ref={positioner} data-positioner="" render={<CustomContainer />}>
            <Tooltip.Content
              ref={content}
              data-content=""
              render={<CustomContainer />}
              style={{ width: 180, height: 50 }}
            >
              <Tooltip.Arrow ref={arrow} render={<CustomContainer />} />
              설명
            </Tooltip.Content>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>,
    );
    await expectOpen();
    expect(trigger.current!.hasAttribute("data-custom-button")).toBe(true);
    for (const ref of [portal, positioner, content, arrow])
      expect(ref.current!.hasAttribute("data-custom-container")).toBe(true);
    await userEvent.click(trigger.current!);
    expect(calls).toEqual(["render", "part"]);
  });

  it("링크 render의 기본 의미와 href를 유지한다", async () => {
    render(<Fixture triggerProps={{ render: <a href="#destination" /> }} />);
    expect(getTrigger().tagName).toBe("A");
    expect(getTrigger().getAttribute("href")).toBe("#destination");
    expect(getTrigger().hasAttribute("type")).toBe(false);
    await openTooltip();
    await expect.element(getTrigger()).toHaveAccessibleDescription("문서를 저장합니다.");
  });

  it("예약을 가진 Root를 제거하면 콜백을 실행하지 않는다", async () => {
    const onOpenChange = vi.fn();
    const view = render(<Fixture rootProps={{ openDelay: 600, onOpenChange }} />);
    await userEvent.hover(getTrigger());
    view.unmount();
    await wait(650);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "StrictMode=%s에서 마운트 시 포커스된 사용자 버튼도 즉시 표시한다",
    async (strict) => {
      const keyboardButtons = [document.createElement("button"), document.createElement("button")];
      for (const button of keyboardButtons) button.tabIndex = 0;
      document.body.append(...keyboardButtons);
      cleanups.push(() => keyboardButtons.forEach((button) => button.remove()));
      keyboardButtons[0]!.focus();
      await userEvent.tab();
      const fixture = <Fixture triggerProps={{ render: <InitiallyFocusedButton /> }} />;
      render(strict ? <StrictMode>{fixture}</StrictMode> : fixture);
      expect(document.activeElement).toBe(getTrigger());
      await expectOpen();
    },
  );

  it("StrictMode에서 상태 콜백을 중복 실행하지 않는다", async () => {
    const onOpenChange = vi.fn();
    render(
      <StrictMode>
        <Fixture rootProps={{ onOpenChange }} />
      </StrictMode>,
    );
    await focusTrigger();
    await expectOpen();
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
  });

  it("SSR hydration 후 실제 마운트된 Content만 설명으로 참조한다", async () => {
    const errors: unknown[] = [];
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Fixture rootProps={{ defaultOpen: true }} />);
    document.body.append(container);
    expect(container.querySelector("[data-trigger]")!.hasAttribute("aria-describedby")).toBe(false);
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
