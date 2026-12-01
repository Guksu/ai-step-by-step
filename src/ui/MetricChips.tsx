// 지표 칩: 이름 + 값. 값이 없으면 —, 값이 바뀌면 테두리가 한 번 번쩍인다(600ms).
// 나쁜 값은 빨강 글자 + 왼쪽 띠, 그리고 글자로도 "나빠짐"을 알린다
import { useEffect, useRef, useState } from 'react'
import type { MetricDef, Metrics } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'

const BAD = { ko: '나빠짐', en: 'worse' }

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
    <li className={`metric${tone ? ` tone-${tone}` : ''}${value === null ? ' is-empty' : ''}`}>
      <span className="metric-label">{def.label[lang]}</span>
      <span className="metric-value mono">
        {value ?? '—'}
        {tone === 'bad' && <span className="sr-only"> ({BAD[lang]})</span>}
      </span>
      {flash > 0 && <span key={flash} className="metric-flash" aria-hidden="true" />}
    </li>
  )
}

export const MetricChips = ({ defs, metrics, lang }: { defs: MetricDef[]; metrics: Metrics; lang: Lang }) => (
  <ul className="metrics" aria-label={COPY[lang].metrics}>
    {defs.map((def) => {
      const m = metrics[def.id]
      const value = m ? (typeof m.value === 'string' ? m.value : m.value[lang]) : null
      return <Chip key={def.id} def={def} value={value} tone={m?.tone} lang={lang} />
    })}
  </ul>
)
