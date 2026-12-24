// 37강의 계산. 표는 docs/lessons/37-requirements-to-design.md 3절
import { describe, expect, it } from 'vitest'
import { ROUTER_COST } from './choosing'
import { monthOf, QUESTIONS as CHAT_QUESTIONS } from './napkin'
import { firstAfter } from './promptCache'
import {
  brokenOf, CACHED_COST, designOf, type Design, DESIGNS, EVERY_HOURS, HARD_SHARE, ITEM_KINDS, KEPT, MANY, NEED, pickFor, QUESTIONS, READ_ALL, READ_PICKED, resultOf, RUSH_MINUTE, VISITS, VOLUMES,
} from './requirements'

const of = (d: Partial<Design>, questions = QUESTIONS) => resultOf({ design: designOf(d), questions })
const row = (d: Partial<Design>, questions?: number) => {
  const r = of(d, questions)
  return [r.cost, r.first, r.rate]
}

describe('요구 사항에서 설계로: 계산', () => {
  it('하루 질문은 상품 페이지를 연 횟수에서 나온다', () => {
    expect(VISITS / 10).toBe(QUESTIONS)
  })

  it('읽는 글: 다 넣으면 9,000토큰(1.1초), 찾아 넣으면 1,200토큰(0.4초). 앞 레슨에 나온 두 점이다', () => {
    expect([READ_ALL, READ_PICKED]).toEqual([9000, 1200])
    expect([firstAfter(READ_ALL), firstAfter(READ_PICKED)]).toEqual([1.1, 0.4])
  })

  it('평가 세트는 스무 문항이고, 어려운 질문은 열에 셋이다', () => {
    expect(ITEM_KINDS.reduce((n, k) => n + k.count, 0)).toBe(20)
    expect(HARD_SHARE).toBe(30)
  })

  it('설계별 한 달 비용, 첫 글자까지, 통과율', () => {
    expect(row({})).toEqual([3312, 1.9, 95])
    expect(row({ search: true })).toEqual([504, 1.4, 90])
    expect(row({ search: true, model: 'small' })).toEqual([101, 0.9, 70])
    expect(row({ search: true, model: 'split' })).toEqual([236, 1.6, 90])
    expect(row({ search: true, model: 'split', stream: true })).toEqual([236, 0.8, 90])
  })

  it('비용은 어림 계산 레슨의 계산과 같다(찾아 넣은 요청 하나는 챗봇의 요청 하나와 같은 크기)', () => {
    expect(of({ search: true }, CHAT_QUESTIONS).cost).toBe(monthOf({ questions: CHAT_QUESTIONS, tools: 0 }).cost)
    expect(of({}).readCost + of({}).writeCost).toBe(3312)
    expect([of({}).readCost, of({}).writeCost]).toEqual([3240, 72])
  })

  it('라우터 비용은 모델 고르기 레슨과 같은 방법으로 계산한다', () => {
    const r = resultOf({ design: designOf({ search: true, model: 'split' }), questions: CHAT_QUESTIONS })
    expect(Math.round(r.routerCost)).toBe(ROUTER_COST)
  })

  it('캐시: 같은 상품의 질문은 4시간에 한 번이라 5분 남는 캐시가 늘 사라진 뒤라서 저장 요금만 더 든다', () => {
    expect(EVERY_HOURS).toBe(4)
    expect(EVERY_HOURS * 60).toBeGreaterThan(KEPT)
    expect(CACHED_COST).toBe(4120)
    expect(CACHED_COST).toBeGreaterThan(of({}).cost)
  })

  it('단계별로 못 지킨 요구 사항', () => {
    const broken = (d: Partial<Design>) => brokenOf(of(d))
    expect(broken({})).toEqual(['cost', 'first'])
    expect(broken({ search: true })).toEqual(['cost'])
    expect(broken({ search: true, model: 'small' })).toEqual(['rate'])
    expect(broken({ search: true, model: 'split' })).toEqual(['first'])
    expect(broken({ search: true, model: 'split', stream: true })).toEqual([])
  })

  it('질문 수마다 요구 사항을 모두 지키는 가장 단순한 설계. 20,000개는 지키는 설계가 없다', () => {
    const picked = VOLUMES.map((questions) => pickFor(questions))
    expect(picked.map((p) => p.fits)).toEqual([true, true, true, false])
    expect(picked.map((p) => p.design)).toEqual([
      designOf({ stream: true }),
      designOf({ search: true }),
      designOf({ search: true, model: 'split', stream: true }),
      designOf({ search: true, model: 'split', stream: true }),
    ])
    expect(picked.map((p) => [p.result.cost, p.result.first, p.result.rate])).toEqual([[276, 1.1, 95], [168, 1.4, 90], [236, 0.8, 90], [787, 0.8, 90]])
    for (const design of DESIGNS) expect(brokenOf(resultOf({ design, questions: MANY }))).not.toEqual([])
  })

  it('고른 설계보다 손이 덜 가는 설계는 모두 요구 사항을 하나 이상 못 지킨다', () => {
    for (const questions of VOLUMES) {
      const { design } = pickFor(questions)
      for (const d of DESIGNS.slice(0, DESIGNS.findIndex((x) => JSON.stringify(x) === JSON.stringify(design)))) expect(brokenOf(resultOf({ design: d, questions }))).not.toEqual([])
    }
  })

  it('목표', () => {
    expect(NEED).toEqual({ questions: 6000, cost: 300, first: 1.5, rate: 90 })
  })

  it('행사 날의 1분: 작은 모델이 받는 요청은 분류 요청과 쉬운 질문의 합이라 한도를 넘는다', () => {
    expect(RUSH_MINUTE).toEqual({ questions: 480, small: 816, big: 144, limit: 300 })
  })
})
