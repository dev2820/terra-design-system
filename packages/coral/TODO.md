# TODO

Coral은 WAI-ARIA APG 목록을 컴포넌트 목록으로 그대로 구현하지 않는다. 실제로
반복할 UI 문제와 네이티브 HTML의 지원 범위를 먼저 확인하고, Coral이 구조나
행동을 제공할 이유가 있을 때 컴포넌트를 만든다.

컴포넌트는 다음 조건을 만족하면 완료한 것으로 본다.

- 필요한 HTML 요소와 Parts의 의미 및 관계를 정의한다.
- 네이티브 HTML이 제공하지 않는 상태와 행동만 구현한다.
- 적용 가능한 APG의 키보드, Focus와 ARIA 요구를 충족한다.
- Coral이 소유하는 DOM 생명주기 동작을 실제로 구현한다.
- Browser Test와 typecheck로 공개 계약과 사용자 결과를 검증한다. Type Test는
  `AGENTS.md`의 기준에 해당하는 비자명한 타입 계약이 있을 때만 추가한다.
- APG와 다르게 동작하거나 자동화할 수 없는 범위는 이유와 한계를 문서로 남긴다.

## Base UI 컴포넌트 검토 목록

2026-08-31 현재 Base UI v1.7.0 공식 문서에 등재된 컴포넌트다. Coral이 구조와
행동을 설계할 때 우선 참고하되, 목록에 있다는 이유만으로 구현하지 않는다. 각
체크박스는 구현 완료가 아니라 Coral에서 제공할 필요와 지원 범위의 검토 완료를
뜻한다.

- [x] Accordion
- [x] Alert Dialog — 경고 메시지, 모달의 포커스 관리와 바깥 클릭 유지 동작을 제공한다.
- [x] Autocomplete — 자유 입력, 추천 문자열 필터링, 목록 탐색과 선택, 팝업 배치를 제공합니다.
- [x] Avatar
- [x] Button — 네이티브 `<button>`으로 충분하므로 별도 컴포넌트를 제공하지 않는다.
- [x] Checkbox
- [x] Checkbox Group — fieldset, legend와 Checkbox.Root로 다중 선택 값을 관리한다.
- [x] Collapsible — 단일 패널의 제어·비제어 펼침 상태와 Root, Trigger, Panel을 제공한다.
- [x] Combobox — 검색과 선택 값을 분리하고 단일·다중 선택, 키보드 탐색, 팝업 배치와 네이티브 select 기반 Form 연동을 제공한다.
- [x] Context Menu — Menu.ContextTrigger로 우클릭·키보드 호출과 좌표 배치를 제공한다.
- [x] Dialog — 모달·비모달 선택과 Parts, 포커스 이동·복원, 모달의 포커스 순환·외부 비활성화·Scroll Lock을 제공한다.
- [x] Drawer — Dialog 조합과 네 방향 드래그 닫기, Grabber와 본문 조작 보존을 제공한다.
- [x] Field
- [x] Fieldset
- [x] Form — 네이티브 `<form>`으로 충분하므로 별도 컴포넌트를 제공하지 않는다.
- [x] Input
- [x] Menu — 버튼·컨텍스트 호출, 중첩 Root와 TriggerItem, 항목 탐색·실행과 계층별 포커스 관리를 제공한다.
- [x] Menubar — Menu 조합으로 최상위 항목의 공통 Tab 진입점, 좌우 탐색과 열린 메뉴 간 전환을 제공한다.
- [x] Meter — 기본 측정값·포맷·Parts를 제공하고 원형과 임계값 구간 판정은 제외한다.
- [x] Navigation Menu — APG Disclosure Navigation 기반으로 항목별 패널, 단일 열림 상태, 닫기와 방향키 이동, 선택적 Positioner 배치를 제공한다.
- [x] Number Field — Coral에서는 NumberInput으로 네이티브 숫자 입력과 증감 버튼을 제공한다.
- [x] OTP Field — Root, Label, Control, Input, HiddenInput, Separator로 숫자·영문·영숫자 인증번호를 조합한다.
- [x] Popover — 비모달 패널의 Parts, 제목·설명 자동 연결, 상대 배치·화면 경계 보정과 포커스·닫기를 제공한다.
- [x] Preview Card — 링크 미리보기와 내부 링크·버튼 조작, 지연 열기·닫기, 호버 이동 유지와 키보드 포커스·Escape 복원을 제공한다.
- [x] Progress — 확정·불확정 상태와 값 포맷·Parts를 제공한다.
- [x] Radio — 별도 컴포넌트 없이 Radio Group의 Item으로 제공한다.
- [x] Radio Group — 네이티브 fieldset, legend, label과 radio input으로 단일 선택 그룹을 제공한다.
- [x] Scroll Area — Root, Viewport, Content, Scrollbar, Thumb, Corner로 네이티브 스크롤과 커스텀 스크롤바를 조합한다.
- [x] Select — 단일·다중 선택, 값 표시·문자 탐색, 공통 Positioner 배치와 네이티브 select 기반 폼 연동을 제공한다.
- [x] Separator — 네이티브 `<hr>` 기반 정적 구분선으로 방향과 장식용 처리를 제공한다.
- [x] Slider — 네이티브 range input과 조합형 Parts로 단일·다중 값, 방향, 드래그와 폼 연동을 제공한다.
- [x] Switch — 네이티브 checkbox 기반 켜짐·꺼짐 상태와 Root, Control, Thumb, Label, HiddenInput을 제공한다.
- [x] Tabs — Root, List, Tab과 Panel로 단일 패널 선택, 자동·수동 활성화와 방향키 포커스 이동을 제공한다.
- [x] Toast — 명령형 toaster와 Viewport로 알림 영역 전달, 자동 닫힘 일시 정지, Escape·스와이프 닫기와 종료 애니메이션 대기를 제공한다.
- [x] Toggle — 네이티브 button 기반 눌림 상태, 변경 취소와 aria-pressed를 Root로 제공한다.
- [x] Toggle Group — Toggle 기반 단일·다중 선택과 방향키 포커스 이동을 Root와 Item으로 제공한다.
- [x] Toolbar
- [x] Tooltip

## 추가 컴포넌트 검토

- [ ] Carousel — 수동·자동 회전, Focus·Hover 시 정지와 비순환 경계를 구현한다.
      자동 회전용 Timer 주입의 필요성과 계약을 검토한다.

## 공통 공개 컴포넌트

- [x] Portal — DOM 컨테이너 이동과 클라이언트 마운트, render 합성을 독립적으로 제공합니다.
- [x] Positioner — 기준 요소 옆의 배치와 화면 경계 보정, 상위 표시 계층과 화살표 배치를 독립적으로 제공합니다.

## Progress 포맷 계약

- Meter와 동일하게 `format?: (value: number) => string`만 제공한다.
- `format`을 생략하면 런타임 기본 로케일로 백분율을 표시한다.
- 포맷 함수에는 범위로 제한한 실제 값을 전달하고, 반환 문자열을 `Value`의
  기본 내용과 자동 `aria-valuetext`에 사용한다.
- 불확정 상태에서는 포맷 함수를 호출하지 않는다.
- Intl 옵션 객체와 별도 `locale` Prop은 제공하지 않는다. 특정 로케일이 필요하면
  사용처가 포맷 함수에서 `Intl.NumberFormat`을 사용한다.

## Bison에서 이전한 패턴 검토

- [ ] Alert와 Breadcrumb가 네이티브 구조를 안전하게 재사용하게 하는 Coral
      컴포넌트가 필요한지 검토한다.
- [x] Button은 네이티브 `<button>`과 각 패턴의 Trigger로 충분하므로 별도
      컴포넌트를 제공하지 않는다.
- [x] Checkbox는 Root, Control, Indicator, Label과 HiddenInput의 합성 구조로
      제공하고, 네이티브 input의 키보드와 Form 동작을 유지한다.
- [x] Disclosure와 Accordion은 구조, 펼침 상태와 ID 관계를 컴포넌트에서 직접
      완성한다.
- [x] Dialog와 Alert Dialog는 Focus 이동·순환·복원, 외부 영역 비활성화와
      Scroll Lock을 실제 DOM 동작으로 완성한다.

각 항목은 기존 Bison 구현을 완료 상태로 이전한 것이 아니다. Bison에서 확인한
접근성 조건을 Coral의 렌더링 계층에서 다시 검토하고 구현하기 위한 목록이다.
