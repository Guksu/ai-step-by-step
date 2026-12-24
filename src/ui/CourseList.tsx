// 모듈 9개와 레슨 목록. 왼쪽 칸·서랍에서 쓴다. 준비 안 된 레슨은 링크가 아니다
import { useEffect, useId, useState } from 'react'
import { ALL_LESSONS, MODULES } from '../course/modules'
import type { LessonMeta, Track } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import type { Progress } from '../state/progress'
import { Icon } from './icons'

/** 선택한 과정 밖의 레슨인가. "개발자" 과정은 40레슨 전부라 흐리게 할 것이 없다 */
export const outsideTrack = ({ lesson, track }: { lesson: LessonMeta; track: Track | null }) =>
  track === 'everyone' && lesson.track !== 'everyone'

export const LessonRow = ({
  lesson,
  lang,
  currentStep,
  done,
  faded,
  onNavigate,
}: {
  lesson: LessonMeta
  lang: Lang
  /** 지금 보고 있는 레슨이면 그 단계 */
  currentStep?: number
  done: boolean
  faded: boolean
  onNavigate?: () => void
}) => {
  const copy = COPY[lang]
  const current = currentStep !== undefined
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
      {/* 지금 레슨을 다시 눌러도 1단계로 돌아가지 않고 보던 단계에 머문다 */}
      <a
        href={`#/${lesson.id}/${currentStep ?? 1}`}
        aria-current={current ? 'page' : undefined}
        onClick={(e) => {
          if (current) e.preventDefault()
          onNavigate?.()
        }}
      >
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
  current,
  progress,
  track,
  onNavigate,
}: {
  lang: Lang
  current: { id: string; step: number } | null
  progress: Progress
  track: Track | null
  onNavigate?: () => void
}) => {
  const copy = COPY[lang]
  const currentId = current?.id ?? null
  const currentModule = MODULES.find((m) => m.lessons.some((l) => l.id === currentId))?.id
  const [open, setOpen] = useState<Set<string>>(() => new Set(currentModule ? [currentModule] : [MODULES[0].id]))
  // 목록은 사이드바와 서랍에 두 번 그려진다. id가 겹치지 않게 그릴 때마다 다른 접두어를 쓴다
  const idPrefix = useId()

  // 다른 레슨으로 옮기면 그 레슨의 모듈을 펼친다
  useEffect(
    function openCurrentModule() {
      if (!currentModule) return
      setOpen((prev) => (prev.has(currentModule) ? prev : new Set([...prev, currentModule])))
    },
    [currentModule],
  )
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
      <p className="course-list-progress">
        <span aria-hidden="true">{copy.doneCount(doneCount, ALL_LESSONS.length)}</span>
        <span className="sr-only">{copy.doneCountSpoken(doneCount, ALL_LESSONS.length)}</span>
      </p>
      <ul className="module-list">
        {MODULES.map((m) => {
          const expanded = open.has(m.id)
          const done = m.lessons.filter((l) => progress.completed.includes(l.id)).length
          const panelId = `${idPrefix}-module-${m.id}`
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
                    currentStep={l.id === currentId ? current?.step : undefined}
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
