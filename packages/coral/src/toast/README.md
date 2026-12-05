# Toast

작업 결과처럼 사용자의 현재 작업을 방해하지 않는 짧은 알림을 제공합니다.
React 밖에서도 호출할 수 있는 toaster로 Toast를 추가·갱신·닫고, Viewport가 목록과
스크린 리더 알림, 자동 닫힘 타이머, 키보드·스와이프 닫기를 제공합니다. 배치와
쌓기 표현은 사용처의 CSS가 정합니다.

```tsx
import { Toast } from "@coral/react/toast";

const toaster = Toast.createToaster({ duration: 5000, limit: 3 });

<Toast.Provider toaster={toaster}>
  <App />
  <Toast.Viewport aria-label="알림">
    {(toast) => (
      <Toast.Root toast={toast}>
        <Toast.Title />
        <Toast.Description />
        {toast.action && <Toast.Action />}
        <Toast.Close aria-label="닫기">×</Toast.Close>
      </Toast.Root>
    )}
  </Toast.Viewport>
</Toast.Provider>;

async function save() {
  const id = toaster.create({ title: "저장 중…", duration: Infinity });
  await request();
  toaster.update(id, { title: "저장했습니다", duration: 5000 });
}
```

## 범위와 근거

Toast는 렌더링 위치가 아니라 이벤트와 비동기 작업에서 생깁니다. Base UI와 Ark UI는
모두 컴포넌트 밖에서 만드는 명령형 매니저와 목록을 렌더링하는 Viewport를
제공합니다. Coral은 두 라이브러리에 공통인 추가·갱신·닫기를 `create`·`update`·
`close`로 제공합니다. promise 헬퍼와 종류별 메서드(success·error)는 `create`와
`update`, `data`로 구성할 수 있으므로 제공하지 않습니다. toaster는 사용처가 만들어
Provider에 전달합니다. 모듈 전역 저장소를 두지 않으므로 SSR 요청 사이에 상태를
공유하지 않습니다.

WAI-ARIA APG에는 Toast 패턴이 없습니다. 알림 전달은 WAI-ARIA의 live region과
status·alert 역할을, 자동 닫힘은 WCAG 2.2.1(시간 조절)과 2.2.2(일시 정지)를,
스와이프는 WCAG 2.5.1(포인터 제스처)을 기준으로 정했습니다.

Viewport 이동 단축키(F6·F8 등)는 제공하지 않습니다. 각 라이브러리가 서로 다른
비표준 키를 사용하고, F6은 브라우저의 영역 이동 키와 겹칩니다. Viewport는 이름
있는 region 랜드마크이므로 보조기술의 랜드마크 탐색으로 이동할 수 있습니다.
Viewport의 화면 위치 옵션도 제공하지 않습니다.

## toaster

```ts
const toaster = Toast.createToaster({ duration?: number, limit?: number });

toaster.create(options): string;
toaster.update(id, options): void;
toaster.close(id?): void;
```

- `create`는 Toast를 목록 맨 앞에 추가하고 id를 반환합니다. 표시 중인 Toast와 같은
  id를 지정하면 기존 Toast를 종료 애니메이션 없이 제거하고 새 Toast로 바꿉니다.
  타이머와 쌓기 순서도 새로 시작하며, 바뀐 Toast의 onClose는 호출하지 않습니다.
  내용만 바꾸려면 `update`를 사용합니다.
- `update`는 표시 중인 Toast의 옵션을 바꿉니다. 갱신하면 자동 닫힘 타이머를 현재
  duration으로 다시 시작하고, 제목·설명 텍스트가 바뀌었으면 다시 알립니다. 없는
  id와 닫히는 중인 Toast는 무시합니다.
- `close`는 지정한 Toast를, id를 생략하면 모든 Toast를 programmatic으로 닫습니다.

| 옵션          | 기본값             | 설명                                                                  |
| ------------- | ------------------ | --------------------------------------------------------------------- |
| `id`          | 자동 생성          | Toast의 식별자입니다.                                                 |
| `title`       |                    | Title의 기본 내용입니다.                                              |
| `description` |                    | Description의 기본 내용입니다.                                        |
| `priority`    | `"low"`            | 알림 영역을 정합니다. `high`는 즉시 알리는 영역을 사용합니다.         |
| `duration`    | toaster의 값(5000) | 자동으로 닫힐 때까지의 ms입니다. `Infinity`는 자동으로 닫지 않습니다. |
| `action`      |                    | `{ label, onClick }`. Action의 기본 내용과 클릭 동작입니다.           |
| `data`        |                    | 아이콘·종류처럼 사용처가 렌더링에 사용하는 값입니다.                  |
| `onClose`     |                    | 닫기 요청을 받습니다. `cancel()`로 취소할 수 있습니다.                |

`limit`(기본 3)은 닫히는 중이 아닌 Toast의 최대 개수입니다. 넘치면 가장 오래된
Toast부터 limit으로 닫습니다.

## Parts

| Part        | 기본 요소          | 책임                                                                       |
| ----------- | ------------------ | -------------------------------------------------------------------------- |
| Provider    | 없음               | toaster를 연결합니다.                                                      |
| Viewport    | section            | 목록과 알림 영역, 타이머 일시 정지와 쌓기 정보를 제공합니다.               |
| Root        | div role=group     | Toast 하나입니다. 타이머, Escape·스와이프 닫기와 종료 생명주기를 맡습니다. |
| Title       | div                | 이름입니다. children이 없으면 toast.title을 렌더링합니다.                  |
| Description | div                | 설명입니다. children이 없으면 toast.description을 렌더링합니다.            |
| Action      | button type=button | toast.action을 실행하고 닫습니다.                                          |
| Close       | button type=button | Toast를 닫습니다.                                                          |

Viewport의 children은 Toast마다 호출하는 함수입니다. Viewport가 Toast의 id로
key를 지정합니다. Root에는 받은 toast를 전달하고, Title·Description·Action·Close는
Root 안에 둡니다.

HTML을 만드는 모든 Part는 render와 사용자 Props·이벤트·Ref 합성을 제공합니다.
Action과 Close의 대체 요소는 네이티브 button의 의미와 키보드 동작을 유지해야
합니다. render를 사용하면 대상 컴포넌트가 기본 type을 정합니다. 사용자가
preventDefault()를 호출한 이벤트는 내부 처리를 생략합니다.

## 이름과 알림

Viewport는 section이며 aria-label이나 aria-labelledby로 이름을 지정해야 region
랜드마크가 됩니다. 이름은 사용처가 정합니다. Toast가 없어도 Viewport를 렌더링합니다.

Root는 group 역할이며 Title과 Description을 aria-labelledby·aria-describedby로
연결합니다. 해당 Part가 없으면 연결을 생략합니다. role은 사용처가 바꿀 수 있습니다.

live region은 내용이 들어오기 전에 존재해야 변경을 안정적으로 알립니다. 새로
삽입된 Toast 자체를 live region으로 만들면 보조기술에 따라 알리지 않을 수 있으므로,
Viewport는 status와 alert 역할의 시각적으로 숨긴 알림 영역을 항상 둡니다. Toast가
추가되거나 Title·Description의 텍스트가 바뀌면 두 텍스트를 priority에 맞는 영역에
넣고, 1초 뒤 비웁니다. 비우는 이유는 가상 커서로 Viewport를 읽을 때 같은 내용을
두 번 읽지 않기 위해서입니다. Action과 Close의 이름은 알리지 않습니다.

`priority: "high"`는 진행 중인 음성을 중단할 수 있는 alert 영역을 사용합니다.
오류처럼 즉시 알아야 하는 내용에만 사용합니다.

## 자동 닫힘

Toast는 duration이 지나면 timeout으로 닫힙니다. 다음 동안 타이머를 멈추고,
끝나면 남은 시간부터 이어갑니다.

- 포인터가 Viewport 위에 있을 때. 터치는 제외합니다.
- 포커스가 Viewport 안에 있을 때
- 문서가 숨겨졌을 때(visibilitychange)와 창이 포커스를 잃었을 때
- 해당 Toast를 드래그하는 동안

Viewport는 포인터나 포커스가 안에 있는 동안 data-expanded를 제공합니다. 겹쳐
쌓은 목록을 펼치는 스타일에 사용합니다. timeout을 취소하면 다음 update까지
자동으로 닫지 않습니다.

자동으로 사라지는 Toast의 Action은 같은 작업을 다른 위치에서도 실행할 수 있어야
합니다. Toast에만 있는 작업이면 duration을 Infinity로 지정합니다.

## 닫기

닫기 요청은 onClose(details)로 전달합니다. details는 reason, 원본 DOM 이벤트,
isCanceled와 cancel()을 제공합니다. 시간이나 toaster가 요청한 닫기의 event는
undefined입니다.

| reason         | 요청 원인                                             |
| -------------- | ----------------------------------------------------- |
| `timeout`      | duration이 지났습니다.                                |
| `close-press`  | Close를 활성화했습니다.                               |
| `action-press` | Action을 활성화했습니다.                              |
| `escape-key`   | Toast 안에 포커스가 있을 때 Escape를 눌렀습니다.      |
| `swipe`        | Toast를 허용한 방향으로 밀어 놓았습니다.              |
| `limit`        | 새 Toast로 limit을 넘어 가장 오래된 Toast를 닫습니다. |
| `programmatic` | toaster.close를 호출했습니다.                         |

Action은 action.onClick을 호출한 뒤 닫습니다. onClick에서 preventDefault()를
호출하면 닫지 않습니다. IME 조합 중의 Escape는 처리하지 않습니다.

## 종료 생명주기

닫기가 확정되면 Toast는 바로 제거되지 않고 data-closing과 inert를 가집니다.
inert는 종료 중인 Toast의 조작과 포커스, 접근성 트리 노출을 막습니다. 그 시점에
Root 요소에서 실행 중인 CSS 애니메이션과 전환이 모두 끝나면 DOM과 toaster에서
제거합니다. 애니메이션이 없으면 바로 제거합니다. 무한 반복 애니메이션과 하위
요소의 애니메이션은 기다리지 않습니다. 동작 줄이기 설정은 사용처의 CSS에서
애니메이션을 끄면 함께 적용됩니다. Viewport가 없거나 Root가 마운트되지 않은
Toast는 바로 제거합니다.

닫히는 Toast 안에 포커스가 있었다면 다음 Toast의 첫 컨트롤로 이동합니다. 다음
Toast가 없으면 이전 Toast, 그다음 Viewport에 들어오기 전의 요소, 마지막으로
Viewport 순서로 이동합니다.

## 쌓기와 배치

목록은 최신 Toast가 먼저 오는 순서로 렌더링합니다. Viewport의 위치와 Toast의 겹침
표현은 사용처의 CSS가 정하며, CSS로 계산할 수 없는 값을 변수로 제공합니다.

| 변수                     | 위치     | 값                            |
| ------------------------ | -------- | ----------------------------- |
| `--toast-count`          | Viewport | 닫히는 중이 아닌 Toast의 수   |
| `--toast-index`          | Root     | 최신 Toast가 0인 순서         |
| `--toast-offset`         | Root     | 더 최신인 Toast의 높이 합(px) |
| `--toast-height`         | Root     | 이 Toast의 높이(px)           |
| `--toast-swipe-offset-x` | Root     | 가로 드래그 이동 거리(px)     |
| `--toast-swipe-offset-y` | Root     | 세로 드래그 이동 거리(px)     |

높이는 transform의 영향을 받지 않는 레이아웃 높이이며 ResizeObserver로 갱신합니다.
닫히는 Toast는 순서 계산에서 제외하고, 닫히기 직전의 값을 유지합니다.

Root는 data-priority, 닫히는 동안 data-closing, 드래그 중 data-dragging, 드래그하거나
스와이프로 닫힌 방향의 data-swipe-direction을 제공합니다.

## 스와이프

Root의 swipeDirection은 닫는 방향이며 기본값은 `["down", "right"]`입니다. 방향 하나
또는 배열을 지정하고, `[]`는 스와이프를 끕니다. 드래그 판정은 Drawer와 같은 공통
유틸을 사용합니다. 허용한 방향으로 6px 이상 이동하고 직교 방향보다 클 때 시작하며,
Toast 크기의 25% 이상 이동했거나 마지막 100ms의 속도가 0.7px/ms 이상이면 닫기를
요청합니다. 짧거나 허용하지 않은 방향의 이동은 원위치로 돌아갑니다.

Root는 이동 거리를 CSS translate에 반영하고 기존 transform은 유지합니다. 스와이프로
닫히면 이동한 위치를 유지한 채 종료 애니메이션을 시작합니다. 버튼·링크 같은
상호작용 요소와 스크롤 영역, 마우스로 선택할 수 있는 텍스트에서 시작한 드래그는
처리하지 않습니다. 드래그 뒤의 클릭은 취소합니다.

스와이프는 경로 기반 제스처이므로 유일한 닫기 수단이 아니어야 합니다. Close나
자동 닫힘을 함께 제공합니다.

## 검증 범위

브라우저 테스트는 toaster의 추가·갱신·교체·닫기와 limit, 마운트되지 않은 Toast의
제거, 제목·설명 연결과 알림 영역 전달, 자동 닫힘과 호버·포커스·문서 숨김·창 포커스
상실 일시 정지와 남은 시간 재개, Close·Action·Escape 닫기와 취소, 포커스 이동 순서,
종료 애니메이션 대기와 제외 대상, 쌓기 변수, 스와이프 방향·취소·클릭 억제와 시작
제외 대상, Chromium의 실제 터치 스와이프, render·Ref 합성, axe, StrictMode와 SSR
hydration을 검증합니다. 보조기술이 알림 영역을 실제로 읽는지와 모바일 실제 기기는
자동 테스트의 검증 범위에 포함하지 않습니다.

```sh
pnpm --filter @coral/react exec vitest run src/toast/toast.test.tsx
```

## 근거

- [WAI-ARIA 1.2: status](https://www.w3.org/TR/wai-aria-1.2/#status)
- [WAI-ARIA 1.2: alert](https://www.w3.org/TR/wai-aria-1.2/#alert)
- [WAI-ARIA 1.2: live regions](https://www.w3.org/TR/wai-aria-1.2/#dfn-live-region)
- [WHATWG HTML: inert](https://html.spec.whatwg.org/multipage/interaction.html#the-inert-attribute)
- [WCAG 2.2: Timing Adjustable](https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html)
- [WCAG 2.2: Pause, Stop, Hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)
- [WCAG 2.2: Pointer Gestures](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html)
- [Base UI: Toast](https://base-ui.com/react/components/toast)
- [Ark UI: Toast](https://ark-ui.com/docs/components/toast)
