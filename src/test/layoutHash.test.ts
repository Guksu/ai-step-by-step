// 배치 지문 문: 1 ~ 18강 × 무대 크기 10 × 모든 단계 · 조작 값 · 두 언어의 배치 결과가 저장한 지문과 같다.
// 엔진 묶음은 이 파일의 지문을 바꾸지 않아야 한다. 바뀌어야 하는 변경(레슨을 고침 · 칩 줄 S1 등)은 `npx vitest run -u src/test/layoutHash.test.ts`로
// 지문을 새로 쓰고, 그 PR에서 픽셀 비교로 바뀐 그림을 확인한다
import { beforeAll, describe, expect, it } from 'vitest'
import { loadLesson, READY_LESSON_IDS } from '../course/lessons'
import type { Lesson } from '../course/types'
import { layoutDigest } from './layoutDigest'
import { SIZES, SLOW } from './lessonHelpers'

const lessons: Lesson[] = []
beforeAll(async () => {
  for (const id of READY_LESSON_IDS) lessons.push((await loadLesson(id))!)
})

describe('배치 지문', () => {
  it.each(READY_LESSON_IDS)(
    '%s: 무대 크기 10곳의 배치가 저장한 지문과 같다',
    async (id) => {
      const lesson = lessons.find((l) => l.id === id)!
      const rows = SIZES.map(([w, h]) => {
        const { k, hash } = layoutDigest({ lesson, width: w, height: h })
        return `${w}x${h} k=${k} ${hash}`
      })
      await expect(rows.join('\n') + '\n').toMatchFileSnapshot(`./__layout__/${id}.txt`)
    },
    SLOW,
  )
})
