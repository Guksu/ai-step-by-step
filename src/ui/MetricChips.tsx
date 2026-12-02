// 지표 칩: 이름 + 값. 값이 없으면 —, 값이 바뀌면 테두리가 한 번 번쩍인다(600ms).
// 나쁜 값은 빨강 글자 + 왼쪽 띠, 그리고 글자로도 "나빠짐"을 알린다
import { useEffect, useRef, useState } from 'react'
import type { MetricDef, Metrics } from '../course/types'
import { STAGE_ICON_PATHS } from '../engine/entities/StageIcon'
import type { IconName, Lang } from '../engine/types'
import { COPY } from '../i18n/ui'

const BAD = { ko: '나빠짐', en: 'worse' }

const ChipIcon = ({ name }: { name: IconName }) => (
  <svg className="metric-icon" width={14} height={14} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {STAGE_ICON_PATHS[name].map((d, i) => (
      <path key={i} d={d} />
    ))}
  </svg>
)

/**
 * 가로로 넘치는 줄 안에서 그 칩이 보이게 줄을 옮긴다(화면 전체는 움직이지 않는다).
 * 부드럽게 넘기면 같은 때 일어나는 화면 스크롤(무대를 보이게 하는)에 끊겨 멈추므로 바로 옮긴다
 */
const revealInRow = (li: HTMLElement) => {
  const row = li.parentElement
  if (!row || row.scrollWidth <= row.clientWidth + 1) return
  const r = row.getBoundingClientRect()
  const offset = (el: Element) => el.getBoundingClientRect().left - r.left + row.scrollLeft
  const left = offset(li)
  const right = left + li.getBoundingClientRect().width
  if (left >= row.scrollLeft && right <= row.scrollLeft + row.clientWidth) return
  // 칩의 왼쪽 끝에 맞춰 멈춘다 — 중간에서 멈추면 잘린 칩의 값이 다른 값처럼 읽힌다("0.4초"가 "4초"로)
  const need = left < row.scrollLeft ? left : right - row.clientWidth
  const starts = [...row.children].map(offset).filter((x) => x >= need - 0.5)
  row.scrollLeft = Math.max(0, Math.min(...starts, left))
}

const Chip = ({ def, value, tone, lang }: { def: MetricDef; value: string | null; tone?: 'good' | 'bad'; lang: Lang }) => {
  const prev = useRef(value)
  const ref = useRef<HTMLLIElement>(null)
  const [flash, setFlash] = useState(0)
  useEffect(
    function flashOnChange() {
      if (prev.current !== value) {
        prev.current = value
        if (value !== null) {
          setFlash((n) => n + 1)
          // 값이 바뀐 칩은 스스로 보이는 자리로 넘어온다(좁은 화면에서 줄 밖에 있으면 바뀐 것을 못 본다)
          if (ref.current) revealInRow(ref.current)
        }
      }
    },
    [value],
  )
  return (
    <li ref={ref} className={`metric${tone ? ` tone-${tone}` : ''}${value === null ? ' is-empty' : ''}`}>
      <span className="metric-label">
        <ChipIcon name={def.icon} />
        {def.label[lang]}
      </span>
      <span className="metric-value">
        <span className="mono">{value ?? '—'}</span>
        {/* 나쁜 값은 색만이 아니라 글자로도 알린다 */}
        {tone === 'bad' && <span className="metric-flag">▲ {BAD[lang]}</span>}
      </span>
      {flash > 0 && <span key={flash} className="metric-flash" aria-hidden="true" />}
    </li>
  )
}

/** 좁은 화면에서 칩 줄은 옆으로 넘긴다. 넘칠 때만 키보드로도 넘길 수 있게 포커스를 받는다 */
const useOverflowsX = () => {
  const ref = useRef<HTMLUListElement>(null)
  const [overflows, setOverflows] = useState(false)
  const read = () => {
    const el = ref.current
    if (el) setOverflows(el.scrollWidth > el.clientWidth + 1)
  }
  // 값이 바뀌면 칩 폭도 바뀐다 — 그릴 때마다 다시 잰다(같은 값이면 다시 그리지 않는다)
  useEffect(function measureOverflow() {
    read()
  })
  useEffect(function watchResize() {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      const target = ref.current
      if (target) setOverflows(target.scrollWidth > target.clientWidth + 1)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, overflows }
}

export const MetricChips = ({ defs, metrics, lang }: { defs: MetricDef[]; metrics: Metrics; lang: Lang }) => {
  const { ref, overflows } = useOverflowsX()
  return (
    <ul
      className="metrics"
      aria-label={COPY[lang].metrics}
      ref={ref}
      tabIndex={overflows ? 0 : undefined}
      data-scroll-x={overflows ? 'true' : undefined}
    >
      {defs.map((def) => {
        const m = metrics[def.id]
        const value = m ? (typeof m.value === 'string' ? m.value : m.value[lang]) : null
        return <Chip key={def.id} def={def} value={value} tone={m?.tone} lang={lang} />
      })}
    </ul>
  )
}
