# Navigation Menu

사이트 내비게이션의 최상위 항목과 펼쳐지는 링크 패널을 제공합니다. 네이티브
nav, 목록, button과 링크로 구조를 만들고, 열린 항목 하나의 상태, 바깥·포커스
이탈·Escape 닫기와 방향키 이동을 제공합니다. 스타일과 패널 배치 방식은 사용처가
정합니다.

```tsx
import { NavigationMenu } from "@coral/react/navigation-menu";

<NavigationMenu.Root aria-label="주요 메뉴">
  <NavigationMenu.List>
    <NavigationMenu.Item value="products">
      <NavigationMenu.Trigger>제품</NavigationMenu.Trigger>
      <NavigationMenu.Positioner sideOffset={8}>
        <NavigationMenu.Content>
          <ul>
            <li>
              <NavigationMenu.Link href="/coral" current>
                Coral
              </NavigationMenu.Link>
            </li>
            <li>
              <NavigationMenu.Link href="/bison">Bison</NavigationMenu.Link>
            </li>
          </ul>
        </NavigationMenu.Content>
      </NavigationMenu.Positioner>
    </NavigationMenu.Item>
    <NavigationMenu.Item>
      <NavigationMenu.Link href="/blog">블로그</NavigationMenu.Link>
    </NavigationMenu.Item>
  </NavigationMenu.List>
</NavigationMenu.Root>;
```

## 범위와 근거

[WAI-ARIA APG Disclosure Navigation](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/)
예제를 구현 근거로 사용합니다. 최상위 항목은 disclosure button이고 패널은 링크
목록입니다. APG는 일반 사이트 내비게이션이 menu 역할의 기대 동작을 제공하지
않는다는 이유로 menu와 menubar 역할을 사용하지 않습니다. Coral도 menu 역할을
지정하지 않습니다. 명령 메뉴가 필요하면 Menu와 Menubar를 사용합니다.

Parts 구성은 Base UI와 Ark UI의 Navigation Menu를 비교해 정했습니다. 두 라이브러리
모두 Item 하나에 Trigger와 Content를 짝지어 두고 value로 열린 항목을 정합니다.
Coral은 Content를 각 Item 안에 두는 구조만 제공합니다. 항목 사이를 전환할 때
하나의 패널을 공유하는 Viewport, 활성 Trigger를 따라가는 Indicator, Backdrop은
연출을 위한 Parts이며, 필요가 확인되면 이 구조 위에 별도로 검토합니다.

포인터 호버로 열기는 제공하지 않습니다. APG 예제는 클릭과 키보드로만 엽니다.
호버로 열면 클릭 토글과의 충돌, 지연 시간과 터치 입력에 대한 규칙을 별도로
정해야 합니다. 중첩 Navigation Menu도 지원 범위에 포함하지 않습니다.

## Parts

| Part       | 기본 요소          | 책임                                                                             |
| ---------- | ------------------ | -------------------------------------------------------------------------------- |
| Root       | nav                | 열린 항목의 value와 바깥 누름·포커스 이탈·Escape 닫기, 최상위 탐색을 제공합니다. |
| List       | ul                 | 최상위 항목 목록입니다.                                                          |
| Item       | li                 | Trigger와 Content를 짝짓는 항목 하나입니다. value를 지정할 수 있습니다.          |
| Trigger    | button type=button | 패널을 토글합니다. aria-expanded와 aria-controls를 제공합니다.                   |
| Positioner | div popover=manual | 열린 Content를 Trigger 옆 상위 표시 계층에 배치합니다. 선택 사항입니다.          |
| Content    | div                | 패널 영역입니다. 닫힌 동안 hidden이며 패널 안의 링크 탐색을 제공합니다.          |
| Link       | a                  | 링크 이동을 유지하고 열린 패널을 닫습니다. current로 현재 페이지를 표시합니다.   |

Root는 List를, List는 Item을 포함합니다. Item에는 Trigger와 Content를 하나씩
두거나, 패널 없이 Link 하나를 둡니다. Content는 Item 안에 직접 두거나
Positioner 안에 둡니다. Link는 Content 안이나 Item 바로 아래에 둡니다. 패널 안의
목록 구조와 제목은 사용처에서 구성합니다.

모든 Part는 render와 사용자 Props·이벤트·Ref 합성을 제공합니다. 사용자 링크
컴포넌트는 Props와 Ref를 실제 a 요소에 연결하고 href와 링크 의미를 유지합니다.
Trigger의 대체 요소는 네이티브 button의 의미, 키보드와 Disabled 동작을 유지해야
합니다. render를 사용하면 대상 컴포넌트가 기본 type을 정합니다. 사용자가
preventDefault()를 호출한 이벤트는 내부 처리를 생략합니다.

## 이름과 관계

Root의 nav는 navigation 랜드마크입니다. 페이지에 여러 내비게이션이 있으면
aria-label이나 aria-labelledby로 구분할 수 있는 이름을 지정합니다.

Trigger는 aria-expanded로 열림 상태를 노출합니다. Item에 Content가 있으면
열림 상태와 관계없이 aria-controls로 Content의 ID를 참조합니다.

Link의 current는 aria-current=page와 data-current를 지정합니다. 현재 페이지를
판단하는 라우팅 로직은 사용처가 소유합니다.

## 상태

Root의 value/defaultValue는 열린 Item의 value이며 null이면 모두 닫힌 상태입니다.
기본값은 null입니다. Item의 value를 생략하면 고유한 값을 생성합니다. 한 번에
하나의 항목만 열리며, 다른 Trigger를 누르면 열린 항목을 전환합니다.

onValueChange(value, details)는 요청한 값, 원본 DOM 이벤트, 열린 항목의 Trigger,
reason, isCanceled와 cancel()을 전달합니다. cancel()은 요청을 취소합니다.
제어 상태에서는 부모가 value를 갱신합니다.

| reason          | 요청 원인                                               |
| --------------- | ------------------------------------------------------- |
| `trigger-press` | Trigger를 활성화합니다.                                 |
| `link-press`    | 수정 키 없이 Link를 기본 버튼으로 클릭합니다.           |
| `escape-key`    | 패널이 열린 동안 Escape를 누릅니다.                     |
| `outside-press` | 내비게이션 밖에서 시작하고 끝난 기본 포인터 클릭입니다. |
| `focus-outside` | 포커스가 내비게이션 밖의 요소로 이동합니다.             |

Content는 Positioner 사용 여부와 관계없이 닫힌 동안에도 마운트하고 hidden을
지정합니다. Positioner도 닫힌 동안 표시하지 않은 popover 요소로 유지합니다. HTML의
hidden과 Popover API는 숨긴 콘텐츠를 DOM에 둔 채 표시만 전환하는 모델이며, 사이트
구조인 패널의 링크가 서버 HTML에 포함됩니다. 닫힌 링크는 Tab 순서와 접근성
트리에서 제외됩니다. 닫힌 Content와 Positioner에 display를 지정하는 스타일은
적용하지 않아야 합니다.

## 키보드와 포커스

APG 예제의 키보드 표를 따릅니다. 방향키·Home·End는 APG의 선택 기능이며 Tab
이동을 대체하지 않습니다. 버튼과 링크가 widget 역할 안에 있지 않으므로 Tab
순서도 그대로 유지합니다.

- Tab과 Shift+Tab은 최상위 항목 사이를 이동하고, 열린 패널이 있으면 패널의
  링크를 거쳐 이동합니다. 패널이 열려도 포커스를 자동으로 옮기지 않습니다.
- Enter와 Space는 네이티브 button 동작으로 Trigger를 토글합니다.
- Escape는 열린 패널을 닫고 해당 Trigger로 포커스를 이동합니다. 닫힌 상태에서는
  처리하지 않습니다. Safari는 클릭한 button에 포커스를 주지 않으므로, 패널이 열린
  동안에는 포커스 위치와 관계없이 문서에서 Escape를 받습니다. 포커스는 패널이
  실제로 닫힌 뒤 이동합니다. 요청을 취소하거나 제어 부모가 닫기를 반영하지 않으면
  포커스를 유지하고, 그 사이 사용자가 포커스를 옮기면 이후의 닫기에서 이동하지
  않습니다.
- 최상위 항목에서 아래·다음 방향키는 다음 항목, 위·이전 방향키는 이전 항목으로
  이동합니다. 열린 Trigger의 아래·다음 방향키는 패널의 첫 링크로 이동합니다.
  Home과 End는 첫 항목과 마지막 항목으로 이동합니다.
- 패널 안에서는 같은 키로 링크 사이를 이동합니다. 패널의 링크는 Link Part와
  href가 있는 a 요소입니다.
- 끝에서 순환하지 않습니다. disabled이거나 보이지 않는 항목은 건너뜁니다.
- 다음 방향은 LTR에서 오른쪽, RTL에서 왼쪽 방향키입니다. 위아래 방향키는
  방향과 관계없이 같은 의미입니다. 이 키 정의는 가로·세로 배치에 관계없이
  같으므로 orientation 옵션을 제공하지 않습니다.
- 수정 키를 함께 누른 방향키와 IME 조합 중의 입력은 처리하지 않습니다.

포커스가 내비게이션 밖의 요소로 이동하거나 밖을 클릭하면 닫고, 사용자가 이동한
포커스를 유지합니다. 브라우저 창 전환처럼 이동 대상이 없는 포커스 이탈은 닫지
않습니다. 바깥 클릭은 Popover와 같은 기준으로 판정합니다. 밖에서 시작하고 끝난
기본 버튼 클릭만 닫으며, 10px을 넘는 드래그, 터치 스크롤처럼 취소된 포인터,
스크롤바 조작과 보조 버튼 클릭은 닫지 않습니다. 포인터를 누르는 동안의 포커스
이동은 포커스 이탈로 처리하지 않고 클릭 판정을 따릅니다. Link를 클릭하면 패널을 닫고 기본 링크 이동을 허용합니다. SPA
라우팅에서도 페이지 전환 뒤 패널이 남지 않게 하기 위한 기본 동작이며, 유지하려면
onValueChange에서 link-press를 취소합니다. 수정 키를 누른 클릭은 다른 위치에서
목적지를 열고 현재 페이지를 유지하므로 패널도 유지합니다.

## 배치

Positioner 없이 Content를 Item 안에 두면 배치는 사용처의 CSS가 정합니다. 문서
흐름에 펼치는 모바일 메뉴나 직접 배치하는 메가 메뉴에 사용합니다.

Positioner는 공통 [Positioner](../positioner/README.md)에 배치를 위임하며
네이티브 Popover API와 CSS Anchor Positioning을 사용합니다. 기본 배치는
bottom/start이며 collisionPadding 기본값은 8입니다. 세로 내비게이션은 side로
방향을 지정합니다. Positioner는 Portal 없이 Item 안에 남으므로, 상위 표시 계층에
표시되어도 DOM 순서에 따른 Tab 순서와 nav 안의 포커스·이벤트 관계를 유지합니다.
이 때문에 Portal Part는 제공하지 않습니다. Positioner의 크기 변수와 배치 옵션은
Positioner 문서를 따릅니다.

Root, Item, Trigger, Content와 Positioner는 열린 동안 data-open을 제공합니다.

## 검증 범위

브라우저 테스트는 HTML 구조와 ARIA, 클릭·Enter·Space 토글과 항목 전환, 양방향
Tab 순서, 방향키·Home·End와 RTL, Escape의 포커스 이동, 포커스 이탈·바깥 클릭과
닫지 않는 포인터 제스처, Link 클릭 닫기와 수정 키 클릭, 변경 취소, 제어 상태, Positioner 배치와 상위 표시
계층에서의 키보드, render·Ref 합성, axe, StrictMode와 SSR hydration을 검증합니다.

네이티브 button의 키보드 활성화와 링크 이동 알고리즘은 브라우저가 소유하므로
중복 테스트하지 않습니다. 모바일 실제 기기와 수동 스크린 리더 검증은 포함하지
않습니다.

```sh
pnpm --filter @coral/react exec vitest run src/navigation-menu/navigation-menu.test.tsx
```

## 근거

- [WHATWG HTML: nav](https://html.spec.whatwg.org/multipage/sections.html#the-nav-element)
- [WHATWG HTML: ul](https://html.spec.whatwg.org/multipage/grouping-content.html#the-ul-element)
- [WHATWG HTML: hidden](https://html.spec.whatwg.org/multipage/interaction.html#the-hidden-attribute)
- [WHATWG HTML: popover](https://html.spec.whatwg.org/multipage/popover.html#the-popover-attribute)
- [WAI-ARIA APG: Disclosure Navigation Menu](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/)
- [WAI-ARIA: aria-current](https://www.w3.org/TR/wai-aria-1.2/#aria-current)
- [Base UI: Navigation Menu](https://base-ui.com/react/components/navigation-menu)
- [Ark UI: Navigation Menu](https://ark-ui.com/docs/components/navigation-menu)
