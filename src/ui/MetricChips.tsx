// 지표 칩: 이름 + 값. 값이 없으면 —, 값이 바뀌면 테두리가 한 번 번쩍인다(600ms).
// 나쁜 값은 빨강 글자 + 왼쪽 띠, 그리고 글자로도 "나빠짐"을 알린다. 값이 줄어든 칩에 ▲가 붙으면 늘었다고 읽히므로 표식은 방향이 없는 "!"(CSS)를 쓴다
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
 * 값이 바뀐 칩들이 보이게 줄을 옮긴다. 줄 폭 안에 가장 많은 바뀐 칩이 들어오는 자리를 고른다(나빠진 칩은 둘로 센다).
 * 잘린 칩의 값이 다른 값처럼 읽히지 않도록 칩의 왼쪽에 맞춰 멈춘다. 이미 다 보이면 옮기지 않는다.
 * 칩마다 따로 옮기면 마지막 칩만 보이고 앞의 바뀐 칩이 줄 밖으로 밀린다(2강 7단계: 채운 양·남은 자리·밀려난 양이 함께 바뀐다)
 */
const revealChanged = ({ row, changed }: { row: HTMLElement; changed: HTMLElement[] }) => {
  if (!changed.length || row.scrollWidth <= row.clientWidth + 1) return
  const r = row.getBoundingClientRect()
  const offset = (el: Element) => el.getBoundingClientRect().left - r.left + row.scrollLeft
  const span = (el: Element) => ({ left: offset(el), right: offset(el) + el.getBoundingClientRect().width })
  const weight = (el: Element) => (el.classList.contains('tone-bad') ? 2 : 1)
  const max = row.scrollWidth - row.clientWidth
  const scoreAt = (start: number) =>
    changed.reduce((a, el) => {
      const s = span(el)
      return a + (s.left >= start - 0.5 && s.right <= start + row.clientWidth + 0.5 ? weight(el) : 0)
    }, 0)
  const now = scoreAt(row.scrollLeft)
  let best = { start: row.scrollLeft, score: now }
  for (const el of changed) {
    const start = Math.min(span(el).left, max)
    const score = scoreAt(start)
    if (score > best.score) best = { start, score }
  }
  if (best.score > now) row.scrollLeft = best.start
}

const Chip = ({ def, value, tone, lang }: { def: MetricDef; value: string | null; tone?: 'good' | 'bad'; lang: Lang }) => {
  const prev = useRef(value)
  const [flash, setFlash] = useState(0)
  useEffect(
    function flashOnChange() {
      if (prev.current !== value) {
        prev.current = value
        if (value !== null) setFlash((n) => n + 1)
      }
    },
    [value],
  )
  return (
    <li data-metric={def.id} className={`metric${tone ? ` tone-${tone}` : ''}${value === null ? ' is-empty' : ''}`}>
      <span className="metric-label">
        <ChipIcon name={def.icon} />
        {def.label[lang]}
      </span>
      <span className="metric-value">
        <span className="mono">{value ?? '—'}</span>
        {/* 나쁜 값은 색만이 아니라 글자로도 알린다. 앞의 "!"는 CSS로 넣어 스크린 리더가 읽지 않는다 */}
        {tone === 'bad' && <span className="metric-flag">{BAD[lang]}</span>}
      </span>
      {flash > 0 && <span key={flash} className="metric-flash" aria-hidden="true" />}
    </li>
  )
}

/** 좁은 화면에서 칩 줄은 옆으로 스크롤한다. 넘칠 때만 키보드로도 스크롤할 수 있게 포커스를 받는다 */
const useOverflowsX = () => {
  const ref = useRef<HTMLUListElement>(null)
  const [overflows, setOverflows] = useState(false)
  const read = () => {
    const el = ref.current
    if (el) setOverflows(el.scrollWidth > el.clientWidth + 1)
  }
  // 값이 바뀌면 칩 폭도 바뀌므로 그릴 때마다 다시 잰다(같은 값이면 다시 그리지 않는다)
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
  const values = defs.map((def) => {
    const m = metrics[def.id]
    return m ? (typeof m.value === 'string' ? m.value : m.value[lang]) : null
  })
  const valuesKey = JSON.stringify(values)
  const before = useRef(values)
  useEffect(
    function revealChangedChips() {
      const prev = before.current
      before.current = values
      const row = ref.current
      if (!row) return
      const changed = defs
        .map((def, i) => (values[i] !== null && values[i] !== prev[i] ? row.querySelector<HTMLElement>(`[data-metric="${def.id}"]`) : null))
        .filter((el): el is HTMLElement => !!el)
      revealChanged({ row, changed })
    },
    // 값이 바뀔 때만(언어가 바뀌어도 값 글자가 바뀌지만 그때도 보이게 옮기면 된다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [valuesKey],
  )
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
