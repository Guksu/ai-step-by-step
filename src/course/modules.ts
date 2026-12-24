// 9모듈·40레슨 목록. 준비된 레슨만 lessons/에 데이터가 있고, 나머지는 목록에 "준비 중"으로 보인다.
// 과정: "누구나"(everyone) 18레슨 = 01·02·03 전부 + 05의 앞 2개 + 08의 앞 2개. 나머지는 "개발자"(builder).
import type { CourseModule, LessonMeta, Level, Track } from './types'

const L = (
  id: string,
  ko: string,
  en: string,
  { track, level, ready = false, steps }: { track: Track; level: Level; ready?: boolean; steps?: number },
): LessonMeta => ({ id, title: { ko, en }, track, level, ready, ...(steps ? { steps } : {}) })

const everyone = { track: 'everyone', level: 'beginner' } as const
const builder = { track: 'builder', level: 'intermediate' } as const
const advanced = { track: 'builder', level: 'advanced' } as const

export const MODULES: CourseModule[] = [
  {
    id: 'foundations',
    number: '01',
    title: { ko: '기초', en: 'Foundations' },
    line: {
      ko: '질문 하나가 답이 되는 과정과, 답이 가끔 틀리는 이유',
      en: 'How one question becomes an answer, and why the answer is sometimes wrong',
    },
    lessons: [
      L('question-journey', '질문이 답이 되기까지', "A question's journey", { ...everyone, ready: true, steps: 10 }),
      L('tokens-and-memory', '토큰과 기억의 한계', 'Tokens and the limits of memory', { ...everyone, ready: true, steps: 11 }),
      L('why-answers-differ', '왜 매번 답이 다른가', 'Why the answer changes every time', { ...everyone, ready: true, steps: 10 }),
      L('why-it-makes-things-up', '왜 지어내는가', 'Why it makes things up', { ...everyone, ready: true, steps: 11 }),
    ],
  },
  {
    id: 'inside-the-model',
    number: '02',
    title: { ko: '모델 내부', en: 'Inside the model' },
    line: {
      ko: '글이 들어가 다음 토큰이 나오기까지 모델 안에서 일어나는 일',
      en: 'What happens inside the model between text going in and the next token coming out',
    },
    lessons: [
      L('words-as-numbers', '단어가 숫자가 되는 법', 'How words become numbers', { ...everyone, ready: true, steps: 11 }),
      L('looking-around', '문맥을 읽는 법', 'How it reads the words around a word', { ...everyone, ready: true, steps: 11 }),
      L('stacking-layers', '층을 쌓으면', 'What stacking layers does', { ...everyone, ready: true, steps: 11 }),
      L('where-it-learned', '어디서 배웠나', 'Where it learned', { ...everyone, ready: true, steps: 11 }),
    ],
  },
  {
    id: 'asking-well',
    number: '03',
    title: { ko: '프롬프트 잘 쓰기', en: 'Asking well' },
    line: {
      ko: '내가 준 글만 보는 모델에게 일을 잘 맡기는 법',
      en: 'Handing work to a model that sees only the text you give it',
    },
    lessons: [
      L('what-the-model-receives', '모델이 받는 글의 구조', 'The shape of what the model receives', { ...everyone, ready: true, steps: 10 }),
      L('being-specific', '구체적으로 말하기', 'Being specific', { ...everyone, ready: true, steps: 10 }),
      L('teaching-by-example', '예시로 가르치기', 'Teaching by example', { ...everyone, ready: true, steps: 10 }),
      L('room-to-think', '생각할 시간 주기', 'Giving it room to think', { ...everyone, ready: true, steps: 10 }),
      L('long-material', '긴 자료 다루기', 'Working with long material', { ...everyone, ready: true, steps: 10 }),
      L('checking-answers', '답 확인하기', 'Checking answers', { ...everyone, ready: true, steps: 10 }),
    ],
  },
  {
    id: 'search-and-knowledge',
    number: '04',
    title: { ko: '검색과 지식', en: 'Search and knowledge' },
    line: {
      ko: '모델이 모르는 것을 찾아서 넣어 주기',
      en: "Finding what the model doesn't know and handing it over",
    },
    lessons: [
      L('chunking', '문서 쪼개기', 'Splitting documents', { ...builder, ready: true, steps: 10 }),
      L('vector-search', '벡터 검색', 'Vector search', { ...builder, ready: true, steps: 10 }),
      L('hybrid-rerank', '하이브리드 검색과 재순위화', 'Hybrid search and reranking', { ...builder, ready: true, steps: 10 }),
      L('rag-end-to-end', 'RAG 전체 흐름', 'RAG end to end', { ...builder, ready: true, steps: 10 }),
    ],
  },
  {
    id: 'tools-and-agents',
    number: '05',
    title: { ko: '도구와 에이전트', en: 'Tools and agents' },
    line: {
      ko: '말만 하던 모델이 일을 하게 만들기',
      en: 'Turning a model that only talks into one that does work',
    },
    lessons: [
      L('tool-use', '도구 쓰기', 'Using tools', { ...everyone, ready: true, steps: 10 }),
      L('what-is-an-agent', '에이전트란', 'What an agent is', { ...everyone, ready: true, steps: 10 }),
      L('structured-output', '구조화 출력', 'Structured output', { ...builder, ready: true, steps: 10 }),
      L('mcp', 'MCP', 'MCP', { ...builder, ready: true, steps: 10 }),
      L('memory-compaction', '기억과 압축', 'Memory and compaction', { ...builder, ready: true, steps: 10 }),
      L('delegation-and-pausing', '위임과 일시 중지', 'Delegating and pausing', { ...builder, ready: true, steps: 10 }),
    ],
  },
  {
    id: 'evaluation',
    number: '06',
    title: { ko: '평가', en: 'Evaluation' },
    line: {
      ko: '바꾼 뒤 좋아졌는지 숫자로 확인하기',
      en: 'Measuring whether a change helped',
    },
    lessons: [
      L('building-evals', '평가 세트 만들기', 'Building an eval set', { ...builder, ready: true, steps: 10 }),
      L('grading', '채점 방법', 'How to grade', { ...builder, ready: true, steps: 10 }),
      L('regressions', '회귀와 실패 분석', 'Regressions and reading failures', { ...builder, ready: true, steps: 10 }),
    ],
  },
  {
    id: 'running-it',
    number: '07',
    title: { ko: '운영', en: 'Operations' },
    line: {
      ko: '느리고 비싸고 가끔 멈추는 서비스 다루기',
      en: 'Running a service that is slow, costly and sometimes down',
    },
    lessons: [
      L('napkin-math', '어림 계산', 'Napkin math', { ...builder, ready: true, steps: 10 }),
      L('streaming', '스트리밍', 'Streaming', { ...builder, ready: true, steps: 10 }),
      L('prompt-cache', '프롬프트 캐시', 'Prompt caching', { ...builder, ready: true, steps: 10 }),
      L('choosing-models', '모델 고르기', 'Choosing a model', { ...builder, ready: true, steps: 10 }),
      L('limits-retries-observability', '한도·재시도·모니터링', 'Limits, retries and observability', { ...builder, ready: true, steps: 10 }),
    ],
  },
  {
    id: 'safety',
    number: '08',
    title: { ko: '안전', en: 'Safety' },
    line: {
      ko: '모델이 볼 것과 할 일의 경계 정하기',
      en: 'Setting limits on what the model sees and does',
    },
    lessons: [
      L('what-not-to-share', '무엇을 넣으면 안 되나', 'What not to put in', { ...everyone, ready: true, steps: 10 }),
      L('how-much-to-trust', '어디까지 맡길까', 'How much to hand over', { ...everyone, ready: true, steps: 10 }),
      L('prompt-injection', '프롬프트 인젝션', 'Prompt injection', { ...builder, ready: true, steps: 10 }),
      L('guardrails-permissions', '가드레일과 권한', 'Guardrails and permissions', { ...builder, ready: true, steps: 10 }),
    ],
  },
  {
    id: 'whole-systems',
    number: '09',
    title: { ko: '시스템 설계', en: 'System design' },
    line: {
      ko: '앞에서 배운 것을 묶어 제품 하나 만들기',
      en: 'Combining the earlier parts into one product',
    },
    lessons: [
      L('requirements-to-design', '요구 사항에서 설계로', 'From requirements to design', { ...advanced, ready: true, steps: 10 }),
      L('support-bot', '고객 응대 챗봇 설계', 'Designing a support chatbot', { ...advanced, ready: true, steps: 10 }),
      L('document-qa', '문서 질의응답 설계', 'Designing document Q&A', { ...advanced, ready: true, steps: 10 }),
      L('coding-agent', '코딩 에이전트 설계', 'Designing a coding agent', { ...advanced, ready: true, steps: 10 }),
    ],
  },
]

export const ALL_LESSONS: LessonMeta[] = MODULES.flatMap((m) => m.lessons)

/** 준비된 레슨 id → 단계 수(주소 읽기에 쓴다) */
export const LESSON_STEPS: Record<string, number> = Object.fromEntries(
  ALL_LESSONS.filter((l) => l.ready && l.steps).map((l) => [l.id, l.steps as number]),
)

export const lessonMeta = (id: string) => ALL_LESSONS.find((l) => l.id === id) ?? null

export const findModuleOf = (lessonId: string) => {
  const module = MODULES.find((m) => m.lessons.some((l) => l.id === lessonId))
  if (!module) return null
  return { module, index: module.lessons.findIndex((l) => l.id === lessonId) }
}

/**
 * 목록에서 다음 "준비된" 레슨. 레슨 마지막 단계의 다음 버튼이 쓴다. 준비 중인 레슨은 건너뛴다.
 * 선택한 과정이 "누구나"면 개발자 레슨도 건너뛴다. 첫 화면이 누구나 과정부터 권하고, 과정을 고르지 않은 사람을
 * 개발자 레슨으로 데려가면 안 되므로 고르지 않은 사람도 누구나로 본다. 없으면 null(버튼은 첫 화면으로 간다)
 */
export const nextReadyIn = ({ list, id, track }: { list: LessonMeta[]; id: string; track: Track | null }) => {
  const i = list.findIndex((l) => l.id === id)
  if (i < 0) return null
  const everyoneOnly = track !== 'builder'
  return list.slice(i + 1).find((l) => l.ready && (!everyoneOnly || l.track === 'everyone')) ?? null
}

/**
 * 전체 순서에서 선택한 과정의 다음 준비된 레슨. 레슨 글에서 "이어지는 레슨"을 가리킬 때는 nextLessonMeta(준비 여부·과정과 상관없이 바로 다음)를 쓴다
 */
export const nextReadyLessonMeta = ({ id, track }: { id: string; track: Track | null }) => nextReadyIn({ list: ALL_LESSONS, id, track })

/** 전체 순서에서 다음 레슨(준비 여부와 상관없이) */
export const nextLessonMeta = (lessonId: string) => {
  const i = ALL_LESSONS.findIndex((l) => l.id === lessonId)
  return i >= 0 ? (ALL_LESSONS[i + 1] ?? null) : null
}
