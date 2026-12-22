// 그림 엔진의 자료형. 레슨 데이터는 이 형태로 장면을 적고, 엔진은 장면을 비교해 그린다.
//
// 자리는 두 가지다(docs/design.md 5.1).
// - 물건(card·device·store·strip)은 바닥 좌표 (x, y)에 선다. +x는 화면의 오른쪽 아래, +y는 왼쪽 아래다.
// - 떠 있는 카드(bubble·tokens·bars·panel)와 띠의 범례는 화면 격자 칸에 놓인다(wide 12×6, tall 6×10).

/** 화면에 보이는 글은 늘 한국어·영어 두 벌이다. */
export type Text = { ko: string; en: string }
export type Lang = keyof Text

export type Mode = 'wide' | 'tall'

/** 물건이면 바닥 좌표 [x, y](물건의 뒤 모서리, 곧 x·y가 가장 작은 꼭짓점), 카드면 격자 칸 [열, 행]. 소수도 된다 */
export type Cell = [a: number, b: number]

export type Placement = { wide: Cell; tall: Cell }

export type Role = 'user' | 'model' | 'system' | 'data' | 'tool'

export type Tone = 'neutral' | 'good' | 'bad' | 'warn'

export type Tag = { text: Text; tone: Tone }

/**
 * 몸에 붙는 작은 글자(N7, docs/builder-engine.md). roof: 지붕 뒤 꼭짓점 위 알약(개수 "도구 ×3"),
 * under: 이름 알약 아래(카드의 덧말 sub · 꼬리표 tags도 엔진 안에서 이 자리로 읽는다)
 */
export type Badge = { text: Text; place?: 'roof' | 'under'; tone?: Tone; mono?: true }

export type EntityState = 'normal' | 'busy' | 'dead'

type EntityBase = {
  at: Placement
  tags?: Tag[]
  /** 배지(N7). 물건에만 그린다 — 떠 있는 카드는 제 글이 있다 */
  badges?: Badge[]
  state?: EntityState
  /** 아직 나오지 않은 부품의 자리 — 점선 윤곽과 옅은 이름만 그린다 */
  ghost?: true
  /** 이 배치에서만 그린다. 넓은 배치에만 자리가 있는 말풍선(2강 8단계의 "대화 맨 처음")처럼, 좁은 배치에 두면 그림 전체가 줄어들 때 */
  only?: Mode
  /**
   * 카드가 들어오는 움직임을 이만큼(ms) 늦춘다. 3강 7단계의 틀린 답 말풍선은 뽑기가 "14"에 멈춘 뒤에 나타난다
   * (글이 그림보다 앞서지 않게). 동작 줄이기면 늦추지 않는다
   */
  enterDelay?: number
}

/** 넓은 배치와 좁은 배치에서 다를 수 있는 값 */
export type PerMode<T> = T | { wide: T; tall: T }

export type IconName =
  | 'model'
  | 'phone'
  | 'store'
  | 'tool'
  | 'search'
  | 'file'
  | 'user'
  | 'clock'
  | 'timer'
  | 'pen'
  | 'window'
  | 'fill'
  | 'room'
  | 'drop'
  | 'dice'
  | 'rank'
  | 'pick'
  | 'alert'
  // 5강의 칩: 보는 낱말(과녁) · 가장 가까운 낱말(붙은 두 점) · 거리(자)
  | 'focus'
  | 'near'
  | 'ruler'
  // 6강의 칩: 가장 센 연결 · 연결 수
  | 'link'
  | 'links'
  // 7강의 칩: 층 수(쌓인 판 셋)
  | 'layers'
  // 8강의 칩: 읽은 글(겹친 낱장) · 틀린 정도(내려가는 곡선) · 배운 시점(달력)
  | 'pile'
  | 'curve'
  | 'calendar'
  // 9강의 칩: 설정(조절 막대 둘) · 대화(말풍선 둘) · 지시 따름(체크한 종이)
  | 'setup'
  | 'chat'
  | 'kept'
  // 15강의 칩: 왕복(서로 반대로 가는 두 화살)
  | 'trip'
  // 16강의 칩: 끝남(깃대에 단 세모 깃발)
  | 'flag'
  // 17강의 칩: 가린 항목(눈에 사선)
  | 'hide'
  // 만드는 사람 길(docs/builder-engine.md N10): 쪼개기(가위) · 합치기 · 다시 줄 세움 · 연결(플러그) · 줄이기 · 묶음(이어진 점 셋) ·
  // 한도(계기판) · 빠르기(번개) · 길 고르기(갈림 표지) · 승인(차단기) · 다시 시도 · 기록(이어진 막대) · 보호(방패) · 권한(열쇠) · 비용(동전)
  | 'scissors'
  | 'merge'
  | 'sort'
  | 'plug'
  | 'shrink'
  | 'network'
  | 'gauge'
  | 'zap'
  | 'signpost'
  | 'gate'
  | 'retry'
  | 'trace'
  | 'shield'
  | 'key'
  | 'coins'

// ── 물건(바닥에 선다) ─────────────────────────────────────

export type CardEntity = EntityBase & {
  kind: 'card'
  icon: IconName
  label: Text
  sub?: Text
  role: Role
  /** 같은 몸을 2 ~ 3개 뒤로 비켜 겹쳐 그린다(N7 — 26강의 보조 에이전트 여럿). 좁은 배치는 2까지 */
  stack?: 2 | 3
}

export type DeviceEntity = EntityBase & {
  kind: 'device'
  label: Text
  /** 좁은 배치의 이름 알약에 쓰는 짧은 이름(3강: 고객 A → "A"). 휴대폰 둘이 가까이 서면 긴 알약이 이웃 휴대폰을 덮는다 */
  shortLabel?: Text
}

/**
 * 바닥 영역(N6, 24강 MCP): 바닥에 눕힌 둥근 네모. 몸이 아니다 — 선이 지나가도 되고 다른 물건이 그 안에 선다.
 * at은 뒤 모서리(다른 물건과 같다), size는 바닥 크기(폭 x · 깊이 y). 물건보다 먼저(가장 아래) 그린다
 */
export type ZoneEntity = EntityBase & {
  kind: 'zone'
  label: Text
  /** 좁은 배치의 이름 */
  shortLabel?: Text
  size: PerMode<[w: number, d: number]>
  /** 옅은 면 · 외곽선의 색(없으면 무채색) */
  role?: Role
  /** 기본 dashed — 경계. solid는 "잠긴 곳" */
  style?: 'dashed' | 'solid'
  /** 안에 선다고 적은 물건 id — 배치 테스트가 발자국이 영역 안인지 본다 */
  inside?: string[]
}

export type StoreEntity = EntityBase & {
  kind: 'store'
  label: Text
  role: Role
}

/** 언어마다 다를 수 있는 수(같은 글도 언어마다 조각 수가 다르다) */
export type PerLang<T> = T | { ko: T; en: T }

/**
 * 띠의 구간. 창(capacity)이 있는 띠에서만 쓰는 꼴:
 * - reserved: 답을 쓸 자리(모델 색의 빗금). 아직 글이 아니라 비워 둔 자리다
 * - dropped: 챗봇이 덜어 낸 구간. 띠에서 빠져 시작점 앞(−x) 바닥에 옅게 놓이고, 쓴 양에 들지 않는다
 * - mark: 구간 위에 뜬 작은 알약과 그 구간을 가리키는 짧은 세로 선. 구간이 밀려나면 함께 움직인다
 */
export type StripSegment = {
  id?: string
  label: Text
  size: PerLang<number>
  role: Role
  reserved?: true
  dropped?: true
  mark?: Text
  /** 알약을 강조 색 테두리로(6강 8단계: 낱말 줄의 가장 센 칸과 같은 색 — 둘이 이어진다는 표시) */
  markAccent?: true
  /** 'left'면 알약이 가리키는 점에서 왼쪽으로 뻗는다(7강 넓은 배치: 이웃한 두 구간의 표시가 서로 반대쪽으로 비켜 겹치지 않게). 배치마다 다를 수 있다 */
  markSide?: PerMode<'left' | 'right'>
  /** 같은 역할의 이웃 구간과 갈리게 한 단계 옅은 면으로 그린다(범례 칸도 옅다). 2강의 "처음 주고받기" */
  tone?: 'light'
  /** false면 범례 칸을 두지 않는다(띠 제목이 그 수를 말할 때 — 3강 4단계의 "+ 답 1") */
  legend?: false
  /**
   * 이름표 구간(9강): 칸이 시작될 때 챗봇이 넣는 짧은 토큰. 수와 상관없이 짧은 고정 길이(TAGGED.tag)이고, 그 칸 역할의 외곽선 색(--c5 — 밝은 테마에서 가장 짙고 어두운 테마에서 가장 밝다)으로 칠한다.
   * 범례에는 이름표 모두를 한 줄로 묶는다. 띠가 tagged일 때만 쓴다
   */
  tag?: true
  /** 빈 칸(9강): 띠 끝의 아직 쓰지 않은 칸. 고정 길이(TAGGED.empty)의 점선 윤곽(면 없음), 범례 칸은 없다. 띠가 tagged일 때만 쓴다 */
  empty?: true
  /** 빈 칸을 흐름의 도착 수로 채운다(9강 4단계): 도착할 때마다 칸의 1/pieces가 그 역할 색으로 찬다. 동작 줄이기면 꽉 찬다 */
  fill?: { flow: string; pieces: number }
  /**
   * 앞 단계의 이 구간 id들에서 옮겨 왔다(9강 7단계: 고객 칸의 규칙 둘이 설정 칸 끝으로). 앞 단계에서 넘어올 때
   * 첫 id의 자리에서 들려 나와 내려앉고, 나머지 id마다 같은 꼴의 사본이 그 자리에서 함께 날아와 겹친다
   */
  movedFrom?: string[]
  /**
   * 표시를 이 구간의 fill 흐름이 다 닿은 뒤에 나타낸다(16강 "실행 안 함": 요청서를 다 쓴 뒤에야 실행하지 않았다는 것이 정해진다).
   * 그 전에는 불투명도 0(자리는 그대로). 동작 줄이기면 처음부터 보인다. fill이 없는 구간에서는 뜻이 없다
   */
  markAfterFill?: true
  /**
   * 표시를 이 흐름(id)의 묶음이 다 닿은 뒤에 나타낸다(18강 "확인 기다림": 요청서가 상담원에게 닿아야 확인을 기다린다). markAfterFill과 함께 쓰면 둘 다 기다린다.
   * 그 흐름의 선이 이 배치에 없으면(상담원이 넓은 배치에만) 그 흐름은 기다리지 않는다. 동작 줄이기면 처음부터 보인다
   */
  markAfter?: string
  /** 표시 알약을 한 줄(1) · 두 줄(2) · 세 줄(3) 위에 띄운다(9강 6단계·10강 9단계: 이웃한 구간 셋에 표시가 붙어 같은 높이면 겹친다. 15강 9단계: 표시가 높이 건너는 실행 선을 덮지 않게 세 줄). 배치마다 다를 수 있다 */
  markRow?: PerMode<0 | 1 | 2 | 3>
  /**
   * 이웃한 같은 이름의 구간과 갈리게 면을 번갈아 옅게 그렸다(11강의 예시 구간들). 범례에서는 면과 상관없이 이름 · 역할이 같은
   * 구간과 한 줄로 묶는다("예시 50×3" — 범례 칸 면은 첫 구간을 따른다). tagged인 띠만
   */
  alternate?: true
  /** 앞 단계의 띠에 없던 이 구간은 불투명도로 나타난다(11강 7단계: 예시 수를 바꾸면 예시 구간이 들어온다). 처음 그린 띠에서는 그대로 */
  fadeIn?: true
  /**
   * 머리글 구간(13강): 자료 앞에 운영자가 적은 이름 · 날짜. 이름표처럼 짧은 고정 길이(TAGGED.header, 이름표보다 짧다)이고,
   * 이름표(짙은 마디)와 갈리게 흰 면 + 그 역할의 외곽선 색으로 칠한다. 범례에는 머리글 모두를 한 줄로 묶는다. 띠가 tagged일 때만 쓴다
   */
  header?: true
  /**
   * 가린 구간(17강): 챗봇이 번호를 대신 넣은 글자로 바꾼 자리. 그 역할의 옅은 면 위에 무채색 빗금(#iso-mask)을 칠한다 —
   * 2강 답 자리의 빗금(모델 보라 · 반대 결)과 갈린다. 범례 칸도 같은 빗금. 띠가 tagged일 때만 쓴다
   */
  masked?: true
  /**
   * 가린 구간의 빗금과 표시를 이 흐름(id)이 다 닿은 뒤에 나타낸다(17강: 질문이 띠에 닿은 뒤 가린다). 그 전에는 옅은 면만(자리 · 길이는 그대로).
   * 동작 줄이기면 처음부터 보이고, 그 흐름의 선이 이 배치에 없으면(휴대폰이 넓은 배치에만) 다 지나간 것으로 본다. masked일 때만 뜻이 있다
   */
  maskAfter?: string
  /**
   * 만드는 사람 길(N1)의 덮개: 'cache'(캐시에 든 앞부분 — 점), 'poison'(숨은 지시가 든 구간 — 빨간 굵은 빗금),
   * 'summary'(요약으로 바뀐 구간 — 가로줄). masked(17강)와 같은 길로 그린다. 범례 칸도 같은 무늬. 띠가 tagged일 때만 쓴다
   */
  overlay?: 'cache' | 'poison' | 'summary'
  /** 덮개를 이 흐름(id)이 다 닿은 뒤에 나타낸다(maskAfter와 같은 뜻). overlay일 때만 뜻이 있다 */
  overlayAfter?: string
}

/**
 * 띠 위의 청크 괄호(N1): from 구간의 시작(fromAt: 그 구간 안 자리 0 ~ 1)부터 to 구간의 끝(toAt)까지를 띠 위에 뜬 가로 막대로 묶는다.
 * row 1은 한 줄 위(겹친 청크). tone 'bad'는 잘린 자리 — 빨간 끝 눈금. label은 넓은 배치에서만, 괄호가 읽힐 때만 보인다
 */
export type StripSpan = { id: string; from: string; to: string; fromAt?: number; toAt?: number; label?: Text; tone?: 'bad'; row?: 0 | 1 }

export type StripEntity = EntityBase & {
  kind: 'strip'
  /** 범례 카드의 제목 */
  title?: Text
  segments: StripSegment[]
  /**
   * 창: 모델이 한 번에 받을 수 있는 토큰 수. 없으면 띠 전체가 내용이다(구간의 비율만 보인다).
   * 있으면 띠 전체 길이가 창이고, 구간 뒤의 빈 칸이 남은 자리, 구간 합이 창보다 크면 띠 끝 너머로 넘친 조각이 나온다
   */
  capacity?: number
  /** 창은 있지만 아직 보이지 않는다: 구간의 길이는 창 기준 그대로, 남은 자리와 그 범례 칸만 그리지 않는다(창이 나오기 전 단계) */
  hideRoom?: true
  /**
   * 창이 이보다 크면 작은 구간의 최소 길이를 창에 반비례해 줄인다(바닥 12까지). 조절 막대로 창을 키우는 단계에서
   * 작은 구간들이 최소 길이를 그대로 받으면 내용이 실제 몫보다 길게 보인다. 없으면 줄이지 않는다
   */
  baseCapacity?: number
  /** 띠의 바닥 길이(x축). 기본 wide 380, tall 260 */
  width?: PerMode<number>
  /** 범례 카드(제목 + 구간 이름과 수)가 놓이는 격자 칸 */
  legendAt: Placement
  /**
   * 9강 꼴: 이름표 구간·빈 칸을 쓸 수 있고, 작은 구간의 최소 길이가 짧으며(TAGGED.min), 범례는 이름·역할·면이 같은 구간을
   * 한 줄로 묶는다("규칙 30×2"). 없으면 1~8강의 띠와 한 픽셀도 다르지 않다.
   * 13강: capacity와 함께 쓸 수 있다 — 창 길이의 띠에 이름표 · 머리글(고정 길이) · 채움 · 표시 줄이 실리고, 남은 자리가 띠 끝까지
   * 빈 칸이다(strip.ts taggedCapacityLayout). 범례는 이름표 띠의 묶음 + 머리글 · 이름표 줄 + 남은 자리(또는 넘침) + 밀려남(N1)
   */
  tagged?: true
  /**
   * 9강: 띠 길이 대신 구간 하나의 바닥 길이를 배치마다 정한다(예: 설정 구간이 넓은 배치 130). 띠 길이는 엔진이
   * taggedLayout의 나눔으로 거꾸로 센다(strip.ts anchoredLength). 있으면 width를 쓰지 않는다. tagged인 띠만
   */
  anchor?: { id: string; length: PerMode<number> }
  /**
   * 16강: 이름표 · 작은 구간의 최소 길이를 줄인다(strip.ts DENSE) — 왕복이 여럿 붙어 이름표 · 작은 구간이 많은 띠.
   * tagged인 띠만(N1부터 capacity와 함께 써도 된다 — 창 띠의 이름표 · 작은 구간도 줄인다). 없으면 9 ~ 15강의 띠와 한 픽셀도 다르지 않다
   */
  dense?: true
  /**
   * N1: 청크 괄호(많아야 10개). 화면에서 12px보다 짧은 괄호가 하나라도 있으면 모두를 띠 위의 옅은 막대 하나로 접고 'bad' 눈금만 남긴다.
   * 괄호가 있으면 표시 알약은 괄호 높이만큼 더 뜬다
   */
  spans?: StripSpan[]
}

/** 낱말 지도의 점 하나(5강). x·y는 데이터 좌표(0~10) — 판 윗면에 같은 비율로 펼친다 */
export type MapDot = {
  id: string
  /** 이름. N5부터 없어도 된다 — 이름 없는 점은 점만 그린다(벡터 검색의 옅은 청크 점 수십 개) */
  label?: Text
  /** 언어마다 다를 수 있다(6강의 섞은 자리는 두 언어의 세기가 달라 조금 다른 곳이다) */
  x: PerLang<number>
  y: PerLang<number>
  /** 이 데이터 좌표에서 제자리로 미끄러져 온다(6강: 섞은 자리로 옮겨 가는 "그건"). 동작 줄이기면 바로 제자리 */
  from?: { x: number; y: number }
}

/** 거리 선: 두 점 사이의 가는 선. 거리 글자는 끝 낱말의 이름 뒤에 붙는다(5강은 두 언어 같고, 6강의 섞은 자리는 언어마다 다르다) */
export type MapLine = { from: string; to: string; text: string | Text }

/**
 * 낱말 지도(5강): 바닥에 누운 넓고 낮은 판. 윗면에 점(작은 원판)이 데이터 좌표대로 놓이고, 이름은 화면 글자다(12px 이상).
 * 보는 낱말(focus)은 강조 색 점 + 굵은 이름, 가까운 낱말(near)은 보통 점 + 보통 이름, dim이면 나머지는 옅게.
 * 좁은 배치에서 이름이 겹치면 이름의 자리를 옮기고 점은 옮기지 않는다
 */
export type MapEntity = EntityBase & {
  kind: 'map'
  /** 이름 알약 */
  label: Text
  dots: MapDot[]
  /** 판 안쪽(여백을 뺀 곳)에 펼칠 데이터 범위. 가로·세로 같은 비율이라 거리가 그대로 보인다 */
  domain: { x: [number, number]; y: [number, number] }
  /** 판의 바닥 크기(한 변) */
  size: PerMode<number>
  /** 그릴 점(없으면 모두) */
  shown?: string[]
  focus?: string
  near?: string[]
  /** 보는 낱말·가까운 낱말이 아닌 점과 이름을 옅게 */
  dim?: true
  lines?: MapLine[]
  /** 이 점들이 dots의 순서대로 하나씩 나타난다(opacity + 작은 scale). 앞 단계에서 이미 보이던 점은 넣지 않는다. 동작 줄이기면 바로 */
  appear?: string[]
  /** 이 점만 옅게, 이름 없이(6강: 옮겨 가기 전의 처음 자리 — 옮겨 간 점의 이름이 같은 낱말을 말한다) */
  faint?: string[]
  /**
   * 당기는 선(6강 5단계): 옮겨 간 점(from)에서 섞인 낱말마다 세기(%)만큼 굵은 가는 선 — 점이 왜 그쪽으로 갔는지 보인다.
   * 세기는 언어마다 다를 수 있고, 0이면 그 언어에서는 긋지 않는다. 같은 두 점 사이의 거리 선은 글자만 남는다
   */
  pulls?: { from: string; to: { id: string; pct: PerLang<number> }[] }
  /**
   * N5: 질문 점의 id — 그 점은 원판 대신 바닥에 누운 마름모(질문 색)로 그린다. 좁은 배치에서는 질문 · focus · near 점만 이름을 단다
   * (이름 없는 점 수십 개 가운데 가까운 k개만 읽히게)
   */
  query?: string
  /** N5: from 점을 중심으로 to 점까지 닿는 고리 — 판 위에 누운 점선 원(화면에서는 타원), 판 밖으로 나간 부분은 판 가장자리에서 자른다 */
  reach?: { from: string; to: string }
  /** N5: 판을 cols × rows 칸으로 나눈 금(근사 색인). lit은 켠 칸 [열, 행](0부터, 열은 바닥 +x · 행은 바닥 +y) — 옅은 면. 많아야 8 × 8 */
  regions?: { cols: number; rows: number; lit?: [number, number][] }
}

/**
 * 낱말 줄(6강): 낱말마다 바닥에 누운 작은 정사각 받침(칸)이 바닥의 (1, 1) 방향 — 화면에서 위에서 아래로 — 한 줄로 놓인다.
 * 판 하나에 담지 않는다(판의 폭이 줄 길이의 1.7배라 좁은 무대에 이름과 함께 들어가지 않는다).
 * 이름은 칸의 왼쪽에 화면 글자로(12px 이상, 오른쪽 끝을 맞춘다), 연결은 칸 윗면 높이에 그은 곡선으로 칸의 오른쪽으로 솟는다.
 * 보는 낱말은 강조 색 칸 + 굵은 이름, 보는 법(look)이 있으면 그 뒤의 낱말은 옅게(점선 칸). 낱말 수는 두 언어가 같다
 */
export type RowEntity = EntityBase & {
  kind: 'row'
  /** 이름 알약 */
  label: Text
  words: { ko: string[]; en: string[] }
  /** 칸 사이(바닥 단위). 화면에서 칸 사이의 세로 거리는 step × k */
  step: PerMode<number>
  /** 보는 낱말(줄 안의 자리, 0부터) */
  focus?: PerLang<number>
  /** 보는 낱말에서 앞의 낱말·자기로 긋는 연결: even은 같은 굵기의 가는 선(세기 없이), strength는 세기만큼의 굵기 + 이름 뒤 세기 글자 */
  look?: 'even' | 'strength'
  /** 0..focus 낱말을 보는 세기(%, 합 100). look이 strength일 때 */
  strengths?: PerLang<number[]>
  /** 연결을 이 낱말들로만(자리 번호). 없으면 0..focus 모두(자기 포함) */
  links?: PerLang<number[]>
  /** 모든 낱말이 앞의 낱말·자기를 보는 연결을 모두 가늘고 옅게(세기 글자 없이) */
  all?: true
  /** false면 세기 글자를 그리지 않는다(굵기만) */
  numbers?: false
}

/** 층 묶음 표시(7강): 판 옆의 괄호와 이름. from·to는 층 번호(1부터, 끝 포함). active면 강조 색 굵은 이름 */
export type StackGroup = { from: number; to: number; label: Text; active?: true }

/**
 * 층 더미(7강): 모델을 층으로 연 그림. 모델 색의 얇은 판을 층 수만큼 위로 쌓은 기둥이라 높이가 층 수를 말한다(판 하나 = 층 하나).
 * 이름 알약("큰 모델 · 80층")은 다른 물건과 달리 지붕의 뒤 꼭짓점 위에 단다 — 기둥이 높아 바닥 아래에 달면 앞의 띠·카드와 부딪힌다(layout.ts pillPlace).
 * 괄호(groups)는 기둥 오른쪽 모서리 옆에 서고 이름은 그 오른쪽에 적는다. 이름끼리 겹칠 만큼 묶음이 낮으면 이름만 위아래로 벌리고 짧은 선으로 잇는다
 */
export type StackEntity = EntityBase & {
  kind: 'stack'
  /** 이름 알약 */
  label: Text
  /** 좁은 배치의 이름 알약(긴 영어 이름을 줄인다 — 7강 "Big · 80 layers") */
  shortLabel?: Text
  /**
   * 무대 폭이 이보다 좁으면 넓은 배치에서도 짧은 이름을 쓴다. 알약은 그림 배율과 상관없이 글자 크기 그대로라,
   * 가장 좁은 넓은 무대(600)에서는 낮은 더미 위의 긴 알약이 옆 기둥에 닿는다(8강 "Text collected · 15T tokens")
   */
  shortBelow?: number
  /** 층 수(그리는 판 수) */
  layers: number
  /**
   * 판 자리를 이만큼 둔다(층 수보다 큰 수). 층 수를 넘는 판은 투명하게 위로 비켜 있다 —
   * 조절 막대로 층 수가 바뀌면 판이 위에 쌓이거나 빠진다(transform·opacity만). 레슨 안에서 같은 더미면 같은 수를 쓴다
   */
  slots?: number
  /** 이 층(1부터)의 판을 오른쪽 앞(바닥 +x)으로 꺼내 강조한다(3단계 "한 층") */
  pick?: number
  groups?: StackGroup[]
  /**
   * 올라가기: 패킷 하나가 맨 아래 판에서 맨 위 판까지 판마다 멈추며 올라가고, 맨 위에서 사라진 뒤 되풀이한다(seconds가 한 번).
   * 앞 모서리에 가는 안내 선과 위쪽 화살촉은 늘 보인다. 동작 줄이기에서는 패킷을 그리지 않는다
   */
  climb?: { kind: 'prompt' | 'token'; seconds: number; delay?: number }
  /** 판이 아래부터 차례로 나타난다(2단계). 동작 줄이기면 한꺼번에 */
  build?: true
  /**
   * 글 더미(8강): 모델이 읽은 글. 같은 꼴(얇은 판을 쌓은 더미)이되 종이 색에, 발자국이 넓고 낱장이 얇다(stackLayout의 PAPER).
   * 모델 칩 그림을 그리지 않는다. 층 수(layers)는 낱장 수다
   */
  paper?: true
  /** 아래부터 이만큼의 낱장을 강조 색으로(8강: 읽은 부분). 바뀌면 낱장의 색이 불투명도로 바뀐다 */
  lit?: number
  /**
   * 고침(8강): 점 셋이 맨 위 판에서 맨 아래 판까지 판마다 멈추며 내려가고(seconds가 한 번), 맨 아래에서 사라진 뒤 되풀이한다.
   * 왼쪽 모서리의 가는 안내 선과 아래쪽 화살촉은 늘 보인다(색은 고침 색). 동작 줄이기에서는 점을 그리지 않는다
   */
  fix?: { seconds: number; delay?: number }
}

/**
 * 떨어진 낱장(8강 9단계): 글 더미 밖에 따로 선 종이 한 장 — 모델이 읽지 못한 글. 얇고 높은 판이 서 있고 윤곽은 점선이다.
 * 면은 옅은 종이 색, 앞면에 글줄 셋. 이름 알약은 다른 물건처럼 발치에 단다
 */
export type SheetEntity = EntityBase & {
  kind: 'sheet'
  label: Text
}

// ── 떠 있는 카드(화면 격자 칸) ────────────────────────────

export type BubbleEntity = EntityBase & {
  kind: 'bubble'
  text: Text
  /** 누구의 말인가(면 색). look이 있으면 누구의 말이 아니라 없어도 된다 — 그때 from은 쓰지 않는다 */
  from?: 'user' | 'ai'
  /**
   * 'doc'(N2): 말풍선이 아니라 문서 조각 카드 — 흰 종이 면 + 접힌 모서리, 이름 줄 앞에 문서 아이콘(이름은 파일 · 문서 이름).
   * 잘린 청크의 글, 숨은 지시가 든 후기 같은 "모델이 읽는 글"을 보인다
   */
  look?: 'doc'
  /** 본문을 고정폭 글꼴로(문서 카드의 원문 — 줄바꿈 셈도 고정폭) */
  mono?: true
  /** 말풍선 위의 작은 이름(고객·챗봇) */
  name?: Text
  /** 지난 말(대화 앞쪽에서 한 말). 역할 색 면 대신 옅은 흰 면에 역할 색 테두리 — 글자는 그대로 읽힌다 */
  past?: true
  /** 보일 조각 수. 없으면 전부 보인다 */
  typing?: number
  /**
   * 보일 조각 수를 흐름의 도착 수로 정한다: from + (그 흐름의 패킷이 경로 끝에 닿은 수).
   * 도착하기 전에는 "…"(쓰는 중)이다. 동작 줄이기에서는 글 전부를 보인다.
   * from은 언어마다 다를 수 있다(3강 7단계: 이미 쓴 "받은 날부터"는 2낱말, "You can return them within"은 5낱말).
   * flow가 여럿이면 도착 수를 더한다. over: 흐름들의 도착이 over에 닿으면 글 전부 — 남은 낱말을 도착 수에 비례해 보인다
   * (12강: 띠의 챗봇 칸을 채우는 풀이 · 답 흐름이 말풍선도 써서, 언어마다 낱말 수가 달라도 띠와 함께 끝난다).
   * over가 흐름마다의 배열이면 흐름 i의 도착이 글의 줄 i만 쓴다(13강: 옮겨 쓴 줄 → 답 줄, measure.ts liveShownLines)
   * whole(16강): 글을 낱말로 늘리지 않는다 — 흐름들의 도착이 over(없으면 1)에 닿기 전에는 말풍선이 보이지 않고(불투명도 0, 자리는 잡아 둔다),
   * 닿으면 글 전부가 한꺼번에 나타난다. 모델이 쓴 글이 아닌 말(운영자가 정해 둔 글)을 챗봇이 보낼 때. 동작 줄이기에서는 처음부터 보인다
   */
  live?: { flow: string | readonly string[]; from: PerLang<number>; over?: number | readonly number[]; whole?: true }
  /** 이보다 길면 줄임표로 자른다. pieces가 있으면 "… +N조각"으로 줄인다. 배치마다 다를 수 있다(11강: 문장으로 풀어 쓴 카드는 넓은 배치에서 다섯 줄, 좁은 배치에서 세 줄) */
  maxLines?: PerMode<number>
  maxWidth?: PerMode<number>
  /** 말풍선 안의 조각 수 막대: 길이는 total ÷ max. partial이면 글은 앞부분뿐이라 남은 조각을 "… +N조각"으로 보인다 */
  pieces?: { total: number; max: number; partial?: boolean }
  /** 'bad': 틀린 답(3강 7단계 — 규정과 다른 숫자). 빨간 테두리 + 빨간 이름 줄, 이름이 글로도 무엇이 틀렸는지 말한다 */
  tone?: 'bad'
  /**
   * 근거 줄(4강): 말풍선 아래쪽의 작은 줄 — 답이 기대는 곳("근거 · 행사 안내") 또는 "근거 없음"(tone 'bad').
   * 'bad'는 빨간 글자 + 세모 느낌표 아이콘이라 색만으로 말하지 않는다. 글을 다 쓰기 전에는 감춰 둔다(자리는 잡아 둔다)
   */
  /** 4강의 근거 줄. tone: 'bad'는 근거 없음(빨간 세모), 'unknown'은 모른다고 한 답(물음표 원 — 시험 질문 판의 "모름"과 같은 모양) */
  source?: { text: Text; tone?: 'bad' | 'unknown' }
  /**
   * 글 안의 표시(10강): 같은 글이 글 안에 있으면 그 부분만 다른 색 + 밑줄로 그린다(굵기는 같아 줄바꿈이 바뀌지 않는다).
   * 'bad'는 틀린 값(빨강 — 보라 면 위에서는 4.5:1에 못 미쳐 tone 'bad'의 흰 면과 함께 쓴다), 'extra'는 부탁과 상관없이 끼어든 문장(데이터 색),
   * 'poison'(N2)은 글 속에 숨은 지시(빨강 + 물결 밑줄 — 'bad'의 곧은 밑줄과 갈린다)
   */
  marks?: { text: Text; tone: 'bad' | 'extra' | 'poison' }[]
}

export type TokensEntity = EntityBase & {
  kind: 'tokens'
  /** 조각들. 언어마다 조각 수가 다르면 { ko: [...], en: [...] } */
  items: Text[] | { ko: string[]; en: string[] }
  /** 조각 아래의 작은 번호 줄(5강의 토큰 번호). items와 같은 수. 없으면 1강과 같은 치수다 */
  numbers?: Text[] | { ko: string[]; en: string[] }
  /** 타일 아래 한 줄 덧말(5강: "환불 30552 · 9072: 숫자"). 없으면 1강과 같은 치수다 */
  note?: Text
  caption?: Text
  shown?: number
  highlight?: number
  maxWidth?: PerMode<number>
  role?: Role
  /**
   * 마지막 조각의 꼴(8강 연습 문제): 'blank'는 가린 자리(점선 칸에 옅은 "?"), 'answer'는 드러난 정답(강조 색 테두리와 굵은 강조 글자).
   * 마지막 조각으로 정한 까닭: 언어마다 조각 수가 달라(한국어 넷, 영어 여섯) 번호로는 두 언어를 함께 가리킬 수 없다
   */
  last?: 'blank' | 'answer'
}

/**
 * 후보 하나. p는 0~1. text가 있으면 % 대신 그 글자를 적는다(3강: 반올림 규칙을 거친 "거의 100%", 셈판의 "74번").
 * cut: 잘라 내기로 빠진 후보 — 막대를 옅게, 이름에 줄을 긋고 "빠짐"을 붙인다(3강)
 */
export type BarItem = {
  label: Text
  p: number
  /** 언어마다 다른 가능성(8강: 같은 자리의 후보가 한국어 "안에" 62%, 영어 "days" 71%). 있으면 막대 길이는 이 값을 쓴다(p는 그 언어 밖의 기본값) */
  pByLang?: Record<Lang, number>
  text?: Text
  cut?: true
  /** 기준 자리(0~1): 막대 위에 옅은 눈금을 긋는다 — 무작위 정도로 모양이 바뀐 막대를 모델이 매긴 원래 값과 견주게(3강 5·6단계) */
  ref?: number
  /**
   * 'bad': 틀린 후보(3강 7단계의 틀린 숫자) — 이름·값을 빨간 글자로, 막대도 빨강.
   * 'answer': 정답(8강 연습 문제) — 이름·값·막대를 강조 색으로, 맨 오른쪽 칸에 "정답"(색만으로 말하지 않는다)
   */
  tone?: 'bad' | 'answer'
  /** N3: 같은 id면 단계 사이에 같은 줄 — 자리가 바뀌면 옮겨 간다(translateY 420ms). 하나라도 있으면 모든 줄에 있어야 한다 */
  id?: string
  /** N3: 줄 끝 작은 꼬리표(어느 검색기에서 왔는지). 줄마다 둘까지. 좁은 배치는 첫 글자 한 자(short가 있으면 그것) */
  tags?: BarTag[]
  /** N3: 맞은 줄(체크 원) · 찾아야 했는데 없는 줄(점선 빈 원) — ResultIcon grounded · unknown 그대로 */
  mark?: 'hit' | 'miss'
  /** N3: 앞 단계의 순위(1부터). 지금 순위와 다르면 이름 앞에 "↑2" · "↓1" 글자가 정지 글자로 남는다(움직임을 놓쳐도, 동작 줄이기에서도) */
  was?: number
}

/** 순위 막대 줄의 꼬리표(N3): 역할 색의 옅은 면 + 짙은 글자. role이 없으면 무채색 */
export type BarTag = { text: Text; short?: Text; role?: Role }

/**
 * 뽑기(3강): 강조 띠가 그 줄에 놓인다. spin이면 후보들 위를 오가다가 그 줄에 멈춘다(pick.ts — 멈추는 자리는 데이터다).
 * who는 띠 끝의 작은 글자(고객 A·B) — 같은 막대에서 두 번 뽑을 때 누구의 뽑기인지
 */
export type BarPick = { index: number; who?: Text; spin?: true }

export type BarsEntity = EntityBase & {
  kind: 'bars'
  title?: Text
  items: BarItem[]
  picked?: number
  role?: Role
  /** 3강: 뽑기의 강조 띠. 띠가 놓인(멈춘) 줄은 picked처럼 짙게 보인다 */
  picks?: BarPick[]
  /** 막대 길이의 기준. 없으면 가장 큰 후보가 꽉 찬다(1·2강). 'whole'이면 100%가 꽉 찬다 — 모양이 바뀌는 것을 견줄 수 있게(3강) */
  scale?: 'whole'
  /** 'large': 레슨의 주인공 카드 — 막대가 길고 줄이 높다(3강) */
  size?: 'large'
  /** 셈판: 막대 칸을 이 수로 나눠 금을 긋는다(100번을 10칸으로) */
  ticks?: number
  // ── N3 순위 막대: 아래 하나라도 있거나 줄에 id · tags · mark · was가 있으면 순위 막대로 재고 그린다(없으면 1 ~ 18강 그대로) ──
  /** 줄 앞 순위 번호(1부터, 보이는 차례) */
  numbered?: true
  /** 이 줄(1부터 센 순위) 뒤에 "여기까지 가져옴" 점선 금 + 12px 글자. 1 ~ 줄 수 − 1 */
  cutAfter?: number
  /** 잘라 내는 금의 글자(없으면 "여기까지 가져옴") */
  cutLabel?: Text
  /** false: 막대 없이 이름 · 값만. 좁은 배치는 늘 막대 없음 */
  bars?: false
  /** 넘는 줄은 "외 n" 한 줄로. 좁은 배치는 기본 5(넘게 적으면 오류), 넓은 배치는 많아야 10 */
  maxRows?: PerMode<number>
}

/** split이 있으면 줄 아래에 두 부분으로 나뉜 막대를 그린다(예: 읽기 · 쓰기 초). detail은 그 아래의 글자 줄 */
export type PanelLine = {
  label: Text
  value: Text
  strong?: boolean
  split?: [number, number]
  detail?: Text
  /** 값이 숫자가 아니라 낱말이다(4강 10단계 "고칠 때"). 본문 글꼴로 그린다 — 고정폭이면 띄어쓰기가 벌어진다 */
  word?: true
  /** 이름 앞의 역할 색 점(9강 5단계 대화 예시: 설정 · 고객 · 챗봇 — 띠의 칸 색과 이어진다) */
  role?: Role
  /** N8: 이름 앞의 결과 아이콘(4 · 11 · 14강 판과 같은 모양 — 23강 필드 카드: 맞음 · 빠짐 · 틀린 값 · 형식이 다름). 바뀌면 불투명도로만 */
  status?: BoardResult
  /** N8 계산 줄: 이름 앞의 셈 기호 열. '='인 줄 위에 가는 금 */
  op?: '+' | '−' | '×' | '='
  /** N8: 이름을 고정폭 글꼴로(필드 이름 order_id) */
  mono?: true
}

export type PanelEntity = EntityBase & {
  kind: 'panel'
  title: Text
  /** split 막대의 두 부분 이름과 색. 막대의 길이는 split 합의 최댓값에 맞춘다 */
  splitParts?: [{ label: Text; role: Role }, { label: Text; role: Role }]
  lines: PanelLine[]
  note?: Text
  width?: PerMode<number>
  /** 작은 막대 그림(0~1 값들): 줄 아래에 세로 막대로 그린다 — 3강 9단계 표의 뽑힐 가능성 모양(첫 막대가 1등) */
  spark?: number[]
  /** 이름과 값이 붙을 만큼 좁은 줄은 값을 이름 아래로 내린다(4강). 켜지 않은 표(1~3강)는 늘 한 줄 그대로 */
  stackTight?: true
  /** N8: 값마다 옅은 칸(입력칸처럼) — 틀 · 신청서. 칸 안 글자는 값 */
  form?: true
}

/**
 * 시험 질문 판(4강)의 칸 하나의 결과: 근거 있는 답 · 모른다고 한 답 · 지어낸 답.
 * 'off'(11강): 형식이 다른 답 — 4강의 세 모양과 다른 모양(테두리 네모 + 물결, 잉크 색)
 */
export type BoardResult = 'grounded' | 'unknown' | 'made-up' | 'off'

/** 칸의 결과: 위의 넷 + 'pending'(14강: 확인 전 — 아이콘이 켜지지 않은 빈 칸. 아래 수에 세지 않는다) */
export type BoardCellResult = BoardResult | 'pending'

/**
 * 시험 질문 판(4강 9단계): 제목 + 칸(짧은 이름과 결과 아이콘) + 아래 세 수. 세 수는 칸에서 센다(따로 적지 않는다).
 * 넓은 배치는 짧은 이름이 있는 한 열, 좁은 꼴은 번호와 아이콘만 다섯 열 두 줄 — 아래 세 수가 아이콘의 뜻을 말한다
 */
export type BoardEntity = EntityBase & {
  kind: 'board'
  title: Text
  /**
   * 칸. flag(14강): 맞춰 보기에서 걸린 칸 — 오른쪽 위 모서리에 빨간 점(흰 테두리).
   * missed(14강): 확인하지 않아 놓친 틀린 칸 — 그림에만 드러내고 빨간 테두리를 끊긴 선으로.
   * was(N9, 회귀): 앞 결과. 지금 결과와 다르면 왼쪽 아래 모서리에 작은 앞 결과 아이콘과 굵은 테두리(나아짐 good · 새로 깨짐 bad). slim 판만.
   * no(28강): 칸에 적을 번호. 없으면 칸의 차례 — 스무 칸에서 몇 칸만 골라 모은 판이 앞 단계의 번호를 그대로 쓰게. slim 판만
   */
  cells: { label: Text; result: BoardCellResult; flag?: true; missed?: true; was?: BoardCellResult; no?: number }[]
  /** 이 판이 쓰는 결과와 아래 수 줄의 차례. 없으면 4강의 셋(근거 · 모름 · 지어냄) */
  results?: BoardResult[]
  /** 결과의 이름(아래 수 줄의 이름표) — results의 결과마다 */
  names: Partial<Record<BoardResult, Text>>
  /**
   * 좁은 꼴(compact)을 더 낮게(11강): 칸을 번호 위 · 아이콘 아래의 한 줄 열 칸으로, 세 수를 이름 없이 아이콘 + 수로 제목 줄 끝에 둔다
   * (자리가 모자라면 칸 아래 한 줄). 이름은 마우스를 올렸을 때 보이는 title에 남는다(그림 전체가 role="img"라 화면 읽기 프로그램은 읽지 않는다). 말풍선과 판이 함께 아래 줄에 쌓이는 레슨에서 그림이 줄지 않게. 넓은 꼴은 그대로.
   * 'always'(12강)면 넓은 배치의 큰 무대(820 이상)에서도 이 꼴이다 — 오른쪽 열에 범례 · 판 · 말풍선을 함께 쌓으면 한 열 열 줄의 판(높이 350쯤)이 들어가지 않는다
   */
  slim?: true | 'always'
  /** slim 판의 한 줄 칸 수(14강: 칸 20개를 열 칸씩 두 줄로). 없으면 한 줄에 모두 */
  cols?: number
  /** false면 아래 수 줄을 그리지 않는다(14강: 확인 전 칸이 있으면 수가 뜻이 없고, 칩이 그 일을 한다) */
  counts?: false
  /**
   * 줄마다 왼쪽 이름(N9, 채점: 채점자 셋). slim 판의 cols로 나뉜 줄 차례. 좁은 배치에서도 줄이지 않는다(한 글자는 뜻이 흐려진다) —
   * 줄 이름 열과 칸 10개는 294 무대(카드 270)에 들지 않으니 좁은 배치는 cols를 줄인다
   */
  rowLabels?: Text[]
  /** 칸 묶음(N9, 평가 세트: 유형별 문항). from · to는 칸 차례(0부터, 끝 포함). 칸 위에 이름과 묶음 금, 좁은 배치는 금만. slim 판만 */
  groups?: { label: Text; from: number; to: number }[]
}

/**
 * 빈칸 문장 카드(5강 7·10단계): 문장 한 줄(빈칸은 밑줄 칸) + 아래에 그 빈칸에 들어갈 수 있는 낱말 알약.
 * text의 "___"가 빈칸이다(한 번)
 */
export type BlankEntity = EntityBase & {
  kind: 'blank'
  title?: Text
  text: Text
  options: Text[]
  maxWidth?: PerMode<number>
}

/**
 * 곡선 카드(8강 6·7단계): 점 목록을 잇는 꺾은선 + 지금 자리의 점과 값. 가로축은 점을 같은 간격으로 놓는다(앞쪽이 넓다 —
 * 읽은 비율 0 · 1 · 2 · 5 · 10 · 20 · 50 · 100%). 세로축은 0~max. 축 이름 둘과 가로축의 눈금 글자(ticks의 자리만).
 * 선은 불투명도로만 나타나고(선 긋기 움직임 없음), 지금 자리의 점은 transform으로 옮겨 간다
 */
export type CurveEntity = EntityBase & {
  kind: 'curve'
  title: Text
  /** y 값들(가로로 같은 간격) */
  points: number[]
  /** 세로축의 위 끝(아래 끝은 0) */
  max: number
  /** 지금 자리(points의 번호) */
  current: number
  /** 지금 자리 점 옆의 값 글자 */
  value: Text
  /** 축 이름: 가로(아래) · 세로(왼쪽 위) */
  axes: { x: Text; y: Text }
  /** 가로축 눈금 글자: 점 번호와 글자 */
  ticks: { at: number; text: string }[]
  maxWidth?: PerMode<number>
}

/**
 * N4 시간 줄 카드(만드는 사람 길): 가로축이 시간인 막대 줄. 줄마다 이름 열 + 막대 칸, 맨 아래 가로축 눈금 글자.
 * 막대는 그 줄에서 from ~ to(가로축 0 ~ span의 값 — 레슨이 단위를 정한다)를 차지하고, 같은 id면 단계 사이에 자리 · 길이가 옮겨 간다.
 * 막대 글자는 막대 안 → 막대 뒤 → 막대 앞 차례로 들어가는 자리에 두고, 어디에도 없으면 그리지 않고 배치 결과의 dropped에 적는다(레슨 시험이 본다).
 * 좁은 배치는 많아야 4줄(넓은 배치 7줄) — 넘으면 오류. 눈금 글자는 좁은 배치에서 처음 · 끝만
 */
export type TimelineBar = {
  id: string
  from: number
  to: number
  /** 막대 색(역할 램프의 --c3 면 + --c5 테두리). 없으면 무채색 */
  role?: Role
  /** 막대 글자(값). 자리가 없으면 빠진다 */
  label?: Text
}

export type TimelineRow = {
  id: string
  label: Text
  /** 비면 이름만 옅게 — 아직 오지 않은 부품의 줄 */
  bars: TimelineBar[]
  /** 그 줄을 가로지르는 세로 점선 + 글자(오른쪽, 자리가 없으면 왼쪽) */
  mark?: { at: number; text: Text }
}

export type TimelineEntity = EntityBase & {
  kind: 'timeline'
  title: Text
  rows: TimelineRow[]
  /** 가로축의 끝 값. 레슨 안에서 같게 두면 단계 사이 막대 길이를 견줄 수 있다 */
  span: number
  /** 가로축 눈금(값과 글자) */
  ticks: { at: number; text: Text }[]
  /** 넓은 배치의 카드 폭(기본 300). 좁은 배치는 무대 폭 − 24 */
  maxWidth?: PerMode<number>
}

export type Entity =
  | CardEntity
  | DeviceEntity
  | StoreEntity
  | BubbleEntity
  | TokensEntity
  | StripEntity
  | BarsEntity
  | PanelEntity
  | BoardEntity
  | MapEntity
  | RowEntity
  | StackEntity
  | BlankEntity
  | SheetEntity
  | CurveEntity
  | TimelineEntity
  | ZoneEntity

export type EntityKind = Entity['kind']

export type ThingEntity = CardEntity | DeviceEntity | StoreEntity | StripEntity | MapEntity | RowEntity | StackEntity | SheetEntity | ZoneEntity
export type FloatEntity = BubbleEntity | TokensEntity | BarsEntity | PanelEntity | BoardEntity | BlankEntity | CurveEntity | TimelineEntity

export const THING_KINDS: ReadonlySet<EntityKind> = new Set(['card', 'device', 'store', 'strip', 'map', 'row', 'stack', 'sheet', 'zone'])
export const isThing = (e: Entity): e is ThingEntity => THING_KINDS.has(e.kind)

// ── 선 ────────────────────────────────────────────────────

/**
 * 바닥 평면도(x 오른쪽, y 아래)에서 물건의 변. top = −y 변, bottom = +y 변, left = −x 변, right = +x 변.
 * 화면에서 보이는 변은 bottom(왼쪽 앞)과 right(오른쪽 앞)뿐이라 화살촉은 이 두 변에 닿는다.
 */
export type Side = 'top' | 'bottom' | 'left' | 'right'

/**
 * 선의 끝점.
 * - auto: 상대 쪽을 향한 변. 변 위의 자리는 곧은 선이 되게 상대 끝에 맞추고, 안 되면 가운데
 * - top·bottom·left·right: 그 변(자리는 auto와 같이)
 * - { side, at }: 그 변의 at(0~1, 좌표가 작은 쪽이 0) 자리
 * - content-end: 띠의 끝 변(right)의 앞쪽 — "끝에 붙는다"
 * - { segment }: 띠의 그 구간의 앞 변(bottom) 가운데
 */
/**
 * 선의 끝점. `{ roof }`는 다리 선(over)에서 지붕 위의 자리(바닥 x를 따라 0~1, y는 가운데).
 * 다리 선에서는 `{ segment }`·'content-end'도 그 구간의 지붕을 뜻한다
 */
/**
 * { segment }: 띠 구간의 앞 변(바닥 선) 또는 지붕(다리 선). at은 구간 안의 비율(0 구간의 시작 ~ 1 끝, 없으면 가운데),
 * across는 다리 선이 내려앉는 지붕의 깊이(0 뒤 ~ 1 앞, 없으면 가운데). 15강처럼 한 구간에 두 선(채우기 · 실행)이 닿을 때 끝점을 떼어 놓는다
 */
export type Anchor = 'auto' | Side | 'content-end' | { side: Side; at: number } | { segment: string; at?: number; across?: number } | { roof: number; across?: number }

export type Link = {
  from: string
  to: string
  fromAnchor?: Anchor | { wide: Anchor; tall: Anchor }
  toAnchor?: Anchor | { wide: Anchor; tall: Anchor }
  /** 꺾은선의 가운데 마디가 놓이는 바닥 좌표(Z자는 그 축의 값, ㄷ자는 돌아 나가는 거리의 끝) */
  bend?: PerMode<number>
  /** 지나는 바닥 점들(그 배치에서만). 점과 점 사이가 축에 나란하지 않으면 ㄱ자로 잇는다 — 첫 마디는 나가는 방향, 끝 마디는 들어오는 방향을 따른다 */
  via?: { wide?: [number, number][]; tall?: [number, number][] }
  /**
   * 다리 선: 바닥을 지나지 않고 출발 물건의 지붕에서 올라가 건너간 뒤 도착 물건의 지붕에 내려앉는다.
   * 값은 두 지붕 가운데 높은 쪽에서 더 올라가는 높이(바닥 단위). 다리 선은 물건 위에 그린다.
   * 뒤에 있는 물건에서 앞에 있는 물건으로 갈 때 바닥 선은 보이는 변까지 멀리 돌아야 하므로 이것을 쓴다.
   * 한 배치의 값이 false면 그 배치에서는 바닥 선이다(물건의 앞뒤가 배치마다 바뀌는 경우)
   */
  over?: PerMode<number | false>
  label?: Text
  /** 이름이 들어갈 자리가 없을 때 대신 찾아 볼 짧은 이름(8강 10단계 "한꺼번에 읽기" → "읽기" — 320·360 화면의 짧은 꺾은선) */
  shortLabel?: Text
  /** 이름을 이 배치에서만 그린다(다른 배치에서는 선만 — 이름이 들어갈 자리가 없는 배치) */
  labelOnly?: Mode
  /**
   * 이름 알약을 선에 바짝 붙인다(9강). 기본은 알약을 감싼 상자의 모서리로 틈을 재서, 비스듬한 선에서는 둥근 알약이
   * 실제로 12쯤 떨어져 보인다 — 짧은 이름 알약이 옆 물건(휴대폰) 가까이 놓이면 그 물건의 이름처럼 읽혔다.
   * 이 값이 있으면 알약 꼴(양끝 반원)로 틈을 재서 6만큼만 띄운다. 1~8강은 쓰지 않는다
   */
  labelSnug?: true
  style?: 'solid' | 'dashed' | 'off'
  heads?: 'end' | 'both' | 'none'
}

/** fix: 8강의 고침 — 모델의 숫자를 고치는 신호(아래를 향한 세모, 고침 색) */
export type PacketKind = 'prompt' | 'token' | 'call' | 'result' | 'chunk' | 'bad' | 'fix'

export type Flow = {
  /** 단계 사이에 같은 id·같은 내용이면 패킷을 지우지 않고 이어 간다 */
  id: string
  /** 지나는 선의 id 순서 */
  route: string[]
  kind: PacketKind
  /** stream: 하나씩 이어진다(rate). burst: 촘촘한 한 묶음이 한 번 지나간다(count·gap) */
  mode: 'stream' | 'burst'
  /** stream — 초당 개수 */
  rate?: number
  /** stream — 경로 위에 동시에 있을 수 있는 최대 개수. 1이면 앞 것이 경로를 다 돈 뒤에 다음이 나간다(한 바퀴에 하나) */
  max?: number
  /** stream — rate 대신 그 흐름이 하나 낼 때마다 하나를 낸다("고른 조각이 고객에게도, 받는 글 끝에도 간다") */
  follow?: string
  /** burst — 묶음의 패킷 수. 단계에 들어올 때와 다시 재생 때 한 번 */
  count?: number
  /** burst — 패킷 사이 간격(가운데에서 가운데까지 px), 기본 10 */
  gap?: number
  /** 끝에서 돌아온다 */
  bounce?: boolean
  /** 돌아올 때의 종류 */
  returnKind?: PacketKind
  /** 끝에서 머무는 초 */
  hold?: number
  /** 0~1, 끝에서 실패할 확률 */
  fail?: number
  /**
   * N12 정해진 실패: 이 흐름이 낸 패킷 가운데 경로 끝에서 실패할 차례(0부터, 낸 차례 — stream은 이어 센다).
   * 있으면 fail(확률)을 쓰지 않고 random을 부르지 않는다 — 단계마다 늘 같은 그림(23강: 20개 가운데 4 · 9 · 17번째)
   */
  failAt?: number[]
  /** N12: 실패한 패킷이 사라지지 않고 bad로 바뀌어 경로를 거꾸로 돌아온다(빨간 고리는 그대로). 돌아오는 동안은 묶음이 끝나지 않았다 */
  failBounce?: true
  /** 그 id의 burst가 다 도착한 뒤에 시작한다("먼저 읽고 그다음 쓴다"). 여럿이면 모두 다 도착한 뒤(15강: 도구 결과 둘이 다 닿은 뒤 다시 읽기) */
  after?: string | string[]
  /** 시작을 늦추는 초(after가 있으면 그 뒤로부터) */
  delay?: number
}

export type Scene = {
  entities: Record<string, Entity>
  links: Record<string, Link>
  flows: Flow[]
}

export type Packet = {
  id: number
  /** 흐름의 id */
  flow: string
  /** 지금 지나는 선의 route 안 순번 */
  leg: number
  /** 지금 선의 출발점에서 온 거리(px). 돌아오는 길이면 선의 끝에서 잰다. 0보다 작으면 아직 출발 전(묶음의 뒤쪽) */
  dist: number
  back: boolean
  kind: PacketKind
  /** 0보다 크면 숨어서 기다린다(부품을 통과하는 중) */
  wait: number
  /** 0보다 크면 끝에서 머문다(보인다) */
  hold: number
  /** 묶음의 마지막 패킷 — 도착 고리를 그린다 */
  last?: boolean
  /** 묶음의 패킷 */
  burst?: boolean
  /** 흐름 안에서 낸 차례(0부터) — failAt이 읽는다 */
  seq?: number
}

/**
 * acc: stream의 쌓인 발생량. started: 문이 열렸다(after가 풀리고 늦춤을 세기 시작했다, 또는 stream이 시작했다).
 * sent: burst의 묶음을 내보냈다 — 늦추는 동안은 started이지만 sent가 아니다.
 * done: burst를 내보냈고 다 도착했다. wait: 시작까지 남은 초(delay). emitted: 이번 프레임에 낸 수(follow가 읽는다)
 */
export type FlowState = { acc: number; started: boolean; sent?: boolean; done?: boolean; wait?: number; emitted?: number; /** stream이 지금까지 낸 수(seq) */ count?: number }

export type PacketState = {
  packets: Packet[]
  /** 흐름 id → 쌓인 발생량·묶음을 보냈는지 */
  flows: Record<string, FlowState>
  nextId: number
}

/** ring: 도착 고리를 그릴지(묶음의 마지막 패킷, 초당 2개 이하인 흐름). end: 경로의 끝에 닿았는지 */
export type PacketEvent = { type: 'arrive' | 'fail'; link: string; back: boolean; ring: boolean; flow: string; end: boolean }
