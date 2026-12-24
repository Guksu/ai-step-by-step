# 레슨 확인 도구

레슨을 하나 더할 때마다 브라우저로 하던 확인(앞 레슨 픽셀 비교, 새 레슨 행렬 확인, 콘택트 시트)을 레슨 번호와 상관없이 쓸 수 있는 도구 넷으로 묶었다.
모두 `node <도구> --help`로 사용법을 찍는다. Node 22에서 돌고, 플레이와이트는 `/opt/node-tools/node_modules/playwright`를 쓰므로 따로 설치하지 않는다.

| 도구 | 하는 일 |
|---|---|
| `diff.cjs` | 두 빌드의 픽셀 비교. 같은 빌드끼리면 0장이 다르다 |
| `affected.cjs` | git 범위의 바뀐 파일로 영향받을 수 있는 레슨을 고른다 |
| `check.cjs` | 레슨 하나의 행렬 확인(넘침·글자 크기·겹침·선 이름·axe·콘솔 오류·동작 줄이기) |
| `sheets.cjs` | 레슨 하나의 콘택트 시트(+ `-small`)와 단계 전환의 프레임 시트 |
| `lib.cjs` | 공용 함수(정적 서버, 늘 같은 그림이 나오는 브라우저, 멈춘 그림 기다리기, 찍기, PNG 비교) |

행렬 확인은 화면 폭, 언어, 테마를 모두 조합해 보는 확인이고, 콘택트 시트는 모든 단계의 그림을 한 장에 모은 이미지다.
"빌드"는 작업 트리(그 안의 `dist/`를 쓴다) 또는 `dist` 폴더의 경로다. 먼저 `npm run build`를 실행한다.
레슨 id와 단계 수는 빌드 옆 `src/course/modules.ts`에서 읽는다(`ready: true`, `steps: N`). 서버는 도구가 직접 띄우고 끄므로 vite preview가 필요 없다. 포트는 4700~4719 가운데 빈 것을 쓴다.

## 새 레슨을 더할 때의 순서

```bash
T=tools                   # 이 폴더
MAIN=<main의 작업 트리>   # npm ci && npm run build 해 둔 것
NEW=<새 레슨 작업 트리>    # npm run build 해 둔 것

# 1) 어떤 앞 레슨을 비교할지
node $T/affected.cjs --repo $NEW main            # 사람이 읽는 설명
ARGS=$(node $T/affected.cjs --repo $NEW main --ids)   # → --all | --lessons a,b | --none

# 2) 앞 레슨이 그대로인지(새 레슨이 들어가면 옆 목록은 늘 바뀌므로 가린다)
node $T/diff.cjs $MAIN $NEW $ARGS --mask .sidebar

# 3) 새 레슨 확인: 고치는 동안은 --quick, 마지막에는 전체
node $T/check.cjs $NEW --lesson <새 id> --quick
node $T/check.cjs $NEW --lesson <새 id>

# 4) 눈으로 보기
node $T/sheets.cjs $NEW --lesson <새 id> --width 390
node $T/sheets.cjs $NEW --lesson <새 id> --width 1440
node $T/sheets.cjs $NEW --lesson <새 id> --width 390 --frames 3:4
```

결과는 기본으로 `$T/out/…`에 쌓인다(`--out 폴더`로 바꾼다).

## diff.cjs: 픽셀 비교

```bash
node diff.cjs <A> <B> (--all | --lessons a,b) [--widths 320,1440] [--langs ko,en] [--themes light,dark] \
  [--mask .sidebar] [--no-controls] [--workers 4] [--out 폴더] [--tolerance 0] [--quiet]
```

- 기본값은 8폭(320·360·390·414·768·1024·1280·1440) × ko·en × 밝음·어두움이고, 단계마다 찍는다. 조작이 있는 단계는 다른 값(슬라이더의 최솟값과 최댓값, 토글의 반대쪽, 고르기의 나머지)까지 찍는다.
- 한 장은 페이지 전체다. 레슨마다 브라우저 컨텍스트를 새로 만들어 1단계를 주소로 열고, 다음 단계부터는 해시만 바꾼다. A와 B를 같은 순서로 찍는다.
- `--mask 선택자들`: 그 상자를 자홍색으로 칠하고 비교한다. `.sidebar`처럼 새 레슨이 들어가면 바뀌는 곳에 쓴다.
- 끝나면 `report.md`와 `report.json`을 만들고, 다른 그림마다 `<레슨>-s<단계>[~값]-<폭>-<언어>-<테마>-{a,b,diff}.png`를 남긴다. diff 그림은 다른 픽셀을 빨강으로, 나머지는 B를 옅게 그린다. 크기가 다르면 A와 B를 나란히 놓는다.
- 종료 코드: 0 = 다른 그림 없음, 2 = 있음, 1 = 실행 오류.
- `--tolerance N`: 채널 차이가 N 이하면 같다고 본다. 기본값은 0이다. 아래에 적은 방법 덕분에 0으로도 결과가 늘 같으므로 이 옵션을 쓸 일은 없어야 한다.

### 같은 빌드끼리 비교하면 늘 0장이 나오게 만든 방법

예전에는 같은 빌드끼리 비교해도 한 번에 100~160장이 다르게 나왔다. 원인은 세 가지였고, 허용 오차를 두는 대신 원인을 모두 없앴다.

1. **합성기 스레드에서 도는 애니메이션.** 크로미움은 `fade-in`처럼 transform·opacity로 들어오는 움직임을 합성기 스레드에서 돌린다. 그래서 `animation.finish()`로 끝낸 뒤에도 합성기가 한두 프레임 전의 그림(반쯤 투명한 요소, 어긋난 무대)을 내놓아, 같은 DOM을 두 번 찍어도 그림이 달랐다. `--disable-threaded-animation` 옵션으로 움직임을 메인 스레드에서 돌리게 하자, 1,500여 번 다시 찍어도 차이가 0이었다.
2. **전체 페이지 찍기가 창 크기를 잠깐 바꾸는 것.** `fullPage`(`captureBeyondViewport`)로 찍으면 resize 이벤트가 난다. 그러면 지표 줄이 가로로 넘치는지 다시 재고(`tabindex`·`data-scroll-x`), 무대가 다시 배치되며(`is-snapping`), 들어오는 움직임이 처음부터 다시 돌았다. 지금은 창 크기를 바꾸지 않고, 화면 높이만큼 스크롤하며 여러 장(타일)으로 찍는다. fixed·sticky 요소는 두 번째 타일부터 `visibility: hidden`으로 숨긴다. 자리는 그대로 남고, 위쪽 바은 맨 위에 한 번만 나온다.
3. **시간에 따라 도는 타이머.** 무대는 처음 그린 뒤 450ms 동안 필터 영역을 붙잡는 사각형을 두는데, 이 사각형이 있으면 그림자 끝이 다르게 그려진다. 나감 150ms, 겹침 250ms 같은 타이머도 있어서, 언제 찍느냐에 따라 그림이 달랐다. 지금은 플레이와이트의 가짜 시계(`clock.install` + `pauseAt`)를 써서 `runFor`로 돌릴 때만 시간이 간다. 가장 긴 타이머는 한가할 때 미리 불러오기의 2초다. 이것을 넘기도록 처음에 2.5초를 한 번에 돌리고, 그다음은 400ms씩 돌린다.

그 밖에 그림이 달라질 수 있는 것도 모두 고정했다.

- `Math.random`은 시드 1의 고정 수열을 쓴다.
- `deviceScaleFactor`는 1이고, `--num-raster-threads=1`을 쓴다.
- 동작 줄이기(`reducedMotion: 'reduce'`)로 찍는다. 이때 앱은 패킷을 멈춘 자리에 그리고, 말풍선과 띠를 다 채우고, 쌓는 움직임을 건너뛰어 "다 된 그림"을 보여 준다.
- 어떤 글자가 먼저 나왔는지에 영향받지 않도록 Pretendard 부분 글꼴을 모두 미리 불러 둔다.
- 남은 CSS 애니메이션은 `finish()`로 끝낸다. 무한 반복하는 것은 0에서 멈춘다.

그림이 다 멈췄는지는 이렇게 판정한다. 진행 중인 요청이 없고, 글꼴을 불러오는 중이 아니며, `body` HTML 해시와 문서 높이와 스크롤이 두 번 연속 같으면 멈춘 것으로 본다. 찍기 직전에는 진짜 `requestAnimationFrame`을 두 번 기다린다. 이 함수는 가짜 시계를 걸기 전에 따로 남겨 둔 것이다.

이 비교에는 한계가 있다. 동작 줄이기의 "다 된 그림"만 비교하므로, 패킷이 흐르는 자리나 차오르는 말풍선처럼 보통 움직임의 중간 모습은 비교하지 않는다. 그런 모습은 `sheets.cjs --frames`로 눈으로 본다. 또 단계를 차례로 넘기며 찍으므로 진도 표시 같은 상태는 주소로 바로 연 그림과 다를 수 있다. A와 B를 같은 순서로 찍으므로 비교 결과에는 영향이 없다.

## affected.cjs: 영향받을 수 있는 레슨

```bash
node affected.cjs --repo <저장소> <기준>[..<대상>] [--ids] [--json] [--no-runtime]
```

- `<기준>`만 주면 기준과 지금 작업 트리를 비교한다(커밋하지 않은 변경과 새 파일 포함). 예: `main`, `main..HEAD`, `HEAD~1..HEAD`.
- `--ids`: diff.cjs에 넘길 인자만 찍는다(`--all` / `--lessons a,b` / `--none`).
- git은 읽기만 한다(`diff`·`show`·`ls-files`). 저장소에 아무것도 쓰지 않는다.

고르는 규칙은 아래와 같다. 판단할 수 없으면 모든 레슨을 고른다.

| 바뀐 파일 | 고르는 레슨 |
|---|---|
| `src/course/lessons/<id>.ts` | 그 레슨 |
| `src/course/lessons/index.ts` | 바뀐 줄에 나온 레슨 |
| `src/course/modules.ts` | 바뀐 `L('id', …)` 줄의 레슨과 그 앞 레슨(마지막 단계에 "다음: …" 버튼이 있다). 옆 목록은 모든 레슨에서 바뀌므로 `--mask .sidebar`를 권한다 |
| `src/course/lib/<f>.ts` | 바뀐 줄이 든 최상위 선언에서 시작한다. 같은 파일에서 그것을 쓰는 선언과, 내보낸 이름을 `import { … } from './f'`로 가져와 쓰는 다른 lib 선언까지 바뀐 것으로 본다. 그 이름들을 `'../lib'`에서 가져오는 레슨을 고른다. 타입만 바뀐 선언은 뺀다 |
| `src/engine/entities/{Bars,Blank,Board,Bubble,Curve,Panel,Tokens,Legend,Packet}.tsx`, `src/engine/{strip,mapLayout,rowLayout,stackLayout,packets}.ts` | 그 요소를 실제로 쓰는 레슨. 레슨 데이터를 vite로 불러와(캐시는 임시 폴더) 모든 단계와 모든 조작 값의 장면을 훑고, 레슨마다 쓰는 요소를 모아서 고른다 |
| `src/engine/types.ts`, `src/course/types.ts` | 타입만 바뀌었으면 없음(빌드에서 확인한다), 런타임 값이 바뀌었으면 전부 |
| 그 밖의 `src/engine/**`(Stage·layout·Thing·measure·…), `src/ui/**`, `src/styles/**`, `src/state/**`, `lib/index.ts`, `package.json`·`vite.config.ts`·`index.html` | 전부 |
| `*.test.ts(x)`, `src/test/**`, `docs/**` 등 | 없음 |

한계는 세 가지다.

- 이름을 글자로 맞춰 찾는다. 같은 이름의 다른 변수가 있으면 필요한 것보다 더 많이 고른다.
- `export *`와 기본 내보내기는 lib/index.ts 말고는 따지지 않는다.
- 레슨이 쓰는 엔진 요소는 작업 트리의 레슨 데이터로 찾는다. 범위의 대상 커밋이 작업 트리와 다르면 결과가 정확하지 않을 수 있다.

## check.cjs: 레슨 하나의 행렬 확인

```bash
node check.cjs <빌드> --lesson <id> [--quick] [--widths ..] [--langs ..] [--themes ..] [--no-axe] [--no-motion] [--wait 1200] [--workers 4] [--out 폴더]
```

- `--quick`: 폭 320·390·1024·1440 × ko·en × 밝음 + 움직이는 그림 390·1440 ko.
- 기본(전체): 8폭 × ko·en × 밝음·어두움 + 움직이는 그림 8폭 × ko·en.
- ① **멈춘 그림**: 동작 줄이기를 켜고 가짜 시계를 끝까지 돌린 뒤 단계마다, 조작 값마다 본다. 보는 것은 가로 넘침, 그림 글자의 최소 크기와 그 밖 글자의 최소 크기, 무대 밖으로 나간 요소, 카드·라벨끼리의 겹침과 물건과의 겹침, 가려진 화살촉과 흐린 화살촉, 카드 밖으로 나간 글, 층을 쌓은 기둥 괄호 이름의 가림, axe(단계마다), 콘솔 오류·페이지 오류·실패한 요청, **동작 줄이기 위반**(무한 반복 움직임, 300ms 넘는 움직임, 움직이는 패킷)이다.
- (참고) **선 이름**: 같은 레슨·언어·테마에서 가장 넓은 폭과 배치 방식(`data-mode`)이 같은데 빠진 이름 라벨을 찾는다. 자리가 모자라 일부러 빼는 경우가 있어 실패로 세지 않고 보고서에 적기만 한다.
- ② **움직이는 그림**(보통 움직임, 실제 시간, 단계마다 `--wait` ms): 콘솔 오류, 가로 넘침, 무대 밖으로 나간 요소를 본다.
- 결과는 `report.md`(표와 자세한 내용)와 `report.json`이다. 종료 코드 2는 문제가 있다는 뜻이다.
- 12강의 키보드 조작, 토글을 바꾼 뒤의 알림 글처럼 레슨마다 다른 확인은 넣지 않았다. 필요하면 lib.cjs의 `newContext`·`goStep`·`settle`로 짧게 쓴다.

## sheets.cjs: 콘택트 시트·프레임 시트

```bash
node sheets.cjs <빌드> --lesson <id> [--width 390] [--lang ko] [--theme light] [--dpr 1] [--cols N] \
  [--region view|stage|page] [--no-controls] [--motion [--wait 10000]] [--out 폴더]
node sheets.cjs <빌드> --lesson <id> --frames 3:4 [--every 500] [--span 8000] [--before 9500] [--width ..] [--lang ..] [--theme ..]
```

- 콘택트 시트에는 모든 단계와 조작 값이 들어가고, 칸마다 `7~false` 같은 라벨이 붙는다. 기본은 멈춘 그림이라 기다리지 않는다(레슨 하나 390폭 약 7초). `--motion`은 보통 움직임으로 단계마다 `--wait` ms를 기다린 뒤 찍는다.
- `--region view`(기본): 1024 미만은 무대 머리가 위쪽 바 바로 아래에 오게 스크롤한 한 화면, 1024 이상은 옆 목록을 뺀 한 화면을 찍는다. `stage`는 무대만, `page`는 페이지 전체를 찍는다.
- 긴 변이 7,990px 이하가 되게 줄인 `-small.png`도 늘 함께 만든다(이미 작으면 같은 크기다).
- 프레임 시트 `--frames A:B`는 A단계를 열고 `--before` ms(기본 9.5초) 기다린 뒤 B단계로 넘기며, 화면 녹화(screencast) 프레임에서 0~`--span` ms를 `--every` ms마다 골라 붙인다. `0:B`는 첫 화면에서 B단계로 들어올 때다.
- 파일 이름: `contact-<레슨>-<폭>-<언어>-<테마>[-motion][-region].png`, `frames-<레슨>-<A>to<B>-<폭>-<언어>-<테마>.png`.

## lib.cjs에서 꺼내 쓸 것

`resolveBuild`·`readLessons`·`serve`·`freePort`·`launch`·`newContext({ width, lang, theme, reduced, clock, dpr })`·`newPage`·`goStep`·`settle`·`controlVariants`·`setControl`·`capture`(한 장 PNG)·`captureTiles`·`compareShots`·`comparePng`·`pool`.
레슨마다 다른 확인 스크립트는 이것으로 20~30줄이면 쓸 수 있다.
