// 장면 부품을 만드는 도구. 여러 레슨이 같은 꼴(받는 글의 띠, 말풍선, 후보 막대)을 쓴다.
import type { BarItem, BarsEntity, BubbleEntity, PerLang, Placement, Role, StripEntity, StripSegment, Text } from '../../engine/types'
import { fmt } from './text'

export const segment = ({ id, label, size, role }: { id: string; label: Text; size: PerLang<number>; role: Role }): StripSegment => ({
  id,
  label,
  size,
  role,
})

const sizeIn = (s: StripSegment, lang: 'ko' | 'en') => (typeof s.size === 'number' ? s.size : s.size[lang])

/**
 * 받는 글의 띠. 제목의 수는 칩 "읽은 양"과 같아야 한다 — answerId 구간(모델이 쓴 답)은 "1,200 + 답 40"처럼 따로 적는다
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
}: {
  name: Text
  segments: StripSegment[]
  at: Placement
  legendAt: Placement
  width?: StripEntity['width']
  ghost?: boolean
  answerId?: string
  answerName?: Text
}): StripEntity => {
  const sum = (lang: 'ko' | 'en', pick: (s: StripSegment) => boolean) =>
    segments.filter(pick).reduce((a, s) => a + sizeIn(s, lang), 0)
  const isAnswer = (s: StripSegment) => answerId !== undefined && s.id === answerId
  const title = (lang: 'ko' | 'en') => {
    const read = fmt(sum(lang, (s) => !isAnswer(s)))
    const answer = sum(lang, isAnswer)
    const unit = lang === 'ko' ? '조각' : ' tokens'
    if (!segments.some(isAnswer)) return `${name[lang]} · ${read}${unit}`
    return `${name[lang]} · ${read} + ${(answerName ?? { ko: '답', en: 'answer' })[lang]} ${fmt(answer)}${unit}`
  }
  return {
    kind: 'strip',
    title: ghost ? name : { ko: title('ko'), en: title('en') },
    segments,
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
