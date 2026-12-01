// 단계 줄: 번호 원 + 짧은 이름. 지난 단계·지금·남은 단계가 모양으로도 갈린다(지난 것은 체크)
import type { Lesson } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import { Icon } from './icons'

export const StepRail = ({ lesson, step, lang }: { lesson: Lesson; step: number; lang: Lang }) => {
  const copy = COPY[lang]
  const total = lesson.steps.length
  return (
    <nav className="rail" aria-label={copy.stepsNav}>
      <ol className="rail-list">
        {lesson.steps.map((s, i) => {
          const n = i + 1
          const state = n < step ? 'past' : n === step ? 'current' : 'future'
          return (
            <li key={n} className={`rail-item is-${state}`}>
              {/* 이름은 보이는 글자 그대로(번호 + 짧은 이름). 지난 단계는 번호 자리에 체크가 보이므로 번호를 낭독용으로 둔다 */}
              <a href={`#/${lesson.id}/${n}`} aria-current={state === 'current' ? 'step' : undefined}>
                <span className="rail-dot mono">
                  {state === 'past' ? (
                    <>
                      <Icon name="check" size={14} />
                      <span className="sr-only">{n}</span>
                    </>
                  ) : (
                    n
                  )}
                </span>
                <span className="rail-name">{s.short[lang]}</span>
              </a>
            </li>
          )
        })}
      </ol>
      <p className="rail-current" aria-hidden="true">
        {copy.stepOf(step, total)} · {lesson.steps[step - 1].short[lang]}
      </p>
    </nav>
  )
}
