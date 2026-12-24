// 31강: 스트리밍. 숫자는 예시이고 설계(docs/lessons/31-streaming.md) 3절의 표에서 온다.
// 같은 답을 언제 보여 주느냐만 다르다. 읽기 0.4초와 1초에 50토큰은 1강, 도구를 쓰는 질문은 15강의 값을 그대로 쓴다
import { ANSWER_LENGTHS, FIRST_WAIT, LONGEST_ANSWER, WRITE_SPEED } from './shop'
import { CASES, firstWordsOf, TOOL_TOKENS, waitOf } from './tools'

const round1 = (n: number) => Math.round(n * 10) / 10

/** "환불 규정 전부"의 답 */
export const LONG = LONGEST_ANSWER
export const LENGTH_STEPS = ANSWER_LENGTHS.map((l) => l.pieces)

/** 고객이 읽는 속도(초당 토큰, 예시). 모델이 쓰는 속도보다 느려서 첫 글자 뒤로는 기다리지 않는다 */
export const READ_SPEED = 5
export const SPEED_RATIO = WRITE_SPEED / READ_SPEED

/** 8단계: 문장 하나와 검사 한 번(예시) */
export const SENTENCE_TOKENS = 20
export const CHECK_SECONDS = 0.2

/** whole: 다 쓴 뒤 한꺼번에, stream: 쓰는 대로, sentence: 문장마다 검사하고, checked: 다 쓰고 검사한 뒤 한꺼번에 */
export type ShowMode = 'whole' | 'stream' | 'sentence' | 'checked'

/** 고객 화면에 첫 글자가 뜨는 때와 답이 끝나는 때(초). 앞 문장을 검사하는 동안에도 모델은 쓰므로 끝에는 마지막 검사만 붙는다 */
export const showAt = ({ tokens, mode }: { tokens: number; mode: ShowMode }): { first: number; total: number } => {
  const written = round1(FIRST_WAIT + tokens / WRITE_SPEED)
  const checked = round1(written + CHECK_SECONDS)
  if (mode === 'whole') return { first: written, total: written }
  if (mode === 'stream') return { first: FIRST_WAIT, total: written }
  if (mode === 'checked') return { first: checked, total: checked }
  return { first: round1(FIRST_WAIT + SENTENCE_TOKENS / WRITE_SPEED + CHECK_SECONDS), total: checked }
}

/** 그때까지 모델이 쓴 토큰 */
export const tokensBy = (seconds: number) => Math.max(0, Math.round((seconds - FIRST_WAIT) * WRITE_SPEED))

/** 6단계: 고객이 30토큰쯤("…7일 안에 신청해야 해요") 읽고 멈춘다. 읽는 속도와 어긋나지 않도록 멈춘 때를 여기서 계산한다 */
const READ_BEFORE_STOP = 30
const stopAt = round1(FIRST_WAIT + READ_BEFORE_STOP / READ_SPEED)
export const STOP = { at: stopAt, written: tokensBy(stopAt), left: LONG - tokensBy(stopAt) } as const

/** 9단계: 연결이 끊긴 때 */
const CUT_AT = 4.4
export const CUT = { at: CUT_AT, written: tokensBy(CUT_AT) } as const

/** 7단계: 도구를 쓰는 질문(15강의 주문 도착). call은 도구 호출이 다 온 때 */
export const TOOL_TRIP = {
  call: round1(FIRST_WAIT + TOOL_TOKENS.call / WRITE_SPEED),
  first: firstWordsOf(CASES.order),
  total: waitOf(CASES.order),
  written: TOOL_TOKENS.call + TOOL_TOKENS.answer,
} as const
