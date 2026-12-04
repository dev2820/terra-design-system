# Preview Card

링크 목적지의 미리보기와 카드 안의 링크·버튼 조작을 제공합니다. 마우스 호버와
키보드 포커스로 열고, 원래 링크의 이동과 카드 안팎의 포커스 순서를 유지합니다.

```tsx
import { PreviewCard } from "@coral/react/preview-card";

<PreviewCard.Root openDelay={600} closeDelay={300}>
  <PreviewCard.Trigger href="/people/terra">Terra</PreviewCard.Trigger>
  <PreviewCard.Portal>
    <PreviewCard.Positioner sideOffset={8}>
      <PreviewCard.Content role="group" aria-label="Terra 프로필 미리보기">
        <PreviewCard.Arrow />
        <p>Terra의 프로필 미리보기</p>
        <a href="/people/terra">프로필 보기</a>
        <button type="button">팔로우</button>
      </PreviewCard.Content>
    </PreviewCard.Positioner>
  </PreviewCard.Portal>
</PreviewCard.Root>;
```

## 제공하는 이유와 근거

링크 목적지를 살펴보는 동작에는 지연 열기·닫기, Trigger와 카드 사이의 포인터
이동, 내부 컨트롤 사이의 포커스 유지와 Escape 처리가 반복됩니다. Coral은 이
동작과 팝업의 DOM 생명주기를 제공하고, 미리보기의 콘텐츠·스타일·데이터 조회와
작업 실행은 사용처가 정합니다.

Base UI는 같은 용도를 Preview Card, Ark UI는 Hover Card라는 이름으로 제공합니다.
WAI-ARIA APG의 독립 패턴 목록에는 Preview Card와 Hover Card가 없습니다.
이 컴포넌트의 기준은 네이티브 링크의 의미와 WCAG 1.4.13의 추가 콘텐츠 조건입니다.
호버로 나타난 카드는 포인터를 카드 위로 이동해도 유지하고, 호버 또는 포커스가
남아 있는 동안 표시하며, Escape로 현재 위치를 바꾸지 않고 닫을 수 있어야 합니다.
카드 내부에 포커스가 있는 경우에는 닫은 뒤 Trigger로 포커스를 복원합니다.

기본 Trigger는 href가 있는 a 요소입니다. 미리보기의 존재를 별도의 위젯 역할이나
aria-haspopup·aria-expanded로 노출하지 않습니다. 이 링크는 목적지로 이동하는
접근 가능한 인터페이스를 유지합니다. 팝업의 표시와 배치는 공통 Positioner의
네이티브 Popover API와 CSS Anchor Positioning을 사용합니다.

## Parts

| Part       | 기본 요소            | 책임                                                                    |
| ---------- | -------------------- | ----------------------------------------------------------------------- |
| Root       | 없음                 | 열림 상태, 지연 시간과 상호작용을 관리합니다.                           |
| Trigger    | a                    | 링크 이동을 유지하고 호버·키보드 포커스로 미리보기를 엽니다.            |
| Portal     | div                  | 열린 카드를 body 또는 지정한 container에 렌더링합니다. 선택 사항입니다. |
| Positioner | div popover=manual   | Trigger 옆에 배치하고 화면 경계를 보정합니다.                           |
| Content    | div                  | 미리보기와 내부 컨트롤을 노출하고 카드 안팎의 포커스를 추적합니다.      |
| Arrow      | div aria-hidden=true | 실제 배치 방향에 맞는 화살표 위치를 제공합니다.                         |

Root마다 Trigger·Positioner·Content를 하나씩 둡니다. Content는 Positioner 안에,
Arrow는 Content 안에 배치합니다. Root는 컨텍스트만 제공하고 HTML을 만들지 않습니다.
HTML을 만드는 모든 Part는 render와 사용자 Props·이벤트·Ref 합성을 제공합니다.
사용자 링크 컴포넌트는 Props와 Ref를 실제 링크 DOM에 연결하고 href와 링크 의미를
유지합니다. 사용자가 preventDefault()를 호출한 이벤트는 내부 처리를 생략합니다.

## 콘텐츠와 접근성

Content와 그 안의 링크·버튼은 접근성 트리에 노출됩니다. 각 컨트롤의 네이티브
의미, 기본 동작과 사용자 이벤트를 유지합니다. Content 자체는 tabIndex=-1이며,
내부 컨트롤은 자신의 Tab 순서대로 조작할 수 있습니다. 열기 시 초기 포커스를
자동으로 이동하거나 카드 안에 가두지 않습니다.

기본 Content는 div입니다. 카드 전체의 역할과 이름이 필요하면 사용처에서
role·aria-label·aria-labelledby를 지정합니다. 예제는 관련 정보와 작업을 묶는
role=group과 명시적인 이름을 사용합니다. 미리보기 텍스트의 포인터 선택도 유지합니다.

터치에서는 Trigger의 링크로 이동하므로, 링크 목적지에서도 미리보기의 정보와
작업을 제공합니다. 작업 후 카드를 닫아야 하는 사용처는 Root의 open을 제어합니다.

## 상태와 지연

Root의 open/defaultOpen은 열림 상태를 제어하며 기본값은 false입니다.
onOpenChange(open, details)는 요청한 상태와 원본 DOM 이벤트, Trigger,
reason, isCanceled와 cancel()을 전달합니다. cancel()은 해당 요청을 취소합니다.
제어 상태에서는 부모가 open 변경을 반영합니다.

reason은 trigger-hover, trigger-focus, pointer-leave, focus-outside,
trigger-press, outside-press와 escape-key입니다. 초기 표시와 disabled 변경은
onOpenChange를 호출하지 않습니다.

openDelay의 기본값은 600ms, closeDelay는 300ms입니다. 두 라이브러리의 기본값을
참고한 Coral의 정책이며, 사용처가 Root에서 변경할 수 있습니다. 빠르게 지나가는
포인터와 포커스는 열기 예약을 취소합니다. 열린 카드로 돌아오면 닫기 예약을
취소합니다. 카드와 Trigger 사이의 이동 영역에서는 포인터가 천천히 이동해도
표시를 유지하고, 그 영역을 벗어나면 닫기 지연을 적용합니다.

disabled는 미리보기와 예약된 동작을 중지합니다. 원래 링크의 href와 이동은
유지합니다. 비제어 상태는 비활성화로 닫은 뒤 다시 활성화해도 자동으로 복원하지
않습니다. 언마운트하면 타이머와 문서 이벤트 리스너를 정리합니다.

## 포인터와 키보드

- 마우스로 Trigger를 호버하면 지연 후 엽니다. 카드 위에서도 표시를 유지합니다.
- 키보드 포커스는 focus-visible 상태에서 지연 후 표시합니다. 열려도 포커스는
  원래 위치에 남습니다. Tab은 카드 안의 첫 컨트롤로 들어가고, 마지막 컨트롤
  다음에는 페이지의 다음 요소로 이동합니다. Shift+Tab은 반대 순서로 이동합니다.
  내부 컨트롤이 없으면 페이지의 다음 요소로 이동합니다. Portal 사용 여부에
  관계없이 네이티브 Popover의 Trigger 기준 포커스 순서를 따릅니다.
- Trigger나 Content에 호버 또는 포커스가 남아 있는 동안 표시를 유지합니다.
  카드 안의 링크·버튼을 포인터나 키보드로 실행해도 포커스 추적을 유지합니다.
- Escape는 마지막으로 열린 Preview Card를 닫습니다. 같은 호버·포커스로 즉시
  다시 열지 않으며, 포인터나 포커스가 떠난 뒤 다시 진입하면 열 수 있습니다.
  닫힌 카드 안에 포커스가 있었다면 Trigger로 복원하고, 카드 밖에 있었다면
  기존 위치를 유지합니다. 제어 상태는 부모가 실제로 닫기를 반영한 뒤 복원합니다.
- Trigger 클릭은 미리보기를 닫고 링크의 기본 이동을 허용합니다.
- 외부 클릭은 닫고 사용자가 이동한 포커스를 유지합니다. Popover와 같은 기준으로
  밖에서 시작하고 끝난 기본 버튼 클릭만 닫습니다. 10px을 넘는 드래그, 터치
  스크롤처럼 취소된 포인터, 스크롤바 조작과 보조 버튼 클릭은 닫지 않습니다.
- 터치·펜 호버는 미리보기를 열지 않습니다. 터치에서는 원래 링크로 이동합니다.

IME 문자 조합 중의 Escape는 처리하지 않습니다. isComposing과 레거시
IME_PROCESS_KEY_CODE(229)를 함께 확인해 IME가 처리하는 입력을 보존합니다.

화살표 크기·표현과 카드의 최대 크기·스크롤·스타일은 사용처가 정합니다.
Positioner의 기본 배치는 bottom/center이며 top·right·bottom·left와
start·center·end를 지원합니다. 공통 크기 변수와 배치 옵션은
[Positioner 문서](../positioner/README.md)를 따릅니다.

## 검증 범위

브라우저 테스트는 마우스·키보드 표시, 지연 취소, 네 방향의 이동 영역, Escape,
외부 클릭과 닫지 않는 포인터 제스처, 내부 링크·버튼의 포인터·키보드 실행, 양방향 Tab 이동과 포커스 복원, 제거된
컨트롤에서 외부로 이동하는 동작, 제어 상태·변경 취소·disabled, ARIA, 배치·화살표, Portal,
render·Ref 합성, StrictMode와 SSR hydration을 검증합니다. 네이티브 링크의
이동 알고리즘 자체는 브라우저가 소유하며 중복 테스트하지 않습니다.

중첩 Preview Card, 다른 팝업과의 교차 중첩, 여러 Trigger 공유와 종료 애니메이션은
지원 범위에 포함하지 않습니다. 모바일 실제 기기와 수동 스크린 리더 검증은
자동 브라우저 테스트의 검증 범위에 포함하지 않습니다.

## 근거

- [WHATWG HTML: a](https://html.spec.whatwg.org/multipage/text-level-semantics.html#the-a-element)
- [WHATWG HTML: popover](https://html.spec.whatwg.org/multipage/popover.html#the-popover-attribute)
- [WAI-ARIA APG: 패턴 목록](https://www.w3.org/WAI/ARIA/apg/patterns/)
- [WCAG 2.2: Content on Hover or Focus](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html)
- [W3C WebApps: 레거시 키 이벤트의 IME 처리](https://www.w3.org/2008/webapps/wiki/Legacy_key_events#Input_Method_Editors)
- [Base UI: Preview Card](https://base-ui.com/react/components/preview-card)
- [Ark UI: Hover Card](https://ark-ui.com/docs/components/hover-card)
