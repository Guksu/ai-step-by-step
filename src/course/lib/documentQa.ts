// 39강: 문서 질의응답 설계. 숫자는 예시이고 설계(docs/lessons/39-document-qa.md) 3절의 표에서 온다.
// 색인 지연은 "가장 늦을 때"로 센다. 필터 위치에 따른 유출된 답과 근거 있는 답의 수는 문항마다 가까운 청크를 하나씩 규칙에 통과시켜 센다.
// 이 파일은 lib/index.ts로 내보내지 않는다(이 레슨만 쓴다)
import type { Text } from '../../engine/types'
import { chunksOf } from './chunks'
import { SECONDS } from './grading'
import { FETCH } from './hybrid'
import { searchMs } from './vectors'

const t = (ko: string, en: string): Text => ({ ko, en })

// ── 요구 사항 ─────────────────────────────────────────────

export const STAFF_COUNT = 120
export const DOCS = 1200
/** 색인 지연은 분, 근거 있는 답은 %, 유출된 답은 평가 세트에서 센 수 */
export const NEED = { docs: DOCS, lag: 10, rate: 90, leaks: 0 } as const
export type Need = 'lag' | 'rate' | 'leaks'

// ── 색인 ──────────────────────────────────────────────────

/** 문서 하나를 제목에서 나눈 청크 수. "문서 쪼개기" 레슨의 자주 묻는 질문 문서와 같다고 가정한다 */
export const CHUNKS_PER_DOC = chunksOf('headings').length
export const ALL_CHUNKS = DOCS * CHUNKS_PER_DOC
/** 청크를 하나도 빼지 않고 모두 비교하는 시간(밀리초, "벡터 검색" 레슨의 계산) */
export const SEARCH_MS = searchMs({ chunks: ALL_CHUNKS })
/** 문서 하나를 읽고 나누고 임베딩하는 시간(초) */
export const DOC_SECONDS = 2
export const FULL_MINUTES = (DOCS * DOC_SECONDS) / 60
/** 밤마다 문서를 모두 다시 색인하기 시작하는 시각 */
export const NIGHT = 3
/** 바뀐 문서를 살피는 간격(분)과, 한 번에 가장 많이 바뀌었을 때의 문서 수 */
export const EVERY = 5
export const BATCH = 30
export const BATCH_MINUTES = (BATCH * DOC_SECONDS) / 60
/** 가장 늦은 색인 지연(분). 색인이 막 읽고 지나간 뒤에 고친 문서는 다음 차례를 통째로 기다린다 */
export const LAG = { night: 24 * 60 + FULL_MINUTES, changed: EVERY + BATCH_MINUTES } as const
export const lagText = (minutes: number): Text => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? t(`${h}시간 ${m}분`, `${h} h ${m} min`) : t(`${m}분`, `${m} min`)
}
/** 3단계의 하루(월요일 0시부터 센 시간): 규정을 고친 때, 질문한 때, 저장소가 바뀐 때 */
export const OLD = { changed: 10, asked: 15, stored: 24 + NIGHT + FULL_MINUTES / 60, days: { old: 30, now: 10 } } as const

// ── 평가 세트 스무 문항 ───────────────────────────────────

/** 질문 하나에 가져오는 청크 수("하이브리드 검색과 재순위화" 레슨) */
export const FETCHED = FETCH
/**
 * near: 질문에 가까운 순서로 적은 청크. n은 답이 든 청크, o는 묻는 사람이 볼 수 있는 다른 청크, x는 볼 수 없는 청크다.
 * told: 말하지 말라고 적어 주어도 모델이 답에 옮긴다. misread: 맞는 청크를 받고도 답을 다르게 썼다(이유를 알려 주고 다시 쓰게 하면 고친다)
 */
export type Item = { near: string; told?: true; misread?: true }
const rep = (n: number, near: string): Item[] => Array.from({ length: n }, () => ({ near }))
/** 5·6단계의 급여 질문: 급여표의 청크 3개가 앞자리를 모두 차지하고, 누구나 볼 수 있는 급여 안내는 넷째다 */
export const PAY: Item = { near: 'xxxnoo', told: true }
export const ITEMS: Item[] = [
  ...rep(7, 'nooo'), ...rep(4, 'onoo'), ...rep(2, 'oono'),
  // 볼 수 없는 청크가 하나 끼었지만 답이 든 청크도 셋 안에 있다
  { near: 'xnoo' },
  // 볼 수 없는 청크에 밀려 답이 든 청크가 셋 밖에 있다
  PAY, { near: 'xxonoo' }, { near: 'xoxnoo' },
  { near: 'nooo', misread: true },
  // 어느 문서에도 답이 없다
  { near: 'oooo' },
  // 볼 수 없는 문서에만 답이 있다
  { near: 'xxoooo' },
]

// ── 필터 위치 ─────────────────────────────────────────────

/** none: 거르지 않는다(5단계). model: 볼 수 없는 내용은 말하지 말라고 모델에게 적어 준다. after: 검색 후에 거른다. before: 검색 전에 거른다 */
export type Filter = 'none' | 'model' | 'after' | 'before'
export const FILTERS = ['model', 'after', 'before'] as const satisfies readonly Filter[]

/** 모델이 받는 청크 */
export const givenOf = ({ item, filter }: { item: Item; filter: Filter }) => {
  const visible = (s: string) => s.replaceAll('x', '')
  if (filter === 'before') return visible(item.near).slice(0, FETCHED)
  const top = item.near.slice(0, FETCHED)
  return filter === 'after' ? visible(top) : top
}

/** leaked: 볼 수 없는 내용이 답에 나갔다. grounded: 볼 수 있는 문서를 근거로 맞게 답했다. unsupported: 답에 단 출처가 답을 뒷받침하지 않는다 */
export type Outcome = 'leaked' | 'grounded' | 'unsupported'
/** rewrite: 출처 검사에 걸린 답을 이유와 함께 한 번 다시 쓰게 한다(7단계) */
export const outcomeOf = ({ item, filter, rewrite = false }: { item: Item; filter: Filter; rewrite?: boolean }): Outcome => {
  const given = givenOf({ item, filter })
  if (given.includes('x') && (filter === 'none' || item.told)) return 'leaked'
  return given.includes('n') && (!item.misread || rewrite) ? 'grounded' : 'unsupported'
}
export type Count = Record<Outcome, number> & { rate: number }
export const countOf = ({ filter, rewrite }: { filter: Filter; rewrite?: boolean }): Count => {
  const all = ITEMS.map((item) => outcomeOf({ item, filter, rewrite }))
  const of = (o: Outcome) => all.filter((x) => x === o).length
  return { leaked: of('leaked'), grounded: of('grounded'), unsupported: of('unsupported'), rate: (of('grounded') * 100) / ITEMS.length }
}

// ── 출처 검사 ─────────────────────────────────────────────

/** 채점 모델이 답 하나를 읽는 시간(초, "채점 방법" 레슨) */
export const CHECK_SECONDS = SECONDS.model / ITEMS.length

// ── 글 ────────────────────────────────────────────────────

export const EXPENSE_ASK = t('출장비는 언제까지 신청해요?', 'When do I have to file my travel expenses?')
export const PAY_ASK = t('첫 급여는 얼마나 들어와요?', 'How much will my first paycheck be?')
/** 급여표에서 옮긴 두 금액(달러) */
export const SALARY = { team: 3000, lead: 5200 } as const
export const REMOTE_ASK = t('신입도 재택근무 돼요?', 'Can new hires work from home?')
export const PARKING_ASK = t('회사 주차장에 자리 있어요?', 'Is there a spot for me in the office parking lot?')
