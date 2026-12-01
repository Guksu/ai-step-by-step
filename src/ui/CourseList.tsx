// 모듈 9개와 레슨 목록. 왼쪽 칸·서랍에서 쓴다. 준비 안 된 레슨은 링크가 아니다
import { useState } from 'react'
import { ALL_LESSONS, MODULES } from '../course/modules'
import type { LessonMeta, Track } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import type { Progress } from '../state/progress'
import { Icon } from './icons'

/** 고른 길 밖인가. "만드는 사람" 길은 40레슨 전부라 흐리게 할 것이 없다 */
export const outsideTrack = ({ lesson, track }: { lesson: LessonMeta; track: Track | null }) =>
  track === 'everyone' && lesson.track !== 'everyone'

export const LessonRow = ({
  lesson,
  lang,
  current,
  done,
  faded,
  onNavigate,
}: {
  lesson: LessonMeta
  lang: Lang
  current: boolean
  done: boolean
  faded: boolean
  onNavigate?: () => void
}) => {
  const copy = COPY[lang]
  const cls = `lesson-row${faded ? ' is-faded' : ''}${current ? ' is-current' : ''}`
  if (!lesson.ready) {
    return (
      <li className={cls}>
        <span className="lesson-row-title">{lesson.title[lang]}</span>
        <span className="lesson-row-note">{copy.comingSoon}</span>
      </li>
    )
  }
  return (
    <li className={cls}>
      <a href={`#/${lesson.id}/1`} aria-current={current ? 'page' : undefined} onClick={onNavigate}>
        <span className="lesson-row-title">{lesson.title[lang]}</span>
        {done && (
          <span className="lesson-row-done">
            <Icon name="check" size={16} />
            <span className="sr-only">{copy.done}</span>
          </span>
        )}
      </a>
    </li>
  )
}

export const CourseList = ({
  lang,
  currentId,
  progress,
  track,
  onNavigate,
}: {
  lang: Lang
  currentId: string | null
  progress: Progress
  track: Track | null
  onNavigate?: () => void
}) => {
  const copy = COPY[lang]
  const currentModule = MODULES.find((m) => m.lessons.some((l) => l.id === currentId))?.id
  const [open, setOpen] = useState<Set<string>>(() => new Set(currentModule ? [currentModule] : [MODULES[0].id]))
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const doneCount = progress.completed.filter((id) => ALL_LESSONS.some((l) => l.id === id)).length

  return (
    <nav className="course-list" aria-label={copy.lessons}>
      <p className="course-list-progress">{copy.doneCount(doneCount, ALL_LESSONS.length)}</p>
      <ul className="module-list">
        {MODULES.map((m) => {
          const expanded = open.has(m.id)
          const done = m.lessons.filter((l) => progress.completed.includes(l.id)).length
          const panelId = `module-${m.id}`
          return (
            <li key={m.id} className="module">
              <button
                type="button"
                className="module-toggle"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => toggle(m.id)}
              >
                <span className="module-number mono">{m.number}</span>
                <span className="module-title">{m.title[lang]}</span>
                <span className="module-count mono">
                  {done}/{m.lessons.length}
                </span>
                <span className={`module-chevron${expanded ? ' is-open' : ''}`}>
                  <Icon name="chevron" size={18} />
                </span>
              </button>
              <ul id={panelId} className="lesson-list" hidden={!expanded}>
                {m.lessons.map((l) => (
                  <LessonRow
                    key={l.id}
                    lesson={l}
                    lang={lang}
                    current={l.id === currentId}
                    done={progress.completed.includes(l.id)}
                    faded={outsideTrack({ lesson: l, track })}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
