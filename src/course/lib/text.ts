// 레슨 데이터를 적을 때 함께 쓰는 글 도구. 숫자는 견본이고, 같은 숫자는 두 언어에서 같은 꼴로 적는다.
import type { Text } from '../../engine/types'

/** 한국어·영어 두 벌 */
export const T = (ko: string, en: string): Text => ({ ko, en })

/** 1,200처럼 천 단위 쉼표 */
export const fmt = (n: number) => n.toLocaleString('en-US')

/** 소수 한 자리(0.4, 1.2) */
export const s1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1)

export const pieces = (n: number) => T(`${fmt(n)}조각`, `${fmt(n)} tokens`)
export const seconds = (n: number) => T(`${s1(n)}초`, `${s1(n)} s`)
export const perSecond = (n: number) => T(`초당 ${fmt(n)}조각`, `${fmt(n)} tokens/s`)
