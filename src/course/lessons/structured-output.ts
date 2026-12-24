// 23강: 구조화 출력(개발자 과정, 도구와 에이전트 모듈의 셋째). 설계는 docs/lessons/23-structured-output.md(이야기, 숫자, 장면, 10단계), 글은 docs/writing.md 7.20 ~ 7.25절.
// 사이즈 교환 문의가 하루 20개 온다. 모델이 교환 신청서를 쓰고 챗봇이 주문 시스템에 넣는다. 말로 부탁한 형식은 20개 가운데 3개가 깨지고,
// 스키마를 강제하면 형식은 깨지지 않지만 값이 둘 틀린다. 값은 주문 시스템이 검사하고, 틀리면 챗봇이 재시도한다(그만큼 왕복이 하나 는다). 받은 글에 없는 값은 "모름"으로 받는다.
// 숫자는 예시다. 토큰 수, 읽는 양, 기다림, 판의 칸, 칩의 값은 lib/structured.ts에서 계산한다.
// 무대는 15강의 도구 장면(띠, 모델, 도구 자리)에서 휴대폰을 빼고, 도구 상자 자리에 주문 시스템을 세운다
import type { BoardEntity, BoardResult, BubbleEntity, CardEntity, Flow, Link, PanelEntity, PanelLine, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import { fmt, packetsOf, s1, strip, T } from '../lib'
import {
  boardOf,
  BROKEN_4,
  CHECK_S,
  CHECK_TEXT,
  FORM,
  filedOf,
  MAX_RETRIES,
  MESSAGES,
  PROSE,
  readsOf,
  REQUESTS,
  retriesOf,
  type StructStage,
  stripTotalOf,
  TOKENS,
  waitOf,
  wrongOf,
} from '../lib/structured'
import { burst, emptyBot, fillLink, model, panel, readCount, readLink, resultLinkTo, runLinkTo, secs, tag, TOOL_AT, WINDOW_NAME, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

const TK = TOKENS
const AT = TOOL_AT

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'structured-output', track: 'builder' })!
const NEXT_MODULE = MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id))!
const AGENT = lessonMeta('what-is-an-agent')!

// ── 이름 ──────────────────────────────────────────────────

const SYSTEM = T('주문 시스템', 'Order system')
export const SEG_LABEL = {
  notes: T('쇼핑몰 안내', 'Shop notes'),
  ask: T('지시', 'Instruction'),
  format: T('말로 쓴 형식', 'Format in words'),
  schema: T('스키마', 'Schema'),
  message: T('교환 문의', 'Request'),
  prose: T('정리한 글', 'Summary'),
  form: T('신청서', 'Form'),
  check: T('검사 결과', 'Check result'),
  form2: T('다시 쓴 신청서', 'Form again'),
}
/** 판의 결과 이름(설계 3절) */
export const RESULT_NAME: Partial<Record<BoardResult, Text>> = {
  grounded: T('맞음', 'Right'),
  off: T('형식이 다름', 'Wrong format'),
  'made-up': T('값이 틀림', 'Wrong value'),
  unknown: T('넣지 못함', 'Not filed'),
}
export const SCHEMA_LABEL = T('스키마 강제', 'Schema')
const ON_OFF = (on: boolean) => T(on ? '켬' : '끔', on ? 'on' : 'off')

// ── 지표 ──────────────────────────────────────────────────
// 넣은 신청서, 틀린 값, 재시도(설계 4절). 틀린 값은 6단계에서 처음 세므로 그 앞 단계의 칩은 "—"이다

type Tone = 'good' | 'bad'
type ChipTones = Partial<Record<'filed' | 'wrong' | 'retries', Tone>>
const chips = ({ stage, wrong = true, tones = {} }: { stage?: StructStage; wrong?: boolean; tones?: ChipTones }): Metrics => {
  if (!stage) return { filed: null, wrong: null, retries: null }
  const f = filedOf({ stage })
  const w = wrongOf({ stage })
  const r = retriesOf({ stage })
  const t = (k: keyof ChipTones) => (tones[k] ? { tone: tones[k] } : {})
  return {
    filed: { value: `${f} / ${REQUESTS}`, ...t('filed') },
    wrong: wrong ? { value: T(`${w}개`, `${w}`), ...t('wrong') } : null,
    retries: { value: T(`${r}번`, `${r}`), ...t('retries') },
  }
}

// ── 띠 ────────────────────────────────────────────────────
// 15강의 이름표 띠: 설정 부분(안내, 지시, 말로 쓴 형식 또는 스키마), 고객 부분(교환 문의), 챗봇 부분(정리한 글 또는 신청서).
// 7, 8단계는 검사 결과 부분(주황 이름표)과 다시 쓴 신청서가 붙는다. 지시, 형식, 스키마는 설정과 같은 역할이라 15강의 도구 설명처럼 옅게 칠한다.
// 쇼핑몰 안내 구간의 바닥 길이는 모든 단계, 값, 언어에서 같다(anchor)

export const PER_TOKEN = { wide: 0.6, tall: 0.4 }
const NOTES_LENGTH = { wide: TK.notes * PER_TOKEN.wide, tall: TK.notes * PER_TOKEN.tall }

/** 흐름 id(단계마다 다른 접미사를 붙여서, 단계를 넘기면 처음부터 다시 흐른다) */
const idsOf = (key: string) => ({
  read: `read-${key}`,
  fill: `fill-${key}`,
  file: `file-${key}`,
  check: `check-${key}`,
  read2: `read2-${key}`,
  fill2: `fill2-${key}`,
  file2: `file2-${key}`,
})

/** written: 챗봇 부분까지 찼는가. fill: 채우는 흐름 id(없으면 다 찬 상태) */
const windowStrip = ({ stage, written = true, key }: { stage: StructStage; written?: boolean; key?: string }): StripEntity => {
  const ids = key ? idsOf(key) : undefined
  const fillOf = (flow: string | undefined, n: number) => (flow ? { fill: { flow, pieces: packetsOf(n) } } : {})
  const light = { role: 'system' as const, tone: 'light' as const }
  const setup: StripSegment[] = [
    tag('setup', 'system'),
    { id: 'notes', label: SEG_LABEL.notes, size: TK.notes, role: 'system' },
    { id: 'ask', label: SEG_LABEL.ask, size: TK.ask, ...light },
    ...(stage === 'words' ? [{ id: 'format', label: SEG_LABEL.format, size: TK.format, ...light, fadeIn: true } as StripSegment] : []),
    ...(stage !== 'prose' && stage !== 'words' ? [{ id: 'schema', label: SEG_LABEL.schema, size: TK.schema, ...light, fadeIn: true } as StripSegment] : []),
  ]
  const customer: StripSegment[] = [tag('customer', 'user'), { id: 'message', label: SEG_LABEL.message, size: TK.message, role: 'user' }]
  const prose = stage === 'prose'
  const written1: StripSegment = prose
    ? { id: 'prose', label: SEG_LABEL.prose, size: TK.prose, role: 'model', fadeIn: true, ...fillOf(ids?.fill, TK.prose) }
    : { id: 'form', label: SEG_LABEL.form, size: TK.form, role: 'model', fadeIn: true, ...fillOf(ids?.fill, TK.form) }
  const bot: StripSegment[] = [tag('chatbot', 'model'), written ? written1 : emptyBot('next')]
  const tail: StripSegment[] =
    stage === 'checked'
      ? [
          tag('check', 'tool'),
          { id: 'check', label: SEG_LABEL.check, size: TK.check, role: 'tool', fadeIn: true, ...fillOf(ids?.check, TK.check) },
          tag('chatbot2', 'model'),
          { id: 'form2', label: SEG_LABEL.form2, size: TK.form, role: 'model', fadeIn: true, ...fillOf(ids?.fill2, TK.form) },
        ]
      : []
  return {
    ...strip({ name: WINDOW_NAME, segments: [...setup, ...customer, ...bot, ...tail], at: AT.window, legendAt: AT.legend, unit: T('토큰', ' tokens') }),
    tagged: true,
    anchor: { id: 'notes', length: NOTES_LENGTH },
  }
}

// ── 물건, 카드 ────────────────────────────────────────────

/** 15강 도구 상자 자리에 선 주문 시스템 */
const system: CardEntity = { kind: 'card', icon: 'store', label: SYSTEM, role: 'tool', at: AT.tools }
const floor = { model, system }

/** 문서 카드(1, 3단계): 모델이 쓴 글 */
const docCard = ({ name, text, mono, marks }: { name: Text; text: Text; mono?: true; marks?: Text[] }): BubbleEntity => ({
  kind: 'bubble',
  look: 'doc',
  name,
  text,
  maxWidth: { wide: 260, tall: 330 },
  maxLines: { wide: 5, tall: 5 },
  at: AT.panel,
  ...(mono ? { mono } : {}),
  ...(marks ? { marks: marks.map((m) => ({ text: m, tone: 'bad' as const })) } : {}),
})

const BOARD_TITLE = T(`교환 문의 ${REQUESTS}개`, `${REQUESTS} exchange requests`)
/** 판: 칸 20개(열 칸씩 두 줄, 14강과 같은 모양). 결과 이름은 그 단계에 나오는 것만 */
const board = ({ stage }: { stage: StructStage }): BoardEntity => {
  const cells = boardOf({ stage })
  const results = (['grounded', 'off', 'made-up', 'unknown'] as BoardResult[]).filter((r) => r === 'grounded' || cells.includes(r))
  return {
    kind: 'board',
    title: BOARD_TITLE,
    cells: cells.map((result, i) => ({ label: T(`${i + 1}`, `${i + 1}`), result })),
    results,
    names: Object.fromEntries(results.map((r) => [r, RESULT_NAME[r]!])),
    slim: 'always',
    cols: 10,
    at: AT.panel,
  }
}

/** 필드 카드(N8): 필드 이름은 고정폭, 값은 옅은 입력칸 안 */
const field = ({ name, value, status }: { name: string; value: Text; status?: BoardResult }): PanelLine => ({
  label: T(name, name),
  value,
  mono: true,
  word: true,
  ...(status ? { status } : {}),
})
const fieldCard = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), form: true })
const v = (s: string) => T(s, s)
/** 본문 안의 필드 이름을 <code>로 */
const code = (s: string) => s.replace(/(order_id|size_now|size_new)/g, '<code>$1</code>')

/** 4단계: 스키마 */
const schemaCard = fieldCard({ title: T('스키마 · 교환 신청서', 'Schema · Exchange form'), lines: FORM.fields.map((f) => field({ name: f.name, value: f.kind })) })
/** 6단계: 14번 신청서(두 사이즈가 서로 바뀜) */
const form14 = fieldCard({
  title: T('14번 신청서', 'Form #14'),
  lines: [
    field({ name: 'order_id', value: v(FORM.r14.order_id), status: 'grounded' }),
    field({ name: 'item', value: FORM.item, status: 'grounded' }),
    field({ name: 'size_now', value: v(FORM.r14.wrong.size_now), status: 'made-up' }),
    field({ name: 'size_new', value: v(FORM.r14.wrong.size_new), status: 'made-up' }),
  ],
})
/** 9단계: 12번 신청서(주문 번호가 "모름") */
const UNKNOWN = T('모름', 'unknown')
const form12 = fieldCard({
  title: T('12번 신청서', 'Form #12'),
  lines: [
    field({ name: 'order_id', value: UNKNOWN, status: 'unknown' }),
    field({ name: 'item', value: FORM.item, status: 'grounded' }),
    field({ name: 'size_now', value: v(FORM.r12.size_now), status: 'grounded' }),
    field({ name: 'size_new', value: v(FORM.r12.size_new), status: 'grounded' }),
  ],
})

const WAIT = { prose: waitOf({ retries: 0, prose: true }), one: waitOf({ retries: 0 }), retry1: waitOf({ retries: 1 }), retry2: waitOf({ retries: 2 }) }
const READS = readsOf({ retries: MAX_RETRIES })
/** 하루 재시도 3번(14번 한 번, 12번 두 번) 때문에 늘어난 읽는 양 */
const EXTRA_READ = READS[1] + READS[1] + READS[2]

/** 8단계: 14번에 든 시간(N8 계산 줄) */
const timeCard: PanelEntity = {
  ...panel({
    title: T('14번에 든 시간', 'Time for #14'),
    lines: [
      { label: T('첫 왕복', 'First round trip'), value: secs(WAIT.one), word: true },
      { label: T('검사', 'Check'), value: secs(CHECK_S), word: true, op: '+' },
      { label: T('재시도', 'Retry'), value: secs(WAIT.retry1 - WAIT.one), word: true, op: '+' },
      { label: T('전체', 'Total'), value: secs(WAIT.retry1), word: true, op: '=', strong: true },
    ],
  }),
}

/** 10단계 요약표 */
const recap = panel({
  title: T('구조화 출력', 'Structured output'),
  lines: [
    word(T('말로 부탁', 'Words only'), T('20개 중 3개 깨짐', '3 of 20 broken')),
    word(T('스키마 강제', 'Schema'), T('20개 중 0개 깨짐', '0 of 20 broken'), true),
    word(T('검사 · 재시도', 'Check and retry'), T('틀린 값 0개, 왕복 하나 더', '0 wrong, one more trip'), true),
    word(T('모름 허용', 'Allow unknown'), T('받은 글에 없는 값', 'Values not in the input')),
  ],
  width: { wide: 330, tall: 330 },
})

// ── 선 ────────────────────────────────────────────────────

/** 모델이 챗봇 부분을 이어 쓴다: 정리한 글, 신청서, 다시 쓴 신청서 */
const fill = (segment: string) => fillLink({ segment, from: { roof: 0.6, across: 0.25 }, label: T('이어 쓰기', 'continues'), shortLabel: T('쓰기', 'writes') })
const writeAgain = fillLink({ segment: 'form2', from: { roof: 0.85, across: 0.7 }, label: T('다시 쓰기', 'rewrites'), shortLabel: T('쓰기', 'writes') })
const SIDE = { run: 0.15, result: 0.45 }
/** 챗봇이 신청서를 주문 시스템에 넣는다: 신청서 구간 → 주문 시스템(15강 실행 선의 자리) */
const fileLink = (segment: string): Link => ({ ...runLinkTo({ segment, side: SIDE }), to: 'system', label: T('넣기', 'file') })
/** 다시 쓴 신청서를 넣는 선은 같은 일을 두 번째로 하는 것이라 이름이 없다 */
const file2Link: Link = { ...runLinkTo({ segment: 'form2', side: { run: 0.7, result: 0.9 }, at: 0.5 }), to: 'system', label: undefined }
/** 주문 시스템이 돌려준 검사 결과: 주문 시스템 → 검사 결과 구간(15강 도구 결과 선의 자리) */
const checkLink: Link = { ...resultLinkTo({ segment: 'check', side: SIDE }), from: 'system', label: T('검사 결과', 'check result'), shortLabel: T('결과', 'result') }

// ── 흐름 ──────────────────────────────────────────────────

/** 넣기 묶음의 패킷 간격: 20개가 한 줄로 흐르되 하나하나가 보이게 한다 */
const FILE_GAP = 14

/** 한 번 읽고 쓰는 흐름. file: 넣기 묶음(개수, 실패) */
const tripOf = ({ key, written, file }: { key: string; written: number; file?: { count: number; failAt?: number[] } }): Flow[] => {
  const id = idsOf(key)
  const flows: Flow[] = [
    burst({ id: id.read, route: 'read', kind: 'prompt', count: readCount(READS[0]), gap: 6 }),
    burst({ id: id.fill, route: 'fill', kind: 'token', count: packetsOf(written), after: id.read }),
  ]
  if (file)
    flows.push({
      ...burst({ id: id.file, route: 'file', kind: 'call', count: file.count, after: id.fill, gap: FILE_GAP }),
      ...(file.failAt ? { failAt: file.failAt, failBounce: true as const } : {}),
    })
  return flows
}

/** 7, 8단계: 14번 하나(넣기 실패 → 검사 결과 → 다시 읽기 → 다시 쓰기 → 넣기 통과) */
const retryFlows = (key: string): Flow[] => {
  const id = idsOf(key)
  return [
    ...tripOf({ key, written: TK.form, file: { count: 1, failAt: [0] } }),
    burst({ id: id.check, route: 'check', kind: 'result', count: packetsOf(TK.check), after: id.file }),
    burst({ id: id.read2, route: 'read', kind: 'prompt', count: readCount(READS[1]), gap: 6, after: id.check }),
    burst({ id: id.fill2, route: 'writeAgain', kind: 'token', count: packetsOf(TK.form), after: id.read2 }),
    burst({ id: id.file2, route: 'file2', kind: 'call', count: 1, after: id.fill2 }),
  ]
}

const links = ({ written = 'form', file = true, retry = false }: { written?: 'form' | 'prose'; file?: boolean; retry?: boolean }): Record<string, Link> => ({
  read: readLink,
  ...(file ? { file: fileLink(written) } : {}),
  ...(retry ? { check: checkLink, file2: file2Link } : {}),
  // 화살촉이 덮이지 않도록 쓰기 선은 넣기, 검사 결과 선 뒤에 넣는다(15강과 같다. 넣은 순서대로 그린다)
  ...(retry ? { writeAgain } : {}),
  fill: fill(written),
})

/** 넣기가 실패하는 순번: 판의 형식이 다름 칸(4, 9, 17번 → 0부터 세면 3, 8, 16) */
const failAtOf = (stage: StructStage) =>
  boardOf({ stage })
    .map((r, i) => (r === 'off' ? i : -1))
    .filter((i) => i >= 0)

// ── 5단계: 스키마 강제 끔, 켬 ─────────────────────────────

export const schemaView = (value: ControlValue) => {
  const on = value !== false
  const stage: StructStage = on ? 'schema' : 'words'
  const key = `s5-${on ? 'on' : 'off'}`
  const scene: Scene = {
    entities: { window: windowStrip({ stage, key }), ...floor, board: board({ stage }) },
    links: links({}),
    flows: tripOf({ key, written: TK.form, file: { count: REQUESTS, ...(on ? {} : { failAt: failAtOf('words') }) } }),
  }
  const n = filedOf({ stage })
  const announce = T(`스키마 강제 ${ON_OFF(on).ko}. 넣은 신청서 ${n} / ${REQUESTS}.`, `Schema ${ON_OFF(on).en}. ${n} of ${REQUESTS} forms filed.`)
  return { scene, metrics: chips({ stage, wrong: false, tones: on ? { filed: 'good' } : {} }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const TOTAL = {
  prose: stripTotalOf({ stage: 'prose' }),
  words: stripTotalOf({ stage: 'words' }),
  schema: stripTotalOf({ stage: 'schema' }),
  checked: stripTotalOf({ stage: 'checked' }),
}
const BROKEN = failAtOf('words').map((i) => i + 1)
const brokenList = T(BROKEN.join(', '), BROKEN.join(', '))

const steps: Step[] = [
  {
    short: T('교환 문의', 'Exchange request'),
    chapter: 'problem',
    title: T('모델이 정리한 글을 주문 시스템이 읽지 못해요', "The order system can't read the model's summary"),
    body: [
      T(
        `다시 그 쇼핑몰이에요. 사이즈를 바꿔 달라는 교환 문의가 하루 ${REQUESTS}개쯤 오고, 지금은 상담원이 하나씩 읽고 주문 시스템에 교환 신청을 넣어요. 우리는 모델이 문의를 교환 신청서로 정리하고, 챗봇이 그 신청서를 주문 시스템에 바로 넣게 하려 해요. 신청서는 상담원이 승인하기 전의 신청이에요.`,
        `Back to the same online shop. About ${REQUESTS} requests a day ask to swap a size, and right now a support agent reads each one and files an exchange in the order system. We want the model to turn each request into an exchange form, and the chatbot to file that form in the order system directly. A form is only a request until an agent approves it.`,
      ),
      T(
        `먼저 지시 한 줄, <b>"교환 문의를 정리해 줘요"</b>만 줬어요. 모델은 사람에게 말하듯 한 문장으로 정리했어요. 주문 시스템은 정해진 형식의 글만 읽는 프로그램이라, 이 문장에서 주문 번호와 사이즈를 꺼내지 못했어요. 그림에서는 넣기 선을 따라가던 글이 빨간 마름모가 되어 튕겨 돌아와요.`,
        `First we gave one line of instruction, <b>"Summarize the exchange request."</b> The model wrote one sentence, the way you'd tell a person. The order system is a program that reads only text in a set shape, so it couldn't pull the order number and sizes out of that sentence. The text on the file line bounces back as a red diamond.`,
      ),
      T(
        `그림의 띠는 모델이 받는 글이고, 모두 ${TOTAL.prose}토큰이에요. 칩 세 개는 하루에 오는 문의 ${REQUESTS}개를 기준으로 센 값이에요. 숫자는 모두 설명을 위한 예시예요.`,
        `The strip in the picture is the model input, ${TOTAL.prose} tokens in all. The three chips count the ${REQUESTS} requests in a day. All the numbers are examples.`,
      ),
    ],
    forBuilders: T(
      '사람이 읽는 출력과 프로그램이 읽는 출력은 다르게 만들어요. 자유 글에서 정규식으로 값을 뽑는 방법은 문장이 조금만 달라져도 깨져요. 교환 접수처럼 데이터를 바꾸는 작업에는 승인 단계를 둬요(안전 모듈).',
      "Output for people and output for programs are built differently. Pulling values out of free text with regular expressions breaks as soon as the wording shifts. Writes that change something, like filing an exchange, need a person to approve them first (the Safety module).",
    ),
    changes: [
      T('+ 띠 · 모델 · 주문 시스템', '+ The strip, model and order system'),
      T(
        `+ 띠(모델이 받는 글): 설정 부분 쇼핑몰 안내 ${TK.notes} · 지시 ${TK.ask} · 고객 부분 교환 문의 ${TK.message} · 챗봇 부분 정리한 글 ${TK.prose}, 이름표 ${TK.tag}×3, 모두 ${TOTAL.prose}토큰`,
        `+ The strip (model input): setup part, shop notes ${TK.notes} · instruction ${TK.ask} · customer part, request ${TK.message} · chatbot part, summary ${TK.prose}, tags ${TK.tag}×3, ${TOTAL.prose} tokens in all`,
      ),
      T('+ 문서 카드: 모델이 정리한 글', "+ Document card: the model's summary"),
      T('+ 띠 → 모델: 읽기, 모델 → 챗봇 부분: 이어 쓰기, 띠 → 주문 시스템: 넣기(튕겨 돌아옴)', '+ Strip → model: read, model → chatbot part: continues, strip → order system: file (bounces back)'),
    ],
    metrics: chips({ stage: 'prose', wrong: false, tones: { filed: 'bad' } }),
    scene: {
      entities: { window: windowStrip({ stage: 'prose', key: 's1' }), ...floor, doc: docCard({ name: T('모델 · 정리한 글', 'Model · Summary'), text: PROSE }) },
      links: links({ written: 'prose' }),
      flows: tripOf({ key: 's1', written: TK.prose, file: { count: 1, failAt: [0] } }),
    },
  },
  {
    short: T('말로 부탁', 'Ask in words'),
    chapter: 'technique',
    title: T(`형식을 말로 부탁하면 ${REQUESTS}개 가운데 3개가 깨져요`, `Asking for the format in words breaks 3 of ${REQUESTS}`),
    body: [
      T(
        `열한 번째 레슨처럼 형식을 말로 적었어요. <b>"네 줄로: 주문 번호, 상품, 지금 사이즈, 바꿀 사이즈"</b>. 설정 부분에 ${TK.format}토큰이 늘어 띠는 ${TOTAL.words}토큰이 됐어요.`,
        `As in the eleventh lesson, we wrote the format out in words: <b>"Four lines: order number, item, size now, new size."</b> That adds ${TK.format} tokens to the setup part, and the strip comes to ${TOTAL.words} tokens.`,
      ),
      T(
        `하루 ${REQUESTS}개를 보내 보니 ${filedOf({ stage: 'words' })}개는 주문 시스템이 읽었고, 3개(${brokenList.ko}번)는 형식이 달라 읽지 못했어요. 그림에서는 하루치 신청서 ${REQUESTS}개가 한 줄로 주문 시스템에 들어가요.`,
        `Out of a day's ${REQUESTS} requests, the order system read ${filedOf({ stage: 'words' })}. Three (${brokenList.en}) came in a different shape, and it couldn't read them. The picture sends the day's ${REQUESTS} forms down one line.`,
      ),
      T(
        '사람이 읽는 글이라면 형식이 조금 달라도 뜻이 통해요. 프로그램은 형식이 조금만 달라도 그 신청서를 읽지 못해서, 이 3개는 다시 상담원이 처리해야 해요.',
        'Text for people still makes sense when the shape is a little off. A program can\'t read a form that is even a little off, so those 3 end up with an agent anyway.',
      ),
    ],
    changes: [
      T(`+ 띠: 설정 부분 말로 쓴 형식 ${TK.format}, 챗봇 부분 정리한 글 → 신청서 ${TK.form}, 모두 ${TOTAL.words}토큰`, `+ Strip: setup part, format in words ${TK.format}; chatbot part, summary → form ${TK.form}, ${TOTAL.words} tokens in all`),
      T('- 문서 카드', '- The document card'),
      T(`+ 판: 교환 문의 ${REQUESTS}개(형식이 다름 3칸)`, `+ Board: ${REQUESTS} exchange requests (3 cells in the wrong format)`),
      T(`~ 넣기: 신청서 ${REQUESTS}개, 그 가운데 3개가 튕겨 돌아옴`, `~ File: ${REQUESTS} forms, 3 of them bounce back`),
    ],
    metrics: chips({ stage: 'words', wrong: false }),
    scene: {
      entities: { window: windowStrip({ stage: 'words', key: 's2' }), ...floor, board: board({ stage: 'words' }) },
      links: links({}),
      flows: tripOf({ key: 's2', written: TK.form, file: { count: REQUESTS, failAt: failAtOf('words') } }),
    },
  },
  {
    short: T('깨진 형식', 'Broken shape'),
    chapter: 'insight',
    title: T('말로 부탁한 형식은 지켜질 확률이 높아질 뿐이에요', 'A format in words only makes that format more likely'),
    body: [
      T(
        `4번 신청서를 보면 첫 줄에 <b>"${BROKEN_4.preface.ko}"</b>라는 말이 붙었어요. 9번은 항목 이름을 바꿔 썼고, 17번은 두 사이즈를 한 줄에 합쳤어요.`,
        `Form 4 has <b>"${BROKEN_4.preface.en}"</b> on its first line. Form 9 renamed a field, and form 17 put both sizes on one line.`,
      ),
      T(
        '모델은 받은 글 뒤에 올 법한 글을 이어 쓸 뿐이에요(첫 번째, 열한 번째 레슨). 형식을 말로 적어 주면 모델이 그 형식대로 쓸 확률이 높아져요. 그래서 대개는 그렇게 쓰지만 늘 그렇지는 않아요.',
        'The model only continues its input in the most likely way (the first and eleventh lessons). A format written in words makes that format more likely. So the model usually writes it that way, but not always.',
      ),
      T(
        '프로그램끼리 주고받는 글에는 흔히 JSON을 써요. JSON은 이름과 값을 한 쌍씩 정해진 기호로 묶어 적는 형식이고, 이 한 쌍을 필드라고 해요. 형식을 JSON으로 부탁해도 같은 일이 생겨요. 앞뒤에 말이 붙거나 따옴표 하나가 빠져요.',
        'Programs often pass text to each other as JSON. JSON is a text format that wraps pairs of a name and a value in set symbols, and each pair is called a field. Asking for JSON in words runs into the same thing: a line of chat before or after, or one missing quote mark.',
      ),
    ],
    snippet: {
      title: T('4번(읽지 못함) · 1번(읽음)', 'Form 4 (unreadable) · form 1 (read)'),
      text: (() => {
        // 한 줄로 두면 설명 칸 폭을 넘으므로 필드 하나에 한 줄씩 쓴다
        const obj = ({ id, item, now, next }: { id: string; item: string; now: string; next: string }) =>
          `{\n  "order_id": "${id}",\n  "item": "${item}",\n  "size_now": ${now},\n  "size_new": ${next}\n}`
        const json = (item: string) => [
          obj({ id: '51163', item, now: '245', next: '250' }),
          obj({ id: FORM.r1.order_id, item, now: FORM.r1.size_now, next: FORM.r1.size_new }),
        ]
        const ko = json(FORM.item.ko)
        const en = json(FORM.item.en.toLowerCase())
        return T(`${BROKEN_4.preface.ko}\n${ko[0]}\n\n${ko[1]}`, `${BROKEN_4.preface.en}\n${en[0]}\n\n${en[1]}`)
      })(),
    },
    forBuilders: T(
      '파싱 실패율은 예시를 붙이면 줄지만 0이 되지는 않아요(열한 번째 레슨). 응답 앞뒤의 말을 잘라 내는 처리를 붙여도 새로운 형태의 실패가 또 나와요.',
      "Adding examples lowers the parse failure rate, but it doesn't reach 0 (the eleventh lesson). Code that trims chat off the front and back of a reply still meets new kinds of failure.",
    ),
    changes: [T('+ 문서 카드: 4번 신청서(첫 줄에 빨간 밑줄)', '+ Document card: form 4 (red underline on the first line)'), T('- 판 · 흐름', '- The board and flows')],
    metrics: chips({ stage: 'words', wrong: false }),
    scene: {
      entities: {
        window: windowStrip({ stage: 'words' }),
        ...floor,
        doc: docCard({
          name: T('모델 · 4번 신청서', 'Model · Form 4'),
          text: T([BROKEN_4.preface.ko, ...BROKEN_4.lines.map((l) => l.ko)].join('\n'), [BROKEN_4.preface.en, ...BROKEN_4.lines.map((l) => l.en)].join('\n')),
          mono: true,
          marks: [BROKEN_4.preface],
        }),
      },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('스키마', 'Schema'),
    chapter: 'technique',
    title: T('필드마다 이름, 타입, 필수 여부를 적은 스키마를 줘요', 'Give a schema that names each field, its type and whether it\'s required'),
    body: [
      T(
        '그래서 신청서의 형식을 따로 적었어요. 필드마다 이름(<code>order_id</code> 등), 타입(문자열, 숫자), 필수 여부, 넣을 수 있는 값(사이즈는 230부터 290까지 5씩)을 적어요. 이렇게 형식을 적어 둔 것을 스키마라고 해요.',
        'So we wrote the form\'s format out on its own. Each field gets a name (<code>order_id</code> and so on), a type (text or number), whether it\'s required, and the values allowed (sizes from 230 to 290, in increments of 5). A written-out format like this is called a schema.',
      ),
      T(
        `스키마는 설정 부분에 ${TK.schema}토큰으로 들어가고, 말로 쓴 형식 ${TK.format}토큰은 빠져요. 띠는 ${TOTAL.schema}토큰이 됐어요. 열다섯 번째 레슨에서 모델이 쓴 도구 호출도 이런 스키마를 따르는 글이에요.`,
        `The schema goes into the setup part as ${TK.schema} tokens, and the ${TK.format}-token format in words comes out. The strip is now ${TOTAL.schema} tokens. The tool calls in the fifteenth lesson are text that follows a schema like this too.`,
      ),
    ],
    forBuilders: T(
      '타입, 필수 여부, 넣을 수 있는 값은 JSON Schema의 type, required, enum으로 적어요. 도구 정의의 입력 스키마도 같은 방식으로 적어요.',
      "In JSON Schema, these are type, required and enum. A tool definition's input schema is written the same way.",
    ),
    changes: [
      T(`~ 띠: 말로 쓴 형식 ${TK.format} → 스키마 ${TK.schema}, 모두 ${TOTAL.schema}토큰`, `~ Strip: format in words ${TK.format} → schema ${TK.schema}, ${TOTAL.schema} tokens in all`),
      T('- 문서 카드', '- The document card'),
      T('+ 필드 카드: 스키마 · 교환 신청서(필드 넷)', '+ Field card: schema for the exchange form (four fields)'),
    ],
    metrics: chips({ stage: 'words', wrong: false }),
    scene: {
      entities: { window: windowStrip({ stage: 'schema' }), ...floor, form: schemaCard },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('스키마 강제', 'Constrain'),
    chapter: 'solution',
    title: T('스키마에 맞는 토큰만 고르게 하면 형식이 깨지지 않아요', 'Allow only tokens that fit the schema, and the shape can\'t break'),
    body: [
      T(
        '스키마를 모델이 받는 글에 넣기만 해서는 말로 부탁한 것과 크게 다르지 않아요. 그래서 스키마를 강제해요. 모델이 다음 토큰 후보마다 확률을 매기면, 모델을 돌리는 쪽이 그 자리에서 스키마에 맞지 않는 후보를 빼고 남은 것 가운데서 골라요(세 번째 레슨에서 본 고르기).',
        "Putting the schema in the model input isn't much different from asking in words. So we enforce it. The model scores every possible next token, and whatever runs the model drops the tokens that don't fit the schema at that point and picks from the rest (choosing, from the third lesson).",
      ),
      T(
        `첫 글자는 늘 여는 기호이고, 필드 이름 자리에는 스키마에 있는 이름만 올 수 있어요. 그래서 형식이 깨질 수 없어요. 스키마 강제를 켜면 ${REQUESTS}개가 모두 들어가요. 끄고 켜 보세요.`,
        `The first character is always the opening symbol, and only names from the schema can go where a field name goes. So the shape can't break. Turned on, all ${REQUESTS} go in. Try turning the schema off and on.`,
      ),
    ],
    forBuilders: T(
      '이 방법을 제약 디코딩(constrained decoding)이라고 해요. 구조화 출력 모드나 도구 호출의 strict 모드가 이렇게 해요. 다만 스키마 기능을 전부 지원하지는 않아요.',
      'This is constrained decoding. Structured output modes and strict tool calling use it. They support only part of what a schema can say.',
    ),
    changes: [
      T('- 필드 카드', '- The field card'),
      T('+ 판: 교환 문의 20개(켬·끔에 따라 바뀜)', '+ Board: 20 exchange requests (follows your choice)'),
      T('~ 지표 칩: 켬·끔에 따라 바뀜(켬은 좋아짐)', '~ Metric chips: follow your choice (On is better)'),
    ],
    control: { type: 'toggle', id: 'schema', label: SCHEMA_LABEL, initial: true },
    view: schemaView,
    ...(() => {
      const s = schemaView(true)
      return { metrics: s.metrics, scene: s.scene }
    })(),
  },
  {
    short: T('틀린 값', 'Wrong values'),
    chapter: 'problem',
    title: T('형식은 맞는데 값이 틀린 신청서가 둘 들어갔어요', 'Two forms went in with the right shape and wrong values'),
    body: [
      T(
        `${REQUESTS}개가 다 들어갔어요. 다음 날 상담원이 신청서를 보다가 둘이 이상하다고 했어요. 14번 고객은 <b>"${MESSAGES.r14.ko}"</b>라고 했어요. 그런데 신청서에는 지금 사이즈가 ${FORM.r14.wrong.size_now}, 바꿀 사이즈가 ${FORM.r14.wrong.size_new}로 서로 바뀌어 있었어요.`,
        `All ${REQUESTS} went in. The next day a support agent looking over the forms said two looked wrong. Customer 14 wrote, <b>"${MESSAGES.r14.en}"</b> The form has size now ${FORM.r14.wrong.size_now} and new size ${FORM.r14.wrong.size_new}, the two swapped.`,
      ),
      T(
        `12번 고객은 주문 번호를 말하지 않았는데, 신청서의 주문 번호 필드에는 번호(${FORM.r12.madeUp})가 적혀 있었어요. 모델이 있을 법한 번호를 지어냈어요(네 번째 레슨).`,
        `Customer 12 never gave an order number, and the form says ${FORM.r12.madeUp}. The model made up a likely number (the fourth lesson).`,
      ),
      T(
        '두 신청서 모두 스키마에 맞아요. 스키마는 필드의 형식만 강제하고, 필드에 든 값이 맞는지는 확인하지 않아요. 앞 단계의 판은 형식만 봤기 때문에 두 신청서도 맞음으로 셌어요. 값까지 보면 둘 다 값이 틀림이에요.',
        'Both forms fit the schema. A schema only guards the shape of each field. Whether the value in it is right is outside what it checks. The earlier board looked only at the shape, so it counted both forms as right. Once the values are checked too, both are wrong values.',
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        '스키마에서 필수로 정한 필드는 받은 글에 값이 없어도 모델이 채우기 쉬워요. 아홉 번째 단계에서 다시 봐요.',
        'When the schema makes a field required, the model tends to fill it even when the input has no value for it. Step 9 comes back to this.',
      ),
    },
    changes: [
      T('~ 띠: 보여 주는 문의가 14번으로 바뀜', '~ Strip: request 14 is shown'),
      T('- 판', '- The board'),
      T('+ 필드 카드: 14번 신청서(두 사이즈가 값이 틀림)', '+ Field card: form 14 (both sizes are wrong values)'),
      T(`~ 넣기: 신청서 ${REQUESTS}개 모두 들어감`, `~ File: all ${REQUESTS} forms go in`),
    ],
    metrics: chips({ stage: 'shown', tones: { wrong: 'bad' } }),
    scene: {
      entities: { window: windowStrip({ stage: 'shown', key: 's6' }), ...floor, form: form14 },
      links: links({}),
      flows: tripOf({ key: 's6', written: TK.form, file: { count: REQUESTS } }),
    },
  },
  {
    short: T('검사와 재시도', 'Check and retry'),
    chapter: 'solution',
    title: T('값을 검사하고, 틀리면 이유를 붙여 재시도해요', 'Check the values, and ask again with the reason when one is wrong'),
    body: [
      T(
        '값은 프로그램이 검사해요. 주문 시스템이 신청서를 받기 전에 주문 기록과 대조해요. 주문 번호가 이 고객의 주문인지, 지금 사이즈가 기록과 같은지 봐요. 이 검사는 정해진 규칙대로 하는 계산이라 바로 끝나요.',
        'A program checks the values. Before the order system takes a form, it holds the form up against the order records: is the order number this customer\'s, and does size now match the record? The check follows fixed rules, so it finishes at once.',
      ),
      T(
        `14번은 검사에 걸려 튕겨 돌아와요(검사 결과 <b>"${code(CHECK_TEXT.ko)}"</b>). 챗봇은 이 검사 결과를 모델이 받는 글 끝에 새 부분으로 붙여 모델에게 다시 보내요. 열다섯 번째 레슨에서 도구 결과를 붙인 것과 같은 방식이에요. 이렇게 틀린 이유를 붙여 다시 요청하는 일을 재시도라고 해요. 모델은 처음부터 다시 읽고 두 사이즈를 바르게 썼고, 이번에는 검사를 통과했어요.`,
        `Form 14 fails the check and bounces back (check result <b>"${code(CHECK_TEXT.en)}"</b>). The chatbot adds this check result to the end of the model input as a new part and sends it to the model again, the same way the tool result was added in the fifteenth lesson. Asking again with the reason attached is called a retry. The model reads everything again from the start, writes the two sizes the right way round, and this time the form passes.`,
      ),
      T(
        `12번은 재시도해도 모델이 또 다른 번호를 지어냈어요. 두 번 재시도한 뒤 챗봇은 그 신청서를 넣지 않았어요. 그래서 넣은 신청서는 ${filedOf({ stage: 'checked' })} / ${REQUESTS}, 틀린 값은 0개, 재시도는 ${retriesOf({ stage: 'checked' })}번이에요.`,
        `Form 12 got yet another made-up number when asked again. After two retries, the chatbot didn't file it. That's ${filedOf({ stage: 'checked' })} of ${REQUESTS} forms filed, 0 wrong values and ${retriesOf({ stage: 'checked' })} retries.`,
      ),
    ],
    forBuilders: T(
      '스키마 검증 뒤에 의미 검증(업무 규칙)을 둬요. 오류 메시지를 다음 요청에 넣어 재시도하고, 메시지에는 어느 필드가 왜 틀렸는지 적어요. 재시도도 실패할 수 있으니 상한을 둬요.',
      'Put semantic checks (business rules) after schema validation. Retry with the error message in the next request, and say which field is wrong and why. A retry can fail too, so cap it.',
    ),
    changes: [
      T(`+ 띠: 검사 결과 부분(검사 결과 ${TK.check}) · 다시 쓴 신청서 ${TK.form}, 이름표 ${TK.tag}×2, 모두 ${TOTAL.checked}토큰`, `+ Strip: check result part (check result ${TK.check}) · form again ${TK.form}, tags ${TK.tag}×2, ${TOTAL.checked} tokens in all`),
      T('+ 주문 시스템 → 띠: 검사 결과, 모델 → 띠: 다시 쓰기', '+ Order system → strip: check result, model → strip: rewrites'),
      T('- 필드 카드', '- The field card'),
      T('+ 판: 14번 맞음, 12번 넣지 못함', '+ Board: 14 right, 12 not filed'),
    ],
    metrics: chips({ stage: 'checked', tones: { wrong: 'good' } }),
    scene: {
      entities: { window: windowStrip({ stage: 'checked', key: 's7' }), ...floor, board: board({ stage: 'checked' }) },
      links: links({ retry: true }),
      flows: retryFlows('s7'),
    },
  },
  {
    short: T('재시도의 대가', 'Cost of a retry'),
    chapter: 'tradeoff',
    title: T('재시도 한 번에 왕복이 하나 늘어요', 'Each retry adds a round trip'),
    body: [
      T(
        `재시도 한 번은 왕복 하나예요. 14번에 든 시간은 ${s1(WAIT.one)}초에서 ${s1(WAIT.retry1)}초로 늘었어요. 모델은 검사 결과까지 ${fmt(READS[1])}토큰을 처음부터 다시 읽었어요. 하루 ${REQUESTS}개를 놓고 보면 재시도 ${retriesOf({ stage: 'checked' })}번 때문에 모델이 읽은 글이 ${fmt(EXTRA_READ)}토큰 늘었어요.`,
        `One retry is one round trip. Form 14 went from ${s1(WAIT.one)} s to ${s1(WAIT.retry1)} s. The model read all ${fmt(READS[1])} tokens again from the start, check result included. Across a day's ${REQUESTS} requests, ${retriesOf({ stage: 'checked' })} retries added ${fmt(EXTRA_READ)} tokens to what the model read.`,
      ),
      T(
        `그래서 재시도에는 최대 횟수를 둬요. 이 예에서는 ${MAX_RETRIES}번이에요. 열여섯 번째 레슨에서 최대 왕복을 둔 것과 같은 이유예요. 12번은 ${MAX_RETRIES}번 재시도해 ${s1(WAIT.retry2)}초를 쓰고도 넣지 못했어요. 재시도해도 또 지어낸 값이 나오는 필드는 재시도로 고칠 수 없어요.`,
        `So retries get a maximum. This example uses ${MAX_RETRIES}, for the same reason as the maximum round trips in the sixteenth lesson. Form 12 used ${MAX_RETRIES} retries and ${s1(WAIT.retry2)} s and still wasn't filed. When asking again brings back the same kind of value, a retry can't fix that field.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '재시도가 일어난 필드를 모아 보면 스키마나 지시에서 고칠 곳이 보여요. 14번처럼 두 사이즈가 바뀌는 일이 잦으면 필드 이름을 <code>size_from</code>과 <code>size_to</code>로 바꿔 봐요.',
        'Collect the fields that trigger retries, and you can see what to fix in the schema or instruction. If the two sizes get swapped often, as in form 14, try renaming the fields <code>size_from</code> and <code>size_to</code>.',
      ),
    },
    changes: [T('- 판', '- The board'), T('+ 표: 14번에 든 시간(첫 왕복 + 검사 + 재시도 = 전체)', '+ Table: time for #14 (first round trip + check + retry = total)'), T('~ 지표 칩: 재시도 나빠짐', '~ Metric chips: retries are worse')],
    metrics: chips({ stage: 'checked', tones: { retries: 'bad' } }),
    scene: {
      entities: { window: windowStrip({ stage: 'checked', key: 's7' }), ...floor, time: timeCard },
      links: links({ retry: true }),
      flows: retryFlows('s7'),
    },
  },
  {
    short: T('모름', 'Unknown'),
    chapter: 'solution',
    title: T('받은 글에 없는 값은 "모름"으로 받고 고객에게 물어요', 'Take "unknown" for a value missing from the input, and ask the customer'),
    body: [
      T(
        `12번 고객은 <b>"${MESSAGES.r12.ko}"</b>라고만 했어요. 받은 글에 주문 번호가 없었어요. 스키마가 그 필드를 필수로 정했으니 모델은 번호를 지어낼 수밖에 없었어요(열 번째 레슨의 빠진 정보).`,
        `Customer 12 only wrote, <b>"${MESSAGES.r12.en}"</b> The input had no order number. With the schema making that field required, the model made one up (the gaps in the tenth lesson).`,
      ),
      T(
        `스키마에서 주문 번호 필드에 "모름"을 허용하고, 지시에 "문의에 없으면 모름"이라고 적었어요. 이번에는 신청서의 주문 번호가 "모름"이에요. 검사에서 "모름"이 나오면 주문 시스템은 신청서를 받지 않고, 챗봇이 고객에게 주문 번호를 물어요. 고객이 답한 뒤 신청서가 들어갔어요. 넣은 신청서는 ${filedOf({ stage: 'unknown' })} / ${REQUESTS}이고, 재시도는 14번 신청서의 ${retriesOf({ stage: 'unknown' })}번뿐이에요.`,
        `We let the order number field take "unknown" in the schema and added "unknown if the request doesn't say" to the instruction. This time the form's order number is "unknown." When the check sees "unknown," the form isn't filed, and the chatbot asks the customer for the order number. Once the customer answered, the form went in. That's ${filedOf({ stage: 'unknown' })} of ${REQUESTS} filed, and the one retry is form 14's.`,
      ),
    ],
    forBuilders: T(
      '필드를 nullable로 두거나 enum에 unknown을 넣고, 필수 필드를 줄여요. 빠진 정보는 고객에게 되물어서 받아요.',
      'Make the field nullable or add unknown to the enum, and keep required fields few. Collect missing details with a clarifying question.',
    ),
    changes: [
      T(`~ 띠: 보여 주는 문의가 12번으로 바뀜, 검사 결과 부분 · 다시 쓴 신청서 빠짐, 모두 ${TOTAL.schema}토큰`, `~ Strip: request 12 is shown, check result part and form again removed, ${TOTAL.schema} tokens in all`),
      T('- 표, 넣기 · 검사 결과 · 다시 쓰기 선', '- The table, and the file, check result and rewrites lines'),
      T('+ 필드 카드: 12번 신청서(주문 번호 모름)', '+ Field card: form 12 (order number unknown)'),
    ],
    metrics: chips({ stage: 'unknown', tones: { filed: 'good' } }),
    scene: {
      entities: { window: windowStrip({ stage: 'unknown', key: 's9' }), ...floor, form: form12 },
      links: links({ file: false }),
      flows: tripOf({ key: 's9', written: TK.form }),
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('구조화 출력', 'Structured output'),
    body: [
      T(
        '모델이 쓴 글을 프로그램이 읽으려면 형식과 값을 따로 챙겨야 해요. 형식은 스키마를 강제해서 지켰어요. 말로 부탁했을 때는 20개 가운데 3개가 깨졌고, 스키마를 강제하자 0개가 됐어요.',
        'For a program to read what the model writes, guard the shape and the values separately. The schema guarded the shape: asking in words broke 3 of 20, and constraining to the schema broke 0.',
      ),
      T(
        '값은 주문 시스템이 검사하고, 틀리면 챗봇이 재시도했어요. 틀린 값이 2개에서 0개가 됐고, 그 대신 재시도마다 왕복이 하나씩 늘었어요. 받은 글에 없는 값은 "모름"으로 받아 고객에게 물었어요.',
        'The order system checked the values and the chatbot retried. Wrong values went from 2 to 0, at the cost of one round trip per retry. A value missing from the input came back as "unknown," and the chatbot asked the customer.',
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `개발자 과정의 다음 레슨은 ${NEXT_MODULE.title.ko} 모듈의 "${NEXT_READY.title.ko}" 레슨이에요.`,
        `On the Builders path, the next lesson is "${NEXT_READY.title.en}" in the ${NEXT_MODULE.title.en} module.`,
      ),
    },
    forBuilders: T(
      `기본 흐름은 파싱, 스키마 검증, 의미 검증, 재시도(상한), 사람에게 넘기기 순서예요. 도구 호출의 인자도 "${AGENT.title.ko}" 레슨의 반복 안에서 같은 흐름을 거쳐요.`,
      `Parse → schema validation → semantic checks → retry (capped) → hand to a person is the basic flow. Tool call arguments go through the same flow (inside the loop from "${AGENT.title.en}").`,
    ),
    changes: [
      T('- 필드 카드, 넣기 선', '- The field card and the file line'),
      T('+ 표: 구조화 출력', '+ Table: structured output'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips({}),
    scene: {
      entities: { window: windowStrip({ stage: 'schema' }), ...floor, panel: recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const structuredOutput: Lesson = {
  id: 'structured-output',
  title: T('구조화 출력', 'Structured output'),
  summary: T(
    '모델이 쓴 교환 신청서를 주문 시스템이 읽을 수 있게 만들어요. 스키마로 형식을 강제하고, 값은 검사해서 틀리면 재시도하고, 받은 글에 없는 값은 "모름"으로 받아요.',
    'Get the order system to read the exchange forms the model writes. Constrain the shape with a schema, check the values and retry, and take "unknown" for values the input lacks.',
  ),
  minutes: 12,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'filed', label: T('넣은 신청서', 'Forms filed'), icon: 'file' },
    { id: 'wrong', label: T('틀린 값', 'Wrong values'), icon: 'alert' },
    { id: 'retries', label: T('재시도', 'Retries'), icon: 'retry' },
  ],
  legend: ['prompt', 'token', 'call', 'result', 'bad'],
  legendNames: {
    prompt: T('모델이 읽는 토큰', 'Tokens being read'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
    call: T('신청서', 'Form'),
    result: T('검사 결과', 'Check result'),
    bad: T('튕겨 돌아옴', 'Bounced back'),
  },
  goals: [
    { text: T('사람이 읽는 글과 프로그램이 읽는 글이 어떻게 다른지 말할 수 있어요', 'Explain how text for people differs from text a program reads'), step: 1 },
    { text: T('말로 부탁한 형식은 지켜질 확률이 높아질 뿐이라 가끔 깨진다는 것을 알아요', 'Know that a format asked for in words only becomes more likely, so it sometimes breaks'), step: 3 },
    { text: T('스키마에 맞는 토큰만 고르게 하면 형식이 깨지지 않는다는 것을 알아요', 'Know that allowing only tokens that fit the schema keeps the shape from breaking'), step: 5 },
    { text: T('스키마는 형식만 지키므로 값은 따로 검사해 재시도해야 하고, 재시도마다 왕복이 늘어난다는 것을 알아요', 'Know that a schema guards only the shape, values need a check and a retry, and each retry adds a round trip'), step: 8 },
    { text: T('받은 글에 없는 값은 "모름"을 허용해 모델이 지어내지 않게 할 수 있어요', 'Allow "unknown" so the model does not make up values missing from the input'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_23 = { TOTAL, WAIT, READS, EXTRA_READ, NEXT_READY, failAtOf, windowStrip, board }
