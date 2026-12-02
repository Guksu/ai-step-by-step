# ai-step-by-step — 설계

2026-12-01. 조사와 커리큘럼은 `docs/research/2026-11-30-reference-and-curriculum.md`에 있다. 이 문서는 무엇을 어떻게 만드는지 정한다. 둘이 어긋나면 이 문서가 맞다.

## 1. 무엇을 만드는가

그림으로 배우는 AI 강의 사이트. 레슨 하나가 그림 한 장이고, 그 그림이 단계마다 조금씩 바뀐다. 9모듈·40레슨, 대상은 AI를 쓰는 사람(비개발자 포함)과 만드는 사람이다.

첫 범위(이 문서가 다루는 것): 엔진, 화면 틀, 첫 화면, 1강 "질문 하나의 여행" 10단계. 나머지 39강은 목록에 "준비 중"으로만 보인다.

## 2. 기술

| 무엇 | 선택 |
|---|---|
| 빌드 | Vite + React + TypeScript(strict) |
| 테스트 | Vitest + Testing Library(jsdom) |
| 린트 | ESLint(typescript-eslint, react-hooks) |
| 애니메이션 | CSS transition·keyframes + `requestAnimationFrame` 루프 하나. 라이브러리 없음 |
| 그림 | 인라인 SVG. 이미지·GIF·canvas 없음 |
| 글꼴 | 본문 Pretendard(가변, npm `pretendard`), 숫자·코드 조각 JetBrains Mono(`@fontsource-variable/jetbrains-mono`, 라틴만) |
| 주소 | 해시 라우팅. `#/` 첫 화면, `#/{레슨 id}/{단계}` |
| 저장 | `localStorage` — 진도, 마지막 자리, 고른 길, 언어, 테마. 읽기·쓰기는 try/catch |
| 배포 | GitHub Pages(저장소를 공개로 바꾼 뒤). `base`는 `/ai-step-by-step/` |
| 언어 | 한국어·영어 두 벌. 기본은 브라우저 언어, 없으면 한국어 |

의존성은 위에 적은 것만 쓴다. 라우터·상태 관리·UI 라이브러리를 더하지 않는다.

## 3. 폴더

```text
src/
├─ engine/            그림 엔진. React를 모르는 순수 TS + Stage.tsx 하나
│  ├─ types.ts        Scene·Entity·Link·Flow·Packet
│  ├─ layout.ts       격자 칸 → 픽셀, 선의 경로
│  ├─ diff.ts         앞 장면과 뒤 장면 → 들어옴·남음·나감
│  ├─ packets.ts      패킷 시뮬레이션(순수 함수)
│  ├─ entities/       부품별 SVG 컴포넌트
│  └─ Stage.tsx       SVG를 그리고 rAF 루프를 돌린다
├─ course/
│  ├─ modules.ts      9모듈·40레슨 목록(id·제목·길·난이도·준비 여부)
│  ├─ types.ts        Lesson·Step·Control
│  └─ lessons/        레슨마다 파일 하나
├─ ui/                화면 틀과 부품
├─ state/             주소·진도·설정
├─ i18n/              화면 문구(ko·en)
└─ styles/            tokens.css + 부품별 CSS
```

## 4. 레슨 데이터

레슨은 코드가 아니라 데이터다. 글은 모두 `{ ko, en }` 두 벌이다.

```ts
type Text = { ko: string; en: string }

type Lesson = {
  id: string                    // 'question-journey'
  title: Text
  summary: Text
  minutes: number
  level: 'beginner' | 'intermediate' | 'advanced'
  track: 'everyone' | 'builder'
  metrics: MetricDef[]          // 지표 칩의 순서와 이름 { id, label: Text, icon }
  legend: PacketKind[]
  goals: { text: Text; step: number }[]   // step을 지나면 체크
  steps: Step[]
}

type Step = {
  short: Text                   // 단계 줄의 짧은 이름
  chapter: 'problem' | 'setup' | 'technique' | 'solution' | 'insight' | 'tradeoff' | 'recap'
  title: Text
  body: Text[]                  // 문단. <code>·<b>·<em>·<span class="term">만 허용
  callout?: { kind: 'insight' | 'tip' | 'warn' | 'next'; text: Text }
  forBuilders?: Text            // 접힌 상자 "만드는 사람에게"
  changes?: Text[]              // '+ …', '~ …', '- …'
  metrics: Record<string, MetricValue | null>   // { value: Text | string, tone?: 'good' | 'bad' }
  scene: Scene
  control?: Control             // 만져 보기. 있으면 view가 scene·metrics를 덮는다
}

type Control =
  | { type: 'slider'; id: string; label: Text; min: number; max: number; step: number; initial: number; format: (v: number) => Text }
  | { type: 'toggle'; id: string; label: Text; initial: boolean }
  | { type: 'choice'; id: string; label: Text; options: { value: string; label: Text }[]; initial: string }
// 조작이 있는 단계는 view(value) => { scene, metrics } 를 함께 준다
```

`body`의 HTML은 허용 목록으로 걸러서 그린다(`dangerouslySetInnerHTML`에 날것을 넣지 않는다).

## 5. 장면

```ts
type Scene = {
  entities: Record<string, Entity>
  links: Record<string, Link>
  flows: Flow[]
}

type Entity = {
  kind: 'card' | 'device' | 'store' | 'strip' | 'tokens' | 'bars' | 'panel' | 'bubble'
  at: { wide: [col: number, row: number]; tall: [col: number, row: number] }
  // 부품별 속성 (아래 표)
  tags?: { text: Text; tone: 'neutral' | 'good' | 'bad' | 'warn' }[]
  state?: 'normal' | 'busy' | 'dead'
}

type Link = {
  from: string; to: string
  fromAnchor?: Anchor           // 기본 'auto' — 상대 쪽을 향한 변의 가운데
  toAnchor?: Anchor
  label?: Text
  style?: 'solid' | 'dashed' | 'off'
  heads?: 'end' | 'both' | 'none'
}
// 'content-end'는 띠(strip)의 채워진 부분의 끝이다. "끝에 붙는다"를 그릴 때 쓴다
type Anchor = 'auto' | 'top' | 'bottom' | 'left' | 'right' | 'content-end'

type Flow = {
  id: string                    // 단계 사이에 같은 id·같은 내용이면 패킷을 지우지 않고 이어 간다
  route: string[]               // 지나는 선의 id 순서
  kind: PacketKind
  mode: 'stream' | 'burst'
  rate?: number                 // stream — 초당 개수
  count?: number                // burst — 한 번에 몰려가는 개수. 단계에 들어올 때와 다시 재생 때 한 번
  gap?: number                  // burst — 패킷 사이 간격(px), 기본 10
  bounce?: boolean              // 끝에서 돌아온다
  returnKind?: PacketKind       // 돌아올 때의 종류
  hold?: number                 // 끝에서 머무는 초
  fail?: number                 // 0~1, 끝에서 실패할 확률
}
```

### 5.1 좌표 — 글자가 작아지지 않게

SVG의 `viewBox`는 늘 **그려지는 칸의 실제 픽셀 크기**와 같다(`ResizeObserver`). 그래서 그림 안 글자 13px은 화면에서도 13px이다. 레퍼런스처럼 그림 전체를 줄이지 않는다.

부품의 자리는 픽셀이 아니라 격자 칸이다. 칸이 넓으면(`wide`, 폭 600px 이상) 12열 × 6행, 좁으면(`tall`) 6열 × 10행 격자에 놓는다. 부품의 크기는 픽셀로 고정이다. 장면마다 두 배치를 모두 적는다.

무대의 높이: wide는 `clamp(360px, 52vh, 520px)`, tall은 520px. 높이를 정하는 CSS 컨테이너 쿼리와 `layout.ts`의 `WIDE_MIN`은 같은 폭(그림 칸 600px)에서 갈린다. 600 미만에서는 말풍선·모델·후보 막대가 한 줄에 들어가지 않는다.

### 5.2 부품 (전부 정면 2D)

| kind | 모양 | 속성 |
|---|---|---|
| card | 둥근 카드(아이콘 위, 이름 아래). 약 104×84 | `icon`, `label`, `sub?`, `role` |
| device | 정면 휴대폰. 약 64×112 | `label` |
| store | 정면 원기둥. 약 88×84 | `label`, `role` |
| bubble | 말풍선. 기기 옆에 붙는다 | `text`, `from: 'user' \| 'ai'`, `typing?: number`(보일 조각 수) |
| tokens | 조각 타일 줄. 줄바꿈된다 | `items: Text[]`, `shown?: number`, `highlight?: number` |
| strip | 긴 띠(모델이 받는 글). 구간마다 색 + 1px 짙은 테두리 | `segments: { label, size, role }[]`, `capacity?`, `overflow?`. `capacity`가 없으면 띠 전체가 내용이다(구간의 비율만 보인다). 있으면 빈 부분에 "남은 자리" 라벨이 붙는다. 제목의 합계는 모든 구간의 합이다 |
| bars | 후보 낱말 막대 4~6개 | `items: { label, p }[]`, `picked?: number` |
| panel | 글 상자(정산표) | `title`, `lines: { label, value, strong?, split?: [a, b] }[]`, `splitParts?: [{ label, role }, { label, role }]`, `note?`. `split`이 있는 줄은 아래에 두 부분으로 나뉜 막대를 그린다(길이는 가장 큰 줄에 맞춘다, 색은 `splitParts`의 역할. 두 역할의 옅은 면은 서로 잘 갈리지 않으므로 앞 부분은 잉크로 채우고 뒷 부분은 옅은 면 + 잉크 테두리다) |

부품 공통 `ghost?: true` — 아직 나오지 않은 부품의 자리를 점선 윤곽과 옅은 이름으로 미리 보인다. 첫 단계의 무대가 비지 않게 하고, 뒤 단계에서 같은 id가 실제 부품으로 바뀐다.

그리는 데 쓰는 속성(값이 아니라 꼴): bubble `name`·`maxLines`·`maxWidth`·`tail: 'left' | 'right' | 'top' | 'bottom'`, tokens `caption`·`maxWidth`·`role`, strip `title`·`width`, bars `title`·`role`, panel `width`. 폭(`maxWidth`·`width`)은 숫자 하나나 `{ wide, tall }`이다 — 좁은 배치에서만 옆 칸을 비워 둘 때 쓴다.

선이 닿는 곳은 부품의 몸이다: 띠는 막대(글자인 제목·범례가 아니다), 휴대폰은 아래 이름을 뺀 몸, 말풍선은 꼬리를 뺀 몸. 띠의 글자는 막대 위에 둔다.

`role`은 부품 색이다. 색은 뜻에 묶는다.

| role | 뜻 | 쓰는 곳 |
|---|---|---|
| user | 사람 쪽 | 기기, 사람이 쓴 글 구간 |
| model | 모델 | 모델 카드, 모델이 쓴 글 구간 |
| system | 미리 정해 둔 것 | 가게 안내 구간, 설정 |
| data | 저장된 지식 | 저장소, 문서 조각 |
| tool | 바깥 일을 하는 것 | 도구 카드 |

부품 색은 채도가 낮은 옅은 면 + 같은 계열의 짙은 테두리·글자다. 옅은 면 위 글자 대비 4.5:1 이상. 어두운 테마에서도 같은 역할 이름으로 값만 바뀐다.

### 5.3 패킷

| kind | 모양 | 뜻 |
|---|---|---|
| prompt | 채운 원 | 모델로 가는 글 |
| token | 채운 작은 네모 | 모델에서 나오는 조각 |
| call | 속 빈 원 | 도구 요청 |
| result | 속 빈 네모 | 도구 결과 |
| chunk | 세로로 긴 네모 | 문서 조각 |
| bad | 빨강 마름모 | 독·실패 |

색만이 아니라 모양이 다르다. 범례는 무대 아래에 HTML로 둔다(SVG 안에 두지 않는다).

### 5.4 패킷 시뮬레이션 — 순수 함수

```ts
stepPackets({ state, dt, flows, lengths, random }) => { state, events }
// state: { packets: Packet[]; flows: Record<흐름 id, { acc: number; started: boolean }>; nextId }
//   acc는 stream의 쌓인 발생량, started는 burst를 이미 보냈는지. Packet.flow는 흐름의 id
// lengths: 선 id → 경로 길이(px)
// events: { type: 'arrive' | 'fail'; link: string; back: boolean; ring: boolean }[]   ring: 도착 고리를 그릴지
syncFlows({ state, prev, next }) => state       // 단계가 바뀔 때: 같은 id·내용의 흐름만 남긴다(5.5)
prefillFlows({ state, flows, lengths, paused }) => state
// 새 stream은 선을 따라 미리 채운다. burst는 출발점 뒤에 줄을 세우고, 멈춘 채 들어오면 선 위(머리가 70%)에 둔다
```

- `dt`는 0.05초로 자른다(탭을 떠났다 와도 튀지 않게).
- 흐름마다 `acc += dt * rate`, 1이 넘을 때마다 패킷 하나.
- 기본 속도 초당 140px. 종류별 배수를 둘 수 있다.
- 선의 끝에 닿으면: 실패 판정 → 다음 선이 있으면 0.16초 숨었다가 다음 선에서 → `bounce`면 종류를 바꿔 되돌아옴(`hold`만큼 머문 뒤) → 아니면 도착.
- `Stage`는 이 함수를 rAF에서 부르고, 위치는 `path.getPointAtLength`로 구해 `transform` 속성에 넣는다. 도착·실패는 고리가 퍼지는 표시(700ms)로 그린다.
- 무작위는 주입한다(테스트에서 고정).
- 패킷의 모양은 뜻과 맞아야 한다. 한꺼번에 일어나는 일은 `burst`(촘촘한 한 묶음이 한 번 지나감)로, 하나씩 이어지는 일은 `stream`으로 그린다. 양이 많다는 것은 묶음의 길이(`count`)로 보인다. 속도를 늦춰서 "많다"를 표현하지 않는다.
- 도착 고리는 `burst`의 마지막 패킷과, 초당 2개 이하인 `stream`에만 그린다.

### 5.5 단계 사이

`diff({ prev, next })`가 부품·선마다 `enter` · `stay` · `exit`을 낸다. 같은 id는 같은 것이다.

| 무엇 | 동작 |
|---|---|
| 들어옴 | 불투명도 0 → 1 + 아래에서 8px, 420ms, `cubic-bezier(.2,.7,.2,1)` |
| 나감 | 불투명도 1 → 0, 250ms. 끝난 뒤 DOM에서 뺀다 |
| 남되 자리가 바뀜 | `transform` 전이 420ms |
| 남되 값이 바뀜 | 값만 바뀐다. 띠의 구간·막대 길이는 `transform: scaleX`로 전이 |
| 패킷 | 앞 단계와 id·내용이 같은 흐름의 패킷은 그대로 이어 간다. 바뀌거나 없어진 흐름의 패킷만 지운다 |

애니메이션하는 속성은 `transform`과 `opacity`뿐이다.

### 5.6 동작 줄이기

`prefers-reduced-motion: reduce`이면 패킷을 만들지 않는다. 선에 화살촉과 라벨이 늘 보이므로 방향은 그대로 읽힌다. 단계 전환은 불투명도만 150ms. 멈춤 버튼은 숨긴다.

### 5.7 접근성

- 무대 SVG는 `role="img"`이고 `aria-label`은 그 단계의 `title`이다. 그림의 내용은 오른쪽 본문과 "바뀐 것"이 글로 전한다.
- 단계가 바뀌면 설명 칸의 제목으로 포커스를 옮기지 않는다. 대신 `aria-live="polite"` 영역이 "5단계 중 10: 제목"을 읽는다.
- 키: ← → 단계, R 다시 재생, Space 멈춤·재생. 화살표·Space를 넘겨주는 곳은 입력칸·선택·조절 막대·글 편집 칸뿐이다. 버튼·링크에 포커스가 있어도 화살표는 단계를 넘긴다(다음을 마우스로 누른 뒤에도 키가 듣게). 버튼 위의 Space는 그 버튼을 누른다.
- 단계 넘기기(이전·다음·키·단계 줄)는 모두 주소를 바꿔 쓴다(`replaceState`). 레슨을 옮길 때만 기록에 쌓는다.
- 조작(조절 막대·켜고 끄기·고르기)은 기본 HTML 컨트롤이다.

## 6. 화면

### 6.1 틀

| 폭 | 구성 |
|---|---|
| 1200 이상 | 세 칸 — 왼쪽 목록 248 · 가운데(머리·무대·단계 줄) · 오른쪽 설명 320 |
| 768~1199 | 두 칸 — 가운데 + 오른쪽 설명. 목록은 메뉴 버튼으로 여는 서랍 |
| 767 이하 | 한 열 — 머리 → 무대 → 단계 줄 → 설명 → 목표. 아래에 이전·다음 고정 바(안전 영역 포함) |

`zoom`·고정 폭 화면을 쓰지 않는다. 360px에서 가로 넘침이 없다.

767 이하에서는 단계가 바뀔 때 무대가 화면에 다 보이지 않으면 무대 위쪽으로 스크롤한다(동작 줄이기면 바로 이동). 무대 전체가 위 줄과 아래 고정 바 사이에 들어와야 한다 — 무대 앞의 머리(제목·꼬리표·요약·칩)는 좁은 화면에서 줄인다(요약 숨김, 칩 한 줄 가로 넘김). 칩 줄이 넘치면 그 줄이 포커스를 받아 키보드로도 넘길 수 있다.

### 6.2 부품

| 부품 | 내용 |
|---|---|
| 위 줄 | 사이트 이름(첫 화면 링크), 언어, 테마. 없는 기능의 탭을 두지 않는다 |
| 목록 | 모듈 9개(접고 펴기), 레슨마다 완료 표시. 고른 길 밖의 레슨은 옅게. 준비 안 된 레슨은 "준비 중" 글자와 함께 링크가 아니다 |
| 레슨 머리 | 경로(모듈 / 3강 중 1강), 제목, 꼬리표(시간·난이도·단계 수·대상), 한 줄 요약 |
| 지표 칩 | 이름 + 값. 값이 없으면 `—`. 값이 바뀌면 번쩍(600ms). `tone: bad`는 빨강 글자 + 왼쪽 띠, 글자로도 뜻이 통하게 |
| 무대 | SVG + 오른쪽 위 다시·멈춤 + 아래 범례 + (있으면) 만져 보기 |
| 단계 줄 | 번호 원 + 짧은 이름. 지난 단계·지금·남은 단계가 구분된다. 누르면 그 단계로. 좁은 화면은 번호만, 지금 단계의 이름만 아래에 |
| 설명 칸 | `5 / 10`, 단계 종류 배지, 제목, 본문, 콜아웃 1개, "만드는 사람에게"(접힘), 바뀐 것(+ ~ −), 이전·다음, 키 안내 |
| 목표 | 체크리스트. 정해진 단계를 지나면 체크 |
| 첫 화면 | 한 줄 소개, 길 고르기(쓰는 사람·만드는 사람), 이어 보기, 모듈 9개 지도 |

마지막 단계의 "다음" 버튼은 다음 레슨 제목이다. 다음 레슨이 준비 중이면 "목록으로"다. 마지막 단계에 닿으면 그 레슨을 완료로 적는다.

### 6.3 보이는 꼴

레퍼런스의 종이색 바탕·고정폭 본문·스티커 그림자·육각 기둥을 쓰지 않는다.

- 바탕 흰색(어두운 테마는 거의 검정), 글자 거의 검정, 회색은 순수 회색.
- 강조색은 거의 검정 하나(주 버튼, 지금 단계). 유채색은 그림의 역할 색 5가지와 좋음·나쁨뿐이다.
- 글꼴 크기: 본문 15~16, 설명 칸 본문 15/1.6, 제목 24~28/700, 그림 안 글자 13(최소 12).
- 반경 8·12, 테두리 1px, 그림자는 무대 부품에 한 단계만.
- 무대 그림의 테두리(띠 막대·글 상자·자리 표시)는 `--color-line-graphic`으로 바탕과 3:1 이상이다. 글자와 잉크는 그 바탕(옅은 면 포함)과 4.5:1 이상이다. 밝은·어두운 테마 모두 테스트가 확인한다.
- 한글 줄바꿈 `word-break: keep-all`.
- 누르는 영역 44px 이상(모바일), 포커스 링이 보인다.

저장소 `Guksu/suta`의 진입 스킬(`skills/suta/SKILL.md`)이 UI 기준이다. 구현할 때 읽고 따른다.

## 7. 1강 — 질문 하나의 여행

`id: question-journey`, 10분, beginner, everyone, 10단계. 단계 표는 조사 문서 2.3절이다. 글쓰기 규칙은 조사 문서 2.1절("모두" 레슨)이다.

지표 칩: 읽은 양 · 첫 글자까지 · 쓰는 속도 · 전체.

장면의 부품(id는 단계 사이에 유지한다):

| id | kind | 나오는 단계 | 비고 |
|---|---|---|---|
| phone | device | 1~ | 손님 |
| ask | bubble | 1~ | "비빔국수 많이 매워요?" |
| pieces | tokens | 2~3 | 질문이 조각으로. 4단계부터는 띠 안으로 들어간 것으로 본다 |
| window | strip | 3~ | 가게 안내 · 지난 대화 · 질문 세 구간. 8단계에서 지난 대화가 길어진다 |
| model | card | 4~ | role: model |
| next | bars | 5~7 | 후보 낱말 5개, 하나가 뽑힌다. 7단계는 "끝" 표시가 뽑힌다 |
| answer | bubble | 6~ | 조각이 하나씩 늘어난다(`typing`) |
| bill | panel | 10 | 시간이 간 곳 |

선과 흐름 — 그림이 "읽기는 한꺼번에, 쓰기는 하나씩"을 말해야 한다:

| 선 | 뜻 | 흐름 |
|---|---|---|
| `phone → window` | 질문이 챗봇으로 간다 | 3단계: 짧은 burst 한 번 |
| `window → model` | 모델이 받는 글 전체를 읽는다 | 4단계: 촘촘한 burst 한 번. 8단계: 훨씬 긴 burst(같은 속도). 5~7·9~10단계에는 흐름 없음(선과 화살촉만) |
| `model → phone`(`toAnchor: 'right'` — 휴대폰 몸의 옆면으로 들어가 질문 말풍선을 가로지르지 않는다) | 답 조각이 하나씩 간다 | 6단계부터 stream. 7·10단계(답이 끝남)에는 흐름 없음 |
| `model → window`(점선, `toAnchor: 'content-end'`) | 뽑은 조각이 받는 글 끝에 붙는다 | 6·9단계 stream |

띠(`window`)는 이 레슨에서 `capacity` 없이 쓴다(창의 한계는 2강의 주제다).

7단계는 후보 막대를 남기고 "끝" 표시가 뽑힌 것을 보인다.

1단계는 뒤에 나올 `window`·`model`을 `ghost`로 미리 보인다.

9단계의 만져 보기: 조절 막대 "답 길이"(짧게 1문장 ~ 길게 메뉴 전부). 값에 따라 `answer`의 길이, 쓰는 조각 수, 전체 시간이 바뀐다. 첫 글자까지는 그대로다 — 이것이 이 조작이 보여 주려는 것이다. 답 길이는 눈에 보여야 한다: 말풍선이 값에 따라 자라고(줄 수를 고정하지 않는다) 띠의 답 구간도 함께 자란다. 패킷의 빈도는 값과 무관하게 같다(빨라 보이면 안 된다). 대화 길이는 처음과 같다고 쓴다("새 대화"라고 쓰지 않는다 — 띠에 지난 대화가 그대로 있다).

10단계의 정산표는 세 경우를 나란히 보인다: 기본(1.2초) · 긴 대화(1.9초) · 긴 답(9.0초). 읽기와 쓰기로 나눠서.

숫자는 견본이다. 1단계 본문 아래에 한 줄로 밝힌다: "이 강의의 숫자는 설명을 위한 견본이에요. 실제 값은 모델마다 달라요."

토큰 설명에서 지킬 사실: 토큰은 낱말과 같지 않다. 모델은 대화를 기억하지 않고 매번 전체를 다시 받는다. 답은 한 조각씩 만들어지고 만든 조각이 다시 입력에 붙는다. 읽기는 한꺼번에, 쓰기는 하나씩이라 긴 답이 느리다.

## 8. 테스트와 완료 기준

로직은 테스트를 먼저 쓴다.

| 대상 | 확인 |
|---|---|
| `packets.ts` | 발생량, dt 자르기, 선 건너기, 왕복, 머묾, 실패, 도착 이벤트 |
| `diff.ts` | 들어옴·남음·나감 |
| `layout.ts` | 격자 → 픽셀(wide·tall), 선의 경로, 선의 끝점(anchor) |
| 장면 배치 | 모든 단계·언어·조작 값·무대 크기에서: 부품끼리 겹치지 않는다, 선이 자기 양 끝이 아닌 부품을 가로지르지 않는다, 화살촉이 가리키는 부품의 변 위에 있다 |
| 주소 | 읽기·쓰기, 범위 밖 단계 보정, 모르는 레슨, 깨진 퍼센트 인코딩(`#/%E0%A4%A`)은 던지지 않고 첫 화면 |
| 진도 | 저장·복원, 저장소가 막혔을 때 |
| 레슨 데이터 | 모든 글에 ko·en이 있다. en에 한글이 없다. goals의 step이 범위 안. 장면의 선·흐름이 있는 부품·선만 가리킨다. 부품마다 wide·tall 자리가 있다 |
| 화면 | 키보드로 단계 넘기기(버튼·링크를 누른 뒤에도), 버튼 위 Space, 단계 넘기기는 기록을 쌓지 않음, 지금 레슨을 다시 눌러도 그 단계, 목록 id가 겹치지 않음, 마지막 단계에서 완료 기록, 조작이 지표를 바꾼다 |
| 색 대비 | `tokens.css`를 읽어 글자·잉크/면 4.5:1, 그림 테두리·패킷·띠 구간 테두리 3:1 — 밝은·어두운 테마 |

완료 기준:

1. `npm run build` · `npm run lint` · `npm test` 통과.
2. 브라우저(Chromium)로 1440×900과 390×844에서 10단계를 모두 열어 캡처하고 확인한다: 가로 넘침 0, 그림 안 글자 12px 이상, 부품끼리·라벨끼리 겹치지 않음, 패킷이 선 위를 흐름.
3. 한국어·영어, 밝은·어두운 테마에서 같은 확인.
4. 동작 줄이기에서 패킷이 없고 내용이 그대로 읽힌다.
5. axe 위반 0.
