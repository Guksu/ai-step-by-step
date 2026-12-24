// 15, 16강이 함께 쓰는 무대 요소: 자리, 물건(휴대폰, 모델, 도구 상자), 말풍선, 띠의 이름표, 표, 선, 흐름 묶음.
// 15강(tool-use.ts)에서 그대로 옮겼으므로 15강의 장면은 옮기기 전과 같아야 한다(lessons.test.ts의 15강 장면 해시).
// 선은 구간 id와 도구 상자에서 선이 닿는 자리를 인자로 받는다. 15강은 `call-${도구}`와 `result-${도구}`, 16강은 왕복 번호(`call-1` …)를 쓴다.
// 이름이 shop.ts의 model, readLink와 겹치므로 이 파일은 lib/index.ts로 내보내지 않는다. 두 레슨이 '../lib/toolScene'에서 바로 가져온다
import type { BubbleEntity, CardEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, StripSegment, Text } from '../../engine/types'
import { bubble } from './parts'
import { model as shopModel, readLink as shopReadLink, WINDOW_NAME } from './shop'
import { s1, T } from './text'
import { TOOL_TOKENS } from './tools'

export { WINDOW_NAME }

// ── 이름 ──────────────────────────────────────────────────

export const CUSTOMER = T('고객', 'Customer')
export const CHATBOT = T('챗봇', 'Chatbot')

/** 띠 구간의 이름(범례가 같은 이름을 쓴다) */
export const SEG_LABEL = {
  notes: T('쇼핑몰 안내', 'Shop notes'),
  today: T('오늘 날짜', "Today's date"),
  descriptions: T('도구 설명', 'Tool notes'),
  question: T('질문', 'Question'),
  call: T('도구 호출', 'Tool call'),
  result: T('도구 결과', 'Tool result'),
  answer: T('답', 'Answer'),
}

export const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
export const secs = (n: number) => T(`${s1(n)}초`, `${s1(n)} s`)

// ── 자리 ──────────────────────────────────────────────────
// 12, 13, 14강과 같은 무대다. 띠는 위에서 오른쪽 아래로, 모델은 가운데 앞, 휴대폰은 왼쪽 앞에 둔다. 고객의 질문은 왼쪽 아래(넓은 배치만).
// 도구 상자는 띠 끝(챗봇 부분, 도구 결과 부분)의 앞, 모델의 오른쪽에 선다. 두 선이 겹쳐 나란히 가지 않도록 실행 선은 띠 위로 건너 상자 지붕에 닿고,
// 도구 결과 선은 상자 뒷변에서 바닥을 따라 띠의 앞 변으로 간다.
// 넓은 배치의 오른쪽 열에 범례 → 표 → 챗봇의 답을 쌓는다. 좁은 배치는 카드가 모두 아래 줄에 쌓인다

export const TOOL_AT: Record<string, Placement> = {
  window: { wide: [-150, 50], tall: [-160, -10] },
  legend: { wide: [8.4, 0.15], tall: [0.12, 0.12] },
  model: { wide: [90, 260], tall: [200, 140] },
  phone: { wide: [-190, 240], tall: [-10, 200] },
  tools: { wide: [330, 290], tall: [-30, 170] },
  ask: { wide: [0.2, 4.5], tall: [0.12, 7] },
  answer: { wide: [7.6, 3.6], tall: [0.12, 8] },
  panel: { wide: [7.4, 3.6], tall: [0.12, 9.9] },
}

// ── 물건 ──────────────────────────────────────────────────

/**
 * 고객의 휴대폰은 넓은 배치에만 둔다. 휴대폰, 띠, 모델, 도구를 다 두면 294 무대의 폭(맞춤 0.5)을 넘어서, 좁은 배치에서는 그 자리에
 * 도구 상자가 선다. 좁은 배치에서 질문 묶음과 답 묶음은 그려지지 않고(그 뒤 흐름은 기다리지 않는다), 답은 아래 카드에 보인다
 */
export const phone: DeviceEntity = { kind: 'device', label: CUSTOMER, at: TOOL_AT.phone, only: 'wide' }
export const model = { ...shopModel, at: TOOL_AT.model }
/**
 * 상자를 여럿 그리면 그림이 작아지므로 도구들은 상자 하나로 그린다.
 * 어느 도구인지는 도구 호출 구간의 표시와 표에서 알 수 있다
 */
export const tools = { tools: { kind: 'card', icon: 'tool', label: T('도구', 'Tools'), role: 'tool', at: TOOL_AT.tools } satisfies CardEntity }

/** 고객의 질문. 넓은 배치에만 둔다(12강처럼 본문에 질문을 옮겨 적는다) */
export const ask = (text: Text): BubbleEntity => ({ ...bubble({ from: 'user', name: CUSTOMER, text, maxWidth: { wide: 230, tall: 330 }, at: TOOL_AT.ask }), only: 'wide' })

/**
 * 챗봇의 말풍선. live: 답 구간을 채우는 흐름의 도착으로 글이 늘어난다. bad면 빨간 테두리와 이름 줄의 "틀림".
 * name: 이름 줄(없으면 "챗봇". 16강의 정해 둔 글은 "챗봇 · 정해 둔 글")
 */
export const reply = ({ text, live, bad = false, marks, name }: { text: Text; live?: BubbleEntity['live']; bad?: boolean; marks?: Text[]; name?: Text }): BubbleEntity => ({
  ...bubble({
    from: 'ai',
    name: name ?? (bad ? T(`${CHATBOT.ko} · 틀림`, `${CHATBOT.en} · Wrong`) : CHATBOT),
    text,
    maxWidth: { wide: 270, tall: 400 },
    at: TOOL_AT.answer,
    ...(live ? { live } : {}),
  }),
  ...(bad ? { tone: 'bad' as const } : {}),
  ...(marks ? { marks: marks.map((m) => ({ text: m, tone: 'bad' as const })) } : {}),
})

// ── 띠의 이름표와 빈 부분 ─────────────────────────────────

export const tag = (id: string, role: StripSegment['role']): StripSegment => ({ id: `tag-${id}`, label: T('이름표', 'Tag'), size: TOOL_TOKENS.tag, role, tag: true })
export const emptyBot = (id: string): StripSegment => ({ id, label: CHATBOT, size: 0, role: 'model', empty: true, legend: false })

// ── 표 ────────────────────────────────────────────────────

export const panel = ({ title, lines, width = { wide: 300, tall: 330 }, only }: { title: Text; lines: PanelEntity['lines']; width?: PanelEntity['width']; only?: 'wide' }): PanelEntity => ({
  kind: 'panel',
  title,
  lines,
  width,
  stackTight: true,
  at: TOOL_AT.panel,
  ...(only ? { only } : {}),
})
export const word = (label: Text, value: Text, strong = false) => ({ label, value, word: true as const, ...(strong ? { strong: true as const } : {}) })

// ── 선 ────────────────────────────────────────────────────

/** 고객의 휴대폰에서 띠의 고객 부분(질문 구간)으로 */
export const askLink: Link = {
  from: 'phone',
  to: 'window',
  fromAnchor: 'top',
  toAnchor: { segment: 'question' },
  bend: { wide: 150, tall: 50 },
  label: T('질문', 'question'),
  labelOnly: 'wide',
}
/** 받는 글 전체를 읽는다(12강의 선). 다시 읽기도 같은 선의 다른 묶음이다 */
/** 긴 이름("한꺼번에 읽기")과 짧은 이름이 자리마다 번갈아 나오면 같은 선이 두 이름으로 보이므로, 선 이름은 단계마다 "읽기" 하나만 쓴다 */
export const readLink: Link = {
  ...shopReadLink(T('읽기', 'read')),
  fromAnchor: { wide: { roof: 0.15 }, tall: { roof: 0.3 } },
  toAnchor: { wide: { roof: 0.4 }, tall: { roof: 0.3 } },
  over: { wide: 28, tall: 30 },
}
export const readLinkLow: Link = { ...readLink, over: { wide: 28, tall: 0 } }

/**
 * 모델이 챗봇 부분을 이어 쓴다(다리 선). to: 도구 호출 또는 답 구간. 한 장면에 채우기 선이 둘이나 셋이고(도구 호출, 둘째 도구 호출, 답) 도구 호출 구간에서는
 * 실행 선도 나가므로, 모델 지붕과 구간 지붕의 끝점을 서로 떼어 놓는다(14px 이상)
 */
export const fillLink = ({ segment, from, label, shortLabel, at = 0.25 }: { segment: string; from: { roof: number; across: number }; label: Text; shortLabel: Text; at?: number }): Link => ({
  from: 'model',
  to: 'window',
  fromAnchor: from,
  toAnchor: { segment, at, across: 0.2 },
  over: { wide: 40, tall: 8 },
  label,
  shortLabel,
})
/** at: 도구 호출 구간에 닿는 자리(기본 0.25). 16강 7단계의 도구 호출 둘은 서로 먼 쪽(0.15와 0.85)에 닿는다 */
export const callLinkTo = ({ segment, from, at }: { segment: string; from: { roof: number; across: number }; at?: number }) =>
  fillLink({ segment, from, label: T('도구 호출 쓰기', 'writes the call'), shortLabel: T('쓰기', 'writes'), ...(at !== undefined ? { at } : {}) })
export const answerLinkTo = (segment = 'answer') => fillLink({ segment, from: { roof: 0.7, across: 0.75 }, label: T('이어 쓰기', 'continues'), shortLabel: T('쓰기', 'writes') })

/** 도구 상자에서 실행 선과 도구 결과 선이 닿는 자리(뒷변의 비율). 두 선이 평행으로 겹치지 않도록 닿는 자리를 떼어 놓는다 */
export type ToolSide = { run: number; result: number }

/**
 * 챗봇이 도구 호출대로 도구를 실행한다: 띠의 도구 호출 구간 → 도구.
 * at: 도구 호출 구간에서 선이 떠나는 자리(15강 0.65). 16강은 구간이 짧아 앞쪽(0.35)에서 떠나 바로 뒤 도구 결과 선의 끝과 떨어지게 한다
 */
export const runLinkTo = ({ segment, side, at = 0.65 }: { segment: string; side: ToolSide; at?: number }): Link => ({
  from: 'window',
  to: 'tools',
  fromAnchor: { segment, at, across: 1 },
  toAnchor: { roof: side.run, across: 0.35 },
  over: { wide: 90, tall: 80 },
  label: T('실행', 'run'),
})
/** 도구가 돌려준 도구 결과: 도구 → 띠의 도구 결과 구간. at: 선이 닿는 자리(15강 0.5, 16강은 위 실행 선과 같은 이유로 뒤쪽 0.65) */
export const resultLinkTo = ({ segment, side, at = 0.5 }: { segment: string; side: ToolSide; at?: number }): Link => ({
  from: 'tools',
  to: 'window',
  fromAnchor: { wide: { side: 'top', at: side.result }, tall: { roof: side.result, across: 0.75 } },
  toAnchor: { segment, at, across: 1 },
  over: { wide: false, tall: 40 },
  label: T('도구 결과', 'tool result'),
  shortLabel: T('결과', 'result'),
})

/** 모델에서 고객의 휴대폰으로 */
export const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { wide: { side: 'left', at: 0.45 }, tall: { side: 'bottom', at: 0.15 } },
  toAnchor: { wide: 'right', tall: { side: 'right', at: 0.45 } },
}

// ── 흐름 ──────────────────────────────────────────────────

/** 채우기 묶음의 패킷 간격(9, 12강과 같다) */
export const FILL_GAP = 34
/** 읽기 묶음의 길이: 읽는 양에 비례(1강처럼 같은 속도로 길이만 다르게). 359토큰이 10개 */
export const readCount = (tokens: number) => Math.round(tokens / 36)
export const burst = ({
  id,
  route,
  kind,
  count,
  after,
  delay,
  gap = FILL_GAP,
}: {
  id: string
  route: string
  kind: Flow['kind']
  count: number
  after?: Flow['after']
  delay?: number
  gap?: number
}): Flow => ({
  id,
  route: [route],
  kind,
  mode: 'burst',
  count,
  gap,
  ...(after !== undefined ? { after } : {}),
  ...(delay ? { delay } : {}),
})
