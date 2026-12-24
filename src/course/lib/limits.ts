// 34강: 한도·재시도·모니터링. 숫자는 예시이고 설계(docs/lessons/34-limits-retries-observability.md) 3절의 표에서 온다.
// 30강에서 어림한 "할인 첫 1분의 요청 600개"가 실제로 온 날이다. 다시 보낸 요청이 새 요청과 같은 자리를 두고 겹치는 일은 손으로 어림하면 틀리기 쉬워서,
// 거절, 재시도, 기다린 시간은 지어내지 않고 여기서 요청을 하나씩 시뮬레이션해 센다.
// 난수는 시드를 고정해서 늘 같은 값이 나온다. 이 파일은 lib/index.ts로 내보내지 않는다(이 레슨만 쓴다)
import { RUSH as NAPKIN_RUSH, SECONDS } from './napkin'

// ── 주어진 수 ─────────────────────────────────────────────

/** 몰리는 동안(초) */
export const RUSH_SECONDS = 60
/** 몰릴 때 1초에 오는 요청(30강) */
export const RATE = NAPKIN_RUSH.perSecond
export const REQUESTS = RATE * RUSH_SECONDS
/** 모델 하나가 1초에 받는 요청. 1분에 300개를 고르게 나눈 값이다 */
export const LIMIT = 5
export const LIMIT_PER_MINUTE = LIMIT * RUSH_SECONDS
/** 답 하나에 걸리는 시간(초). 큰 모델은 30강의 1.2초, 대체 모델은 읽기 0.4초에 세 배 빠르게 쓴다(33강) */
export const ANSWER_SECONDS = { main: SECONDS, backup: 0.7 } as const
/** 몰리는 1분이 지난 뒤 1초에 오는 요청 */
const LATER_RATE = 1

// ── 다시 보내는 규칙 ──────────────────────────────────────

/** 3단계: 거절되면 곧바로 세 번까지 */
export const NOW_TRIES = 3
/** 4단계: 2, 4, 8, 16, 32초쯤 기다렸다가 다섯 번까지 */
export const WAITS = [2, 4, 8, 16, 32]
/** 7단계: 두 모델이 모두 거절하면 2초, 4초쯤 뒤 두 번까지 */
export const SHORT_WAITS = WAITS.slice(0, 2)

type Rule = {
  /** 1초에 오는 요청 */
  rate?: number
  /** 다시 보내기 전에 기다리는 시간(초). 0이면 곧바로 */
  waits?: number[]
  /** 거절되면 곧바로 대체 모델에게 */
  backup?: boolean
}
type Req = { at: number; rush: boolean; rejected: number; resent: number; seconds?: number; by?: 'main' | 'backup' }
type Send = { t: number; id: number; tries: number }

/** 함께 거절된 요청이 함께 돌아오지 않도록 기다리는 시간을 0.5~1.5배 사이에서 무작위로 바꾼다 */
const spread = (r: number) => 0.5 + r

/** 요청을 하나씩 시뮬레이션한다. 한도는 1초에 LIMIT개씩 고르게 채워지고, 쓰지 않은 자리는 1초치까지만 남는다 */
export const run = ({ rate = RATE, waits = [], backup = false }: Rule = {}) => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const reqs: Req[] = []
  const queue: Send[] = []
  /** 보내는 시각 순서대로 대기열에 끼운다(시각이 같으면 먼저 온 요청부터) */
  const send = (s: Send) => {
    let lo = 0
    let hi = queue.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (queue[mid].t < s.t || (queue[mid].t === s.t && queue[mid].id <= s.id)) lo = mid + 1
      else hi = mid
    }
    queue.splice(lo, 0, s)
  }
  const arrive = ({ at, rush }: { at: number; rush: boolean }) => queue.push({ t: at, id: reqs.push({ at, rush, rejected: 0, resent: 0 }) - 1, tries: 0 })
  for (let i = 0; i < rate * RUSH_SECONDS; i++) arrive({ at: i / rate, rush: true })
  for (let i = 0; i < LATER_RATE * RUSH_SECONDS * 4; i++) arrive({ at: RUSH_SECONDS + i / LATER_RATE, rush: false })

  const room = { main: { left: 1, t: 0 }, backup: { left: 1, t: 0 } }
  const take = ({ model, t }: { model: 'main' | 'backup'; t: number }) => {
    const r = room[model]
    r.left = Math.min(LIMIT, r.left + (t - r.t) * LIMIT)
    r.t = t
    // 1/3초처럼 나누어떨어지지 않는 수를 더하면 1에 조금 못 미친다
    if (r.left < 1 - 1e-6) return false
    r.left -= 1
    return true
  }
  for (let s = queue.shift(); s; s = queue.shift()) {
    const { t, id, tries } = s
    const req = reqs[id]
    const by = (backup ? (['main', 'backup'] as const) : (['main'] as const)).find((model) => {
      const ok = take({ model, t })
      if (!ok) req.rejected += 1
      return ok
    })
    if (by) {
      req.by = by
      req.seconds = t - req.at + ANSWER_SECONDS[by]
    } else if (tries < waits.length) {
      req.resent += 1
      send({ t: t + waits[tries] * (waits[tries] ? spread(random()) : 0), id, tries: tries + 1 })
    }
  }

  const rush = reqs.filter((r) => r.rush)
  const seconds = rush.flatMap((r) => (r.seconds === undefined ? [] : [r.seconds])).sort((a, b) => a - b)
  const within = (share: number) => seconds[Math.ceil(seconds.length * share) - 1]
  const sum = (key: 'rejected' | 'resent') => rush.reduce((n, r) => n + r[key], 0)
  return {
    requests: rush.length,
    rejected: sum('rejected'),
    resent: sum('resent'),
    answered: seconds.length,
    missed: rush.length - seconds.length,
    /** 답을 받은 요청의 비율(%) */
    rate: Math.round((seconds.length / rush.length) * 100),
    byBackup: rush.filter((r) => r.by === 'backup').length,
    seconds,
    average: seconds.reduce((n, s) => n + s, 0) / seconds.length,
    half: within(0.5),
    /** 답을 받은 요청의 95%가 이 안에 받았다 */
    p95: within(0.95),
  }
}
export type Outcome = ReturnType<typeof run>

export const NONE = run()
export const AT_ONCE = run({ waits: Array(NOW_TRIES).fill(0) })
export const WAITING = run({ waits: WAITS })
export const BACKUP = run({ backup: true, waits: SHORT_WAITS })

/** 5단계 막대: 답을 받기까지 걸린 시간의 구간(초, 구간의 위쪽 끝) */
export const BINS = [2, 10, 30, 60, Infinity]
export const spreadOf = (o: Outcome) => BINS.map((to, i) => o.seconds.filter((s) => s <= to && s > (BINS[i - 1] ?? 0)).length)

/** 7단계 슬라이더: 1초에 오는 요청 */
export const RATES = [5, 10, 15, 20]

// ── 9단계: 요청 하나의 기록(초) ───────────────────────────

/** 받는 곳을 바꿔 달라는 부탁 하나. 모델을 두 번 호출하고 두 번 모두 큰 모델이 거절해 대체 모델이 썼다 */
export const TRACE = {
  refused: [
    { from: 0, to: 0.1 },
    { from: 1, to: 1.1 },
  ],
  backup: [
    { from: 0.1, to: 0.7 },
    { from: 1.1, to: 1.8 },
  ],
  tool: { from: 0.7, to: 1 },
  total: 1.8,
} as const
