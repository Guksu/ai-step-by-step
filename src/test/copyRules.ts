// 레슨 한국어 글에 남은 로마자를 찾는다. 누구나 레슨은 코드·약어를 쓰지 않고(AGENTS 규칙 3), 만드는 사람 레슨은
// 코드 조각의 식별자와 정해 둔 약어만 쓴다(docs/writing.md "만드는 사람 레슨"). 시험 파일이 길별로 나뉘어도
// 규칙은 여기 한 곳에만 둔다
import type { Track } from '../course/types'

/** 만드는 사람 레슨의 한국어 글에 그대로 써도 되는 약어. 레슨에서 처음 나올 때 한국어로 한 줄 푼다 */
export const BUILDER_TERMS = ['RAG', 'MCP', 'JSON', 'API', 'URL', 'ID', 'p50', 'p95', 'p99'] as const

const TERM = new RegExp(`(?<![A-Za-z0-9_])(${BUILDER_TERMS.join('|')})(?![A-Za-z0-9_])`, 'g')

/** 규칙이 허용하는 것을 지우고 남은 로마자 낱말을 공백으로 이어 돌려준다(없으면 빈 글) */
export const koLatinLeft = ({ text, track }: { text: string; track: Track }): string => {
  let s = text
  if (track === 'builder') s = s.replace(/<code>[^<]*<\/code>/g, '').replace(TERM, '')
  s = s
    .replace(/<[^>]+>/g, '')
    .replace(/\(([a-z ]+)\)/g, '')
    .replace(/(?<![A-Za-z])[A-Z](?![A-Za-z])/g, '')
  return (s.match(/[A-Za-z][A-Za-z0-9_]*/g) ?? []).join(' ')
}

// ── 돈(만드는 사람 레슨) ──────────────────────────────────
// 사용자 결정(2026-12-15): 만드는 사람 레슨은 정수 견본 달러를 쓴다 — 두 언어가 같은 수를 쓰도록 소수 · 센트 · 다른 화폐는 막는다.
// 누구나 레슨의 돈 낱말 금지(lessons.test.ts "글쓰기 점검")는 그대로다

const KO_DOLLAR = /(\d[\d,]*(?:\.\d+)?)\s*달러/g
const EN_DOLLAR = /\$\s?(\d[\d,]*(?:\.\d+)?)/g
// won't(줄임말)의 won은 화폐가 아니다 — 영어는 줄임말을 쓴다(글쓰기 안내 8절)
// cents는 낱말 경계를 앞뒤에 둔다 — "recent"의 끝이 걸리지 않게
const OTHER_MONEY = /센트|\bcents?\b|¢|₩|\d\s*원(?![가-힣])|€|£|¥|\d\s*엔(?![가-힣])|\b(?:won(?![’']t)|euros?|yen)\b/i

const amounts = (text: string, re: RegExp) => [...text.matchAll(re)].map((m) => m[1])

/** 한 글(두 언어)의 돈 문제를 돌려준다(없으면 빈 배열) */
export const moneyProblems = ({ ko, en }: { ko: string; en: string }): string[] => {
  const out: string[] = []
  const k = amounts(ko, KO_DOLLAR)
  const e = amounts(en, EN_DOLLAR)
  for (const v of [...k, ...e]) if (v.includes('.')) out.push(`소수 달러: ${v}`)
  if (OTHER_MONEY.test(ko) || OTHER_MONEY.test(en)) out.push(`달러가 아닌 돈: ${ko} / ${en}`)
  const norm = (xs: string[]) => xs.map((x) => x.replace(/,/g, '')).sort().join('|')
  if (norm(k) !== norm(e)) out.push(`두 언어의 달러 수가 다르다: [${k.join(', ')}] / [${e.join(', ')}]`)
  return out
}

// ── 실제 회사 · 모델 이름(모든 레슨) ─────────────────────
// AGENTS 규칙 4: 견본 숫자만, 특정 모델 이름 · 실제 가격은 쓰지 않는다. 낱말 경계로 찾는다(대소문자 그대로 — "gemini"는 별자리일 수 있지만 레슨에 없다)
const REAL_NAMES = ['GPT', 'ChatGPT', 'OpenAI', 'Claude', 'Anthropic', 'Gemini', 'Bard', 'Llama', 'Meta AI', 'Mistral', 'Mixtral', 'Cohere', 'DeepSeek', 'Qwen', 'Grok', 'Copilot', 'Perplexity']
const REAL_NAME = new RegExp(`(?<![A-Za-z])(${REAL_NAMES.join('|')})(?![A-Za-z])`, 'g')

export const realNames = (text: string): string[] => [...text.matchAll(REAL_NAME)].map((m) => m[1])
