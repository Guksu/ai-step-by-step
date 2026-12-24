// 창이 있는 띠의 지난 대화를 다루는 도구(2강부터). 챗봇이 넘친 대화를 덜어 내는 규칙과, 덜어 낸 결과를 띠 구간 두세 개로 묶는 함수가 있다.
// 숫자는 예시다. 레슨이 턴(질문과 답 한 쌍) 목록과 빼지 않는 부분을 정하고, 이 파일은 그 수만 센다. 턴 목록은 언어마다 다를 수 있다.
import type { PerLang, StripSegment } from '../../engine/types'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const per = <T,>(v: PerLang<T>, lang: 'ko' | 'en'): T => (v !== null && typeof v === 'object' && 'ko' in (v as object) ? (v as { ko: T; en: T })[lang] : (v as T))
/** 두 언어의 값이 같으면 수 하나로 적는다(범례·띠가 두 언어에서 같은 형식이 된다) */
const both = (ko: number, en: number): PerLang<number> => (ko === en ? ko : { ko, en })

/**
 * 질문만 남고 답이 빠지는 일이 없도록, 창에 맞을 때까지 가장 오래된 턴부터 통째로 뺀다.
 * fixed: 빼지 않는 부분(쇼핑몰 안내 + 질문 + 답 자리). 돌려주는 값은 뺀 턴 수와 뺀 토큰 수
 */
export const dropOldest = ({ window, fixed, turns }: { window: number; fixed: number; turns: number[] }) => {
  let past = sum(turns)
  let count = 0
  while (fixed + past > window && count < turns.length) {
    past -= turns[count]
    count += 1
  }
  return { count, dropped: sum(turns.slice(0, count)) }
}

/**
 * 지난 대화를 그 창에 맞게 덜어 낸 뒤 띠 구간으로 묶는다. 구간은 앞부분(head, 맨 처음 headTurns번), 그 뒤에서 밀려난 것(gone), 남은 것(rest)이다.
 * 작은 구간의 최소 길이 때문에 띠가 길어지지 않도록 턴마다 나눠 그리지 않는다. 두 언어에서 빼는 턴 수가 같아야 한다
 */
export const windowSegments = ({
  window,
  fixed,
  turns,
  headTurns = 1,
  head,
  gone,
  rest,
}: {
  window: number
  fixed: PerLang<number>
  turns: PerLang<number[]>
  headTurns?: number
  head: (o: { size: PerLang<number>; dropped: boolean }) => StripSegment
  gone: (size: PerLang<number>) => StripSegment
  rest: (size: PerLang<number>) => StripSegment
}): StripSegment[] => {
  const by = (lang: 'ko' | 'en') => {
    const t = per(turns, lang)
    const { count } = dropOldest({ window, fixed: per(fixed, lang), turns: t })
    const headSize = sum(t.slice(0, headTurns))
    const goneSize = sum(t.slice(headTurns, Math.max(headTurns, count)))
    return { count, headSize, goneSize, restSize: sum(t) - headSize - goneSize }
  }
  const ko = by('ko')
  const en = by('en')
  if (ko.count !== en.count) throw new Error(`두 언어에서 빼는 턴 수가 다르다: ${ko.count} / ${en.count}`)
  return [
    head({ size: both(ko.headSize, en.headSize), dropped: ko.count >= headTurns }),
    ...(ko.goneSize > 0 ? [gone(both(ko.goneSize, en.goneSize))] : []),
    rest(both(ko.restSize, en.restSize)),
  ]
}
