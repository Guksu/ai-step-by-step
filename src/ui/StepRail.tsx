// 단계 줄: 번호 원 + 짧은 이름. 지난 단계, 지금 단계, 남은 단계는 모양으로도 구분된다(지난 것은 체크)
import { useEffect, useRef } from 'react'
import type { Lesson } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import { Icon } from './icons'

export const StepRail = ({ lesson, step, lang, onGo }: { lesson: Lesson; step: number; lang: Lang; onGo: (n: number) => void }) => {
  const copy = COPY[lang]
  const total = lesson.steps.length
  const listRef = useRef<HTMLOListElement>(null)
  // 좁은 화면에서는 줄이 옆으로 넘친다(번호마다 44px). 지금 단계가 보이게 줄을 옮긴다
  useEffect(
    function showCurrent() {
      const ol = listRef.current
      const li = ol?.children[step - 1] as HTMLElement | undefined
      if (!ol || !li || ol.scrollWidth <= ol.clientWidth) return
      ol.scrollLeft = Math.max(0, li.offsetLeft - (ol.clientWidth - li.offsetWidth) / 2)
    },
    [step],
  )
  return (
    <nav className="rail" aria-label={copy.stepsNav}>
      <ol className="rail-list" ref={listRef}>
        {lesson.steps.map((s, i) => {
          const n = i + 1
          const state = n < step ? 'past' : n === step ? 'current' : 'future'
          return (
            <li key={n} className={`rail-item is-${state}`}>
              {/* 이름은 보이는 글자 그대로(번호 + 짧은 이름). 지난 단계는 번호 자리에 체크가 보이므로 번호를 스크린 리더용으로 둔다 */}
              {/* 단계 넘기기는 기록을 쌓지 않는다(이전·다음·키와 같게 replaceState) */}
              <a
                href={`#/${lesson.id}/${n}`}
                aria-current={state === 'current' ? 'step' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  onGo(n)
                }}
              >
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
