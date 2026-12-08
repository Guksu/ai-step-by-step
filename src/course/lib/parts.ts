// 장면 부품을 만드는 도구. 여러 레슨이 같은 꼴(받는 글의 띠, 말풍선, 후보 막대)을 쓴다.
import type { BarItem, BarsEntity, BubbleEntity, PerLang, PerMode, Placement, Role, StripEntity, StripSegment, Text } from '../../engine/types'
import { stripTotals } from '../../engine/strip'
import { fmt } from './text'

export const segment = ({
  id,
  label,
  size,
  role,
  reserved,
  dropped,
  mark,
  markAccent,
  markSide,
  tone,
  legend,
}: {
  id: string
  label: Text
  size: PerLang<number>
  role: Role
  reserved?: true
  dropped?: true
  mark?: Text
  markAccent?: true
  markSide?: PerMode<'left' | 'right'>
  tone?: 'light'
  legend?: false
}): StripSegment => ({
  id,
  label,
  size,
  role,
  ...(reserved ? { reserved } : {}),
  ...(dropped ? { dropped } : {}),
  ...(mark ? { mark } : {}),
  ...(markAccent ? { markAccent } : {}),
  ...(mark && markSide ? { markSide } : {}),
  ...(tone ? { tone } : {}),
  ...(legend === false ? { legend } : {}),
})

const sizeIn = (s: StripSegment, lang: 'ko' | 'en') => (typeof s.size === 'number' ? s.size : s.size[lang])

/**
 * 받는 글의 띠. 제목의 수는 칩 "읽은 양"과 같아야 한다 — answerId 구간(모델이 쓴 답)은 "1,200 + 답 40"처럼 따로 적는다.
 * 창(capacity)이 있으면 제목은 "채운 양 / 창"이다(2강). 밀려난 구간은 채운 양에 들지 않는다. hideRoom이면 창을 아직 말하지 않는다
 */
export const strip = ({
  name,
  segments,
  at,
  legendAt,
  width,
  ghost = false,
  answerId,
  answerName,
  capacity,
  hideRoom = false,
  baseCapacity,
  unit = { ko: '조각', en: ' tokens' },
  answerUnit,
}: {
  name: Text
  segments: StripSegment[]
  at: Placement
  legendAt: Placement
  width?: StripEntity['width']
  ghost?: boolean
  answerId?: string
  answerName?: Text
  capacity?: number
  hideRoom?: boolean
  baseCapacity?: number
  /** 창이 없는 띠의 제목 단위. 1강 본문은 "조각", 3강부터는 "토큰"(영어는 늘 tokens) */
  unit?: Text
  /** 있으면 제목을 "829토큰 + 답 1토큰"처럼 두 수에 각각 단위를 붙여 적는다(영어 "829 tokens + answer 1 token" — 1에 복수형이 붙지 않게) */
  answerUnit?: Text
}): StripEntity => {
  const sum = (lang: 'ko' | 'en', pick: (s: StripSegment) => boolean) =>
    segments.filter(pick).reduce((a, s) => a + sizeIn(s, lang), 0)
  const isAnswer = (s: StripSegment) => answerId !== undefined && s.id === answerId
  const capped = (lang: 'ko' | 'en') => {
    const t = stripTotals({ entity: { kind: 'strip', segments, capacity, at, legendAt }, lang })
    const unit = lang === 'ko' ? '토큰' : ' tokens'
    return hideRoom ? `${name[lang]} · ${fmt(t.used)}${unit}` : `${name[lang]} · ${fmt(t.used)} / ${fmt(capacity!)}${unit}`
  }
  const title = (lang: 'ko' | 'en') => {
    if (capacity) return capped(lang)
    const read = fmt(sum(lang, (s) => !isAnswer(s)))
    const answer = sum(lang, isAnswer)
    if (!segments.some(isAnswer)) return `${name[lang]} · ${read}${unit[lang]}`
    if (answerUnit) return `${name[lang]} · ${read}${unit[lang]} + ${(answerName ?? { ko: '답', en: 'answer' })[lang]} ${fmt(answer)}${answerUnit[lang]}`
    return `${name[lang]} · ${read} + ${(answerName ?? { ko: '답', en: 'answer' })[lang]} ${fmt(answer)}${unit[lang]}`
  }
  return {
    kind: 'strip',
    title: ghost ? name : { ko: title('ko'), en: title('en') },
    segments,
    ...(capacity ? { capacity } : {}),
    ...(capacity && hideRoom ? { hideRoom: true as const } : {}),
    ...(capacity && baseCapacity ? { baseCapacity } : {}),
    at,
    legendAt,
    ...(width ? { width } : {}),
    ...(ghost ? { ghost: true as const } : {}),
  }
}

export const bars = ({ title, items, picked, at }: { title: Text; items: BarItem[]; picked: number; at: Placement }): BarsEntity => ({
  kind: 'bars',
  role: 'model',
  title,
  items,
  picked,
  at,
})

export const bubble = (b: Omit<BubbleEntity, 'kind'>): BubbleEntity => ({ kind: 'bubble', ...b })
