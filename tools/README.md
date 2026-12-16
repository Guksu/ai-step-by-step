# 레슨 확인 도구

레슨을 하나 더할 때마다 하던 브라우저 확인(앞 레슨 픽셀 비교 · 새 레슨 행렬 확인 · 접촉 시트)을 레슨 번호와 상관없이 쓰는 도구 넷으로 묶었다.
모두 `node <도구> --help`로 사용법을 찍는다. Node 22, 플레이와이트는 `/opt/node-tools/node_modules/playwright`를 쓴다(설치 없음).

| 도구 | 하는 일 |
|---|---|
| `diff.cjs` | 두 빌드의 픽셀 비교. 같은 빌드끼리면 0장이 다르다 |
| `affected.cjs` | git 범위의 바뀐 파일로 영향받을 수 있는 레슨을 고른다 |
| `check.cjs` | 레슨 하나의 행렬 확인(넘침·글자 크기·겹침·선 이름·axe·콘솔 오류·동작 줄이기) |
| `sheets.cjs` | 레슨 하나의 접촉 시트(+ `-small`)와 단계 전환의 프레임 시트 |
| `lib.cjs` | 공용 부품(정적 서버·결정적 브라우저·멈춘 그림 기다리기·찍기·PNG 비교) |

"빌드"는 작업 트리(그 안의 `dist/`를 쓴다) 또는 `dist` 폴더 경로다. 먼저 `npm run build`.
레슨 id와 단계 수는 빌드 옆 `src/course/modules.ts`에서 읽는다(`ready: true`, `steps: N`). 서버는 도구가 직접 띄우고 끈다(포트 4700~4719 중 빈 것, vite preview 필요 없음).

## 새 레슨을 더할 때의 순서

```bash
T=/tmp/claude-0/-home-user/b7f4cf35-0a15-57ef-9e64-afe022f355c6/scratchpad/tools
MAIN=<main의 작업 트리>   # npm ci && npm run build 해 둔 것
NEW=<새 레슨 작업 트리>    # npm run build 해 둔 것

# 1) 어떤 앞 레슨을 비교할지
node $T/affected.cjs --repo $NEW main            # 사람이 읽는 설명
ARGS=$(node $T/affected.cjs --repo $NEW main --ids)   # → --all | --lessons a,b | --none

# 2) 앞 레슨이 그대로인지(옆 목록은 새 레슨이 들어가 늘 바뀌므로 가린다)
node $T/diff.cjs $MAIN $NEW $ARGS --mask .sidebar

# 3) 새 레슨 확인 — 고치는 동안은 빠른 판, 마지막에 전체
node $T/check.cjs $NEW --lesson <새 id> --quick
node $T/check.cjs $NEW --lesson <새 id>

# 4) 눈으로 보기
node $T/sheets.cjs $NEW --lesson <새 id> --width 390
node $T/sheets.cjs $NEW --lesson <새 id> --width 1440
node $T/sheets.cjs $NEW --lesson <새 id> --width 390 --frames 3:4
```

결과는 기본으로 `$T/out/…`에 쌓인다(`--out 폴더`로 바꾼다).

## diff.cjs — 픽셀 비교

```bash
node diff.cjs <A> <B> (--all | --lessons a,b) [--widths 320,1440] [--langs ko,en] [--themes light,dark] \
  [--mask .sidebar] [--no-controls] [--workers 4] [--out 폴더] [--tolerance 0] [--quiet]
```

- 기본: 8폭(320·360·390·414·768·1024·1280·1440) × ko·en × 밝음·어두움, 단계마다, 조작이 있는 단계는 다른 값(슬라이더 최솟값·최댓값, 켬끔 반대, 고르기의 나머지)까지.
- 한 장 = 페이지 전체. 레슨마다 새 브라우저 문맥으로 1단계를 주소로 열고, 다음 단계는 해시만 바꾼다(A·B가 같은 순서).
- `--mask 선택자들`: 그 상자를 자홍색으로 칠하고 견준다(새 레슨이 들어가면 바뀌는 `.sidebar` 등).
- 끝나면 `report.md`·`report.json`, 다른 그림마다 `<레슨>-s<단계>[~값]-<폭>-<언어>-<테마>-{a,b,diff}.png`. diff는 다른 픽셀이 빨강, 나머지는 B를 옅게. 크기가 다르면 A·B를 나란히.
- 종료 코드: 0 = 다른 그림 없음, 2 = 있음, 1 = 실행 오류.
- `--tolerance N`: 채널 차이 N 이하를 같다고 본다. 기본 0이고, 0으로 결정적이다(아래). 쓸 일이 없어야 한다.

### 어떻게 결정적으로 만들었나(같은 빌드끼리 0장)

예전 비교의 잡음(한 번에 100~160장)은 세 가지 원인이었다. 모두 원인을 없앴고 허용 오차는 쓰지 않는다.

1. **합성기 스레드의 애니메이션.** 앱의 들어오는 움직임(`fade-in` 등 transform·opacity)은 크로미움이 합성기 스레드에서 돌린다. `animation.finish()`로 끝낸 뒤에도 합성기가 한두 프레임 전 그림(반쯤 투명한 부품, 어긋난 무대)을 내놓아 같은 DOM이 두 번 다르게 찍혔다. → `--disable-threaded-animation`(움직임을 메인 스레드에서). 이것만으로 다시 찍기 1,500여 번에서 차이 0.
2. **전체 페이지 찍기(`fullPage`/`captureBeyondViewport`)가 창 크기를 잠깐 바꾼다.** 그 resize 이벤트에 지표 줄이 가로 넘김을 다시 재고(`tabindex`·`data-scroll-x`), 무대가 다시 배치되며(`is-snapping`) 들어오는 움직임이 처음부터 다시 돌았다. → 창 크기를 바꾸지 않고 화면 높이만큼 스크롤하며 여러 장(타일)으로 찍는다. 두 번째 타일부터는 fixed·sticky 요소를 `visibility: hidden`으로 숨긴다(자리는 그대로, 위 줄이 맨 위에 한 번만).
3. **시간에 따른 타이머.** 무대는 처음 그린 뒤 450ms 동안 필터 영역을 붙잡는 사각형을 두고(그림자 끝이 다르게 그려진다), 나감 150ms·겹침 250ms 등의 타이머가 있다. 언제 찍느냐에 따라 그림이 달랐다. → 플레이와이트 가짜 시계(`clock.install` + `pauseAt`): 시간은 우리가 `runFor`로 돌릴 때만 간다. 처음 2.5초를 한 번에(가장 긴 타이머 — 한가할 때 미리 불러오기의 2초 — 를 넘게), 그다음 400ms씩.

그 밖에: `Math.random`은 씨앗 1의 고정 수열, `deviceScaleFactor` 1, `--num-raster-threads=1`, 동작 줄이기(`reducedMotion: 'reduce'` — 앱이 패킷을 멈춘 자리에 그리고, 말풍선·띠를 다 채우고, 쌓기를 건너뛰는 "다 된 그림" 길), 모든 Pretendard 부분 글꼴을 미리 불러 둠(어떤 글자가 먼저 나왔는지와 상관없게), 남은 CSS 애니메이션은 `finish()`(무한 반복은 0에서 멈춤), 그리고 **멈춘 그림 판정**: 요청이 없고 글꼴을 불러오는 중이 아니며 `body` HTML 해시·문서 높이·스크롤이 두 번 연속 같을 때. 찍기 직전에는 진짜 `requestAnimationFrame` 두 번(가짜 시계를 걸기 전에 남겨 둔 것)을 기다린다.

한계: 비교하는 것은 동작 줄이기의 "다 된 그림"이다. 보통 움직임 중간의 모습(패킷이 흐르는 자리, 차오르는 말풍선)은 비교하지 않는다 — 그것은 `sheets.cjs --frames`로 눈으로 본다. 단계를 차례로 넘기며 찍으므로, 주소로 바로 연 그림과 다를 수 있는 상태(진도 표시 등)도 A·B가 같은 순서라 같다.

## affected.cjs — 영향받을 수 있는 레슨

```bash
node affected.cjs --repo <저장소> <기준>[..<대상>] [--ids] [--json] [--no-runtime]
```

- `<기준>`만 주면 기준 ↔ 지금 작업 트리(커밋하지 않은 변경·새 파일 포함). 예: `main`, `main..HEAD`, `HEAD~1..HEAD`.
- `--ids`: diff.cjs에 넘길 인자만(`--all` / `--lessons a,b` / `--none`).
- git은 읽기만 한다(`diff`·`show`·`ls-files`). 저장소에 아무것도 쓰지 않는다.

규칙(모르면 전부):

| 바뀐 파일 | 고르는 레슨 |
|---|---|
| `src/course/lessons/<id>.ts` | 그 레슨 |
| `src/course/lessons/index.ts` | 바뀐 줄에 나온 레슨 |
| `src/course/modules.ts` | 바뀐 `L('id', …)` 줄의 레슨 + 그 앞 레슨(마지막 단계의 "다음: …" 단추). 옆 목록은 모든 레슨에서 바뀌므로 `--mask .sidebar`를 권한다 |
| `src/course/lib/<f>.ts` | 바뀐 줄이 든 최상위 선언 → 같은 파일에서 그것을 쓰는 선언으로 번짐 → 내보낸 이름을 `import { … } from './f'`로 가져와 쓰는 다른 lib 선언으로 번짐 → 그 이름들을 `'../lib'`에서 가져오는 레슨. 타입만 바뀐 선언은 뺀다 |
| `src/engine/entities/{Bars,Blank,Board,Bubble,Curve,Panel,Tokens,Legend,Packet}.tsx`, `src/engine/{strip,mapLayout,rowLayout,stackLayout,packets}.ts` | 그 부품을 실제로 쓰는 레슨. 레슨 데이터를 vite로 불러와(캐시는 임시 폴더) 모든 단계와 모든 조작 값의 장면을 훑어 만든 지도로 고른다 |
| `src/engine/types.ts`, `src/course/types.ts` | 타입만 바뀌었으면 없음(빌드가 확인), 런타임 값이 바뀌었으면 전부 |
| 그 밖의 `src/engine/**`(Stage·layout·Thing·measure·…), `src/ui/**`, `src/styles/**`, `src/state/**`, `lib/index.ts`, `package.json`·`vite.config.ts`·`index.html` | 전부 |
| `*.test.ts(x)`, `src/test/**`, `docs/**` 등 | 없음 |

한계: 이름을 글자로 맞춘다(같은 이름의 다른 변수가 있으면 더 많이 고른다 — 보수적인 쪽). `export *`·기본 내보내기는 lib/index.ts 말고는 따지지 않는다. 엔진 지도는 작업 트리의 레슨 데이터로 만든다(범위의 대상 커밋이 작업 트리와 다르면 근사).

## check.cjs — 레슨 하나의 행렬 확인

```bash
node check.cjs <빌드> --lesson <id> [--quick] [--widths ..] [--langs ..] [--themes ..] [--no-axe] [--no-motion] [--wait 1200] [--workers 4] [--out 폴더]
```

- `--quick`: 폭 320·390·1024·1440 × ko·en × 밝음 + 움직이는 그림 390·1440 ko.
- 기본(전체): 8폭 × ko·en × 밝음·어두움 + 움직이는 그림 8폭 × ko·en.
- ① **멈춘 그림**(동작 줄이기 + 가짜 시계로 끝까지, 단계마다 + 조작 값마다): 가로 넘침, 그림 글자 최소 크기와 그 밖 글자의 최소 크기, 무대 밖으로 나간 부품, 카드·알약끼리와 물건과의 겹침, 가려진 화살촉·흐린 화살촉, 카드 밖으로 나간 글, 층 더미 괄호 이름 가림, axe(단계마다), 콘솔·페이지 오류·실패한 요청, **동작 줄이기 위반**(무한 반복 움직임, 300ms 넘는 움직임, 움직이는 패킷).
- (참고) **선 이름**: 같은 레슨·언어·테마에서 가장 넓은 폭과 배치 방식(`data-mode`)이 같은데 빠진 이름 알약. 자리가 모자라 일부러 빼는 경우가 있어 실패로 세지 않고 보고서에 적기만 한다.
- ② **움직이는 그림**(보통 움직임, 실제 시간, 단계마다 `--wait` ms): 콘솔 오류, 가로 넘침, 무대 밖.
- 결과: `report.md`(표 + 자세히), `report.json`. 종료 코드 2 = 문제 있음.
- 레슨 고유의 확인(12강의 키보드 조작, 켬끔 뒤 알림 글 등)은 넣지 않았다 — 레슨마다 다르다. 필요하면 lib.cjs의 `newContext`·`goStep`·`settle`로 짧게 쓴다.

## sheets.cjs — 접촉 시트·프레임 시트

```bash
node sheets.cjs <빌드> --lesson <id> [--width 390] [--lang ko] [--theme light] [--dpr 1] [--cols N] \
  [--region view|stage|page] [--no-controls] [--motion [--wait 10000]] [--out 폴더]
node sheets.cjs <빌드> --lesson <id> --frames 3:4 [--every 500] [--span 8000] [--before 9500] [--width ..] [--lang ..] [--theme ..]
```

- 접촉 시트: 모든 단계 + 조작 값(`7~false` 같은 이름표). 기본은 멈춘 그림이라 기다리지 않는다(레슨 하나 390폭 약 7초). `--motion`은 보통 움직임에서 단계마다 `--wait` ms 뒤.
- `--region view`(기본): 1024 미만은 무대 머리가 위 줄 바로 아래에 오게 스크롤한 한 화면, 1024 이상은 옆 목록을 뺀 한 화면. `stage`: 무대만, `page`: 페이지 전체.
- 늘 `-small.png`도 만든다: 긴 변이 7,990px 이하가 되게 줄인 판(이미 작으면 같은 크기).
- 프레임 시트 `--frames A:B`: A단계를 열고 `--before` ms(기본 9.5초) 기다린 뒤 B단계로 넘기며, 화면 중계(screencast) 프레임에서 0~`--span` ms를 `--every` ms마다 골라 붙인다. `0:B`는 첫 화면에서 B단계로 들어올 때.
- 파일: `contact-<레슨>-<폭>-<언어>-<테마>[-motion][-region].png`, `frames-<레슨>-<A>to<B>-<폭>-<언어>-<테마>.png`.

## lib.cjs에서 꺼내 쓸 것

`resolveBuild`·`readLessons`·`serve`·`freePort`·`launch`·`newContext({ width, lang, theme, reduced, clock, dpr })`·`newPage`·`goStep`·`settle`·`controlVariants`·`setControl`·`capture`(한 장 PNG)·`captureTiles`·`compareShots`·`comparePng`·`pool`.
레슨 고유의 확인 스크립트는 이것으로 20~30줄이면 된다.
