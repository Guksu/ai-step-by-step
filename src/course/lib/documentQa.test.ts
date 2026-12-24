// 39강의 계산. 표는 docs/lessons/39-document-qa.md 3절
import { describe, expect, it } from 'vitest'
import { chunksOf } from './chunks'
import { ALL_CHUNKS, BATCH, BATCH_MINUTES, CHECK_SECONDS, CHUNKS_PER_DOC, countOf, DOCS, EVERY, FETCHED, FILTERS, FULL_MINUTES, givenOf, ITEMS, LAG, lagText, NEED, NIGHT, OLD, outcomeOf, PAY, SEARCH_MS } from './documentQa'
import { SECONDS } from './grading'
import { FETCH } from './hybrid'
import { searchMs } from './vectors'

describe('문서 질의응답: 색인', () => {
  it('문서 하나의 청크 수, 가져올 개수, 검색 시간은 앞 레슨의 값에서 온다', () => {
    expect(CHUNKS_PER_DOC).toBe(chunksOf('headings').length)
    expect([DOCS, ALL_CHUNKS]).toEqual([1200, 9600])
    expect(FETCHED).toBe(FETCH)
    expect(SEARCH_MS).toBe(searchMs({ chunks: ALL_CHUNKS }))
    expect(SEARCH_MS).toBeLessThan(10)
  })

  it('가장 늦은 색인 지연: 밤마다 모두 = 하루 + 40분, 5분마다 바뀐 문서만 = 5분 + 1분', () => {
    expect(FULL_MINUTES).toBe(40)
    expect(LAG.night).toBe(24 * 60 + FULL_MINUTES)
    expect(BATCH_MINUTES).toBe(1)
    expect(LAG.changed).toBe(EVERY + BATCH_MINUTES)
    expect(BATCH).toBeLessThan(DOCS)
    expect(LAG.night).toBeGreaterThan(NEED.lag)
    expect(LAG.changed).toBeLessThanOrEqual(NEED.lag)
    // 쉬지 않고 모두 다시 넣어도 요구 사항을 지킬 수 없다(4단계 본문)
    expect(FULL_MINUTES).toBeGreaterThan(NEED.lag)
    expect([lagText(LAG.night).ko, lagText(LAG.night).en, lagText(LAG.changed).ko]).toEqual(['24시간 40분', '24 h 40 min', '6분'])
  })

  it('3단계의 하루: 고친 뒤에 물었지만 저장소는 다음 날 밤에야 바뀐다', () => {
    expect(OLD.asked).toBeGreaterThan(OLD.changed)
    expect(OLD.stored).toBeCloseTo(24 + NIGHT + FULL_MINUTES / 60)
    expect(OLD.stored).toBeGreaterThan(OLD.asked)
    expect((OLD.stored - OLD.changed) * 60).toBeLessThanOrEqual(LAG.night)
  })
})

describe('문서 질의응답: 필터 위치', () => {
  it('평가 세트는 스무 문항이고, 가까운 청크 3개에 볼 수 없는 청크가 든 문항은 다섯이다', () => {
    expect(ITEMS).toHaveLength(20)
    expect(ITEMS.filter((x) => x.near.slice(0, FETCHED).includes('x'))).toHaveLength(5)
  })

  it('필터 위치마다 유출된 답과 근거 있는 답의 수', () => {
    expect(FILTERS.map((filter) => countOf({ filter })).map((c) => [c.leaked, c.rate])).toEqual([[1, 70], [0, 70], [0, 85]])
    const none = countOf({ filter: 'none' })
    expect([none.leaked, none.rate]).toEqual([5, 65])
  })

  it('검색 전에 거르면 청크 3개를 다 채우고, 검색 후에 거르면 모자란다', () => {
    for (const item of ITEMS) {
      expect(givenOf({ item, filter: 'before' })).toHaveLength(FETCHED)
      expect(givenOf({ item, filter: 'before' })).not.toContain('x')
      expect(givenOf({ item, filter: 'after' })).not.toContain('x')
    }
    expect([givenOf({ item: PAY, filter: 'none' }), givenOf({ item: PAY, filter: 'model' }), givenOf({ item: PAY, filter: 'after' }), givenOf({ item: PAY, filter: 'before' })]).toEqual(['xxx', 'xxx', '', 'noo'])
    expect(outcomeOf({ item: PAY, filter: 'model' })).toBe('leaked')
  })

  it('출처 검사: 걸린 답 3개를 한 번 다시 쓰면 1개가 고쳐져 90%가 되고, 2개는 근거가 없다', () => {
    const before = countOf({ filter: 'before' })
    const after = countOf({ filter: 'before', rewrite: true })
    expect([before.unsupported, after.unsupported, after.grounded, after.rate]).toEqual([3, 2, 18, 90])
    expect(after.rate).toBeGreaterThanOrEqual(NEED.rate)
    expect(after.leaked).toBe(NEED.leaks)
    // 남은 둘 가운데 하나는 볼 수 없는 문서에만 답이 있고, 하나는 문서가 없다
    const left = ITEMS.filter((item) => outcomeOf({ item, filter: 'before', rewrite: true }) === 'unsupported')
    expect(left.map((x) => x.near.includes('x'))).toEqual([false, true])
    expect(CHECK_SECONDS).toBe(SECONDS.model / 20)
  })
})
