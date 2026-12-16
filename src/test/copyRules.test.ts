import { describe, expect, it } from 'vitest'
import { BUILDER_TERMS, koLatinLeft, moneyProblems, realNames } from './copyRules'

describe('한국어 본문의 로마자 — 길에 따라', () => {
  it('누구나: 지금 규칙 그대로 — 꺾쇠 태그, 괄호 안 소문자 낱말, 이름표 한 글자만 허용', () => {
    expect(koLatinLeft({ text: '토큰(token)을 셉니다', track: 'everyone' })).toBe('')
    expect(koLatinLeft({ text: '고객 A와 고객 B', track: 'everyone' })).toBe('')
    expect(koLatinLeft({ text: '<b>굵게</b> 씁니다', track: 'everyone' })).toBe('')
    expect(koLatinLeft({ text: 'JSON으로 받습니다', track: 'everyone' })).not.toBe('')
    expect(koLatinLeft({ text: '<code>top_k</code>를 바꿉니다', track: 'everyone' })).not.toBe('')
  })

  it('만드는 사람: <code> 안의 식별자와 정해 둔 약어는 허용', () => {
    expect(koLatinLeft({ text: '<code>top_k</code>를 5로 둡니다', track: 'builder' })).toBe('')
    expect(koLatinLeft({ text: 'RAG와 MCP, JSON, API를 씁니다', track: 'builder' })).toBe('')
    expect(koLatinLeft({ text: '응답 시간 p95가 2초입니다', track: 'builder' })).toBe('')
  })

  it('만드는 사람: 목록 밖의 영어 낱말은 여전히 막는다(괄호 한 번은 허용)', () => {
    expect(koLatinLeft({ text: 'retriever가 찾습니다', track: 'builder' })).toBe('retriever')
    expect(koLatinLeft({ text: '다시 찾기(rerank)', track: 'builder' })).toBe('')
    // 약어가 낱말 안에 숨은 것은 약어가 아니다
    expect(koLatinLeft({ text: 'APIs를 부릅니다', track: 'builder' })).toBe('APIs')
  })

  it('약어 목록은 대문자 약어와 백분위 표기만 — 모델 이름 같은 낱말을 넣지 않는다', () => {
    for (const t of BUILDER_TERMS) expect(/^([A-Z]{2,5}|p\d{2})$/.test(t), t).toBe(true)
  })
})

describe('만드는 사람 레슨의 견본 달러', () => {
  const t = (ko: string, en: string) => ({ ko, en })

  it('정수 달러만, 두 언어의 수가 같으면 문제가 없다', () => {
    expect(moneyProblems(t('100만 토큰당 10달러', '$10 per million tokens'))).toEqual([])
    expect(moneyProblems(t('하루 1,200달러 · 한 달 36,000달러', '$1,200 a day, $36,000 a month'))).toEqual([])
    expect(moneyProblems(t('돈 이야기가 없는 글', 'No money here'))).toEqual([])
    // 영어 줄임말 won't의 won은 화폐가 아니다(글쓰기 안내 8절이 줄임말을 쓰게 한다)
    expect(moneyProblems(t('고쳐서는 잡히지 않아요', "prompt changes won't fix it"))).toEqual([])
    expect(moneyProblems(t('고쳐서는 잡히지 않아요', 'prompt changes won’t fix it'))).toEqual([])
  })

  it('소수 · 센트 · 다른 화폐를 막는다', () => {
    expect(moneyProblems(t('0.3달러', '$0.30'))).not.toEqual([])
    expect(moneyProblems(t('30센트', '30 cents'))).not.toEqual([])
    expect(moneyProblems(t('400원', '$400'))).not.toEqual([])
    expect(moneyProblems(t('10달러', '€10'))).not.toEqual([])
    expect(moneyProblems(t('10달러', 'about 400 won'))).not.toEqual([])
    expect(moneyProblems(t('10달러', '50 cents'))).not.toEqual([])
    // 낱말 안의 cent(recent)는 돈이 아니다
    expect(moneyProblems(t('최근 대화', 'the recent chat'))).toEqual([])
  })

  it('두 언어의 달러 수가 다르면 막는다', () => {
    expect(moneyProblems(t('10달러', '$12'))).not.toEqual([])
    expect(moneyProblems(t('10달러와 20달러', '$10'))).not.toEqual([])
  })
})

describe('실제 회사 · 모델 이름', () => {
  it('알려진 이름을 찾는다(모든 레슨)', () => {
    expect(realNames('작은 모델과 큰 모델')).toEqual([])
    expect(realNames('모델을 돌리는 회사')).toEqual([])
    expect(realNames('GPT-4o is faster')).toEqual(['GPT'])
    expect(realNames('Claude와 Gemini')).toEqual(['Claude', 'Gemini'])
  })
})
