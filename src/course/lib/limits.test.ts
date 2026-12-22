// 34강의 셈. 표는 docs/lessons/34-limits-retries-observability.md 3절. 30강의 몰리는 1분 · 33강의 작은 모델과 이어지는지도 본다
import { describe, expect, it } from 'vitest'
import { AT_ONCE, BACKUP, LIMIT_PER_MINUTE, NONE, RATES, REQUESTS, run, SHORT_WAITS, spreadOf, TRACE, WAITING, WAITS } from './limits'
import { RUSH } from './napkin'

describe('한도·재시도·관측 — 셈', () => {
  it('30강의 몰리는 1분: 요청 600개, 한도는 그 절반', () => {
    expect(REQUESTS).toBe(RUSH.perMinute)
    expect(LIMIT_PER_MINUTE).toBe(300)
  })

  it('규칙마다의 결과: 거절 · 다시 보냄 · 답을 받은 % · 95%가 받은 시간', () => {
    const row = (o: ReturnType<typeof run>) => [o.rejected, o.resent, o.rate, Number(o.p95.toFixed(1))]
    expect([NONE, AT_ONCE, WAITING, BACKUP].map(row)).toEqual([
      [300, 0, 50, 1.2],
      [1200, 900, 50, 1.2],
      [1482, 1387, 84, 78.1],
      [300, 0, 100, 1.2],
    ])
    // 7단계 본문: 같은 15개를 오래 기다려 받으면 더 많이 받지만 1분이 넘는다
    expect(row(run({ rate: 15, backup: true, waits: WAITS })).slice(2)).toEqual([98, 67.3])
    expect(RATES.map((rate) => row(run({ rate, backup: true, waits: SHORT_WAITS })))).toEqual([
      [0, 0, 100, 1.2],
      [300, 0, 100, 1.2],
      [2501, 828, 70, 7.7],
      [4438, 1508, 54, 7.9],
    ])
  })

  it('어떤 규칙에서도 답을 받은 것과 못 받은 것을 더하면 온 요청이고, 늘 같은 값이 나온다', () => {
    for (const o of [NONE, AT_ONCE, WAITING, BACKUP]) expect(o.answered + o.missed).toBe(o.requests)
    expect(run({ waits: WAITS })).toEqual(WAITING)
  })

  it('기다렸다 보내면 300개는 바로, 89개는 1분을 넘겨 받는다', () => {
    expect(spreadOf(WAITING)).toEqual([300, 7, 39, 70, 89])
    expect(spreadOf(WAITING).reduce((a, b) => a + b, 0)).toBe(WAITING.answered)
  })

  it('기록 하나: 거절 → 대신할 모델 → 도구 → 거절 → 대신할 모델이 빈틈없이 이어진다', () => {
    const order = [TRACE.refused[0], TRACE.backup[0], TRACE.tool, TRACE.refused[1], TRACE.backup[1]]
    expect(order[0].from).toBe(0)
    order.slice(1).forEach((b, i) => expect(b.from).toBe(order[i].to))
    expect(order.at(-1)!.to).toBe(TRACE.total)
  })
})
