// N4 타임라인 카드: 제목, 줄 이름 열 + 막대 칸, 가로축 눈금, 세로 점선 표시.
// 움직임은 transform과 opacity만 쓴다(엔진 규칙). 새 막대는 왼쪽에서 scaleX로 차오른다(420ms, 들어온 차례로 60ms씩 늦게, 카드 쌓기가 끝난 뒤).
// 같은 id의 막대가 단계 사이에 자리나 길이를 바꾸면 FLIP으로 옮긴다. 새 자리와 새 폭으로 그린 뒤, 앞 자리와 앞 폭으로 보이도록
// translateX와 scaleX를 걸고 그 변환을 250ms 동안 푼다. 멈춘 그림은 늘 변환 없는 실제 폭이라 반경 3이 그대로다.
// 동작 줄이기를 켜면 차오르거나 옮기지 않고 다 찬 막대를 그대로 그린다. 크기나 언어가 바뀐 순간(is-snapping)에도 옮기지 않는다
import { useLayoutEffect, useRef } from 'react'
import { CARD_R } from '../measure'
import { TL, type TimelineBarLayout, type TimelineLayout } from '../timeline'

/** 들어오는 막대의 차례 간격(ms) */
export const TL_STAGGER_MS = 60

const BarView = ({ bar, y, order, entering, reducedMotion }: { bar: TimelineBarLayout; y: number; order: number; entering: boolean; reducedMotion: boolean }) => {
  const ref = useRef<SVGGElement>(null)
  const last = useRef<{ x: number; w: number } | null>(null)
  useLayoutEffect(function flipFromLastGeometry() {
    const el = ref.current
    const prev = last.current
    last.current = { x: bar.x, w: bar.w }
    if (!el || !prev || reducedMotion || entering) return
    if (Math.abs(prev.x - bar.x) < 0.01 && Math.abs(prev.w - bar.w) < 0.01) return
    if (el.closest('.is-snapping')) return
    // 앞 자리와 앞 폭으로 보이게 한 뒤(전환 없이) 다음 프레임에 변환을 푼다. 그러면 CSS의 transition이 250ms에 걸쳐 새 자리로 옮긴다
    el.style.transition = 'none'
    el.style.transform = `translateX(${(prev.x - bar.x).toFixed(2)}px) scaleX(${(prev.w / Math.max(bar.w, 0.01)).toFixed(4)})`
    el.getBoundingClientRect()
    el.style.transition = ''
    el.style.transform = ''
  })
  const barY = y + (TL.rowH - TL.barH) / 2
  return (
    <g
      ref={ref}
      className={`tl-bar${bar.role ? ` ramp-${bar.role}` : ' is-plain'}${entering ? ' is-entering' : ''}`}
      data-tl-bar={bar.id}
      data-x={bar.x.toFixed(1)}
      data-w={bar.w.toFixed(1)}
      style={entering && !reducedMotion ? { animationDelay: `calc(var(--build-delay, 0ms) + ${order * TL_STAGGER_MS}ms)` } : undefined}
    >
      <rect className="tl-bar-fill" x={bar.x} y={barY} width={Math.max(bar.w, 1)} height={TL.barH} rx={TL.r} />
    </g>
  )
}

export const Timeline = ({ body, reducedMotion = false }: { body: TimelineLayout; reducedMotion?: boolean }) => {
  // 들어온 막대는 막대 묶음이 바뀐 그 순간의 앞 묶음에 없던 줄.막대 id다(카드가 처음 그려지면 모두).
  // 차오르는 중에 클래스가 빠지면 움직임이 끊기므로, 같은 묶음을 다시 그려도 바뀌지 않게 한다(RankBars와 같은 방식)
  const ids = body.rows.flatMap((r) => r.bars.map((b) => `${r.id}.${b.id}`))
  // 묶음을 구별하는 키: id와 자리·폭. 같은 막대가 자리만 바꿔도 새 묶음이다(들어온 막대는 없고, 옮기는 일은 FLIP이 맡는다)
  const sig = body.rows.flatMap((r) => r.bars.map((b) => `${r.id}.${b.id}@${b.x.toFixed(1)}+${b.w.toFixed(1)}`)).join('\u0000')
  const memo = useRef<{ sig: string; ids: string[]; entering: Set<string> } | null>(null)
  if (memo.current === null) memo.current = { sig, ids, entering: new Set(ids) }
  else if (memo.current.sig !== sig) {
    const before = new Set(memo.current.ids)
    memo.current = { sig, ids, entering: new Set(ids.filter((id) => !before.has(id))) }
  }
  const entering = memo.current.entering
  // 들어오는 막대의 차례: 시작 값(from)의 차례
  const order = new Map(
    body.rows
      .flatMap((r) => r.bars.map((b) => ({ id: `${r.id}.${b.id}`, x: b.x })))
      .filter((b) => entering.has(b.id))
      .sort((a, b) => a.x - b.x)
      .map((b, i) => [b.id, i]),
  )
  const textY = (y: number) => y + TL.rowH / 2 + 4
  return (
    <g className="card-timeline">
      <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />
      <text className="card-title tl-title" x={body.pad} y={body.pad + 13} fontSize={TL.titleSize}>
        {body.title}
      </text>
      {body.rows.map((row) => (
        <g key={row.id} className="tl-row" data-tl-row={row.id}>
          <text className={`tl-label${row.muted ? ' is-muted' : ''}`} x={body.pad} y={textY(row.y)} fontSize={TL.labelSize}>
            {row.label}
          </text>
          {row.bars.map((bar) => (
            <BarView key={bar.id} bar={bar} y={row.y} order={order.get(`${row.id}.${bar.id}`) ?? 0} entering={entering.has(`${row.id}.${bar.id}`)} reducedMotion={reducedMotion} />
          ))}
          {row.bars.map((bar) =>
            bar.text ? (
              // 글자가 바뀌면 옮겨 가지 않고 새 요소로 그려 불투명도로 나타낸다
              <text
                key={`${bar.id}:${bar.text}:${bar.textAt}:${bar.textX!.toFixed(1)}`}
                className={`tl-value mono${bar.textAt === 'in' ? ' is-in' : ''}`}
                data-tl-value={bar.id}
                data-at={bar.textAt}
                x={bar.textX}
                y={textY(row.y)}
                fontSize={TL.tickSize}
                textAnchor={bar.textAnchor}
              >
                {bar.text}
              </text>
            ) : null,
          )}
          {row.mark && (
            <g key={`mark:${row.mark.x.toFixed(1)}:${row.mark.text ?? ''}`} className="tl-mark" data-tl-mark={row.id}>
              <path className="tl-mark-line" d={`M${row.mark.x.toFixed(1)} ${row.y - 3}V${row.y + TL.rowH + 3}`} />
              {row.mark.text && (
                <text className="tl-mark-text" x={row.mark.textX} y={textY(row.y)} fontSize={TL.tickSize} textAnchor={row.mark.anchor}>
                  {row.mark.text}
                </text>
              )}
            </g>
          )}
        </g>
      ))}
      <path className="tl-axis" d={`M${body.barX0} ${body.axisY}H${body.barX0 + body.barW}`} />
      {body.ticks.map((t) => (
        <g key={`${t.x.toFixed(1)}:${t.text}`} className="tl-tick">
          <path className="tl-tick-line" d={`M${t.x.toFixed(1)} ${body.axisY}v${TL.tickLen}`} />
          <text className="tl-tick-text mono" x={t.textX} y={body.axisY + TL.tickLen + 12} fontSize={TL.tickSize} textAnchor={t.anchor}>
            {t.text}
          </text>
        </g>
      ))}
    </g>
  )
}
