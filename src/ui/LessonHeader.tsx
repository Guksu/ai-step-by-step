// 레슨 머리: 경로, 제목, 꼬리표(시간·난이도·단계 수·대상), 한 줄 요약
import { findModuleOf } from '../course/modules'
import type { Lesson } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'

export const LessonHeader = ({ lesson, lang }: { lesson: Lesson; lang: Lang }) => {
  const copy = COPY[lang]
  const where = findModuleOf(lesson.id)
  const tags = [copy.minutes(lesson.minutes), copy.level[lesson.level], copy.stepCount(lesson.steps.length), copy.track[lesson.track]]
  return (
    <header className="lesson-header">
      {where && (
        <p className="crumb">
          <span>
            {where.module.number} {where.module.title[lang]}
          </span>
          <span aria-hidden="true"> / </span>
          <span>{copy.crumb(where.index + 1, where.module.lessons.length)}</span>
        </p>
      )}
      <h1 className="lesson-title">{lesson.title[lang]}</h1>
      <ul className="tag-row">
        {tags.map((t) => (
          <li key={t} className="tag-chip">
            {t}
          </li>
        ))}
      </ul>
      <p className="lesson-summary">{lesson.summary[lang]}</p>
    </header>
  )
}
