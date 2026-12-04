import axe from "axe-core";
import { createRef, StrictMode, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import {
  NavigationMenu,
  type NavigationMenuChangeEventDetails,
  type NavigationMenuRootProps,
} from ".";
import { NavigationMenu as RootExportNavigationMenu } from "..";

const fixtures: Array<{ root: Root; container: HTMLDivElement }> = [];

afterEach(() => {
  for (const { root, container } of fixtures.splice(0).toReversed()) {
    flushSync(() => root.unmount());
    container.remove();
  }
});

function render(children: ReactNode) {
  const container = document.createElement("div");
  const root = createRoot(container);
  fixtures.push({ root, container });
  document.body.append(container);
  flushSync(() => root.render(children));
  return { container, rerender: (next: ReactNode) => flushSync(() => root.render(next)) };
}

interface FixtureProps {
  rootProps?: NavigationMenuRootProps;
  positioner?: boolean;
  dir?: "ltr" | "rtl";
}

// Explicit tabIndex opts links and buttons into macOS WebKit's keyboard navigation.
function Fixture({ rootProps, positioner = false, dir }: FixtureProps) {
  function panel(value: string, children: ReactNode) {
    const content = (
      <NavigationMenu.Content data-content={value}>
        <ul>{children}</ul>
      </NavigationMenu.Content>
    );
    return positioner ? (
      <NavigationMenu.Positioner data-positioner={value} sideOffset={4}>
        {content}
      </NavigationMenu.Positioner>
    ) : (
      content
    );
  }
  return (
    <div dir={dir}>
      <button tabIndex={0} data-before="">
        이전
      </button>
      <NavigationMenu.Root aria-label="주요 메뉴" {...rootProps}>
        <NavigationMenu.List>
          <NavigationMenu.Item value="about">
            <NavigationMenu.Trigger tabIndex={0}>소개</NavigationMenu.Trigger>
            {panel(
              "about",
              <>
                <li>
                  <NavigationMenu.Link href="#overview" tabIndex={0}>
                    개요
                  </NavigationMenu.Link>
                </li>
                <li>
                  <NavigationMenu.Link href="#history" tabIndex={0} current>
                    연혁
                  </NavigationMenu.Link>
                </li>
                <li>
                  <a href="#contact" tabIndex={0}>
                    연락처
                  </a>
                </li>
              </>,
            )}
          </NavigationMenu.Item>
          <NavigationMenu.Item value="products">
            <NavigationMenu.Trigger tabIndex={0}>제품</NavigationMenu.Trigger>
            {panel(
              "products",
              <li>
                <NavigationMenu.Link href="#coral" tabIndex={0}>
                  Coral
                </NavigationMenu.Link>
              </li>,
            )}
          </NavigationMenu.Item>
          <NavigationMenu.Item>
            <NavigationMenu.Link href="#blog" tabIndex={0}>
              블로그
            </NavigationMenu.Link>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
      <button tabIndex={0} data-after="">
        다음
      </button>
    </div>
  );
}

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

function Controlled() {
  const [value, setValue] = useState<string | null>(null);
  return (
    <>
      <output data-value="">{value ?? "none"}</output>
      <Fixture rootProps={{ value, onValueChange: setValue }} />
    </>
  );
}

const trigger = (name: string) =>
  page.getByRole("button", { name, exact: true }).element() as HTMLButtonElement;
const link = (name: string) => page.getByRole("link", { name, exact: true }).element();
const content = (value: string) => document.querySelector<HTMLElement>(`[data-content="${value}"]`);
const isOpen = (value: string) => content(value) !== null && !content(value)!.hidden;

async function focusTrigger(name: string) {
  trigger(name).focus();
  await vi.waitFor(() => expect(document.activeElement).toBe(trigger(name)));
}

describe("NavigationMenu", () => {
  it("루트와 하위 경로에서 같은 Parts를 제공한다", () => {
    expect(RootExportNavigationMenu).toBe(NavigationMenu);
  });

  it("nav, ul, li와 disclosure button·link의 의미를 렌더링한다", async () => {
    render(<Fixture />);
    const nav = page.getByRole("navigation", { name: "주요 메뉴" }).element();
    expect(nav.tagName).toBe("NAV");
    expect(nav.querySelector(":scope > ul > li > button")).toBe(trigger("소개"));
    expect(trigger("소개").type).toBe("button");
    expect(trigger("소개").getAttribute("aria-expanded")).toBe("false");
    expect(trigger("소개").getAttribute("aria-controls")).toBe(content("about")!.id);
    expect(content("about")!.hidden).toBe(true);
    expect(content("about")!.hasAttribute("role")).toBe(false);
    expect(link("블로그").getAttribute("href")).toBe("#blog");
  });

  it("current Link에만 aria-current=page를 지정한다", async () => {
    render(<Fixture rootProps={{ defaultValue: "about" }} />);
    expect(link("연혁").getAttribute("aria-current")).toBe("page");
    expect(link("연혁").hasAttribute("data-current")).toBe(true);
    expect(link("개요").hasAttribute("aria-current")).toBe(false);
    expect(link("개요").hasAttribute("data-current")).toBe(false);
  });

  it("Trigger 클릭으로 열고 닫으며 한 번에 하나의 항목만 연다", async () => {
    render(<Fixture />);
    await userEvent.click(trigger("소개"));
    expect(isOpen("about")).toBe(true);
    expect(trigger("소개").getAttribute("aria-expanded")).toBe("true");
    expect(trigger("소개").hasAttribute("data-open")).toBe(true);
    expect(trigger("소개").closest("li")!.hasAttribute("data-open")).toBe(true);

    await userEvent.click(trigger("제품"));
    expect(isOpen("about")).toBe(false);
    expect(isOpen("products")).toBe(true);
    expect(trigger("소개").getAttribute("aria-expanded")).toBe("false");

    await userEvent.click(trigger("제품"));
    expect(isOpen("products")).toBe(false);
  });

  it("Enter와 Space로 열고 포커스를 Trigger에 유지한다", async () => {
    render(<Fixture />);
    await focusTrigger("소개");
    await userEvent.keyboard("{Enter}");
    expect(isOpen("about")).toBe(true);
    expect(document.activeElement).toBe(trigger("소개"));
    await userEvent.keyboard(" ");
    expect(isOpen("about")).toBe(false);
  });

  it("Tab은 열린 패널의 링크를 거쳐 다음 Trigger로 이동한다", async () => {
    render(<Fixture />);
    await focusTrigger("소개");
    await userEvent.keyboard("{Enter}");
    await userEvent.tab();
    expect(document.activeElement).toBe(link("개요"));
    await userEvent.tab();
    await userEvent.tab();
    expect(document.activeElement).toBe(link("연락처"));
    await userEvent.tab();
    expect(document.activeElement).toBe(trigger("제품"));
    expect(isOpen("about")).toBe(true);
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(link("연락처"));
  });

  it("닫힌 패널의 링크는 Tab 순서에서 제외한다", async () => {
    render(<Fixture />);
    await focusTrigger("소개");
    await userEvent.tab();
    expect(document.activeElement).toBe(trigger("제품"));
    await userEvent.tab();
    expect(document.activeElement).toBe(link("블로그"));
  });

  it("방향키·Home·End로 최상위 항목 사이를 순환하지 않고 이동한다", async () => {
    render(<Fixture />);
    await focusTrigger("소개");
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(trigger("제품"));
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(link("블로그"));
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(link("블로그"));
    await userEvent.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(trigger("제품"));
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(trigger("소개"));
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(trigger("소개"));
    await userEvent.keyboard("{End}");
    expect(document.activeElement).toBe(link("블로그"));
    await userEvent.keyboard("{Home}");
    expect(document.activeElement).toBe(trigger("소개"));
    expect(isOpen("about")).toBe(false);
  });

  it("RTL에서는 좌우 방향키의 의미를 반대로 적용한다", async () => {
    render(<Fixture dir="rtl" />);
    await focusTrigger("소개");
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(trigger("제품"));
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(trigger("소개"));
  });

  it("열린 Trigger의 아래·다음 방향키는 첫 링크로 이동하고 링크 사이를 이동한다", async () => {
    render(<Fixture />);
    await focusTrigger("소개");
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(link("개요"));
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(link("연혁"));
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(link("연락처"));
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(link("연락처"));
    await userEvent.keyboard("{Home}");
    expect(document.activeElement).toBe(link("개요"));
    await userEvent.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(link("개요"));
    await userEvent.keyboard("{End}");
    expect(document.activeElement).toBe(link("연락처"));
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(link("연혁"));
  });

  it("수정 키를 함께 누른 방향키는 처리하지 않는다", async () => {
    render(<Fixture />);
    await focusTrigger("소개");
    await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(document.activeElement).toBe(trigger("소개"));
  });

  it("Escape는 열린 패널을 닫고 Trigger로 포커스를 이동한다", async () => {
    const onValueChange = vi.fn();
    render(<Fixture rootProps={{ onValueChange }} />);
    await focusTrigger("소개");
    await userEvent.keyboard("{Enter}{ArrowDown}");
    expect(document.activeElement).toBe(link("개요"));
    await userEvent.keyboard("{Escape}");
    expect(isOpen("about")).toBe(false);
    expect(document.activeElement).toBe(trigger("소개"));
    const [value, details] = onValueChange.mock.lastCall!;
    expect(value).toBeNull();
    expect(details.reason).toBe("escape-key");
    expect(details.trigger).toBe(trigger("소개"));
  });

  it("포커스가 내비게이션 밖에 없는 상태에서도 Escape로 닫고 Trigger로 이동한다", async () => {
    // Safari does not focus a clicked button, leaving focus on body.
    render(<Fixture />);
    await userEvent.click(trigger("소개"));
    trigger("소개").blur();
    expect(document.activeElement).toBe(document.body);
    await userEvent.keyboard("{Escape}");
    expect(isOpen("about")).toBe(false);
    expect(document.activeElement).toBe(trigger("소개"));
  });

  it("제어 부모가 Escape 닫기를 반영하지 않으면 포커스를 유지한다", async () => {
    const onValueChange = vi.fn();
    const view = render(<Fixture rootProps={{ value: "about", onValueChange }} />);
    await focusTrigger("소개");
    await userEvent.keyboard("{ArrowDown}{Escape}");
    expect(onValueChange).toHaveBeenLastCalledWith(null, expect.anything());
    expect(isOpen("about")).toBe(true);
    expect(document.activeElement).toBe(link("개요"));
    view.rerender(<Fixture rootProps={{ value: "about", onValueChange }} />);
    expect(document.activeElement).toBe(link("개요"));
  });

  it("제어 부모가 Escape 닫기를 반영한 뒤 Trigger로 포커스를 이동한다", async () => {
    render(<Controlled />);
    await userEvent.click(trigger("소개"));
    await focusTrigger("소개");
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(link("개요"));
    await userEvent.keyboard("{Escape}");
    expect(document.querySelector("[data-value]")!.textContent).toBe("none");
    expect(document.activeElement).toBe(trigger("소개"));
  });

  it("다른 이유로 닫히면 Escape 이후의 포커스 복원을 적용하지 않는다", async () => {
    const onValueChange = vi.fn();
    const view = render(<Fixture rootProps={{ value: "about", onValueChange }} />);
    await focusTrigger("소개");
    await userEvent.keyboard("{ArrowDown}{Escape}");
    await userEvent.tab();
    expect(document.activeElement).toBe(link("연혁"));
    view.rerender(<Fixture rootProps={{ value: null, onValueChange }} />);
    expect(document.activeElement).not.toBe(trigger("소개"));
  });

  it("닫힌 상태의 Escape는 처리하지 않는다", async () => {
    const onKeyDown = vi.fn((event: KeyboardEvent) => event.defaultPrevented);
    render(<Fixture />);
    document.addEventListener("keydown", onKeyDown);
    await focusTrigger("소개");
    await userEvent.keyboard("{Escape}");
    document.removeEventListener("keydown", onKeyDown);
    expect(onKeyDown).toHaveLastReturnedWith(false);
  });

  it("내비게이션 밖으로 포커스가 이동하면 닫고 목적지의 포커스를 유지한다", async () => {
    const onValueChange = vi.fn();
    render(<Fixture rootProps={{ onValueChange }} />);
    await focusTrigger("소개");
    await userEvent.keyboard("{Enter}");
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(document.querySelector("[data-before]"));
    expect(isOpen("about")).toBe(false);
    expect(onValueChange.mock.lastCall![1].reason).toBe("focus-outside");
  });

  it("바깥을 누르면 닫는다", async () => {
    const onValueChange = vi.fn();
    render(<Fixture rootProps={{ onValueChange }} />);
    await userEvent.click(trigger("소개"));
    await userEvent.click(document.querySelector<HTMLElement>("[data-after]")!);
    expect(isOpen("about")).toBe(false);
    expect(onValueChange.mock.lastCall![1].reason).toBe("outside-press");
    expect(document.activeElement).toBe(document.querySelector("[data-after]"));
  });

  it.each(gestures)("%s 포인터 동작을 바깥 누름으로 처리하지 않는다", async (gesture) => {
    const onValueChange = vi.fn();
    render(<Fixture rootProps={{ onValueChange }} />);
    await userEvent.click(trigger("소개"));
    onValueChange.mockClear();
    dispatchGesture(link("개요"), document.querySelector("[data-after]")!, gesture);
    await new Promise(requestAnimationFrame);
    expect(isOpen("about")).toBe(true);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("바깥의 포커스 가능한 요소를 누르는 동안 포커스 이탈로 닫지 않는다", async () => {
    const onValueChange = vi.fn();
    render(<Fixture rootProps={{ onValueChange }} />);
    await focusTrigger("소개");
    await userEvent.keyboard("{Enter}");
    const outside = document.querySelector<HTMLElement>("[data-after]")!;
    dispatchPointer(outside, "pointerdown");
    outside.focus();
    expect(onValueChange).toHaveBeenCalledTimes(1);
    dispatchPointer(outside, "pointerup");
    outside.click();
    await vi.waitFor(() => expect(isOpen("about")).toBe(false));
    expect(onValueChange.mock.calls.map(([, details]) => details.reason)).toEqual([
      "trigger-press",
      "outside-press",
    ]);
  });

  it("패널 내부를 눌러도 닫지 않는다", async () => {
    render(<Fixture />);
    await userEvent.click(trigger("소개"));
    content("about")!.addEventListener("click", (event) => event.preventDefault());
    await userEvent.click(link("개요"));
    expect(isOpen("about")).toBe(true);
  });

  it("Link 클릭은 열린 패널을 닫고 링크 이동을 유지한다", async () => {
    const onValueChange = vi.fn();
    render(<Fixture rootProps={{ onValueChange }} />);
    await userEvent.click(trigger("소개"));
    await userEvent.click(link("개요"));
    expect(location.hash).toBe("#overview");
    expect(isOpen("about")).toBe(false);
    expect(onValueChange.mock.lastCall![1].reason).toBe("link-press");
    expect(onValueChange.mock.lastCall![1].trigger).toBe(trigger("소개"));
  });

  it("수정 키를 누른 Link 클릭은 패널을 유지한다", async () => {
    render(<Fixture />);
    await userEvent.click(trigger("소개"));
    content("about")!.addEventListener("click", (event) => event.preventDefault());
    await userEvent.click(link("개요"), { modifiers: ["Shift"] });
    expect(isOpen("about")).toBe(true);
  });

  it("최상위 Link 클릭은 다른 열린 패널을 닫는다", async () => {
    render(<Fixture />);
    await userEvent.click(trigger("소개"));
    await userEvent.click(link("블로그"));
    expect(isOpen("about")).toBe(false);
  });

  it("onValueChange에서 취소하면 상태를 유지한다", async () => {
    const onValueChange = vi.fn((_: string | null, details: NavigationMenuChangeEventDetails) => {
      if (details.reason === "escape-key") details.cancel();
    });
    render(<Fixture rootProps={{ onValueChange }} />);
    await focusTrigger("소개");
    await userEvent.keyboard("{Enter}{ArrowDown}{Escape}");
    expect(isOpen("about")).toBe(true);
    expect(document.activeElement).toBe(link("개요"));
    expect(onValueChange.mock.lastCall![1].isCanceled).toBe(true);
  });

  it("제어 상태는 부모가 반영한 값으로 표시한다", async () => {
    const onValueChange = vi.fn();
    const view = render(<Fixture rootProps={{ value: null, onValueChange }} />);
    await userEvent.click(trigger("소개"));
    expect(onValueChange).toHaveBeenLastCalledWith("about", expect.anything());
    expect(isOpen("about")).toBe(false);
    view.rerender(<Fixture rootProps={{ value: "products", onValueChange }} />);
    expect(isOpen("products")).toBe(true);
    expect(trigger("제품").getAttribute("aria-expanded")).toBe("true");
  });

  it("제어 부모가 열기·닫기 요청을 반영한다", async () => {
    render(<Controlled />);
    await userEvent.click(trigger("제품"));
    expect(document.querySelector("[data-value]")!.textContent).toBe("products");
    await focusTrigger("제품");
    await userEvent.keyboard("{Escape}");
    expect(document.querySelector("[data-value]")!.textContent).toBe("none");
  });

  it("value를 생략한 Item에도 고유한 값을 생성한다", async () => {
    const onValueChange = vi.fn();
    render(
      <NavigationMenu.Root aria-label="메뉴" onValueChange={onValueChange}>
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>첫째</NavigationMenu.Trigger>
            <NavigationMenu.Content />
          </NavigationMenu.Item>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>둘째</NavigationMenu.Trigger>
            <NavigationMenu.Content />
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>,
    );
    await userEvent.click(trigger("첫째"));
    await userEvent.click(trigger("둘째"));
    const [first, second] = onValueChange.mock.calls.map(([value]) => value);
    expect(typeof first).toBe("string");
    expect(first).not.toBe(second);
    expect(trigger("첫째").getAttribute("aria-expanded")).toBe("false");
    expect(trigger("둘째").getAttribute("aria-expanded")).toBe("true");
  });

  it("Content가 없으면 aria-controls를 지정하지 않는다", async () => {
    render(
      <NavigationMenu.Root aria-label="메뉴">
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>단독</NavigationMenu.Trigger>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>,
    );
    expect(trigger("단독").hasAttribute("aria-controls")).toBe(false);
  });

  it("disabled Trigger는 열지 않고 최상위 탐색에서 제외한다", async () => {
    render(
      <NavigationMenu.Root aria-label="메뉴">
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger tabIndex={0}>첫째</NavigationMenu.Trigger>
          </NavigationMenu.Item>
          <NavigationMenu.Item value="disabled">
            <NavigationMenu.Trigger disabled>비활성</NavigationMenu.Trigger>
            <NavigationMenu.Content data-content="disabled" />
          </NavigationMenu.Item>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger tabIndex={0}>셋째</NavigationMenu.Trigger>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>,
    );
    await userEvent.click(trigger("비활성"), { force: true });
    expect(isOpen("disabled")).toBe(false);
    await focusTrigger("첫째");
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(trigger("셋째"));
  });

  describe("Positioner", () => {
    it("Trigger 옆 상위 표시 계층에 표시하고 DOM의 Tab 순서를 유지한다", async () => {
      render(<Fixture positioner />);
      const positioner = document.querySelector<HTMLElement>('[data-positioner="about"]')!;
      expect(positioner.matches(":popover-open")).toBe(false);
      expect(positioner.checkVisibility()).toBe(false);
      expect(trigger("소개").getAttribute("aria-controls")).toBe(content("about")!.id);
      await userEvent.click(trigger("소개"));
      expect(document.querySelector('[data-positioner="about"]')).toBe(positioner);
      expect(positioner.matches(":popover-open")).toBe(true);
      expect(positioner.closest("li")).toBe(trigger("소개").closest("li"));
      expect(trigger("소개").getAttribute("aria-controls")).toBe(content("about")!.id);
      await vi.waitFor(() => {
        const anchor = trigger("소개").getBoundingClientRect();
        const rect = positioner.getBoundingClientRect();
        expect(rect.top).toBeCloseTo(anchor.bottom + 4, 0);
        expect(rect.left).toBeCloseTo(anchor.left, 0);
      });
      expect(positioner.dataset.side).toBe("bottom");
      expect(positioner.dataset.align).toBe("start");

      await focusTrigger("소개");
      await userEvent.tab();
      expect(document.activeElement).toBe(link("개요"));
      await userEvent.keyboard("{End}");
      await userEvent.tab();
      expect(document.activeElement).toBe(trigger("제품"));
    });

    it("상위 표시 계층의 패널에서도 키보드와 포커스 이탈을 처리한다", async () => {
      render(<Fixture positioner />);
      await focusTrigger("소개");
      await userEvent.keyboard("{Enter}{ArrowDown}");
      expect(document.activeElement).toBe(link("개요"));
      await userEvent.keyboard("{Escape}");
      expect(document.querySelector('[data-positioner="about"]')!.matches(":popover-open")).toBe(
        false,
      );
      expect(isOpen("about")).toBe(false);
      expect(document.activeElement).toBe(trigger("소개"));
      await userEvent.click(trigger("소개"));
      content("about")!.addEventListener("click", (event) => event.preventDefault());
      await userEvent.click(link("개요"), { modifiers: ["Shift"] });
      expect(document.querySelector('[data-positioner="about"]')!.matches(":popover-open")).toBe(
        true,
      );
    });

    it("닫힌 패널을 서버 HTML에 포함하고 열 때만 상위 표시 계층에 표시한다", async () => {
      const errors: unknown[] = [];
      const container = document.createElement("div");
      container.innerHTML = renderToString(<Fixture positioner />);
      document.body.append(container);
      expect(
        container.querySelector('[data-positioner="about"] a[href="#overview"]'),
      ).not.toBeNull();
      let root!: Root;
      flushSync(() => {
        root = hydrateRoot(container, <Fixture positioner />, {
          onRecoverableError: (error) => errors.push(error),
        });
      });
      fixtures.push({ root, container });
      await userEvent.click(trigger("소개"));
      expect(document.querySelector('[data-positioner="about"]')!.matches(":popover-open")).toBe(
        true,
      );
      expect(errors).toEqual([]);
    });

    it("닫힌 패널의 링크는 Tab 순서에서 제외한다", async () => {
      render(<Fixture positioner />);
      await focusTrigger("소개");
      await userEvent.tab();
      expect(document.activeElement).toBe(trigger("제품"));
    });
  });

  it("render로 사용자 요소에 Props, 이벤트와 Ref를 합성한다", async () => {
    const rootRef = createRef<HTMLElement>();
    const triggerRef = createRef<HTMLButtonElement>();
    const linkRef = createRef<HTMLAnchorElement>();
    const onClick = vi.fn();
    render(
      <NavigationMenu.Root
        ref={rootRef}
        render={<div data-custom-root="" />}
        role="navigation"
        aria-label="사용자 메뉴"
      >
        <NavigationMenu.List render={<ol />}>
          <NavigationMenu.Item render={<li data-custom-item="" />} value="one">
            <NavigationMenu.Trigger ref={triggerRef} className="trigger" onClick={onClick}>
              하나
            </NavigationMenu.Trigger>
            <NavigationMenu.Content render={<section />}>
              <NavigationMenu.Link ref={linkRef} render={<a data-router="" />} href="#one">
                링크
              </NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>,
    );
    expect(rootRef.current!.matches("div[data-custom-root]")).toBe(true);
    expect(rootRef.current!.querySelector(":scope > ol > li[data-custom-item]")).not.toBeNull();
    expect(triggerRef.current).toBe(trigger("하나"));
    await userEvent.click(trigger("하나"));
    expect(onClick).toHaveBeenCalledOnce();
    expect(trigger("하나").getAttribute("aria-expanded")).toBe("true");
    expect(linkRef.current!.matches("a[data-router][data-navigation-menu-link]")).toBe(true);
    expect(trigger("하나").getAttribute("aria-controls")).toBe(
      rootRef.current!.querySelector("section")!.id,
    );
  });

  it("사용자 이벤트의 preventDefault()는 내부 처리를 생략한다", async () => {
    render(
      <NavigationMenu.Root aria-label="메뉴">
        <NavigationMenu.List>
          <NavigationMenu.Item value="one">
            <NavigationMenu.Trigger onClick={(event) => event.preventDefault()}>
              하나
            </NavigationMenu.Trigger>
            <NavigationMenu.Content data-content="one" />
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>,
    );
    await userEvent.click(trigger("하나"));
    expect(isOpen("one")).toBe(false);
  });

  it("axe 위반 없이 렌더링한다", async () => {
    render(<Fixture rootProps={{ defaultValue: "about" }} />);
    expect(
      (await axe.run(document.body, { rules: { region: { enabled: false } } })).violations,
    ).toEqual([]);
  });

  it("StrictMode에서도 한 번의 요청만 전달한다", async () => {
    const onValueChange = vi.fn();
    render(
      <StrictMode>
        <Fixture rootProps={{ onValueChange }} />
      </StrictMode>,
    );
    await userEvent.click(trigger("소개"));
    await focusTrigger("소개");
    await userEvent.keyboard("{Escape}");
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(["about", null]);
  });

  it("닫힌 패널의 링크를 서버 HTML에 포함하고 hydration 오류 없이 연결한다", async () => {
    const errors: unknown[] = [];
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Fixture />);
    document.body.append(container);
    expect(container.querySelector('[data-content="about"] a[href="#overview"]')).not.toBeNull();
    expect(container.querySelector<HTMLElement>('[data-content="about"]')!.hidden).toBe(true);
    let root!: Root;
    flushSync(() => {
      root = hydrateRoot(container, <Fixture />, {
        onRecoverableError: (error) => errors.push(error),
      });
    });
    fixtures.push({ root, container });
    await vi.waitFor(() =>
      expect(trigger("소개").getAttribute("aria-controls")).toBe(content("about")!.id),
    );
    await userEvent.click(trigger("소개"));
    expect(isOpen("about")).toBe(true);
    expect(errors).toEqual([]);
  });
});
