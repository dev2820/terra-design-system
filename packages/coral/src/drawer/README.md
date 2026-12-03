# Drawer

화면 가장자리의 패널을 열고, 드래그·스와이프로 닫습니다. Dialog의 포커스 관리,
모달과 비모달 동작을 재사용하며, 위치·크기·색상·전환 효과는 사용처에서 제공합니다.

```tsx
import * as React from "react";
import { Drawer } from "@coral/react/drawer";

function SettingsDrawer() {
  const titleId = React.useId();
  const descriptionId = React.useId();

  return (
    <Drawer.Root swipeDirection="down">
      <Drawer.Trigger>설정 열기</Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="backdrop" />
        <Drawer.Positioner className="positioner">
          <Drawer.Content
            className="drawer"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
          >
            <Drawer.Grabber className="grabber">
              <Drawer.GrabberIndicator className="indicator" />
            </Drawer.Grabber>
            <Drawer.Header>
              <Drawer.Title id={titleId}>설정</Drawer.Title>
              <Drawer.Description id={descriptionId}>표시할 정보를 설정하세요.</Drawer.Description>
            </Drawer.Header>
            <Drawer.Body>{/* 입력과 본문 */}</Drawer.Body>
            <Drawer.Footer>
              <Drawer.Close>닫기</Drawer.Close>
            </Drawer.Footer>
          </Drawer.Content>
        </Drawer.Positioner>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
```

## Parts

| Part             | 기본 요소            | 책임                                                           |
| ---------------- | -------------------- | -------------------------------------------------------------- |
| Root             | DOM 없음             | 제어·비제어 열림 상태, 모달 여부와 스와이프 방향을 관리합니다. |
| Trigger          | button type=button   | Drawer를 열고 Content의 ID·열림 상태를 연결합니다.             |
| Portal           | div                  | 열린 패널과 배경을 body 또는 지정한 container로 옮깁니다.      |
| Backdrop         | div aria-hidden=true | 모달의 배경을 표현할 영역입니다.                               |
| Positioner       | div                  | 뷰포트 가장자리 배치와 바깥 스크롤을 위한 래퍼입니다.          |
| Content          | div role=dialog      | 패널의 의미, 포커스 경계와 드래그를 제공합니다.                |
| Grabber          | div                  | 본문 조작과 분리된 드래그 시작 영역입니다.                     |
| GrabberIndicator | div aria-hidden=true | 손잡이의 시각적인 표시입니다.                                  |
| Header           | div                  | 제목·설명·닫기 버튼을 묶습니다.                                |
| Title            | h2                   | 접근 가능한 이름으로 연결할 제목입니다.                        |
| Description      | p                    | 필요한 경우 연결할 짧은 설명입니다.                            |
| Body             | div                  | 본문과 내부 스크롤을 구성합니다.                               |
| Footer           | div                  | 작업 버튼을 묶습니다.                                          |
| Close            | button type=button   | Drawer를 닫습니다.                                             |

Content와 Grabber, GrabberIndicator 외의 DOM Part는 Dialog의 동일한 Part를
재사용합니다. 모든 DOM Part는 render와 Props·이벤트·Ref 합성을 지원합니다.
Root는 컨텍스트만 제공하며 DOM을 만들지 않습니다. Portal, Positioner,
Grabber, GrabberIndicator와 Header·Body·Footer는 필요에 따라 사용합니다.

Content의 aria-label 또는 aria-labelledby로 이름을 제공합니다. Title과
Description의 ID는 사용처에서 연결합니다. 설명을 생략하면 aria-describedby도
생략합니다. 본문 전체나 긴 표·목록을 짧은 설명으로 연결하지 않습니다.

## 상태와 Dialog 동작

Root의 open/defaultOpen/onOpenChange는 Dialog와 같은 제어·비제어 계약입니다.
기본 열림 상태는 false이며 modal의 기본값은 true입니다. 변경 콜백의 details는
reason, 원본 event, trigger, isCanceled와 cancel()을 제공합니다.

reason은 trigger-press, close-press, escape-key, outside-press와 swipe입니다.
cancel()로 해당 요청을 취소하면 열린 상태를 유지합니다. 제어 상태에서는 부모가
open 변경 요청을 반영해야 합니다. 드래그 취소 또는 미반영 시 패널은 원위치로
돌아갑니다.

Content의 initialFocus/finalFocus, 모달의 Tab 순환과 외부 inert·Scroll Lock,
Escape·외부 클릭 닫기, 중첩 시 최상위 포커스와 복원은 [Dialog](../dialog/README.md)의
동작을 따릅니다. modal=false에서는 외부 상호작용을 허용하고 Backdrop을 생략합니다.
닫기 버튼을 제공해 드래그를 사용하지 않고도 같은 동작을 수행할 수 있게 합니다.

## 드래그 시작 영역

Content.draggable의 기본값은 true입니다. Grabber가 없어도 패널의 여백이나
상단에서 드래그를 시작할 수 있습니다. Content.draggable=false이면 Grabber에서만
시작하며, Grabber도 없으면 버튼·Escape·바깥 클릭으로 닫습니다.

기본 드래그 영역에서도 다음 네이티브 동작을 우선합니다.

- 버튼·링크·입력·편집 영역·포커스 가능한 요소·네이티브 이미지 드래그는
  패널 드래그에서 제외합니다.
- 스크롤 가능한 컨테이너의 내부에서는 스크롤을 우선합니다. 스크롤이 끝에
  도달해도 같은 제스처를 패널 이동으로 전환하지 않습니다.
- 마우스로 선택 가능한 본문 텍스트에서 시작하면 텍스트 선택을 유지합니다.
- data-no-drag를 지정한 영역과 그 하위는 패널 드래그에서 제외합니다.
- Grabber는 본문의 스크롤과 분리된 시작 영역이며 touch-action:none과
  user-select:none을 사용합니다.

Content는 touch-action:auto를 유지합니다. 드래그 대상으로 판정한 터치 이동만
취소 가능한 touchmove에서 기본 동작을 막습니다. Content나 조상에
touch-action:none을 적용하면 브라우저가 본문 스크롤을 시작할 수 없으므로
사용처에서도 이 관계를 유지합니다. 컨트롤에 커스텀 제스처가 있으면 data-no-drag로
범위를 명시할 수 있습니다.

사용자 pointerdown·pointermove·pointerup의 preventDefault()는 드래그 처리를
취소합니다. pointercancel, 포인터 캡처 해제, 두 번째 포인터 진입과 창의 포커스
상실도 이동을 취소합니다. 닫기·제거·방향 변경·draggable 변경 시 리스너와 캡처를
정리합니다. 드래그 완료가 만든 포인터 클릭은 취소하고 다음 일반 클릭은 허용합니다.

## 방향과 이동

swipeDirection은 닫는 방향이며 기본값은 down입니다. up/down/left/right를
지원합니다. 아래쪽 패널은 down, 오른쪽 패널은 right처럼 CSS 배치와 닫는 방향을
맞춥니다. 공통 앵커 Positioner 대신 Dialog의 뷰포트 배치 구조를 사용합니다.

드래그 시작은 닫는 방향의 이동이 6px 이상이고 직교 방향보다 클 때로 정했습니다.
놓았을 때 패널 크기의 25% 이상 이동했거나, 마지막 100ms 안의 이동 속도가
0.7px/ms 이상이면 닫기를 요청합니다. 짧거나 반대 방향인 이동은 원위치로
돌아갑니다. 이 수치는 Coral의 동작 정책이며 APG가 지정한 값이 아닙니다.

Content는 이동량을 --drawer-swipe-offset과 CSS translate에 반영합니다.
data-dragging은 실제 드래그 중에만 존재하며, data-swipe-direction은 Content와
Grabber에 방향을 제공합니다. translate는 Drawer가 관리하고 기존 transform은
유지합니다. 패널의 위치·크기와 드래그 후 복귀 전환은 사용처의 CSS로 제공합니다.
닫히면 Dialog와 같이 DOM을 제거합니다.

스냅 위치, 상단 경계로 높이 조절, 화면 가장자리에서 밀어 열기, 배경 축소 효과와
종료 애니메이션 생명주기는 지원 범위에 포함하지 않습니다.

## 근거와 검증

- [WHATWG dialog](https://html.spec.whatwg.org/multipage/interactive-elements.html#the-dialog-element):
  모달·비모달 대화상자와 포커스 동작의 기준입니다. 렌더링 구조는 기존 Dialog를 따릅니다.
- [APG Modal Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/):
  역할·이름, 초기·최종 포커스와 키보드 접근의 기준입니다.
- [WCAG 2.5.7 Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html):
  Close 버튼으로 드래그 없는 단일 포인터 대안을 제공합니다.
- [Pointer Events](https://www.w3.org/TR/pointerevents3/),
  [Touch Events](https://www.w3.org/TR/touch-events/):
  포인터 캡처·취소와 네이티브 터치 스크롤을 보존하는 근거입니다.
- [Ark UI Drawer](https://ark-ui.com/docs/components/drawer):
  Grabber·GrabberIndicator, Content.draggable과 본문 제외 영역을 참고했습니다.
- [Base UI Drawer](https://base-ui.com/react/components/drawer):
  Dialog 재사용, 본문 텍스트 선택과 스와이프 제외 영역을 참고했습니다.

브라우저 테스트는 실제 DOM의 의미·ID·모달 동작, 네 방향 마우스 드래그,
거리·속도 판정, 취소·제어 상태, Grabber, 입력·선택·스크롤 제외, 중첩과 정리,
render·Ref, StrictMode와 hydration을 검증합니다. 실제 터치 입력의 드래그·스크롤
구분은 Chromium CDP로 추가 검증합니다. 실제 모바일 기기·펜·스크린 리더 검증은
자동화 범위에 포함하지 않습니다.

```sh
pnpm --filter @coral/react test src/drawer src/dialog --config vitest.cross-browser.config.ts
```
