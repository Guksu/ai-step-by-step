// 준비된 레슨의 데이터. 레슨마다 따로 불러온다(import()) — 첫 화면의 번들에 모든 레슨이 들지 않게.
// modules.ts의 ready·steps와 이 목록이 맞아야 한다(테스트가 확인한다).
import type { Lesson } from '../types'

const LOADERS: Record<string, () => Promise<Lesson>> = {
  'question-journey': () => import('./question-journey').then((m) => m.questionJourney),
  'tokens-and-memory': () => import('./tokens-and-memory').then((m) => m.tokensAndMemory),
  'why-answers-differ': () => import('./why-answers-differ').then((m) => m.whyAnswersDiffer),
  'why-it-makes-things-up': () => import('./why-it-makes-things-up').then((m) => m.whyItMakesThingsUp),
  'words-as-numbers': () => import('./words-as-numbers').then((m) => m.wordsAsNumbers),
  'looking-around': () => import('./looking-around').then((m) => m.lookingAround),
  'stacking-layers': () => import('./stacking-layers').then((m) => m.stackingLayers),
  'where-it-learned': () => import('./where-it-learned').then((m) => m.whereItLearned),
  'what-the-model-receives': () => import('./what-the-model-receives').then((m) => m.whatTheModelReceives),
  'being-specific': () => import('./being-specific').then((m) => m.beingSpecific),
  'teaching-by-example': () => import('./teaching-by-example').then((m) => m.teachingByExample),
  'room-to-think': () => import('./room-to-think').then((m) => m.roomToThink),
  'long-material': () => import('./long-material').then((m) => m.longMaterial),
  'checking-answers': () => import('./checking-answers').then((m) => m.checkingAnswers),
  chunking: () => import('./chunking').then((m) => m.chunking),
  'vector-search': () => import('./vector-search').then((m) => m.vectorSearch),
  'hybrid-rerank': () => import('./hybrid-rerank').then((m) => m.hybridRerank),
  'rag-end-to-end': () => import('./rag-end-to-end').then((m) => m.ragEndToEnd),
  'tool-use': () => import('./tool-use').then((m) => m.toolUse),
  'what-is-an-agent': () => import('./what-is-an-agent').then((m) => m.whatIsAnAgent),
  'structured-output': () => import('./structured-output').then((m) => m.structuredOutput),
  mcp: () => import('./mcp').then((m) => m.mcp),
  'memory-compaction': () => import('./memory-compaction').then((m) => m.memoryCompaction),
  'delegation-and-pausing': () => import('./delegation-and-pausing').then((m) => m.delegationAndPausing),
  'building-evals': () => import('./building-evals').then((m) => m.buildingEvals),
  grading: () => import('./grading').then((m) => m.grading),
  regressions: () => import('./regressions').then((m) => m.regressions),
  'napkin-math': () => import('./napkin-math').then((m) => m.napkinMath),
  streaming: () => import('./streaming').then((m) => m.streaming),
  'prompt-cache': () => import('./prompt-cache').then((m) => m.promptCache),
  'choosing-models': () => import('./choosing-models').then((m) => m.choosingModels),
  'guardrails-permissions': () => import('./guardrails-permissions').then((m) => m.guardrailsPermissions),
  'requirements-to-design': () => import('./requirements-to-design').then((m) => m.requirementsToDesign),
  'document-qa': () => import('./document-qa').then((m) => m.documentQa),
  'coding-agent': () => import('./coding-agent').then((m) => m.codingAgent),
  'prompt-injection': () => import('./prompt-injection').then((m) => m.promptInjection),
  'limits-retries-observability': () => import('./limits-retries-observability').then((m) => m.limitsRetriesObservability),
  'support-bot': () => import('./support-bot').then((m) => m.supportBot),
  'what-not-to-share': () => import('./what-not-to-share').then((m) => m.whatNotToShare),
  'how-much-to-trust': () => import('./how-much-to-trust').then((m) => m.howMuchToTrust),
}

export const READY_LESSON_IDS = Object.keys(LOADERS)

/** 불러온 레슨은 기억해 둔다 — 같은 레슨을 다시 열면 기다리지 않는다 */
const loaded = new Map<string, Lesson>()

export const cachedLesson = (id: string): Lesson | null => loaded.get(id) ?? null

export const loadLesson = async (id: string): Promise<Lesson | null> => {
  const hit = loaded.get(id)
  if (hit) return hit
  const load = LOADERS[id]
  if (!load) return null
  const lesson = await load()
  loaded.set(id, lesson)
  return lesson
}
