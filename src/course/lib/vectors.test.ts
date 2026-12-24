// 20강의 수(설계 docs/lessons/20-vector-search.md 3절). 지도의 점, 거리, 순위, 구역, 검색 결과, 재현율, 시간, 가져온 토큰을 표와 비교한다
import { describe, expect, it } from 'vitest'
import { MAP, mapFloor } from '../../engine/mapLayout'
import type { MapEntity } from '../../engine/types'
import { HEADER_TOKENS, INSTRUCTION_TOKENS } from './chunks'
import {
  barP,
  CHUNK_DOTS,
  distanceOf,
  distText,
  FAINT_CLEAR,
  FAINT_COUNT,
  FAINT_GAP,
  fetchedTokens,
  GRID,
  MAP_MARGIN,
  msText,
  NAMED,
  probeOrder,
  QUESTIONS,
  rankOf,
  recallOf,
  regionOf,
  searchExact,
  searchMs,
  searchRegions,
  STORE,
  VECTOR_EVAL,
} from './vectors'

const Q = QUESTIONS.wide
const Q2 = QUESTIONS.number
const ids = (dots: { id: string }[]) => dots.map((d) => d.id)

describe('벡터 검색: 지도의 점', () => {
  it('점은 이름 있는 13개 + 흐린 34개 = 47, 질문 점 2개를 더해도 지도 상한 60 안', () => {
    expect(NAMED).toHaveLength(13)
    expect(FAINT_COUNT).toBe(34)
    expect(CHUNK_DOTS).toHaveLength(47)
    expect(CHUNK_DOTS.length + 2).toBeLessThanOrEqual(60)
    // id가 겹치지 않는다
    expect(new Set(CHUNK_DOTS.map((d) => d.id)).size).toBe(47)
  })

  it('흐린 점은 정해진 수열로 놓인다: 판 안, 질문 점에서 2.1보다 · 번호 질문 점에서 1.8보다 멀고, 어느 두 점도 0.25보다 가깝지 않다', () => {
    expect(FAINT_CLEAR).toEqual({ wide: 2.1, number: 1.8 })
    expect(FAINT_GAP).toBe(0.25)
    const faint = CHUNK_DOTS.filter((d) => !d.name)
    expect(faint).toHaveLength(FAINT_COUNT)
    for (const d of faint) {
      expect(d.x).toBeGreaterThanOrEqual(0.4)
      expect(d.x).toBeLessThanOrEqual(9.6)
      expect(d.y).toBeGreaterThanOrEqual(0.4)
      expect(d.y).toBeLessThanOrEqual(9.6)
      expect(distanceOf(d, Q)).toBeGreaterThan(2.1)
      expect(distanceOf(d, Q2)).toBeGreaterThan(1.8)
    }
    for (let i = 0; i < CHUNK_DOTS.length; i += 1)
      for (let j = i + 1; j < CHUNK_DOTS.length; j += 1) expect(distanceOf(CHUNK_DOTS[i], CHUNK_DOTS[j]), `${CHUNK_DOTS[i].id}-${CHUNK_DOTS[j].id}`).toBeGreaterThanOrEqual(0.25)
    // 늘 같은 자리(씨앗 수열)
    expect(faint.slice(0, 3).map((d) => [d.x.toFixed(2), d.y.toFixed(2)])).toEqual([
      ['0.40', '0.63'],
      ['3.89', '5.45'],
      ['2.73', '0.73'],
    ])
  })

  it('저장소: 지금 416개(자주 묻는 질문 8 · 쇼핑몰 안내 8 · 상품 설명 300 · 지난 공지 100), 오픈마켓으로 커지면 입점 상품 10만 개 × 20 = 200만 개', () => {
    expect(STORE.now).toBe(416)
    expect(STORE.parts).toEqual({ faq: 8, notes: 8, products: 300, notices: 100 })
    expect(STORE.marketProducts * STORE.perProduct).toBe(STORE.big)
    expect(STORE.big).toBe(2_000_000)
  })
})

describe('벡터 검색: 거리와 순위', () => {
  it('겨울 신발 질문 점에서 가까운 10개: 스노 부츠 0.6 · 털 안감 부츠 0.7 · 패딩 슬립온 0.9 · 겨울 신상품 공지 1.1 · 방한 운동화 1.2 · 어린이 장화 1.3 · 털 슬리퍼 1.4 · 겨울 배송 공지 1.6 · 발볼 넓은 깔창 1.8 · 털 양말 2.0', () => {
    const top = searchExact({ query: Q, k: 10 })
    expect(ids(top)).toEqual(['A', 'C', 'D', 'B', 'E', 'F', 'G', 'H', 'J', 'I'])
    expect(top.map((d) => distText(distanceOf(d, Q)))).toEqual(['0.6', '0.7', '0.9', '1.1', '1.2', '1.3', '1.4', '1.6', '1.8', '2.0'])
    // 소수 한 자리에서 모두 다르다(다섯 번째 레슨의 규칙)
    expect(new Set(top.map((d) => distText(distanceOf(d, Q)))).size).toBe(10)
    // 11위부터는 흐린 점이고 2.1보다 멀다
    expect(distanceOf(searchExact({ query: Q, k: 11 })[10], Q)).toBeGreaterThan(2.1)
  })

  it('번호 질문 점은 발볼을 다룬 청크 쪽(발볼 넓은 깔창과 패딩 슬립온 사이)에 놓인다: 가까운 3개는 다른 상품의 발볼 청크(샌들 0.4 · 구두 0.6 · 등산화 0.7), 패딩 슬립온은 지도 점 47개 가운데 5위(1.7)', () => {
    const top = searchExact({ query: Q2, k: 5 })
    expect(ids(top)).toEqual(['N1', 'N2', 'N3', 'J', 'D'])
    expect(top.map((d) => distText(distanceOf(d, Q2)))).toEqual(['0.4', '0.6', '0.7', '0.9', '1.7'])
    expect(rankOf({ query: Q2, id: 'D' })).toBe(5)
    // 가까운 3개는 모두 발볼 넓은 다른 상품의 설명이다. 패딩 슬립온이 아니고, 30412도 적혀 있지 않다
    for (const d of top.slice(0, 3)) {
      expect(d.id).not.toBe('D')
      expect(d.name!.ko).toContain('발볼 넓은')
      expect(d.source!.ko).toBe('상품 설명')
      expect(d.note ?? '').not.toContain('30412가 적혀')
    }
    // 질문 점은 패딩 슬립온과 발볼 넓은 깔창 사이에 있어서, 겨울 신발 질문 점보다 깔창에 가깝다
    const byId = (id: string) => NAMED.find((d) => d.id === id)!
    expect(distanceOf(Q2, byId('J'))).toBeLessThan(distanceOf(Q, byId('J')))
    expect(Q2.x).toBeGreaterThan(byId('N2').x)
    expect(Q2.x).toBeLessThan(byId('D').x)
    // 다른 상품의 발볼 청크는 겨울 신발 질문의 가까운 10개에 끼지 않는다
    for (const id of ['N1', 'N2', 'N3']) expect(distanceOf(byId(id), Q), id).toBeGreaterThan(2.1)
  })

  it('거리 글자는 소수 한 자리, 막대 길이는 1 − 거리 / 2.5를 0 ~ 1로 자른다(먼 점은 0)', () => {
    expect(distText(0.64)).toBe('0.6')
    expect(distText(2.012)).toBe('2.0')
    expect(barP(0.5)).toBeCloseTo(0.8)
    expect(barP(2.5)).toBe(0)
    expect(barP(6.78)).toBe(0)
    expect(barP(-1)).toBe(1)
  })
})

describe('벡터 검색: 구역', () => {
  it('구역은 판 전체(여백 포함)를 4 × 4로 나눈 칸이고, 점은 엔진이 그리는 칸과 같은 칸에 든다', () => {
    expect(GRID).toBe(4)
    expect(MAP_MARGIN).toBe(MAP.margin)
    const entity = { domain: { x: [0, 10], y: [0, 10] } } as unknown as MapEntity
    const foot = { x0: 0, y0: 0, x1: 300, y1: 300 }
    for (const d of [...CHUNK_DOTS, Q, Q2]) {
      const f = mapFloor({ entity, foot, x: d.x, y: d.y })
      const engineCell = [Math.floor(f.x / 75), Math.floor(f.y / 75)]
      expect(regionOf(d), JSON.stringify(d)).toEqual(engineCell)
    }
  })

  it('겨울 신발 질문은 구역 [2, 2], 패딩 슬립온은 옆 구역 [1, 2]. 재는 구역 순서는 [2, 2] → [1, 2] → [2, 1]', () => {
    expect(regionOf(Q)).toEqual([2, 2])
    const byId = (id: string) => NAMED.find((d) => d.id === id)!
    for (const id of ['A', 'C', 'B', 'E', 'G', 'I']) expect(regionOf(byId(id)), id).toEqual([2, 2])
    for (const id of ['D', 'F', 'H', 'J']) expect(regionOf(byId(id)), id).toEqual([1, 2])
    expect(probeOrder(Q).slice(0, 3)).toEqual([
      [2, 2],
      [1, 2],
      [2, 1],
    ])
  })

  it('번호 질문은 패딩 슬립온과 같은 구역 [1, 2], 재는 구역 순서 [1, 2] → [1, 3]. 발볼 청크 셋도 [1, 2]', () => {
    expect(regionOf(Q2)).toEqual([1, 2])
    expect(probeOrder(Q2).slice(0, 2)).toEqual([
      [1, 2],
      [1, 3],
    ])
    for (const id of ['N1', 'N2', 'N3', 'D']) expect(regionOf(NAMED.find((d) => d.id === id)!), id).toEqual([1, 2])
  })

  it('구역 1개만 재면 3개는 스노 부츠 · 털 안감 부츠 · 겨울 신상품 공지(패딩 슬립온을 놓침), 구역 2개는 가져올 개수 1 · 3 · 5 · 10 모두 정확 검색과 같다', () => {
    expect(ids(searchRegions({ query: Q, k: 3, probes: 1 }))).toEqual(['A', 'C', 'B'])
    for (const k of [1, 3, 5, 10]) expect(ids(searchRegions({ query: Q, k, probes: 2 })), `${k}`).toEqual(ids(searchExact({ query: Q, k })))
    // 번호 질문: 패딩 슬립온은 잰 구역 안에 있는데도 3개에 들지 못한다. 근사 검색 때문에 놓친 것이 아니다
    expect(ids(searchRegions({ query: Q2, k: 3, probes: 2 }))).toEqual(['N1', 'N2', 'N3'])
    expect(ids(searchRegions({ query: Q2, k: 5, probes: 2 }))).toEqual(ids(searchExact({ query: Q2, k: 5 })))
  })
})

describe('벡터 검색: 재현율, 시간, 가져온 토큰', () => {
  it('평가 세트에 두 질문: 겨울 신발 질문에 필요한 청크는 스노 부츠와 패딩 슬립온, 번호 질문은 패딩 슬립온', () => {
    expect(VECTOR_EVAL.map((q) => [q.id, q.needed])).toEqual([
      ['wide', ['A', 'D']],
      ['number', ['D']],
    ])
  })

  it('재현율: 정확 100% · 구역 1개 50% · 구역 2개 100% · 가져올 개수 1은 50% · 번호 질문 0%', () => {
    const need = VECTOR_EVAL[0].needed
    expect(recallOf({ fetched: searchExact({ query: Q, k: 3 }), needed: need })).toBe(1)
    expect(recallOf({ fetched: searchRegions({ query: Q, k: 3, probes: 1 }), needed: need })).toBe(0.5)
    expect(recallOf({ fetched: searchRegions({ query: Q, k: 3, probes: 2 }), needed: need })).toBe(1)
    expect([1, 3, 5, 10].map((k) => recallOf({ fetched: searchRegions({ query: Q, k, probes: 2 }), needed: need }))).toEqual([0.5, 1, 1, 1])
    expect(recallOf({ fetched: searchExact({ query: Q2, k: 3 }), needed: VECTOR_EVAL[1].needed })).toBe(0)
    expect(recallOf({ fetched: searchRegions({ query: Q2, k: 3, probes: 2 }), needed: VECTOR_EVAL[1].needed })).toBe(0)
  })

  it('검색 시간(예시, 청크 1,000개에 1밀리초, 구역 크기는 모두 같다): 416개 0.4 · 200만 개 2,000 · 구역 1개 125 · 2개 250 · 3개 375밀리초', () => {
    expect(msText(searchMs({ chunks: STORE.now }))).toBe('0.4')
    expect(msText(searchMs({ chunks: STORE.big }))).toBe('2,000')
    expect([1, 2, 3].map((probes) => msText(searchMs({ chunks: STORE.big, probes })))).toEqual(['125', '250', '375'])
    // 구역 2개는 정확 검색의 1/8
    expect(Math.round(searchMs({ chunks: STORE.big }) / searchMs({ chunks: STORE.big, probes: 2 }))).toBe(8)
  })

  it('가져온 토큰 = 청크마다 (길이 + 머리글 20) + 지시 20: 가져올 개수 1 · 3 · 5 · 10은 140 · 380 · 670 · 1,320, 구역 1개의 3개는 430, 번호 질문은 380', () => {
    expect(HEADER_TOKENS).toBe(20)
    expect(INSTRUCTION_TOKENS).toBe(20)
    expect([1, 3, 5, 10].map((k) => fetchedTokens(searchRegions({ query: Q, k, probes: 2 })))).toEqual([140, 380, 670, 1320])
    expect(fetchedTokens(searchRegions({ query: Q, k: 3, probes: 1 }))).toBe(430)
    expect(fetchedTokens(searchExact({ query: Q2, k: 3 }))).toBe(380)
  })

  it('어린이 장화(F)는 발볼이 넓지만 어린이 신발이라 이 질문에 필요한 청크가 아니다. lib의 설명과 필요한 청크 표가 맞는다', () => {
    const f = NAMED.find((d) => d.id === 'F')!
    expect(f.note).toBeTruthy()
    expect(VECTOR_EVAL[0].needed).not.toContain('F')
  })
})
