import axe from "axe-core";
import { createRef, StrictMode, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import { Menubar, type MenubarRootProps } from ".";
import { Menubar as RootExportMenubar } from "..";
import { Menu, type MenuRootProps, type MenuTriggerProps } from "../menu";

const fixtures: Array<{ root: Root; container: HTMLDivElement }> = [];
afterEach(async () => {
  for (const { root, container } of fixtures.splice(0).toReversed()) {
    flushSync(() => root.unmount());
    container.remove();
  }
  await Promise.resolve();
});
function render(children: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  fixtures.push({ root, container });
  flushSync(() => root.render(children));
  return { container, rerender: (next: ReactNode) => flushSync(() => root.render(next)) };
}

function Popup({
  children,
  portal = true,
  rtl = false,
}: {
  children: ReactNode;
  portal?: boolean;
  rtl?: boolean;
}) {
  const content = (
    <Menu.Positioner>
      <Menu.Content
        dir={rtl ? "rtl" : "ltr"}
        style={{ display: "grid", width: 160, padding: 4, background: "white" }}
      >
        {children}
      </Menu.Content>
    </Menu.Positioner>
  );
  return portal ? <Menu.Portal>{content}</Menu.Portal> : content;
}
const commands = [
  { id: "file", label: "File", items: ["New", "Open"] },
  { id: "edit", label: "Edit", items: ["Copy", "Paste"] },
  { id: "view", label: "View", items: ["Zoom"], disabled: true },
  { id: "help", label: "Help", items: ["About"] },
  { id: "find", label: "Find", items: ["Search"] },
];
interface FixtureProps {
  barProps?: MenubarRootProps;
  fileProps?: MenuRootProps;
  editProps?: MenuRootProps;
  triggerProps?: MenuTriggerProps;
  portal?: boolean;
  rtl?: boolean;
  hidden?: string[];
  nested?: boolean;
  onSelect?: () => void;
}
function Fixture({
  barProps,
  fileProps,
  editProps,
  triggerProps,
  portal = true,
  rtl = false,
  hidden = [],
  nested = false,
  onSelect,
}: FixtureProps) {
  return (
    <div dir={rtl ? "rtl" : "ltr"}>
      {/* Explicit tabindex opts fixture buttons into macOS WebKit keyboard navigation. */}
      <button tabIndex={0} data-before="">
        Before
      </button>
      <Menubar.Root
        aria-label="Editor commands"
        style={{ display: "flex", gap: 4, width: "max-content" }}
        {...barProps}
      >
        {commands.map((command) => (
          <Menu.Root
            key={command.id}
            {...(command.id === "file" ? fileProps : command.id === "edit" ? editProps : {})}
          >
            <Menu.Trigger
              data-top={command.id}
              disabled={command.disabled}
              hidden={hidden.includes(command.id)}
              {...triggerProps}
            >
              <span>{command.label}</span>
            </Menu.Trigger>
            <Popup portal={portal} rtl={rtl}>
              {command.items.map((item) => (
                <Menu.Item key={item} onSelect={() => onSelect?.()}>
                  {item}
                </Menu.Item>
              ))}
              {nested && command.id === "file" && (
                <Menu.Root>
                  <Menu.TriggerItem>Export</Menu.TriggerItem>
                  <Popup portal={portal} rtl={rtl}>
                    <Menu.Item>PDF</Menu.Item>
                    <Menu.Item>Image</Menu.Item>
                  </Popup>
                </Menu.Root>
              )}
            </Popup>
          </Menu.Root>
        ))}
      </Menubar.Root>
      <button tabIndex={0} data-after="" style={{ display: "block", marginTop: 260 }}>
        After
      </button>
    </div>
  );
}
function Controlled() {
  const [fileOpen, setFileOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  return (
    <Fixture
      fileProps={{ open: fileOpen, onOpenChange: setFileOpen }}
      editProps={{ open: editOpen, onOpenChange: setEditOpen }}
    />
  );
}

const getBar = () => document.querySelector<HTMLElement>('[role="menubar"]')!;
const getTop = (id: string) => document.querySelector<HTMLButtonElement>(`[data-top="${id}"]`)!;
const getMenus = () => [...document.querySelectorAll<HTMLElement>('[role="menu"]')];
const getMenu = (name: string) => page.getByRole("menu", { name, exact: true });
const item = (name: string) => page.getByRole("menuitem", { name, exact: true });
async function expectFocused(name: string) {
  await vi.waitFor(() => expect(document.activeElement).toBe(item(name).element()));
}
async function openFile() {
  await userEvent.click(getTop("file"));
  await expectFocused("New");
}

// Native button activation and Tab traversal belong to the browser. These tests
// cover the shared Tab stop, menu coordination, ARIA and focus across real Portals.
describe("Menubar", () => {
  it("루트 export, 이름·역할과 하나의 Tab 진입점을 제공한다", async () => {
    expect(RootExportMenubar).toBe(Menubar);
    render(<Fixture />);
    await expect.element(getBar()).toHaveAccessibleName("Editor commands");
    expect(getMenus()).toHaveLength(0);
    const triggers = [...getBar().querySelectorAll<HTMLElement>("[data-menubar-item]")];
    expect(triggers.filter((trigger) => trigger.tabIndex === 0)).toEqual([getTop("file")]);
    for (const trigger of triggers) {
      expect(trigger.getAttribute("role")).toBe("menuitem");
      expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
      expect(trigger.hasAttribute("aria-controls")).toBe(false);
    }
    expect(getTop("view").disabled).toBe(false);
    expect(getTop("view").getAttribute("aria-disabled")).toBe("true");
    expect(
      (await axe.run(document.body, { rules: { region: { enabled: false } } })).violations,
    ).toEqual([]);
  });

  it("Tab·방향키·Home·End로 이동하고 마지막 진입점을 기억한다", async () => {
    render(<Fixture />);
    document.querySelector<HTMLButtonElement>("[data-before]")!.focus();
    await userEvent.keyboard("{Tab}");
    expect(document.activeElement).toBe(getTop("file"));
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(document.activeElement).toBe(getTop("view"));
    await userEvent.keyboard("{End}{ArrowRight}");
    expect(document.activeElement).toBe(getTop("file"));
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(getTop("find"));
    await userEvent.keyboard("{Home}{ArrowRight}{Tab}");
    expect(document.activeElement).toBe(document.querySelector("[data-after]"));
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(document.activeElement).toBe(getTop("edit"));
    expect(getMenus()).toHaveLength(0);
  });

  it("loopFocus=false이면 최상위 경계에서 멈춘다", async () => {
    render(<Fixture barProps={{ loopFocus: false }} />);
    getTop("file").focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(getTop("file"));
    await userEvent.keyboard("{End}{ArrowRight}");
    expect(document.activeElement).toBe(getTop("find"));
  });

  it("이름 접두어와 같은 문자 반복으로 최상위 항목을 탐색한다", async () => {
    render(<Fixture />);
    getTop("file").focus();
    await userEvent.keyboard("f");
    expect(document.activeElement).toBe(getTop("find"));
    await userEvent.keyboard("f");
    expect(document.activeElement).toBe(getTop("file"));
    await new Promise((resolve) => setTimeout(resolve, 550));
    await userEvent.keyboard("fi");
    expect(document.activeElement).toBe(getTop("find"));
    expect(getMenus()).toHaveLength(0);
  });

  it.each(["{Enter}", " ", "{ArrowDown}", "{ArrowUp}"])(
    "%s로 메뉴를 열고 첫·마지막 항목으로 진입한다",
    async (key) => {
      render(<Fixture />);
      getTop("file").focus();
      await userEvent.keyboard(key);
      await expectFocused(key === "{ArrowUp}" ? "Open" : "New");
      expect(getTop("file").getAttribute("aria-controls")).toBe(getMenu("File").element().id);
      expect(
        (await axe.run(document.body, { rules: { region: { enabled: false } } })).violations,
      ).toEqual([]);
    },
  );

  it.each([false, true])(
    "Portal=%s에서 열린 메뉴 사이를 전환하고 Enter로 진입한다",
    async (portal) => {
      const { container } = render(<Fixture portal={portal} />);
      await openFile();
      await userEvent.keyboard("{ArrowRight}");
      await expect.element(getMenu("Edit")).toBeVisible();
      expect(getMenus()).toHaveLength(1);
      expect(document.activeElement).toBe(getTop("edit"));
      expect(container.contains(getMenu("Edit").element())).toBe(!portal);
      await userEvent.keyboard("{Enter}");
      await expectFocused("Copy");
      await userEvent.keyboard("{ArrowLeft}");
      await expect.element(getMenu("File")).toBeVisible();
      expect(document.activeElement).toBe(getTop("file"));
    },
  );

  it("최상위 항목에서도 열린 메뉴를 좌우 전환하고 비활성 항목은 실행하지 않는다", async () => {
    render(<Fixture />);
    await openFile();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(document.activeElement).toBe(getTop("view"));
    expect(getMenus()).toHaveLength(0);
    await userEvent.keyboard("{Enter} {ArrowDown}");
    expect(getMenus()).toHaveLength(0);
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(getTop("help"));
    expect(getMenus()).toHaveLength(0);
  });

  it("hover는 열린 상태에서 형제 메뉴로 전환하고 닫힌 상태에서는 포커스를 유지한다", async () => {
    render(<Fixture />);
    getTop("file").focus();
    await userEvent.hover(getTop("edit"));
    expect(getMenus()).toHaveLength(0);
    expect(document.activeElement).toBe(getTop("file"));
    await openFile();
    await userEvent.hover(getTop("edit"));
    await expect.element(getMenu("Edit")).toBeVisible();
    expect(document.activeElement).toBe(getTop("edit"));
    expect(getMenus()).toHaveLength(1);
    await userEvent.hover(getTop("view"));
    expect(getMenus()).toHaveLength(1);
    expect(document.activeElement).toBe(getTop("edit"));
  });

  it("하위 메뉴의 좌측 방향키는 한 계층 복귀하고 우측 방향키는 다음 최상위 메뉴로 전환한다", async () => {
    render(<Fixture nested />);
    await openFile();
    await userEvent.keyboard("{End}{ArrowRight}");
    await expectFocused("PDF");
    expect(getMenus()).toHaveLength(2);
    await userEvent.keyboard("{ArrowLeft}");
    await expectFocused("Export");
    expect(getMenus()).toHaveLength(1);
    await userEvent.keyboard("{ArrowRight}");
    await expectFocused("PDF");
    await userEvent.keyboard("{ArrowRight}");
    await expect.element(getMenu("Edit")).toBeVisible();
    expect(getMenus()).toHaveLength(1);
    expect(document.activeElement).toBe(getTop("edit"));
  });

  it("Escape는 현재 계층을 닫고 최상위 Trigger로 복원한다", async () => {
    render(<Fixture nested />);
    await openFile();
    await userEvent.keyboard("{End}{ArrowRight}");
    await expectFocused("PDF");
    await userEvent.keyboard("{Escape}");
    await expectFocused("Export");
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(getMenus()).toHaveLength(0));
    expect(document.activeElement).toBe(getTop("file"));
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(getTop("edit"));
    expect(getMenus()).toHaveLength(0);
  });

  it.each([false, true])(
    "backward=%s의 Tab은 모든 메뉴를 닫고 Menubar 밖으로 이동한다",
    async (backward) => {
      render(<Fixture nested />);
      await openFile();
      await userEvent.keyboard("{End}{ArrowRight}");
      await expectFocused("PDF");
      await userEvent.keyboard(backward ? "{Shift>}{Tab}{/Shift}" : "{Tab}");
      await vi.waitFor(() => expect(getMenus()).toHaveLength(0));
      expect(document.activeElement).toBe(
        document.querySelector(backward ? "[data-before]" : "[data-after]"),
      );
    },
  );

  it("메뉴가 열린 채 최상위 항목에 포커스가 있어도 Tab은 영역 밖으로 이동한다", async () => {
    render(<Fixture />);
    await openFile();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(getTop("edit"));
    await userEvent.keyboard("{Tab}");
    await vi.waitFor(() => expect(getMenus()).toHaveLength(0));
    expect(document.activeElement).toBe(document.querySelector("[data-after]"));
  });

  it("항목 실행은 메뉴를 닫고 해당 Trigger로 돌아간다", async () => {
    const onSelect = vi.fn();
    render(<Fixture onSelect={onSelect} />);
    await openFile();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(getMenus()).toHaveLength(0));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(getTop("file"));
  });

  it("외부 클릭과 외부 포커스 이동은 목적지 포커스를 유지한다", async () => {
    render(<Fixture />);
    await openFile();
    const outside = document.querySelector<HTMLButtonElement>("[data-after]")!;
    await userEvent.click(outside);
    expect(getMenus()).toHaveLength(0);
    expect(document.activeElement).toBe(outside);
    await openFile();
    outside.focus();
    await vi.waitFor(() => expect(getMenus()).toHaveLength(0));
    expect(document.activeElement).toBe(outside);
  });

  it("형제 전환의 닫기 취소는 메뉴와 현재 포커스를 유지한다", async () => {
    render(
      <Fixture
        fileProps={{
          onOpenChange: (open, details) => {
            if (!open && details.reason === "sibling-open") details.cancel();
          },
        }}
      />,
    );
    await openFile();
    await userEvent.keyboard("{ArrowRight}");
    await expectFocused("New");
    expect(getMenus()).toHaveLength(1);
    await userEvent.hover(getTop("edit"));
    await expect.element(getMenu("File")).toBeVisible();
    expect(document.activeElement).toBe(item("New").element());
  });

  it("최상위의 Tab 닫기 취소는 기본 포커스 이동도 막는다", async () => {
    render(
      <Fixture
        editProps={{
          onOpenChange: (open, details) => {
            if (!open && details.reason === "tab-key") details.cancel();
          },
        }}
      />,
    );
    await openFile();
    await userEvent.keyboard("{ArrowRight}{Tab}");
    expect(document.activeElement).toBe(getTop("edit"));
    expect(getMenus()).toHaveLength(1);
  });

  it("제어 상태에서 부모가 메뉴 열기·전환을 반영한다", async () => {
    render(<Controlled />);
    await openFile();
    await userEvent.keyboard("{ArrowRight}{ArrowDown}");
    await expectFocused("Copy");
    expect(getMenus()).toHaveLength(1);
  });

  it("사용자 preventDefault와 IME 입력을 존중한다", async () => {
    const view = render(<Fixture barProps={{ onKeyDown: (event) => event.preventDefault() }} />);
    getTop("file").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(getTop("file"));
    view.rerender(<Fixture triggerProps={{ onKeyDown: (event) => event.preventDefault() }} />);
    await userEvent.keyboard("{ArrowDown}");
    expect(getMenus()).toHaveLength(0);
    view.rerender(<Fixture />);
    const event = new KeyboardEvent("keydown", {
      key: "ArrowRight",
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    getTop("file").dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(getTop("file"));
  });

  it("RTL에서는 최상위 이동과 하위 메뉴 방향키를 반영한다", async () => {
    render(<Fixture rtl nested />);
    getTop("file").focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(getTop("edit"));
    await userEvent.keyboard("{ArrowRight}{ArrowDown}");
    await expectFocused("New");
    await userEvent.keyboard("{End}{ArrowLeft}");
    await expectFocused("PDF");
    await userEvent.keyboard("{ArrowLeft}");
    await expect.element(getMenu("Edit")).toBeVisible();
    expect(document.activeElement).toBe(getTop("edit"));
  });

  it("숨겨진 항목을 건너뛰고 포커스 항목이 숨겨지면 복구한다", async () => {
    const view = render(<Fixture hidden={["edit"]} />);
    getTop("file").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(getTop("view"));
    getTop("help").focus();
    view.rerender(<Fixture hidden={["help"]} />);
    await vi.waitFor(() => expect(document.activeElement).toBe(getTop("file")));
  });

  it("여러 Menubar는 각각 독립된 Tab 진입점을 가진다", async () => {
    render(
      <>
        <Fixture barProps={{ "aria-label": "First" }} />
        <Fixture barProps={{ "aria-label": "Second" }} />
      </>,
    );
    const bars = [...document.querySelectorAll<HTMLElement>('[role="menubar"]')];
    bars[1]!.querySelector<HTMLElement>("[data-top=file]")!.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(bars[1]!.querySelector("[data-top=edit]"));
    for (const bar of bars)
      expect(
        [...bar.querySelectorAll<HTMLElement>("[data-menubar-item]")].filter(
          (trigger) => trigger.tabIndex === 0,
        ),
      ).toHaveLength(1);
  });

  it("render·Ref·이벤트를 합성하고 폼 제출을 방지한다", async () => {
    const ref = createRef<HTMLElement>();
    const onSubmit = vi.fn((event: React.SubmitEvent) => event.preventDefault());
    const calls: string[] = [];
    render(
      <form onSubmit={onSubmit}>
        <Fixture
          barProps={{
            render: <section ref={ref} onKeyDown={() => calls.push("render")} />,
            onKeyDown: () => calls.push("part"),
          }}
        />
      </form>,
    );
    expect(ref.current).toBe(getBar());
    expect(ref.current?.tagName).toBe("SECTION");
    getTop("file").focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(calls).toEqual(["render", "part"]);
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("StrictMode hydration 후 메뉴를 열고 등록과 표시 계층을 정리한다", async () => {
    const element = (
      <StrictMode>
        <Fixture />
      </StrictMode>
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(element);
    document.body.append(container);
    const onRecoverableError = vi.fn();
    let root!: Root;
    flushSync(() => {
      root = hydrateRoot(container, element, { onRecoverableError });
    });
    fixtures.push({ root, container });
    await openFile();
    await userEvent.keyboard("{ArrowRight}{ArrowDown}{Escape}");
    await vi.waitFor(() => expect(getMenus()).toHaveLength(0));
    expect(document.activeElement).toBe(getTop("edit"));
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(document.querySelector(":popover-open")).toBeNull();
  });
});
