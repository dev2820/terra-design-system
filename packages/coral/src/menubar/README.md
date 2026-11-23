# Menubar

계속 표시되는 최상위 메뉴를 하나의 Tab 진입점으로 묶습니다. 좌우 방향키 탐색과
열린 메뉴 간 전환을 제공하며, 각 팝업과 하위 메뉴는 기존 Menu Parts로 구성합니다.
기본 요소는 div role=menubar입니다. 스타일과 명령 실행 내용은 사용처에서 제공합니다.

```tsx
import { Menubar, Menu } from "@coral/react";

<Menubar.Root aria-label="문서 명령">
  <Menu.Root>
    <Menu.Trigger>파일</Menu.Trigger>
    <Menu.Portal>
      <Menu.Positioner>
        <Menu.Content>
          <Menu.Item onSelect={createDocument}>새 문서</Menu.Item>
          <Menu.Item onSelect={openDocument}>열기</Menu.Item>
        </Menu.Content>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>
  <Menu.Root>
    <Menu.Trigger>편집</Menu.Trigger>
    <Menu.Portal>
      <Menu.Positioner>
        <Menu.Content>
          <Menu.Item onSelect={copy}>복사</Menu.Item>
          <Menu.Item onSelect={paste}>붙여넣기</Menu.Item>
        </Menu.Content>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>
</Menubar.Root>;
```

하위 경로 `@coral/react/menubar`도 제공합니다. 공개 Part는 Root 하나입니다.
각 최상위 Menu.Root에는 Menu.Trigger를 하나 배치합니다. 중첩 메뉴는 Menu.Root와
Menu.TriggerItem으로 구성하며 Portal을 생략할 수도 있습니다.

## 의미와 관계

Root는 role=menubar와 공통 포커스 관리를 제공합니다. aria-label 또는
aria-labelledby로 이름을 지정합니다. 내부 최상위 Menu.Trigger는 role=menuitem과
aria-haspopup=menu를 제공하고, 열린 동안 aria-expanded와 aria-controls를 연결합니다.
팝업은 role=menu와 Trigger를 참조하는 기본 이름을 유지합니다.

최상위 Menu.Root는 Menubar에 자신을 등록하고 언마운트 시 등록을 해제합니다.
하위 Menu.Root는 자신의 부모 메뉴 관계를 유지합니다. Portal로 팝업을 옮겨도
React Context의 메뉴 계층과 Menubar 관계는 유지됩니다.

Root는 render, Props·이벤트·Ref 합성을 제공합니다. 대체 요소는 전달한 Props와
Ref를 실제 DOM에 연결하고 비대화형 컨테이너와 메뉴 구조를 유지합니다.
자식 메뉴를 유지하며 컨테이너를 합성하는 방식은 Base UI Menubar를 참고했습니다.

## 키보드와 포커스

수평 Menubar를 지원하며 실제 CSS direction으로 LTR·RTL 이동 방향을 반영합니다.
최상위 항목은 하나만 Tab 순서에 포함합니다. 처음에는 첫 유효 항목으로 진입하고,
다시 진입할 때는 마지막으로 포커스를 받은 항목을 사용합니다.

| 입력              | 동작                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------- |
| Tab·Shift+Tab     | Menubar 안으로 진입하거나 모든 열린 메뉴를 닫고 영역 밖으로 이동합니다.                  |
| 좌우 방향키       | 이전·다음 최상위 항목으로 이동합니다. 열린 메뉴가 있으면 새 항목의 메뉴로 전환합니다.    |
| Home·End          | 첫·마지막 최상위 항목으로 이동합니다.                                                    |
| ArrowDown·ArrowUp | 해당 메뉴를 열고 첫·마지막 항목으로 진입합니다.                                          |
| Enter·Space       | 해당 메뉴를 열고 첫 항목으로 진입합니다. 이미 열려 있으면 내부로 진입합니다.             |
| Escape            | 현재 메뉴 계층을 닫고 해당 Trigger 또는 부모 항목으로 돌아갑니다.                        |
| 문자 입력         | 최상위 항목의 이름 접두어를 탐색합니다. 같은 문자를 반복하면 일치하는 항목을 순환합니다. |

loopFocus는 기본 true이며 양 끝에서 순환합니다. false이면 경계에서 멈춥니다.
문자 검색 버퍼는 500ms 후 초기화합니다. IME 조합과 보조 키 조합의 최상위 탐색은
처리하지 않습니다. 숨김·inert 항목은 탐색에서 제외하고 DOM 순서 변경을 반영합니다.
포커스를 가진 최상위 항목을 사용할 수 없게 되면 남은 항목으로 복구합니다.

팝업 내부의 방향키 탐색과 하위 메뉴 열기·닫기는 Menu가 담당합니다. 팝업의 항목에서
다음 최상위 메뉴 방향키를 누르면 해당 계층을 정리하고 옆 메뉴를 엽니다. 이때 포커스는
새 최상위 Trigger에 둡니다. Enter·위아래 방향키로 팝업에 진입할 수 있습니다.
하위 메뉴에서 부모 방향키를 누르면 현재 하위 메뉴만 닫습니다.

클릭은 해당 최상위 메뉴를 토글합니다. hover는 메뉴가 열려 있을 때 다른 유효한
최상위 메뉴로 전환합니다. 닫힌 상태에서는 hover로 메뉴를 열지 않습니다.
disabled Trigger도 방향키 탐색에 참여하며 aria-disabled=true로 실행을 막습니다.
비활성 항목으로 이동하면 열린 메뉴를 닫고 해당 항목에 포커스를 둡니다.

## 상태와 취소

각 Menu.Root의 open·defaultOpen·onOpenChange로 상태를 관리합니다. Menubar는 별도의
선택 값이나 공개 열림 상태를 만들지 않습니다. 제어 상태에서는 사용처가 변경 요청을
반영합니다. 형제 메뉴를 열 때 기존 메뉴에는 sibling-open 닫기 요청을 보냅니다.
기존 메뉴에서 details.cancel()을 호출하면 새 메뉴 열기와 포커스 전환을 생략합니다.

키보드·hover·외부 상호작용과 항목 실행은 Menu의 변경 사유와 취소 계약을 사용합니다.
Tab 닫기를 취소하면 기본 포커스 이동도 막습니다. 사용자 onKeyDown의 preventDefault()로
해당 내부 탐색을 취소할 수 있습니다. 외부 클릭·포커스 이동은 목적지 포커스를 유지합니다.

## 지원 범위와 검증

수평 배치의 팝업 메뉴 조합을 제공합니다. Menu.ContextTrigger, 팝업 없이 실행하는
최상위 명령, 수직 Menubar, 체크박스·라디오 메뉴 항목과 편집기 단축키는 포함하지 않습니다.
Root에 display·간격·크기 등 제품 스타일을 지정합니다. 부분 RTL 영역의 팝업을 Portal로
옮기면 Menu.Content와 필요한 Menu.Positioner에도 dir="rtl"을 제공합니다.

CSS Anchor Positioning과 Popover API를 지원하는 브라우저가 필요합니다. Dialog·다른
팝업과의 교차 중첩과 실제 모바일·수동 스크린 리더 검증은 포함하지 않습니다.

```sh
pnpm --filter @coral/react test src/menubar src/menu
pnpm --filter @coral/react test src/menubar src/menu --config vitest.cross-browser.config.ts
```

브라우저 테스트는 역할·이름·ID 관계, 공통 Tab 진입점, 메뉴 전환·hover·취소,
중첩 메뉴·포커스 복원·외부 이동, 제어 상태·RTL·동적 가용성과 render·SSR hydration을
검증합니다. 네이티브 버튼의 활성화와 폼 알고리즘 자체는 중복 테스트하지 않습니다.

## 근거

- [WHATWG HTML: div](https://html.spec.whatwg.org/multipage/grouping-content.html#the-div-element)
- [WHATWG HTML: button](https://html.spec.whatwg.org/multipage/form-elements.html#the-button-element)
- [WAI-ARIA: menubar](https://www.w3.org/TR/wai-aria-1.2/#menubar)
- [WAI-ARIA APG: Menu and Menubar](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/)
- [Base UI: Menubar](https://base-ui.com/react/components/menubar)
