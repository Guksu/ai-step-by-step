// 근거의 아이콘(4강): 시험 질문 판의 칸·세 수와 말풍선의 근거 줄이 함께 쓴다.
// 셋은 모양이 다르다 — 원 + 체크(근거 있는 답) · 원 + 물음표(모른다고 한 답) · 세모 + 느낌표(지어낸 답). 색만으로 말하지 않는다.
// note는 근거 줄의 "근거 · 행사 안내" 앞에 놓는 작은 문서 모양이다. 가운데(0, 0)에 그린다
import type { BoardResult } from '../types'

export type ResultIconKind = BoardResult | 'note'

const SHAPE: Record<ResultIconKind, string> = {
  grounded: 'circle-check',
  unknown: 'circle-question',
  'made-up': 'triangle-alert',
  note: 'note',
}

export const ResultIcon = ({ kind, size = 16, on, className }: { kind: ResultIconKind; size?: number; on?: boolean; className?: string }) => {
  const s = size / 16
  return (
    <g
      className={`result-icon result-icon--${kind}${className ? ` ${className}` : ''}${on ? ' is-on' : ''}`}
      data-icon={kind}
      data-shape={SHAPE[kind]}
      transform={s === 1 ? undefined : `scale(${s})`}
      aria-hidden="true"
    >
      {kind === 'grounded' && (
        <>
          <circle className="ri-fill" r={8} />
          <path className="ri-mark" d="M-3.6 0.2L-1.1 2.7L3.8 -2.4" />
        </>
      )}
      {kind === 'unknown' && (
        <>
          <circle className="ri-ring" r={7.1} />
          <path className="ri-ink" d="M-2.3 -2.2a2.4 2.4 0 1 1 3.3 2.2c-.7.3-1 .8-1 1.5v.3" />
          <circle className="ri-dot" cy={3.9} r={1.05} />
        </>
      )}
      {kind === 'made-up' && (
        <>
          <path className="ri-alert" d="M0 -7.6L8 6.4H-8Z" />
          <path className="ri-mark" d="M0 -2.6V1.6" />
          <circle className="ri-mark-dot" cy={4.1} r={1.05} />
        </>
      )}
      {kind === 'note' && (
        <>
          <path className="ri-ink" d="M-4.5 -6.5h6l3 3v10h-9z" />
          <path className="ri-ink" d="M-2.2 -0.8h4.4M-2.2 2.4h4.4" />
        </>
      )}
    </g>
  )
}
