// 맞춤 예산 장면: 개발자 레슨의 스케치(docs/builder-engine.md 2절)마다 가장 무거운 단계를 지금 있는 요소로 흉내 낸다.
// 새 요소(순위 목록, 타임라인, 문서 카드, 바닥 영역)는 계획한 크기의 표 카드, 말풍선, 지도 판으로 대신 세운다.
// 요소의 치수를 정하기 전에 무대 크기 10곳에서 맞춤 k가 0.5 이상인지 본다. 레슨처럼 바탕 단계와 무거운 단계의 두 장면을 함께 맞춘다.
// 예시 무대(#/_parts/budget)와 테스트(src/test/budgetScenes.test.ts)가 함께 쓴다. 레슨 데이터가 아니므로 글은 자리만 차지하는 예시다
import type { BarsEntity, BoardEntity, BubbleEntity, CardEntity, Entity, IconName, MapEntity, PanelEntity, Role, Scene, StackEntity, StripSegment, Text } from '../engine/types'

const T = (ko: string, en: string): Text => ({ ko, en })
type At = { wide: [number, number]; tall: [number, number] }

// ── 물건(13 ~ 18강의 자리 그대로) ──────────────────────

const phone = (only?: 'wide' | 'tall'): Entity => ({ kind: 'device', label: T('고객', 'Customer'), at: { wide: [-190, 240], tall: [-10, 200] }, ...(only ? { only } : {}) })
const card = ({ icon, label, role, at, only }: { icon: IconName; label: string; role: Role; at: At; only?: 'wide' | 'tall' }): CardEntity => ({
  kind: 'card',
  icon,
  label: T(label, 'Part'),
  role,
  at,
  ...(only ? { only } : {}),
})
const store = ({ label, at }: { label: string; at: At }): Entity => ({ kind: 'store', label: T(label, 'Store'), role: 'data', at })

/** 13·15·18강 띠의 자리. 구간 수는 그 레슨의 띠와 비슷하게 잡는다 */
const seg = (id: string, size: number, role: Role): StripSegment => ({ id, label: T(id, id), size, role })
const window = ({ segs, dense, width }: { segs: StripSegment[]; dense?: true; width?: { wide: number; tall: number } }): Entity => ({
  kind: 'strip',
  tagged: true,
  ...(dense ? { dense } : {}),
  segments: segs,
  ...(width ? { width } : {}),
  at: { wide: [-150, 50], tall: [-160, -10] },
  legendAt: { wide: [8.4, 0.15], tall: [0.12, 0.12] },
})
const TOOL_SEGS = ['notes', 'tools', 'date', 'ask', 'call', 'result', 'answer'].map((id, i) => seg(id, [600, 300, 20, 40, 30, 80, 60][i], (['system', 'system', 'system', 'user', 'model', 'tool', 'model'] as Role[])[i]))
const RAG_SEGS = ['notes', 'chunk1', 'chunk2', 'chunk3', 'ask', 'answer'].map((id, i) => seg(id, [600, 300, 300, 300, 40, 60][i], (['system', 'data', 'data', 'data', 'user', 'model'] as Role[])[i]))

const MODEL_TOOL: At = { wide: [90, 260], tall: [200, 140] }
const MODEL_13: At = { wide: [275, 225], tall: [160, 90] }
const TOOLS_AT: At = { wide: [330, 290], tall: [-30, 170] }

// ── 카드(새 요소의 대역) ──────────────────────────────────

/** 표 카드 한 장. 줄 수와 폭이 계획한 요소의 크기다 */
const panel = ({ title, lines, at, width, only, bars }: { title: string; lines: number; at: At; width?: { wide: number; tall: number }; only?: 'wide' | 'tall'; bars?: boolean }): PanelEntity => ({
  kind: 'panel',
  title: T(title, 'Card'),
  lines: Array.from({ length: lines }, (_, i) => ({
    label: T(`줄 ${i + 1} 이름`, `Row ${i + 1} name`),
    value: T('0.82', '0.82'),
    // 순위 목록의 점수 막대(넓은 배치만)는 줄 아래 막대가 있는 표 줄로 대신한다. 줄 높이 20 + 막대 16 ≈ 계획한 34
    ...(bars ? { split: [0.6, 0.2] as [number, number] } : {}),
  })),
  stackTight: true,
  ...(width ? { width } : { width: { wide: 300, tall: 330 } }),
  at,
  ...(only ? { only } : {}),
})

/** 순위 목록(N3)의 대역: 넓은 배치는 줄 rowsWide개(막대 있음), 좁은 배치는 무대 폭 가득 줄 rowsTall개(막대 없음) */
const list = ({ id, rowsWide, rowsTall, wide, tall, barsWide = true }: { id: string; rowsWide: number; rowsTall: number; wide: [number, number]; tall: [number, number]; barsWide?: boolean }): Record<string, Entity> => ({
  [`${id}W`]: panel({ title: '순위 목록', lines: rowsWide, at: { wide, tall }, bars: barsWide, width: { wide: 260, tall: 400 }, only: 'wide' }),
  [`${id}T`]: panel({ title: '순위 목록', lines: rowsTall, at: { wide, tall }, width: { wide: 260, tall: 400 }, only: 'tall' }),
})

/** 타임라인(N4)의 대역: 줄 rows개 + 가로축 한 줄. 줄 높이 22를 표 줄 20으로 대신한다 */
const timeline = ({ id, rowsWide, rowsTall, wide, tall }: { id: string; rowsWide: number; rowsTall: number; wide: [number, number]; tall: [number, number] }): Record<string, Entity> => ({
  [`${id}W`]: panel({ title: '타임라인', lines: rowsWide + 1, at: { wide, tall }, width: { wide: 300, tall: 400 }, only: 'wide' }),
  [`${id}T`]: panel({ title: '타임라인', lines: rowsTall + 1, at: { wide, tall }, width: { wide: 300, tall: 400 }, only: 'tall' }),
})

/** 문서 카드(N2)의 대역: 말풍선. 좁은 배치는 3줄까지 */
const doc = ({ at, lines = 4, only }: { at: At; lines?: number; only?: 'wide' | 'tall' }): BubbleEntity => ({
  kind: 'bubble',
  from: 'ai',
  name: T('문서', 'Doc'),
  text: T('환불은 받은 날부터 7일 안에 신청하면 됩니다. 단, 신은 흔적이 있으면 받지 않습니다. 교환은 같은 상품의 다른 사이즈로만 됩니다.', 'Refunds can be requested within 7 days of delivery. Worn items are not accepted. Exchanges are for another size of the same item only.'),
  maxLines: { wide: lines, tall: 3 },
  maxWidth: { wide: 260, tall: 330 },
  at,
  ...(only ? { only } : {}),
})

const answer = ({ at, only, tone }: { at: At; only?: 'wide' | 'tall'; tone?: 'bad' }): BubbleEntity => ({
  kind: 'bubble',
  from: 'ai',
  text: T('받은 날부터 7일 안에 신청하시면 환불돼요.', 'You can get a refund if you ask within 7 days of delivery.'),
  maxWidth: { wide: 270, tall: 400 },
  at,
  ...(only ? { only } : {}),
  ...(tone ? { tone } : {}),
})

const board = ({ cells, cols, at, only }: { cells: number; cols: number; at: At; only?: 'wide' | 'tall' }): BoardEntity => ({
  kind: 'board',
  title: T('평가 세트', 'Eval set'),
  slim: 'always',
  cols,
  cells: Array.from({ length: cells }, (_, i) => ({ label: T(String(i + 1), String(i + 1)), result: i % 7 === 3 ? 'made-up' : 'grounded' })),
  names: { grounded: T('통과', 'Pass'), unknown: T('모름', 'Unknown'), 'made-up': T('실패', 'Fail') },
  at,
  ...(only ? { only } : {}),
})

const bins = ({ at, items }: { at: At; items: number }): BarsEntity => ({
  kind: 'bars',
  title: T('실패의 원인', 'Causes'),
  scale: 'whole',
  items: Array.from({ length: items }, (_, i) => ({ label: T(`원인 ${i + 1}`, `Cause ${i + 1}`), p: [0.4, 0.25, 0.15, 0.12, 0.08][i] ?? 0.05 })),
  at,
})

/** 바닥 영역(N6)의 대역: 같은 바닥 크기의 낮은 판(지도). 영역은 판보다 낮지만 맞춤에는 바닥 범위가 든다 */
const zone = ({ size, at, only }: { size: { wide: number; tall: number }; at: At; only?: 'wide' | 'tall' }): MapEntity => ({
  kind: 'map',
  label: T('영역', 'Zone'),
  dots: [],
  domain: { x: [0, 1], y: [0, 1] },
  size,
  at,
  ...(only ? { only } : {}),
})

const stack = ({ label, layers, at, only }: { label: string; layers: number; at: At; only?: 'wide' | 'tall' }): StackEntity => ({ kind: 'stack', label: T(label, 'Model'), layers, at, ...(only ? { only } : {}) })

// ── 장면 ──────────────────────────────────────────────────

const scene = (entities: Record<string, Entity>): Scene => ({ entities, links: {}, flows: [] })

/** 바탕 단계: 15·18강의 도구 무대(띠, 모델, 도구) */
const toolBase = () => scene({ phone: phone('wide'), window: window({ segs: TOOL_SEGS }), model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }), tools: card({ icon: 'tool', label: '도구', role: 'tool', at: TOOLS_AT }) })
/** 휴대폰 없는 도구 무대. 고객이 등장하지 않는 레슨(평가, 인젝션)의 바닥이다 */
const toolFloor = () => scene({ window: window({ segs: TOOL_SEGS }), model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }), tools: card({ icon: 'tool', label: '도구', role: 'tool', at: TOOLS_AT }) })
/** 바탕 단계: 13강의 자료 무대(휴대폰, 띠, 모델) */
const ragBase = () => scene({ phone: phone(), window: window({ segs: RAG_SEGS, width: { wide: 330, tall: 200 } }), model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_13 }) })

export type BudgetSketch = {
  id: string
  /** 대역으로 세운 단계(가장 무거운 단계) */
  step: string
  /** 'first': 1절 스케치 그대로, 'revised': 검토 뒤 고친 스케치 */
  version: 'first' | 'revised'
  scenes: Scene[]
}

/** heavy가 여럿이면 고친 스케치에서 무거운 단계를 여러 단계로 나눈 것이다. 레슨처럼 모든 장면을 함께 맞춘다 */
const sketch = ({ id, step, version = 'first', heavy, base }: { id: string; step: string; version?: 'first' | 'revised'; heavy: Scene | Scene[]; base: Scene }): BudgetSketch => ({
  id,
  step,
  version,
  scenes: [base, ...[heavy].flat()],
})

const RIGHT_TOP: [number, number] = [7.6, 1.7]
const RIGHT_LOW: [number, number] = [7.4, 3.6]
const BOTTOM: [number, number] = [0.12, 9.9]
const ABOVE_BOTTOM: [number, number] = [0.12, 7]

export const BUDGET_SKETCHES: BudgetSketch[] = [
  // 04 ───────────────────────────────────────────────────
  sketch({
    id: 'chunking',
    step: '잘린 조각만 가져와 답이 틀림: 띠, 청크 저장소, 문서 카드, 틀린 답',
    base: ragBase(),
    heavy: scene({
      ...ragBase().entities,
      chunks: store({ label: '청크 저장소', at: TOOLS_AT }),
      doc: doc({ at: { wide: RIGHT_TOP, tall: ABOVE_BOTTOM } }),
      answer: answer({ at: { wide: [7.6, 4.4], tall: BOTTOM }, tone: 'bad' }),
    }),
  }),
  sketch({
    id: 'vector-search',
    step: '가까운 k개: 지도, 질문 점, 순위 목록(넓은 배치 6줄 + 막대, 좁은 배치 5줄)',
    base: scene({ window: window({ segs: RAG_SEGS.slice(0, 2), width: { wide: 178, tall: 128 } }), model: card({ icon: 'model', label: '모델', role: 'model', at: { wide: [206, 93], tall: [-95, -244] } }), map: zone({ size: { wide: 270, tall: 240 }, at: { wide: [113, -289], tall: [0, 0] } }) }),
    heavy: scene({
      window: window({ segs: RAG_SEGS.slice(0, 2), width: { wide: 178, tall: 128 } }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: { wide: [206, 93], tall: [-95, -244] } }),
      map: zone({ size: { wide: 270, tall: 240 }, at: { wide: [113, -289], tall: [0, 0] } }),
      ...list({ id: 'near', rowsWide: 6, rowsTall: 5, wide: [7.6, 1.2], tall: BOTTOM }),
    }),
  }),
  sketch({
    id: 'hybrid-rerank',
    step: '두 목록 → 재순위화한 목록: 검색기 둘, 합치기, 재순위 모델, 목록 셋',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: RAG_SEGS }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
      semantic: card({ icon: 'focus', label: '뜻으로 찾기', role: 'data', at: { wide: [330, 120], tall: [-30, 170] } }),
      keyword: card({ icon: 'search', label: '글자로 찾기', role: 'data', at: { wide: [330, 330], tall: [-30, 330] } }),
      rerank: card({ icon: 'rank', label: '재순위 모델', role: 'data', at: { wide: [190, 450], tall: [200, 330] } }),
      ...list({ id: 'a', rowsWide: 5, rowsTall: 5, wide: [7.6, 0.9], tall: BOTTOM }),
      bW: panel({ title: '순위 목록', lines: 5, at: { wide: [7.6, 3.6], tall: BOTTOM }, width: { wide: 260, tall: 400 }, bars: true, only: 'wide' }),
    }),
  }),
  sketch({
    id: 'hybrid-rerank',
    version: 'revised',
    step: '고친 스케치: 좁은 배치에는 재순위화한 목록 한 장만 두고, 검색기 둘은 카드 하나로 합친다',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: RAG_SEGS }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
      search: card({ icon: 'search', label: '검색 둘', role: 'data', at: TOOLS_AT }),
      ...list({ id: 'a', rowsWide: 5, rowsTall: 5, wide: [7.6, 1.2], tall: BOTTOM, barsWide: false }),
    }),
  }),
  sketch({
    id: 'rag-end-to-end',
    step: '타임라인(병목): 13강 띠, 검색, 저장소, 답 말풍선, 타임라인 넷',
    base: ragBase(),
    heavy: scene({
      ...ragBase().entities,
      search: card({ icon: 'search', label: '검색', role: 'data', at: { wide: [330, 60], tall: [-30, 330] } }),
      chunks: store({ label: '청크 저장소', at: TOOLS_AT }),
      answer: answer({ at: { wide: [7.6, 1.2], tall: ABOVE_BOTTOM } }),
      ...timeline({ id: 'time', rowsWide: 4, rowsTall: 4, wide: [7.4, 3.3], tall: BOTTOM }),
    }),
  }),
  sketch({
    id: 'rag-end-to-end',
    version: 'revised',
    step: '고친 스케치: 타임라인이 나오는 단계에서 답 말풍선은 넓은 배치에만 둔다',
    base: ragBase(),
    heavy: scene({
      ...ragBase().entities,
      chunks: store({ label: '청크 저장소', at: TOOLS_AT }),
      answer: answer({ at: { wide: [7.6, 1.2], tall: ABOVE_BOTTOM }, only: 'wide' }),
      ...timeline({ id: 'time', rowsWide: 4, rowsTall: 4, wide: [7.4, 3.3], tall: BOTTOM }),
    }),
  }),
  // 05 ───────────────────────────────────────────────────
  sketch({
    id: 'structured-output',
    step: '20개 중 3개가 깨짐: 도구 무대, 필드 카드 5줄, 판 20칸',
    base: toolBase(),
    heavy: scene({
      ...toolBase().entities,
      fields: panel({ title: '도구 호출', lines: 5, at: { wide: RIGHT_LOW, tall: ABOVE_BOTTOM } }),
      board: board({ cells: 20, cols: 10, at: { wide: RIGHT_TOP, tall: BOTTOM } }),
    }),
  }),
  sketch({
    id: 'structured-output',
    version: 'revised',
    step: '고친 스케치: 필드 카드는 4줄로 줄이고, 판과 필드 카드를 다른 단계로 나눈다(판 단계는 판만)',
    base: toolBase(),
    heavy: scene({ ...toolBase().entities, fields: panel({ title: '도구 호출', lines: 4, at: { wide: RIGHT_LOW, tall: BOTTOM } }) }),
  }),
  sketch({
    id: 'mcp',
    step: '서버 하나를 펼침: 영역 하나에 도구 셋, 다른 서버는 카드(+ 개수 배지)',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: TOOL_SEGS, dense: true }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
      zone: zone({ size: { wide: 260, tall: 220 }, at: { wide: [300, 160], tall: [-60, 170] } }),
      t1: card({ icon: 'tool', label: '도구', role: 'tool', at: { wide: [320, 180], tall: [-40, 190] } }),
      t2: card({ icon: 'tool', label: '도구', role: 'tool', at: { wide: [440, 300], tall: [60, 290] } }),
      t3: card({ icon: 'tool', label: '도구', role: 'tool', at: { wide: [320, 300], tall: [-40, 290] }, only: 'wide' }),
      s2: card({ icon: 'plug', label: '서버 ×3', role: 'tool', at: { wide: [600, 40], tall: [230, 330] } }),
      note: panel({ title: '설명 토큰', lines: 3, at: { wide: RIGHT_LOW, tall: BOTTOM } }),
    }),
  }),
  sketch({
    id: 'mcp',
    version: 'revised',
    step: '고친 스케치: 서버는 카드 하나 + 개수 배지("도구 ×3"), 영역은 서버 하나를 펼치는 한 단계에만(도구 셋, 표 없음)',
    base: toolBase(),
    heavy: [
      scene({
        window: window({ segs: TOOL_SEGS, dense: true }),
        model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
        s1: card({ icon: 'plug', label: '서버 · 도구 ×3', role: 'tool', at: TOOLS_AT }),
        s2: card({ icon: 'plug', label: '서버 · 도구 ×2', role: 'tool', at: { wide: [330, 60], tall: [100, 300] } }),
        note: panel({ title: '설명 토큰', lines: 3, at: { wide: RIGHT_LOW, tall: BOTTOM } }),
      }),
      scene({
        window: window({ segs: TOOL_SEGS, dense: true }),
        model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
        zone: zone({ size: { wide: 220, tall: 200 }, at: { wide: [300, 180], tall: [-60, 170] } }),
        t1: card({ icon: 'tool', label: '도구', role: 'tool', at: { wide: [315, 195], tall: [-45, 185] } }),
        t2: card({ icon: 'tool', label: '도구', role: 'tool', at: { wide: [405, 300], tall: [50, 270] } }),
        t3: card({ icon: 'tool', label: '도구', role: 'tool', at: { wide: [315, 300], tall: [-45, 270] }, only: 'wide' }),
      }),
    ],
  }),
  sketch({
    id: 'memory-compaction',
    step: '요약 구간 + 메모: 촘촘한 띠(창), 메모 원기둥, 표 3줄',
    base: toolBase(),
    heavy: scene({ ...toolBase().entities, window: window({ segs: TOOL_SEGS.concat(TOOL_SEGS.map((s) => ({ ...s, id: `${s.id}2` }))), dense: true }), memo: store({ label: '메모', at: { wide: [330, 60], tall: [-30, 330] } }), note: panel({ title: '잃은 사실', lines: 3, at: { wide: RIGHT_LOW, tall: BOTTOM } }) }),
  }),
  sketch({
    id: 'delegation-and-pausing',
    step: '나란히 하면 빨라짐: 영역 안 서브 에이전트 넷(좁은 배치는 둘), 상담원, 타임라인',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: TOOL_SEGS, dense: true }),
      model: card({ icon: 'model', label: '메인', role: 'model', at: MODEL_TOOL }),
      zone: zone({ size: { wide: 300, tall: 240 }, at: { wide: [300, 120], tall: [-60, 170] } }),
      w1: card({ icon: 'model', label: '서브', role: 'model', at: { wide: [320, 140], tall: [-40, 190] } }),
      w2: card({ icon: 'model', label: '서브', role: 'model', at: { wide: [460, 140], tall: [80, 190] } }),
      w3: card({ icon: 'model', label: '서브', role: 'model', at: { wide: [320, 280], tall: [-40, 300] }, only: 'wide' }),
      w4: card({ icon: 'model', label: '서브', role: 'model', at: { wide: [460, 280], tall: [80, 300] }, only: 'wide' }),
      staff: card({ icon: 'user', label: '상담원', role: 'system', at: { wide: [200, -140], tall: [100, 300] }, only: 'wide' }),
      ...timeline({ id: 'time', rowsWide: 5, rowsTall: 4, wide: RIGHT_LOW, tall: BOTTOM }),
    }),
  }),
  sketch({
    id: 'delegation-and-pausing',
    version: 'revised',
    step: '고친 스케치: 서브 에이전트는 카드 하나 + 개수 배지(×4), 영역은 서브 에이전트를 펼치는 한 단계에서 넓은 배치에만',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: TOOL_SEGS, dense: true }),
      model: card({ icon: 'model', label: '메인', role: 'model', at: MODEL_TOOL }),
      workers: card({ icon: 'network', label: '서브 ×4', role: 'model', at: TOOLS_AT }),
      ...timeline({ id: 'time', rowsWide: 5, rowsTall: 4, wide: RIGHT_LOW, tall: BOTTOM }),
    }),
  }),
  // 06 ───────────────────────────────────────────────────
  sketch({
    id: 'building-evals',
    step: '유형별 묶음: 대화 기록, 판 20칸(묶음 이름), 문항 카드 4줄',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: TOOL_SEGS }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
      record: store({ label: '대화 기록', at: TOOLS_AT }),
      // 묶음 이름 줄(N9 groups)은 판 위의 한 줄(18)이다. 대역에서는 칸 한 줄을 더해 잰다
      board: board({ cells: 30, cols: 10, at: { wide: RIGHT_TOP, tall: BOTTOM } }),
      item: panel({ title: '문항 하나', lines: 4, at: { wide: RIGHT_LOW, tall: ABOVE_BOTTOM } }),
    }),
  }),
  sketch({
    id: 'building-evals',
    version: 'revised',
    step: '고친 스케치: 판(묶음 이름, 30칸) 단계와 문항 카드 단계를 나눈다',
    base: scene({ window: window({ segs: TOOL_SEGS }), model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }), record: store({ label: '대화 기록', at: TOOLS_AT }) }),
    heavy: [
      scene({
        window: window({ segs: TOOL_SEGS }),
        model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
        record: store({ label: '대화 기록', at: TOOLS_AT }),
        board: board({ cells: 30, cols: 10, at: { wide: RIGHT_TOP, tall: BOTTOM } }),
      }),
      scene({
        window: window({ segs: TOOL_SEGS }),
        model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
        record: store({ label: '대화 기록', at: TOOLS_AT }),
        // 레슨의 맞춤은 모든 단계의 카드 자리를 함께 피하므로, 단계마다 자리를 옮기면 그림이 작아진다. 그래서 판과 같은 카드 자리에 둔다
        item: panel({ title: '문항 하나', lines: 4, at: { wide: RIGHT_TOP, tall: BOTTOM } }),
      }),
    ],
  }),
  sketch({
    id: 'grading',
    step: '채점자 셋의 결과가 갈리는 칸: 답, 채점자 셋, 판 3줄 × 20칸(좁은 배치는 10칸씩 여섯 줄)',
    base: toolBase(),
    heavy: scene({
      model: card({ icon: 'model', label: '모델 채점', role: 'model', at: MODEL_TOOL }),
      rule: card({ icon: 'kept', label: '규칙', role: 'system', at: { wide: [-120, 120], tall: [-160, 40] } }),
      staff: card({ icon: 'user', label: '사람', role: 'system', at: TOOLS_AT }),
      answer: answer({ at: { wide: [0.2, 4.4], tall: ABOVE_BOTTOM } }),
      board: board({ cells: 60, cols: 10, at: { wide: RIGHT_TOP, tall: BOTTOM } }),
    }),
  }),
  sketch({
    id: 'grading',
    version: 'revised',
    step: '고친 스케치: 답 10개 × 채점자 셋 = 30칸(줄마다 10칸, 줄 이름 열), 판이 있는 단계에는 답 말풍선을 두지 않는다',
    base: toolBase(),
    heavy: [
      scene({
        model: card({ icon: 'model', label: '모델 채점', role: 'model', at: MODEL_TOOL }),
        rule: card({ icon: 'kept', label: '규칙', role: 'system', at: { wide: [-160, 60], tall: [-160, 40] } }),
        staff: card({ icon: 'user', label: '사람', role: 'system', at: TOOLS_AT }),
        board: board({ cells: 30, cols: 10, at: { wide: RIGHT_TOP, tall: BOTTOM } }),
      }),
      scene({
        model: card({ icon: 'model', label: '모델 채점', role: 'model', at: MODEL_TOOL }),
        rule: card({ icon: 'kept', label: '규칙', role: 'system', at: { wide: [-160, 60], tall: [-160, 40] } }),
        staff: card({ icon: 'user', label: '사람', role: 'system', at: TOOLS_AT }),
        answer: answer({ at: { wide: RIGHT_TOP, tall: BOTTOM } }),
      }),
    ],
  }),
  sketch({
    id: 'regressions',
    step: '판 둘(이전·이후), 원인 막대 다섯, 실패 하나의 문서 카드',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: TOOL_SEGS }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
      before: board({ cells: 20, cols: 10, at: { wide: RIGHT_TOP, tall: ABOVE_BOTTOM } }),
      after: board({ cells: 20, cols: 10, at: { wide: [7.6, 3.2], tall: BOTTOM } }),
      bins: bins({ at: { wide: [0.2, 4.2], tall: BOTTOM }, items: 5 }),
      doc: doc({ at: { wide: [3.8, 4.6], tall: BOTTOM }, only: 'wide' }),
    }),
  }),
  sketch({
    id: 'regressions',
    version: 'revised',
    step: '고친 스케치: "이후" 판 하나에 앞 결과(was)를 모서리에 표시하고, 원인 막대와 문서 카드는 다른 단계에 둔다',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: TOOL_SEGS }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
      after: board({ cells: 20, cols: 10, at: { wide: RIGHT_TOP, tall: BOTTOM } }),
      bins: bins({ at: { wide: RIGHT_LOW, tall: BOTTOM }, items: 5 }),
    }),
  }),
  // 07 ───────────────────────────────────────────────────
  sketch({
    id: 'napkin-math',
    step: '한 달 비용: 고객 무리, 띠, 모델, 계산 카드 5줄',
    base: ragBase(),
    heavy: scene({ ...ragBase().entities, calc: panel({ title: '계산', lines: 5, at: { wide: [0.2, 3.9], tall: BOTTOM } }) }),
  }),
  sketch({
    id: 'streaming',
    step: '스트리밍: 휴대폰 둘, 모델, 말풍선 둘, 타임라인 두 줄',
    base: scene({ phoneA: { kind: 'device', label: T('고객 A', 'A'), at: { wide: [-40, 230], tall: [-150, 166] } }, phoneB: { kind: 'device', label: T('고객 B', 'B'), at: { wide: [170, 540], tall: [100, 296] } }, model: card({ icon: 'model', label: '모델', role: 'model', at: { wide: [250, 250], tall: [162, 86] } }) }),
    heavy: scene({
      phoneA: { kind: 'device', label: T('고객 A', 'A'), at: { wide: [-40, 230], tall: [-150, 166] } },
      phoneB: { kind: 'device', label: T('고객 B', 'B'), at: { wide: [170, 540], tall: [100, 296] } },
      model: card({ icon: 'model', label: '모델', role: 'model', at: { wide: [250, 250], tall: [162, 86] } }),
      a: answer({ at: { wide: [0.2, 4.4], tall: ABOVE_BOTTOM } }),
      b: answer({ at: { wide: [7.6, 0.4], tall: [3, 7] } }),
      ...timeline({ id: 'time', rowsWide: 2, rowsTall: 2, wide: [7.4, 3.6], tall: BOTTOM }),
    }),
  }),
  sketch({
    id: 'prompt-cache',
    step: '두 번째 요청: 도구 무대 띠, 캐시 원기둥, 표 3줄',
    base: toolBase(),
    heavy: scene({ ...toolBase().entities, cache: store({ label: '캐시', at: { wide: [330, 60], tall: [-30, 330] } }), panel: panel({ title: '입력', lines: 3, at: { wide: RIGHT_LOW, tall: BOTTOM } }) }),
  }),
  sketch({
    id: 'choosing-models',
    step: '라우터: 고객 무리, 라우터, 층 기둥 둘, 판 20칸',
    base: ragBase(),
    heavy: scene({
      phone: phone(),
      router: card({ icon: 'signpost', label: '라우터', role: 'system', at: { wide: [80, 260], tall: [100, 160] } }),
      small: stack({ label: '작은 모델', layers: 4, at: { wide: [340, 120], tall: [-60, -40] } }),
      big: stack({ label: '큰 모델', layers: 10, at: { wide: [340, 380], tall: [200, -40] } }),
      board: board({ cells: 20, cols: 10, at: { wide: RIGHT_TOP, tall: BOTTOM } }),
    }),
  }),
  sketch({
    id: 'choosing-models',
    version: 'revised',
    step: '고친 스케치: 좁은 배치는 층 기둥 대신 모델 카드 둘, 고객 무리는 넓은 배치에만(좁은 배치는 라우터의 개수 배지 "×5,000/일")',
    // 레슨에서는 단계 사이에 물건 자리를 옮기지 않으므로 바탕 단계도 같은 바닥(라우터, 모델 둘)을 쓴다
    base: scene({
      phone: phone('wide'),
      router: card({ icon: 'signpost', label: '라우터', role: 'system', at: { wide: [80, 260], tall: [100, 160] } }),
      small: stack({ label: '작은 모델', layers: 4, at: { wide: [340, 120], tall: [-60, -40] }, only: 'wide' }),
      big: stack({ label: '큰 모델', layers: 10, at: { wide: [340, 380], tall: [200, -40] }, only: 'wide' }),
      smallT: card({ icon: 'model', label: '작은 모델', role: 'model', at: { wide: [340, 120], tall: [-60, -40] }, only: 'tall' }),
      bigT: card({ icon: 'model', label: '큰 모델', role: 'model', at: { wide: [340, 380], tall: [200, -40] }, only: 'tall' }),
    }),
    heavy: scene({
      phone: phone('wide'),
      router: card({ icon: 'signpost', label: '라우터', role: 'system', at: { wide: [80, 260], tall: [100, 160] } }),
      small: stack({ label: '작은 모델', layers: 4, at: { wide: [340, 120], tall: [-60, -40] }, only: 'wide' }),
      big: stack({ label: '큰 모델', layers: 10, at: { wide: [340, 380], tall: [200, -40] }, only: 'wide' }),
      smallT: card({ icon: 'model', label: '작은 모델', role: 'model', at: { wide: [340, 120], tall: [-60, -40] }, only: 'tall' }),
      bigT: card({ icon: 'model', label: '큰 모델', role: 'model', at: { wide: [340, 380], tall: [200, -40] }, only: 'tall' }),
      board: board({ cells: 20, cols: 10, at: { wide: RIGHT_TOP, tall: BOTTOM } }),
    }),
  }),
  sketch({
    id: 'limits-retries-observability',
    step: '요청 하나의 기록: 고객 무리, 한도 검사, 모델, 대체 모델, 타임라인(넓은 배치 6, 좁은 배치 4)',
    base: ragBase(),
    heavy: scene({
      phone: phone(),
      gate: card({ icon: 'gate', label: '한도', role: 'system', at: { wide: [60, 60], tall: [-160, -10] } }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_13 }),
      backup: card({ icon: 'model', label: '대체 모델', role: 'model', at: TOOLS_AT }),
      ...timeline({ id: 'trace', rowsWide: 6, rowsTall: 4, wide: RIGHT_LOW, tall: BOTTOM }),
    }),
  }),
  // 08 ───────────────────────────────────────────────────
  sketch({
    id: 'prompt-injection',
    step: '시도 20번: 18강 무대, 숨은 지시 덮개가 있는 띠, 문서 카드, 판 20칸',
    base: toolBase(),
    heavy: scene({
      ...toolBase().entities,
      window: window({ segs: TOOL_SEGS, dense: true }),
      staff: card({ icon: 'user', label: '상담원', role: 'system', at: { wide: [200, -140], tall: [100, 300] }, only: 'wide' }),
      doc: doc({ at: { wide: RIGHT_TOP, tall: ABOVE_BOTTOM }, lines: 3 }),
      board: board({ cells: 20, cols: 10, at: { wide: [7.6, 3.6], tall: BOTTOM } }),
    }),
  }),
  sketch({
    id: 'prompt-injection',
    version: 'revised',
    step: '고친 스케치: 숨은 지시는 후기에서 오므로 고객 휴대폰을 두지 않는다. 상담원이 있는 단계는 표 3줄, 판 20칸과 문서 카드는 다른 단계의 같은 자리',
    base: toolFloor(),
    heavy: [
      scene({
        ...toolFloor().entities,
        window: window({ segs: TOOL_SEGS, dense: true }),
        staff: card({ icon: 'user', label: '상담원', role: 'system', at: { wide: [200, -140], tall: [100, 300] }, only: 'wide' }),
        panel: panel({ title: '시도 20번', lines: 3, at: { wide: RIGHT_LOW, tall: BOTTOM } }),
      }),
      scene({ ...toolFloor().entities, window: window({ segs: TOOL_SEGS, dense: true }), board: board({ cells: 20, cols: 10, at: { wide: RIGHT_LOW, tall: BOTTOM } }) }),
      scene({ ...toolFloor().entities, window: window({ segs: TOOL_SEGS, dense: true }), doc: doc({ at: { wide: RIGHT_LOW, tall: BOTTOM }, lines: 3 }) }),
    ],
  }),
  sketch({
    id: 'guardrails-permissions',
    step: '권한 범위: 영역, 도구 셋, 검사 둘, 확인 단계, 권한 표 5줄',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: TOOL_SEGS, dense: true }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
      zone: zone({ size: { wide: 260, tall: 220 }, at: { wide: [300, 160], tall: [-60, 170] } }),
      t1: card({ icon: 'tool', label: '조회', role: 'tool', at: { wide: [320, 180], tall: [-40, 190] } }),
      t2: card({ icon: 'tool', label: '반품', role: 'tool', at: { wide: [440, 300], tall: [60, 290] } }),
      inCheck: card({ icon: 'shield', label: '들어오는 글', role: 'system', at: { wide: [-120, 300], tall: [-160, 330] }, only: 'wide' }),
      outCheck: card({ icon: 'shield', label: '출력 검사', role: 'system', at: { wide: [600, 40], tall: [230, 330] }, only: 'wide' }),
      staff: card({ icon: 'user', label: '상담원', role: 'system', at: { wide: [200, -140], tall: [100, 300] }, only: 'wide' }),
      table: panel({ title: '권한', lines: 5, at: { wide: RIGHT_LOW, tall: BOTTOM } }),
    }),
  }),
  sketch({
    id: 'guardrails-permissions',
    version: 'revised',
    step: '고친 스케치: 영역은 권한 범위를 처음 보이는 한 단계에만, 권한 표는 4줄(다섯째는 설명 칸의 표)',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: TOOL_SEGS, dense: true }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
      zone: zone({ size: { wide: 260, tall: 200 }, at: { wide: [300, 160], tall: [-60, 170] } }),
      t1: card({ icon: 'tool', label: '조회', role: 'tool', at: { wide: [320, 180], tall: [-40, 190] } }),
      t2: card({ icon: 'tool', label: '반품', role: 'tool', at: { wide: [440, 300], tall: [60, 290] } }),
      table: panel({ title: '권한', lines: 4, at: { wide: RIGHT_LOW, tall: BOTTOM } }),
    }),
  }),
  // 09 ───────────────────────────────────────────────────
  sketch({
    id: 'support-bot',
    step: '영역 셋(검색, 도구, 상담원 연결): 09 시스템 설계 레슨 가운데 가장 넓은 그림',
    base: toolBase(),
    heavy: scene({
      window: window({ segs: TOOL_SEGS }),
      model: card({ icon: 'model', label: '모델', role: 'model', at: MODEL_TOOL }),
      zA: zone({ size: { wide: 180, tall: 150 }, at: { wide: [320, -80], tall: [-60, 170] } }),
      zB: zone({ size: { wide: 180, tall: 150 }, at: { wide: [320, 180], tall: [140, 170] } }),
      zC: zone({ size: { wide: 180, tall: 150 }, at: { wide: [80, 460], tall: [-60, 360] }, only: 'wide' }),
      chunks: store({ label: '청크', at: { wide: [340, -60], tall: [-40, 190] } }),
      tools: card({ icon: 'tool', label: '도구', role: 'tool', at: { wide: [340, 200], tall: [160, 190] } }),
      staff: card({ icon: 'user', label: '상담원', role: 'system', at: { wide: [100, 480], tall: [-40, 380] }, only: 'wide' }),
      ...list({ id: 'parts', rowsWide: 5, rowsTall: 4, wide: RIGHT_LOW, tall: BOTTOM, barsWide: false }),
    }),
  }),
]
