// 9강: 모델이 받는 글의 구조. 숫자는 예시이고 설계(docs/lessons/09-what-the-model-receives.md) 3절의 표에서 온다.
// 모델이 받는 글은 다섯 부분(설정, 고객 1, 챗봇 1, 고객 2, 빈 챗봇 부분)이 이어진 글이고, 부분이 시작될 때마다 챗봇이 이름표를 넣는다.
// 본문·칩·띠 제목·범례·요약표의 수는 모두 여기서 계산한다. 두 언어의 토큰 수는 1강처럼 같게 맞췄다.

/** 글 조각별 토큰 수. 같은 규칙이 앞에서는 고객 부분마다 붙고, 뒤에서는 설정 부분에 한 번만 붙는다 */
export const TOKENS = { tag: 3, notes: 800, rule: 30, customer1: 10, chatbot1: 24, customer2: 26 } as const

export type PieceId = keyof typeof TOKENS
/** 부분: 설정, 고객 1, 챗봇 1, 고객 2, 빈 챗봇 부분(모델이 이어 쓸 자리) */
export type PartId = 'setup' | 'customer1' | 'chatbot1' | 'customer2' | 'next'
export type InputPart = { part: PartId; pieces: PieceId[] }

/** 앞(1~6단계): 챗봇이 고객의 말 앞에 규칙을 붙여 보낸다. 뒤(7단계부터): 규칙이 설정 부분 끝에 한 번만 있다 */
export const INPUT: Record<'before' | 'after', InputPart[]> = {
  before: [
    { part: 'setup', pieces: ['tag', 'notes'] },
    { part: 'customer1', pieces: ['tag', 'rule', 'customer1'] },
    { part: 'chatbot1', pieces: ['tag', 'chatbot1'] },
    { part: 'customer2', pieces: ['tag', 'rule', 'customer2'] },
    { part: 'next', pieces: ['tag'] },
  ],
  after: [
    { part: 'setup', pieces: ['tag', 'notes', 'rule'] },
    { part: 'customer1', pieces: ['tag', 'customer1'] },
    { part: 'chatbot1', pieces: ['tag', 'chatbot1'] },
    { part: 'customer2', pieces: ['tag', 'customer2'] },
    { part: 'next', pieces: ['tag'] },
  ],
}
export type InputId = keyof typeof INPUT

/** 부분 하나의 토큰 수. tags: false면 이름표를 빼고 센다(이름표를 아직 그리지 않은 1·2단계의 띠) */
export const partTokens = ({ part, tags = true }: { part: InputPart; tags?: boolean }) =>
  part.pieces.filter((p) => tags || p !== 'tag').reduce((a, p) => a + TOKENS[p], 0)

const partOf = ({ input, id }: { input: InputId; id: PartId }) => INPUT[input].find((p) => p.part === id)!

/** 모델이 받는 글 전체 */
export const inputTokens = ({ input, tags = true }: { input: InputId; tags?: boolean }) => INPUT[input].reduce((a, part) => a + partTokens({ part, tags }), 0)
/** 칩 "설정": 설정 부분(이름표 포함) */
export const setupTokens = (input: InputId) => partTokens({ part: partOf({ input, id: 'setup' }) })
/** 칩 "대화": 고객·챗봇 부분과 빈 챗봇 부분의 이름표(설정 부분 밖 전부) */
export const conversationTokens = (input: InputId) => inputTokens({ input }) - setupTokens(input)
/** 부분 수 = 이름표 수 */
export const TAG_COUNT = INPUT.before.length
/** 규칙이 붙은 횟수(앞 2, 뒤 1) */
export const ruleCount = (input: InputId) => INPUT[input].flatMap((p) => p.pieces).filter((p) => p === 'rule').length

/** 칩 "규칙 준수": 규칙을 어기게 하려는 테스트 대화 20개 가운데 세 문장 안으로 답한 수(앞 12, 뒤 19) */
export const RULES_KEPT = { before: 12, after: 19, of: 20 } as const
/** 규칙이 정한 문장 수, 고객 2에게 쓴 틀린 답의 문장 수와 토큰 수 */
export const SENTENCES = { limit: 3, long: 14 } as const
export const LONG_ANSWER_TOKENS = 190
