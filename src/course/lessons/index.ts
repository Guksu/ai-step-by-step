// 준비된 레슨의 데이터. modules.ts의 ready와 이 목록이 맞아야 한다(테스트가 확인한다).
import type { Lesson } from '../types'
import { questionJourney } from './question-journey'

export const LESSONS: Record<string, Lesson> = {
  [questionJourney.id]: questionJourney,
}

export const getLesson = (id: string): Lesson | null => LESSONS[id] ?? null
