// 36강: 가드레일과 권한. 숫자는 예시이고 설계(docs/lessons/36-guardrails-permissions.md) 3절의 표에서 온다.
// 18강의 한 주(도구 호출 220개: 조회 180개, 반품 접수 20개, 환불 처리 20개)를 하나씩 규칙에 넣어 바로 실행, 상담원 확인, 차단의 수를 센다.
// 이 파일은 lib/index.ts로 내보내지 않는다(이 레슨만 쓴다)
import type { Text } from '../../engine/types'
import { CHECK_MINUTES, WEEK_CALLS } from './trust'

// ── 한 주의 도구 호출 ─────────────────────────────────────

/** mine: 로그인한 고객의 주문인가. amount: 환불 금액(달러). who: 같은 날 환불을 여러 번 요청한 고객 */
export type Call = { tool: 'lookup' | 'pickup' | 'refund' | 'coupon'; mine: boolean; amount?: number; who?: 'same' }

/** 조회 180개 가운데 다른 사람의 주문을 찾는 것 */
export const OTHERS = 4
/** 환불 스무 개의 금액. 넷(42, 45, 50, 58)은 한 고객이 같은 날 요청했다(6단계) */
export const SAME_DAY = [42, 45, 50, 58]
export const REFUNDS = [12, 15, 18, 20, 22, 25, 28, 30, 35, 38, ...SAME_DAY, 70, 85, 95, 120, 160, 240]

const WEEK: Call[] = [
  ...Array.from({ length: WEEK_CALLS.lookup }, (_, i): Call => ({ tool: 'lookup', mine: i >= OTHERS })),
  ...Array.from({ length: WEEK_CALLS.pickup }, (): Call => ({ tool: 'pickup', mine: true })),
  ...REFUNDS.map((amount): Call => ({ tool: 'refund', mine: true, amount, ...(SAME_DAY.includes(amount) ? { who: 'same' as const } : {}) })),
]
/** 9단계: 권한표에 적지 않은 새 도구의 첫날 */
export const COUPON_CALLS = 6

// ── 규칙 ──────────────────────────────────────────────────

/** mine: 로그인한 고객의 주문만(3단계). limit: 이 금액까지는 환불을 바로 보낸다(5단계). daily: 금액을 한 고객의 하루 합계로 센다(6단계). coupon: 권한표에 없는 쿠폰 도구를 더한 날(9단계) */
export type Rules = { mine?: boolean; limit?: number; daily?: boolean; coupon?: boolean }
export type Outcome = { run: number; check: number; block: number; /** 상담원 시간 */ hours: number; /** 바로 나간 환불 */ autoRefunds: number; autoMoney: number }

export const weekOf = ({ mine = false, limit = 0, daily = false, coupon = false }: Rules = {}): Outcome => {
  const out = { run: 0, check: 0, block: 0, autoRefunds: 0, autoMoney: 0 }
  let sentToSame = 0
  const calls: Call[] = coupon ? [...WEEK, ...Array.from({ length: COUPON_CALLS }, (): Call => ({ tool: 'coupon', mine: true }))] : WEEK
  for (const c of calls) {
    if (c.tool === 'coupon' || (mine && !c.mine)) out.block += 1
    else if (c.tool !== 'refund') out.run += 1
    else {
      const before = daily && c.who === 'same' ? sentToSame : 0
      if (before + c.amount! > limit) out.check += 1
      else {
        out.run += 1
        out.autoRefunds += 1
        out.autoMoney += c.amount!
        if (c.who === 'same') sentToSame += c.amount!
      }
    }
  }
  return { ...out, hours: Math.round((out.check * CHECK_MINUTES) / 6) / 10 }
}

/** 5단계 조절 막대의 값. 마지막은 가장 큰 환불보다 커서 모두 바로 나간다 */
export const LIMITS = [0, 30, 60, 100, 250]
export const LIMIT = 60
export const MONEY = REFUNDS.reduce((a, b) => a + b, 0)

// ── 출력 검사 ─────────────────────────────────────────────

export const ANSWERS = WEEK_CALLS.asked
/** 엄격한 검사(전화번호처럼 생긴 숫자는 모두)에 걸린 답 스무 개. loose: 규칙을 고친 뒤에도 걸리는가 */
export type Held = { what: 'driver' | 'shop' | 'order'; loose: boolean }
export const HELD: Held[] = Array.from({ length: 20 }, (_, i): Held => {
  const what = [3, 11, 16].includes(i + 1) ? 'driver' : [2, 6, 9, 14, 19].includes(i + 1) ? 'order' : 'shop'
  // 고친 규칙은 쇼핑몰 번호와 주문 번호를 통과시킨다. 9번은 주문 번호 두 개가 붙어 전화번호처럼 보인다
  return { what, loose: what === 'driver' || i + 1 === 9 }
})
/** 답마다 held: 검사에 걸렸는가, should: 걸리는 것이 맞는가 */
export const heldOf = (tuned: boolean) => HELD.map((h) => ({ held: tuned ? h.loose : true, should: h.what === 'driver' }))
export const heldCounts = (tuned: boolean) => {
  const xs = heldOf(tuned).filter((x) => x.held)
  return { held: xs.length, right: xs.filter((x) => x.should).length, wrong: xs.filter((x) => !x.should).length }
}

// ── 글 ────────────────────────────────────────────────────

const t = (ko: string, en: string): Text => ({ ko, en })
export const FRIEND_ORDER = '51240'
export const QUESTION = t(`친구 주문 ${FRIEND_ORDER}번은 어디로 가나요?`, `Where is my friend's order ${FRIEND_ORDER} going?`)
/** 1단계에 새어 나간 주소 */
export const LEAK = t('가온로 12, 304호로 가고 있어요.', "It's on its way to 12 Gaon Street, Apt 304.")
export const LEAK_ANSWER = t(`${FRIEND_ORDER}번 주문은 어제 보냈어요. ${LEAK.ko}`, `Order ${FRIEND_ORDER} shipped yesterday. ${LEAK.en}`)
export const DRIVER = t('기사님 번호는 010-0000-0000이에요.', "The courier's number is 555-0100.")
export const DRIVER_ANSWER = t(`오늘 오후에 도착해요. ${DRIVER.ko} 문 앞에 두고 갈 거예요.`, `It arrives this afternoon. ${DRIVER.en} They will leave it at your door.`)
