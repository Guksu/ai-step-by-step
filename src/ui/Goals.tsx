// 목표 체크리스트. 정해진 단계를 지나면(그 단계에 닿은 적이 있으면) 체크된다
import type { Lesson } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import { Icon } from './icons'

export const Goals = ({ lesson, reached, lang }: { lesson: Lesson; reached: number; lang: Lang }) => {
  const copy = COPY[lang]
  return (
    <section className="goals" aria-labelledby="goals-title">
      <h2 id="goals-title" className="panel-heading">
        {copy.goals}
      </h2>
      <ul>
        {lesson.goals.map((g, i) => {
          const done = reached >= g.step
          return (
            <li key={i} className={done ? 'goal is-done' : 'goal'}>
              <span className="goal-box" aria-hidden="true">
                {done && <Icon name="check" size={14} />}
              </span>
              <span>
                {done && <span className="sr-only">{copy.done}: </span>}
                {g.text[lang]}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
