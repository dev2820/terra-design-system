# Tooltip

컨트롤을 호버하거나 키보드로 포커스했을 때 보충 설명을 표시합니다. Tooltip의
텍스트는 Trigger의 aria-describedby에 연결하며, 포커스와 컨트롤의 기본 동작을
유지합니다. 스타일과 설명의 내용은 사용처가 제공합니다.

```tsx
import { Tooltip } from "@coral/react/tooltip";

<Tooltip.Root>
  <Tooltip.Trigger>저장</Tooltip.Trigger>
  <Tooltip.Portal>
    <Tooltip.Positioner sideOffset={8}>
      <Tooltip.Content>
        <Tooltip.Arrow />
        변경 사항을 저장합니다.
      </Tooltip.Content>
    </Tooltip.Positioner>
  </Tooltip.Portal>
</Tooltip.Root>;
```

## 범위와 근거

네이티브 title은 보조 정보를 표현하지만, WHATWG는 키보드·터치 등에 대한 접근
지원의 차이 때문에 title에 의존하는 방식을 권장하지 않습니다. Coral은 호버와
키보드 표시, 설명 참조, 포인터 이동 중의 유지와 닫기를 실제 DOM에서 완성합니다.

WAI-ARIA APG Tooltip 패턴을 근거로 Content에 role=tooltip을 부여하고 Trigger에
aria-describedby를 연결합니다. APG 문서는 이 패턴이 작업 중임을 표시하고 있습니다.
WCAG 1.4.13의 닫기·호버 가능·표시 유지 조건도 반영합니다.

Tooltip은 보충 설명을 제공합니다. Trigger의 접근 가능한 이름은 텍스트,
aria-label·aria-labelledby 등으로 별도 제공합니다. 예를 들어 아이콘만 있는 버튼도
화면에 Tooltip이 표시되기 전부터 이름을 가져야 합니다. 터치에서도 필요한 정보는
본문이나 접근 가능한 다른 경로에서 제공합니다.

Content는 텍스트·이미지 같은 설명을 담는 비대화형 영역입니다. 링크·버튼·입력,
tabIndex와 autofocus는 지원 범위에서 제외합니다. 내부 조작이 필요한 카드에는
PreviewCard나 Popover를 사용합니다.

## Parts

| Part       | 기본 요소            | 책임                                                                   |
| ---------- | -------------------- | ---------------------------------------------------------------------- |
| Root       | 없음                 | 열림 상태, 지연 시간과 상호작용을 관리합니다.                          |
| Trigger    | button type=button   | 호버·포커스로 설명을 표시하고 설명 ID를 연결합니다.                    |
| Portal     | div                  | 열린 Tooltip을 body 또는 지정한 container로 옮깁니다. 선택 사항입니다. |
| Positioner | div popover=manual   | Trigger 옆의 배치와 화면 경계 보정을 제공합니다.                       |
| Content    | div role=tooltip     | 설명 텍스트와 실제 ID를 제공합니다.                                    |
| Arrow      | div aria-hidden=true | 실제 배치 방향에 맞는 화살표 위치를 제공합니다.                        |

Root마다 Trigger·Positioner·Content를 하나씩 둡니다. Content는 Positioner 안에,
Arrow는 Content 안에 둡니다. Root는 컨텍스트만 제공하며 HTML을 만들지 않습니다.
HTML을 만드는 모든 Part는 render와 Props·이벤트·Ref 합성을 제공합니다.

Trigger의 기본 버튼은 type=button이며 명시적인 type=submit도 유지합니다.
render로 합성한 요소는 자신의 네이티브 의미와 기본 동작을 유지합니다. 사용자
컴포넌트는 전달된 Props와 Ref를 실제 DOM에 연결합니다. render로 링크나 다른
포커스 가능한 컨트롤을 지정할 수도 있습니다.

## 설명과 ID

Content에는 고유한 기본 ID를 생성합니다. Content의 props.id, render 요소의 id,
기본 ID 순서로 선택하며, ID 변경과 Content의 제거·재마운트를 참조에 반영합니다.
실제로 마운트된 열린 Content만 Trigger의 설명 ID에 추가합니다.

Trigger의 기존 aria-describedby와 render 요소의 설명 ID도 함께 유지하고 중복을
제거합니다. 닫으면 Tooltip ID만 제거합니다. 이름·기존 설명·네이티브 역할은 유지하며,
Tooltip을 aria-haspopup나 aria-expanded로 노출하지 않습니다. Arrow는 장식으로 숨깁니다.

## 상태와 정책

Root의 open/defaultOpen은 열림 상태이며 기본값은 false입니다. 제어 상태에서는
부모가 open 변경 요청을 반영합니다. onOpenChange(open, details)는 원본 DOM event,
trigger, reason, isCanceled와 cancel()을 제공합니다. cancel()은 해당 요청을 취소합니다.
초기 표시와 disabled 변경은 콜백을 호출하지 않습니다.

reason은 trigger-hover, trigger-focus, pointer-leave, focus-outside,
trigger-press, outside-press와 escape-key입니다. 사용자 이벤트의 preventDefault()로
해당 내부 처리를 취소할 수 있습니다.

openDelay는 호버에 적용하며 기본 400ms입니다. 키보드 포커스는 즉시 표시합니다.
closeDelay는 호버와 포커스가 모두 떠난 뒤 적용하며 기본 150ms입니다. 지연 기본값은
Ark UI를 참고한 Coral의 정책입니다. APG는 구체적인 밀리초 값을 정하지 않습니다.

Tooltip 위로 포인터를 이동하면 표시를 유지합니다. Trigger와 Content 사이의 이동
영역에서는 천천히 이동해도 표시를 유지하며, 그 영역을 벗어나면 닫기 지연을 적용합니다.
다시 진입하면 닫기 예약을 취소하고, 열기 전에 떠나면 열기 예약을 취소합니다.
Preview Card와 같은 Core의 이동 영역 계산을 재사용합니다.

disabled는 Tooltip의 표시와 예약을 중지합니다. Trigger의 원래 컨트롤 동작은
유지합니다. 네이티브 disabled 버튼은 포커스를 받을 수 없으며 호버로 Tooltip을
열지 않습니다. 필요한 경우 사용처에서 의미와 키보드 접근을 갖춘 래퍼를 구성합니다.
비제어 상태는 다시 활성화해도 이전 열림 상태를 자동 복원하지 않습니다.

## 키보드와 포인터

- 키보드 포커스로 표시해도 포커스는 Trigger에 유지합니다. Content 자체는 포커스와
  Tab 순서에 참여하지 않습니다. Tab·Shift+Tab은 페이지 순서를 따릅니다.
- Trigger의 키보드 포커스나 Trigger·Content의 호버가 남아 있으면 표시를 유지합니다.
- Escape는 마지막으로 열린 Tooltip을 닫고 포커스를 유지합니다. 같은 호버·포커스로
  즉시 다시 열지 않으며, 입력이 떠난 뒤 재진입하면 다시 표시할 수 있습니다.
- Trigger의 포인터 누름과 키보드 활성화는 Tooltip을 닫고 컨트롤의 기본 동작과
  사용자 이벤트를 유지합니다. 외부 포인터 누름도 닫으며 목적지 포커스를 유지합니다.
- IME 입력은 isComposing과 IME_PROCESS_KEY_CODE(229)로 확인해 Escape 처리를 생략합니다.
- 터치·펜 호버는 Tooltip을 열지 않습니다.

## 배치와 검증

공통 Positioner의 CSS Anchor Positioning과 네이티브 Popover API를 사용합니다.
기본 배치는 top/center이며 side·align·sideOffset·collisionPadding과 크기 변수는
[Positioner 문서](../positioner/README.md)를 따릅니다. 화살표 크기와 표현, 최대
크기와 스크롤, 제품 스타일은 사용처에서 정합니다.

브라우저 테스트는 역할·이름·설명·ID, 지연과 예약 취소, 포인터 이동과 포커스 유지,
Escape·IME·활성화·외부 클릭, 제어 상태·변경 취소·disabled, render·Ref,
배치·화살표·Portal, StrictMode와 SSR hydration을 검증합니다. 공통 이동 영역을
사용하는 Preview Card의 브라우저 테스트도 함께 실행합니다.

하나의 Tooltip을 여러 Trigger가 공유하는 구성, 공유 지연 Provider, 중첩 Tooltip,
다른 팝업과의 교차 중첩과 종료 애니메이션은 지원 범위에 포함하지 않습니다.
실제 모바일 기기·OS 입력기와 수동 스크린 리더 검증은 자동화 범위에 포함하지 않습니다.

```sh
pnpm --filter @coral/react test src/tooltip src/preview-card --config vitest.cross-browser.config.ts
```

## 근거

- [WHATWG HTML: title](https://html.spec.whatwg.org/multipage/dom.html#the-title-attribute)
- [WHATWG HTML: button](https://html.spec.whatwg.org/multipage/form-elements.html#the-button-element)
- [WHATWG HTML: popover](https://html.spec.whatwg.org/multipage/popover.html#the-popover-attribute)
- [WAI-ARIA APG: Tooltip](https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/)
- [WCAG 2.2: Content on Hover or Focus](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html)
- [Base UI: Tooltip](https://base-ui.com/react/components/tooltip)
- [Ark UI: Tooltip](https://ark-ui.com/docs/components/tooltip)
