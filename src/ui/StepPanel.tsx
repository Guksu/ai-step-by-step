// 설명 칸: 단계 번호와 종류, 제목, 본문, 코드 조각·긴 표(개발자 레슨), 콜아웃, 개발자 노트(접힘), 달라진 점, 이전·다음, 키 안내
import { useId, type ReactNode } from 'react'
import type { Step } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import { RichText } from './RichText'

const CHANGE = /^([+~-])\s*(.*)$/

export const StepPanel = ({
  step,
  index,
  total,
  lang,
  nav,
}: {
  step: Step
  index: number
  total: number
  lang: Lang
  nav: ReactNode
}) => {
  const copy = COPY[lang]
  const idPrefix = useId()
  return (
    <article className="step-panel">
      <div className="step-meta">
        <span className="step-count mono">{copy.stepOf(index, total)}</span>
        <span className={`chapter chapter-${step.chapter}`}>{copy.chapter[step.chapter]}</span>
      </div>
      <h2 className="step-title">{step.title[lang]}</h2>
      <div className="step-body">
        {step.body.map((p, i) => (
          <p key={i}>
            <RichText text={p[lang]} />
          </p>
        ))}
      </div>
      {step.snippet && (
        <figure className="snippet">
          {step.snippet.title && <figcaption id={`${idPrefix}-snippet`}>{step.snippet.title[lang]}</figcaption>}
          {/* 긴 줄은 상자 안에서 옆으로 스크롤한다. 키보드로도 스크롤할 수 있게 포커스를 받는다 */}
          <pre className="mono" tabIndex={0} aria-labelledby={step.snippet.title ? `${idPrefix}-snippet` : undefined}>
            {step.snippet.text[lang]}
          </pre>
        </figure>
      )}
      {step.table && (
        <div className="step-table" role="region" tabIndex={0} aria-labelledby={`${idPrefix}-table`}>
          <table>
            <caption id={`${idPrefix}-table`} className={step.table.captionHidden ? 'sr-only' : undefined}>
              {step.table.caption[lang]}
            </caption>
            <thead>
              <tr>
                {step.table.head.map((h, i) => (
                  <th key={i} scope="col">
                    <RichText text={h[lang]} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {step.table.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((c, i) =>
                    i === 0 ? (
                      <th key={i} scope="row">
                        <RichText text={c[lang]} />
                      </th>
                    ) : (
                      <td key={i}>
                        <RichText text={c[lang]} />
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {step.callout && (
        <aside className={`callout callout-${step.callout.kind}`}>
          <p className="callout-kind">{copy.callout[step.callout.kind]}</p>
          <p>
            <RichText text={step.callout.text[lang]} />
          </p>
        </aside>
      )}
      {step.forBuilders && (
        <details className="builders">
          <summary>{copy.forBuilders}</summary>
          <p>
            <RichText text={step.forBuilders[lang]} />
          </p>
        </details>
      )}
      {step.changes && step.changes.length > 0 && (
        <section className="changes" aria-labelledby="changes-title">
          <h3 id="changes-title" className="panel-heading">
            {copy.changes}
          </h3>
          <ul>
            {step.changes.map((c, i) => {
              const m = CHANGE.exec(c[lang])
              const sign = m ? m[1] : '~'
              const text = m ? m[2] : c[lang]
              return (
                <li key={i} className={`change change-${sign === '+' ? 'add' : sign === '-' ? 'remove' : 'edit'}`}>
                  <span className="change-sign mono" aria-hidden="true">
                    {sign === '-' ? '−' : sign}
                  </span>
                  <span>{text}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <div className="step-nav">{nav}</div>
      <p className="keys">{copy.keys}</p>
    </article>
  )
}
