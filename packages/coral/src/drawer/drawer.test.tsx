import axe from "axe-core";
import { createRef, StrictMode, useId, useState, type ComponentProps, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cdp, page, server, userEvent } from "vitest/browser";

import {
  Drawer,
  type DrawerChangeEventDetails,
  type DrawerContentProps,
  type DrawerRootProps,
  type DrawerSwipeDirection,
} from ".";
import { Drawer as RootExportDrawer } from "..";
import { Dialog } from "../dialog";

const fixtures: Array<{ root: Root; container: HTMLDivElement }> = [];
const originalViewport = { width: innerWidth, height: innerHeight };
beforeAll(() => page.viewport(800, 700));
afterAll(() => page.viewport(originalViewport.width, originalViewport.height));
afterEach(async () => {
  for (const { root, container } of fixtures.splice(0).toReversed()) {
    flushSync(() => root.unmount());
    container.remove();
  }
  document.getSelection()?.removeAllRanges();
  await Promise.resolve();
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
  rootProps?: DrawerRootProps;
  contentProps?: DrawerContentProps;
  grabber?: boolean;
  body?: ReactNode;
  portal?: boolean;
}

function Fixture({ rootProps, contentProps, grabber = false, body, portal = true }: FixtureProps) {
  const titleId = useId();
  const descriptionId = useId();
  // Layout supports hit testing. Explicit tabIndex enables macOS WebKit button navigation.
  const contents = (
    <>
      <Drawer.Backdrop data-backdrop="" style={{ position: "fixed", inset: 0 }} />
      <Drawer.Positioner data-positioner="" style={{ position: "fixed", inset: 0 }}>
        <Drawer.Content
          data-content=""
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          style={{
            position: "fixed",
            left: 200,
            top: 140,
            width: 320,
            height: 320,
            background: "white",
          }}
          {...contentProps}
        >
          {grabber && (
            <Drawer.Grabber
              data-grabber=""
              style={{ position: "absolute", left: 96, top: 4, width: 128, height: 24 }}
            >
              <Drawer.GrabberIndicator data-indicator="" style={{ width: 40, height: 4 }} />
            </Drawer.Grabber>
          )}
          <Drawer.Header
            data-header=""
            style={{ height: 80, paddingTop: 32, boxSizing: "border-box" }}
          >
            <Drawer.Title id={titleId} style={{ margin: 0 }}>
              설정
            </Drawer.Title>
            <Drawer.Description id={descriptionId} style={{ margin: 0 }}>
              설정을 변경합니다.
            </Drawer.Description>
          </Drawer.Header>
          <Drawer.Body data-body="" style={{ height: 160 }}>
            {body ?? (
              <>
                <button tabIndex={0} data-first="">
                  첫 번째
                </button>
                <button tabIndex={0} data-second="">
                  두 번째
                </button>
              </>
            )}
          </Drawer.Body>
          <Drawer.Footer data-footer="">
            <Drawer.Close tabIndex={0} data-close="">
              닫기
            </Drawer.Close>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer.Positioner>
    </>
  );
  return (
    <>
      <button tabIndex={0} data-before="" style={{ position: "fixed", left: 8, top: 8 }}>
        이전
      </button>
      <Drawer.Root {...rootProps}>
        <Drawer.Trigger
          tabIndex={0}
          data-trigger=""
          style={{ position: "fixed", left: 8, top: 40 }}
        >
          열기
        </Drawer.Trigger>
        {portal ? <Drawer.Portal data-portal="">{contents}</Drawer.Portal> : contents}
      </Drawer.Root>
      <button tabIndex={0} data-after="" style={{ position: "fixed", left: 8, top: 72 }}>
        다음
      </button>
    </>
  );
}

const part = <T extends HTMLElement = HTMLElement>(name: string) =>
  document.querySelector<T>(`[data-${name}]`)!;
const getContent = () => document.querySelector<HTMLDivElement>("[data-content]");
async function openDrawer() {
  await userEvent.click(part("trigger"));
  await vi.waitFor(() => expect(getContent()).not.toBeNull());
}
async function dragFrom(source: HTMLElement, dx: number, dy: number, position = { x: 10, y: 10 }) {
  const rect = source.getBoundingClientRect();
  await userEvent.dragAndDrop(source, part("positioner"), {
    force: true,
    sourcePosition: position,
    targetPosition: { x: rect.left + position.x + dx, y: rect.top + position.y + dy },
  });
}

function pointer(
  target: HTMLElement,
  type: string,
  x: number,
  y: number,
  time: number,
  extra: PointerEventInit = {},
) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 31,
    pointerType: "mouse",
    isPrimary: true,
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
    clientX: x,
    clientY: y,
    ...extra,
  });
  Object.defineProperty(event, "timeStamp", { value: time + 1000 });
  flushSync(() => target.dispatchEvent(event));
  return event;
}

function ControlledFixture() {
  const [open, setOpen] = useState(false);
  return <Fixture rootProps={{ open, onOpenChange: setOpen }} />;
}
function CustomContainer(props: ComponentProps<"div">) {
  return <section {...props} />;
}
function CustomButton(props: ComponentProps<"button">) {
  return <button {...props} />;
}

function preventPointer(event: React.PointerEvent) {
  event.preventDefault();
}

// Dialog owns modal/focus behavior, reused here through composition. These tests
// verify Drawer integration and gestures. Native input, selection and scrolling
// remain browser behavior; touch arbitration also has a trusted Chromium CDP test.
describe("Drawer", () => {
  it("루트와 하위 경로에서 같은 파츠를 제공하고 닫힌 상태의 ARIA를 유지한다", () => {
    render(<Fixture />);
    expect(RootExportDrawer.Root).toBe(Drawer.Root);
    expect(getContent()).toBeNull();
    expect(part("trigger").tagName).toBe("BUTTON");
    expect(part("trigger").getAttribute("type")).toBe("button");
    expect(part("trigger").getAttribute("aria-haspopup")).toBe("dialog");
    expect(part("trigger").getAttribute("aria-expanded")).toBe("false");
    expect(part("trigger").hasAttribute("aria-controls")).toBe(false);
  });

  it("역할·이름·설명을 연결하고 모달의 포커스·외부 비활성화·Scroll Lock을 적용한다", async () => {
    render(<Fixture grabber />);
    await openDrawer();
    const content = getContent()!;
    await expect.element(content).toHaveAccessibleName("설정");
    await expect.element(content).toHaveAccessibleDescription("설정을 변경합니다.");
    expect(content.getAttribute("role")).toBe("dialog");
    expect(content.getAttribute("aria-modal")).toBe("true");
    expect(part("trigger").getAttribute("aria-controls")).toBe(content.id);
    expect(part("trigger").getAttribute("aria-expanded")).toBe("true");
    expect(part("before").closest("[inert]")).not.toBeNull();
    expect(document.body.style.overflow).toBe("hidden");
    expect(document.activeElement).toBe(part("first"));
    expect(part("indicator").getAttribute("aria-hidden")).toBe("true");
    expect((await axe.run(content)).violations).toEqual([]);
  });

  it("Tab·Shift+Tab을 순환시키고 Escape로 닫은 뒤 Trigger로 복원한다", async () => {
    render(<Fixture />);
    await openDrawer();
    part("close").focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(part("first"));
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(part("close"));
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
    await vi.waitFor(() => expect(document.activeElement).toBe(part("trigger")));
    expect(part("before").closest("[inert]")).toBeNull();
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it.each(["close", "outside"] as const)("%s로 닫고 이벤트 취소를 반영한다", async (source) => {
    const change = vi.fn((_open: boolean, details: DrawerChangeEventDetails) => {
      if (details.reason !== "trigger-press") details.cancel();
    });
    render(<Fixture rootProps={{ onOpenChange: change }} />);
    await openDrawer();
    if (source === "close") await userEvent.click(part("close"));
    else await userEvent.click(part("positioner"), { position: { x: 30, y: 30 } });
    expect(change.mock.lastCall?.[1]).toMatchObject({
      reason: source === "close" ? "close-press" : "outside-press",
      isCanceled: true,
    });
    expect(getContent()).not.toBeNull();
  });

  it("비모달에서는 외부 상호작용과 Tab 이동을 허용한다", async () => {
    render(<Fixture rootProps={{ modal: false }} />);
    await openDrawer();
    expect(getContent()!.hasAttribute("aria-modal")).toBe(false);
    expect(document.querySelector("[data-backdrop]")).toBeNull();
    expect(part("before").closest("[inert]")).toBeNull();
    part("before").focus();
    expect(document.activeElement).toBe(part("before"));
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getContent()).toBeNull());
    expect(document.activeElement).toBe(part("before"));
  });

  it.each<[DrawerSwipeDirection, number, number]>([
    ["down", 0, 150],
    ["up", 0, -120],
    ["left", -120, 0],
    ["right", 150, 0],
  ])(
    "%s 방향에서 Grabber 없이 상단을 잡아 패널을 이동하고 닫는다",
    async (swipeDirection, dx, dy) => {
      const change = vi.fn();
      const finalFocus = vi.fn(() => true);
      let moved = false;
      let captured = false;
      render(
        <Fixture
          rootProps={{ swipeDirection, onOpenChange: change }}
          contentProps={{
            finalFocus,
            onPointerUp(event) {
              if (event.currentTarget.hasAttribute("data-dragging")) {
                moved = getComputedStyle(event.currentTarget).translate !== "0px";
                captured = event.currentTarget.hasPointerCapture(event.pointerId);
              }
            },
          }}
        />,
      );
      await openDrawer();
      await dragFrom(getContent()!, dx, dy);
      await vi.waitFor(() => expect(getContent()).toBeNull());
      expect(change.mock.lastCall?.[1].reason).toBe("swipe");
      expect(change.mock.lastCall?.[1].trigger).toBe(part("trigger"));
      expect(change.mock.lastCall?.[1].isCanceled).toBe(false);
      expect(change.mock.lastCall?.[1].event).toBeInstanceOf(PointerEvent);
      expect(moved).toBe(true);
      expect(captured).toBe(true);
      await vi.waitFor(() => expect(finalFocus).toHaveBeenCalledWith("mouse"));
    },
  );

  it("짧고 느린 드래그를 놓으면 원위치로 복구한다", () => {
    const change = vi.fn();
    render(<Fixture portal={false} rootProps={{ defaultOpen: true, onOpenChange: change }} />);
    const content = getContent()!;
    pointer(content, "pointerdown", 210, 150, 0);
    pointer(content, "pointermove", 210, 180, 500);
    expect(content.hasAttribute("data-dragging")).toBe(true);
    expect(content.getBoundingClientRect().top).toBe(170);
    pointer(content, "pointerup", 210, 180, 800);
    expect(getContent()).toBe(content);
    expect(content.hasAttribute("data-dragging")).toBe(false);
    expect(content.getBoundingClientRect().top).toBe(140);
    expect(change).not.toHaveBeenCalled();
  });

  it("거리 기준보다 짧아도 빠르게 밀어 놓으면 닫는다", () => {
    const change = vi.fn();
    render(<Fixture portal={false} rootProps={{ defaultOpen: true, onOpenChange: change }} />);
    const content = getContent()!;
    pointer(content, "pointerdown", 210, 150, 0);
    pointer(content, "pointermove", 210, 180, 20);
    pointer(content, "pointerup", 210, 180, 30);
    expect(change.mock.lastCall?.[1].reason).toBe("swipe");
    expect(getContent()).toBeNull();
  });

  it.each([
    [0, -100],
    [120, 10],
  ])("반대·직교 방향 이동 %j에서는 드래그를 시작하지 않는다", async (dx, dy) => {
    const change = vi.fn();
    render(<Fixture rootProps={{ onOpenChange: change }} />);
    await openDrawer();
    await dragFrom(getContent()!, dx, dy);
    expect(getContent()?.hasAttribute("data-dragging")).toBe(false);
    expect(change).toHaveBeenCalledTimes(1);
  });

  it("드래그 닫기를 cancel하면 원위치를 유지하고 다시 시도할 수 있다", async () => {
    const change = vi.fn((_open: boolean, details: DrawerChangeEventDetails) => {
      if (details.reason === "swipe") details.cancel();
    });
    render(<Fixture rootProps={{ onOpenChange: change }} />);
    await openDrawer();
    await dragFrom(getContent()!, 0, 150);
    expect(change.mock.lastCall?.[1]).toMatchObject({ reason: "swipe", isCanceled: true });
    expect(getContent()!.getBoundingClientRect().top).toBe(140);
    await dragFrom(getContent()!, 0, 150);
    expect(change.mock.calls.filter(([, details]) => details.reason === "swipe")).toHaveLength(2);
  });

  it("제어 상태는 부모가 닫기를 반영할 때까지 열린 상태를 유지한다", async () => {
    const change = vi.fn();
    const fixture = render(
      <Fixture portal={false} rootProps={{ open: true, onOpenChange: change }} />,
    );
    await dragFrom(getContent()!, 0, 150);
    expect(change.mock.lastCall?.[0]).toBe(false);
    expect(getContent()).not.toBeNull();
    expect(getContent()!.getBoundingClientRect().top).toBe(140);
    fixture.rerender(<Fixture rootProps={{ open: false, onOpenChange: change }} />);
    expect(getContent()).toBeNull();
  });

  it("제어 부모가 열기와 드래그 닫기를 반영한다", async () => {
    render(<ControlledFixture />);
    await openDrawer();
    await dragFrom(getContent()!, 0, 150);
    await vi.waitFor(() => expect(getContent()).toBeNull());
  });

  it("Content.draggable=false에서는 Grabber로만 이동한다", async () => {
    render(<Fixture grabber contentProps={{ draggable: false }} />);
    await openDrawer();
    await dragFrom(getContent()!, 0, 150);
    expect(getContent()).not.toBeNull();
    expect(part("grabber").style.touchAction).toBe("none");
    await dragFrom(part("grabber"), 0, 150);
    await vi.waitFor(() => expect(getContent()).toBeNull());
  });

  it("Grabber가 없고 draggable=false여도 닫기 버튼은 동작한다", async () => {
    render(<Fixture contentProps={{ draggable: false }} />);
    await openDrawer();
    await dragFrom(getContent()!, 0, 150);
    expect(getContent()).not.toBeNull();
    await userEvent.click(part("close"));
    await vi.waitFor(() => expect(getContent()).toBeNull());
  });

  it("마우스로 본문 텍스트를 선택할 때 패널을 움직이지 않는다", async () => {
    render(
      <Fixture
        body={
          <p data-text="" style={{ margin: 0 }}>
            본문 텍스트를 선택해서 복사할 수 있습니다.
          </p>
        }
      />,
    );
    await openDrawer();
    await dragFrom(part("text"), 180, 0, { x: 3, y: 8 });
    expect(getContent()!.getBoundingClientRect().top).toBe(140);
    expect(document.getSelection()?.toString().length).toBeGreaterThan(0);
  });

  it.each(["button", "input", "link", "editable", "excluded"] as const)(
    "%s에서 시작한 조작은 패널 드래그에서 제외한다",
    async (kind) => {
      render(
        <Fixture
          body={
            <>
              <button data-button="">버튼</button>
              <input data-input="" aria-label="이름" />
              <a data-link="" href="#drawer">
                링크
              </a>
              <div data-editable="" contentEditable suppressContentEditableWarning>
                편집
              </div>
              <div data-excluded="" data-no-drag="" style={{ height: 30 }} />
            </>
          }
        />,
      );
      await openDrawer();
      await dragFrom(part(kind), 0, 120, { x: 4, y: 4 });
      expect(getContent()).not.toBeNull();
      expect(getContent()!.getBoundingClientRect().top).toBe(140);
    },
  );

  it("스크롤 가능한 본문에서 시작한 드래그를 제외한다", async () => {
    render(
      <Fixture
        body={
          <div data-scroll="" style={{ height: 120, overflow: "auto" }}>
            <div style={{ height: 800 }} />
          </div>
        }
      />,
    );
    await openDrawer();
    await dragFrom(part("scroll"), 0, 120);
    expect(getContent()).not.toBeNull();
    expect(getContent()!.getBoundingClientRect().top).toBe(140);
    expect(getComputedStyle(getContent()!).touchAction).toBe("auto");
  });

  it.each(["down", "move", "up"] as const)(
    "사용자가 pointer%s를 취소하면 드래그 닫기를 수행하지 않는다",
    async (stage) => {
      render(
        <Fixture
          contentProps={
            stage === "down"
              ? { onPointerDown: preventPointer }
              : stage === "move"
                ? { onPointerMove: preventPointer }
                : { onPointerUp: preventPointer }
          }
        />,
      );
      await openDrawer();
      await dragFrom(getContent()!, 0, 150);
      expect(getContent()).not.toBeNull();
      expect(getContent()!.getBoundingClientRect().top).toBe(140);
    },
  );

  it.each(["pointercancel", "lostpointercapture"])(
    "%s로 드래그가 취소되면 원위치로 돌아간다",
    (type) => {
      const change = vi.fn();
      render(<Fixture portal={false} rootProps={{ defaultOpen: true, onOpenChange: change }} />);
      const content = getContent()!;
      pointer(content, "pointerdown", 210, 150, 0);
      pointer(content, "pointermove", 210, 250, 500);
      pointer(content, type, 210, 250, 600);
      pointer(content, "pointerup", 210, 250, 700);
      expect(content.getBoundingClientRect().top).toBe(140);
      expect(change).not.toHaveBeenCalled();
    },
  );

  it("두 번째 포인터가 들어오면 현재 드래그를 취소한다", () => {
    render(<Fixture portal={false} rootProps={{ defaultOpen: true }} />);
    const content = getContent()!;
    pointer(content, "pointerdown", 210, 150, 0);
    pointer(content, "pointermove", 210, 250, 500);
    pointer(content, "pointerdown", 250, 250, 600, { pointerId: 32, isPrimary: false });
    expect(content.getBoundingClientRect().top).toBe(140);
  });

  it("드래그가 만든 클릭을 막고 다음 일반 클릭은 전달한다", async () => {
    const click = vi.fn();
    render(
      <Fixture
        rootProps={{
          onOpenChange: (_open, details) => {
            if (details.reason === "swipe") details.cancel();
          },
        }}
        contentProps={{ onClick: click }}
      />,
    );
    await openDrawer();
    await dragFrom(getContent()!, 0, 150);
    expect(click).not.toHaveBeenCalled();
    await userEvent.click(getContent()!, { position: { x: 10, y: 10 } });
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("열린 중첩 Drawer를 드래그하면 자식만 닫고 부모의 모달을 유지한다", async () => {
    render(
      <Fixture
        body={
          <Drawer.Root>
            <Drawer.Trigger tabIndex={0} data-child-trigger="">
              자식 열기
            </Drawer.Trigger>
            <Drawer.Portal>
              <Drawer.Positioner style={{ position: "fixed", inset: 0 }}>
                <Drawer.Content
                  data-child=""
                  aria-label="자식"
                  style={{ position: "fixed", left: 250, top: 200, width: 240, height: 240 }}
                >
                  <Drawer.Close tabIndex={0}>자식 닫기</Drawer.Close>
                </Drawer.Content>
              </Drawer.Positioner>
            </Drawer.Portal>
          </Drawer.Root>
        }
      />,
    );
    await openDrawer();
    const parent = getContent()!;
    await userEvent.click(part("child-trigger"));
    await dragFrom(part("child"), 0, 100, { x: 210, y: 10 });
    await vi.waitFor(() => expect(document.querySelector("[data-child]")).toBeNull());
    expect(getContent()).toBe(parent);
    expect(document.body.style.overflow).toBe("hidden");
    expect(document.activeElement).toBe(part("child-trigger"));
  });

  it("내부 Dialog에서 시작한 입력을 부모 Drawer 드래그로 처리하지 않는다", async () => {
    render(
      <Fixture
        body={
          <Dialog.Root defaultOpen modal={false}>
            <Dialog.Content
              data-child=""
              aria-label="내부 Dialog"
              style={{ height: 60, background: "white" }}
            />
          </Dialog.Root>
        }
      />,
    );
    await openDrawer();
    await dragFrom(part("child"), 0, 100);
    expect(getContent()!.getBoundingClientRect().top).toBe(140);
    expect(document.querySelector("[data-child]")).not.toBeNull();
  });

  it.each(["direction", "draggable", "close", "unmount"] as const)(
    "드래그 중 %s 변경 시 상태와 리스너를 정리한다",
    (change) => {
      const onOpenChange = vi.fn();
      const fixture = render(<Fixture portal={false} rootProps={{ open: true, onOpenChange }} />);
      const content = getContent()!;
      pointer(content, "pointerdown", 210, 150, 0);
      pointer(content, "pointermove", 210, 250, 500);
      if (change === "unmount") fixture.unmount();
      else
        fixture.rerender(
          <Fixture
            portal={false}
            rootProps={{
              open: change !== "close",
              onOpenChange,
              swipeDirection: change === "direction" ? "left" : "down",
            }}
            contentProps={{ draggable: change !== "draggable" }}
          />,
        );
      pointer(document.body, "pointerup", 210, 250, 600);
      expect(onOpenChange).not.toHaveBeenCalled();
      if (change === "direction" || change === "draggable")
        expect(getContent()!.getBoundingClientRect().top).toBe(140);
    },
  );

  it("모든 DOM 파츠에 render·Props·Ref를 합성한다", async () => {
    const names = [
      "trigger",
      "portal",
      "backdrop",
      "positioner",
      "content",
      "grabber",
      "indicator",
      "header",
      "title",
      "description",
      "body",
      "footer",
      "close",
    ] as const;
    const refs = Object.fromEntries(names.map((name) => [name, createRef<HTMLElement>()]));
    const props = (name: (typeof names)[number]) => ({
      ref: refs[name] as React.RefObject<HTMLDivElement>,
      "data-part": name,
      className: "props",
      render: <CustomContainer className="render" />,
    });
    render(
      <Drawer.Root>
        <Drawer.Trigger
          ref={refs.trigger as React.RefObject<HTMLButtonElement>}
          render={<CustomButton />}
        >
          맞춤 열기
        </Drawer.Trigger>
        <Drawer.Portal {...props("portal")}>
          <Drawer.Backdrop {...props("backdrop")} />
          <Drawer.Positioner {...props("positioner")}>
            <Drawer.Content {...props("content")} aria-label="맞춤 Drawer">
              <Drawer.Grabber {...props("grabber")}>
                <Drawer.GrabberIndicator {...props("indicator")} />
              </Drawer.Grabber>
              <Drawer.Header {...props("header")}>
                <Drawer.Title {...props("title")} />
                <Drawer.Description {...props("description")} />
              </Drawer.Header>
              <Drawer.Body {...props("body")} />
              <Drawer.Footer {...props("footer")}>
                <Drawer.Close
                  ref={refs.close as React.RefObject<HTMLButtonElement>}
                  render={<CustomButton />}
                >
                  닫기
                </Drawer.Close>
              </Drawer.Footer>
            </Drawer.Content>
          </Drawer.Positioner>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    await userEvent.click(refs.trigger!.current!);
    for (const name of names) {
      expect(refs[name]!.current).not.toBeNull();
      if (name !== "trigger" && name !== "close") {
        expect(refs[name]!.current!.tagName).toBe("SECTION");
        expect(refs[name]!.current!.classList.contains("props")).toBe(true);
        expect(refs[name]!.current!.classList.contains("render")).toBe(true);
      }
    }
    await userEvent.click(refs.close!.current!);
    expect(refs.content!.current).toBeNull();
  });

  it("기존 transform 스타일을 유지하면서 드래그 이동을 합성한다", () => {
    render(
      <Fixture
        portal={false}
        rootProps={{ defaultOpen: true }}
        contentProps={{ style: { transform: "scale(0.9)", width: 320, height: 320 } }}
      />,
    );
    const content = getContent()!;
    pointer(content, "pointerdown", 10, 10, 0);
    pointer(content, "pointermove", 10, 40, 500);
    expect(content.style.transform).toBe("scale(0.9)");
    expect(content.style.getPropertyValue("--drawer-swipe-offset")).toBe("30px");
  });

  it("StrictMode에서 열기·드래그 닫기 콜백을 중복 실행하지 않는다", async () => {
    const change = vi.fn();
    render(
      <StrictMode>
        <Fixture rootProps={{ onOpenChange: change }} />
      </StrictMode>,
    );
    await openDrawer();
    await dragFrom(getContent()!, 0, 150);
    expect(change.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [true, "trigger-press"],
      [false, "swipe"],
    ]);
  });

  it("SSR hydration 후 Drawer를 열고 닫는다", async () => {
    const error = vi.spyOn(console, "error");
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Fixture portal={false} />);
    document.body.append(container);
    let root!: Root;
    flushSync(() => {
      root = hydrateRoot(container, <Fixture portal={false} />);
    });
    fixtures.push({ root, container });
    await openDrawer();
    await userEvent.keyboard("{Escape}");
    expect(getContent()).toBeNull();
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it.skipIf(server.browser !== "chromium")(
    "실제 터치에서 패널 드래그와 네이티브 본문 스크롤을 구분한다",
    async () => {
      const session = cdp();
      await session.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 1,
      });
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
        render(
          <Fixture
            body={
              <div data-scroll="" style={{ height: 120, overflow: "auto" }}>
                <div style={{ height: 800 }} />
              </div>
            }
          />,
        );
        await openDrawer();
        await touch("touchStart", 210, 150);
        for (const y of [165, 190, 220, 260]) await touch("touchMove", 210, y);
        await vi.waitFor(() => expect(getContent()!.hasAttribute("data-dragging")).toBe(true));
        await touch("touchEnd", 210, 260);
        await vi.waitFor(() => expect(getContent()).toBeNull());
        await openDrawer();
        const scroll = part("scroll");
        const rect = scroll.getBoundingClientRect();
        await touch("touchStart", rect.left + 30, rect.top + 100);
        for (const y of [80, 60, 40, 20]) await touch("touchMove", rect.left + 30, rect.top + y);
        await touch("touchEnd", rect.left + 30, rect.top + 20);
        await vi.waitFor(() => expect(scroll.scrollTop).toBeGreaterThan(0));
        expect(getContent()!.getBoundingClientRect().top).toBe(140);
      } finally {
        if (touching) await touch("touchEnd", 0, 0);
        await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });
      }
    },
  );
});
