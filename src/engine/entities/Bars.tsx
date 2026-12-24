// 후보 막대: 다음 토큰이 될 후보와 확률. 뽑힌 것은 색뿐 아니라 굵기로도 구별되도록 짙은 막대, 굵은 이름, 굵은 %로 그린다.
// 3강의 형태(rich)는 따로 그린다: 큰 카드, 100%일 때 꽉 차는 막대, 반올림 규칙을 거친 글자 값, 잘린 후보, 뽑기의 강조 띠, 집계표의 칸 구분선.
// 1·2강의 카드는 rich가 아니므로 예전과 똑같은 요소를 같은 순서로 그린다.
import type React from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ANSWER_TEXT, BARS, barValueText, CARD_R, CUT_TEXT, FONT_BODY, FONT_SMALL, PICK_BADGE, type BarsLayout, type RankLayout, type RankRow } from '../measure'
import { PICK, pickFrames } from '../pick'
import { barsMoves, RANK } from '../rankBars'
import type { BarPick, BarsEntity, Lang } from '../types'
import { ResultIcon } from './ResultIcon'

const PlainBars = ({ entity, body, lang }: { entity: BarsEntity; body: BarsLayout; lang: Lang }) => {
  const top = body.pad + (body.title ? BARS.titleH + BARS.titleGap : 0)
  const barX = body.pad + body.labelW + body.colGap
  const max = Math.max(...entity.items.map((it) => it.p), 1e-9)
  return (
    <g className="card-bars">
      <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />
      {body.title && (
        <text className="card-title" x={body.pad} y={body.pad + 12} fontSize={FONT_SMALL}>
          {body.title}
        </text>
      )}
      {entity.items.map((item, i) => {
        const y = top + i * body.rowH
        const picked = entity.picked === i
        return (
          <g key={i} className={picked ? 'bar is-picked' : 'bar'} transform={`translate(0 ${y})`}>
            <text className="bar-label" x={body.pad} y={14} fontSize={FONT_BODY}>
              {item.label[lang]}
            </text>
            <rect className="bar-track" x={barX} y={4} width={body.barW} height={BARS.barH} rx={BARS.barH / 2} />
            <rect
              className="bar-fill"
              x={0}
              y={4}
              width={body.barW}
              height={BARS.barH}
              rx={BARS.barH / 2}
              style={{ transform: `translate(${barX}px, 0) scaleX(${Math.max(BARS.barH / body.barW, item.p / max)})` }}
            />
            <text className="bar-pct mono" x={body.w - body.pad} y={14} fontSize={FONT_SMALL} textAnchor="end">
              {Math.round(item.p * 100)}%
            </text>
          </g>
        )
      })}
    </g>
  )
}

/**
 * 강조 띠 하나. spin이면 마운트될 때 후보들 위를 오가다가 자기 줄에 멈춘다(Web Animations, transform·opacity만).
 * CSS에 적힌 자리가 곧 멈춘 자리라서, 움직임이 없으면(동작 줄이기·jsdom) 처음부터 고른 줄에 있다.
 * 테두리가 글자를 지나면 취소선처럼 보이므로, 움직이는 동안은 옅은 면만 글자 뒤에 깔고 테두리는 멈춘 뒤에 나타낸다.
 * rows가 있으면(잘라 내기) 남은 줄만 지난다. 멈춤(paused)이면 움직임도 멈춘다
 */
const PickBand = ({
  pick,
  count,
  rows,
  rowH,
  width,
  inset,
  badgeX,
  mid,
  lang,
  reducedMotion,
  paused,
}: {
  pick: BarPick
  count: number
  rows?: number[]
  rowH: number
  width: number
  inset: number
  badgeX: number
  mid: number
  lang: Lang
  reducedMotion: boolean
  paused: boolean
}) => {
  const ref = useRef<SVGGElement>(null)
  const anim = useRef<Animation | null>(null)
  const spinning = !!pick.spin && !reducedMotion
  useLayoutEffect(
    function spinOnEnter() {
      const el = ref.current
      if (!spinning || !el || typeof el.animate !== 'function') return
      const frames = pickFrames({ count, landing: pick.index, rowH, rows }).map((f) => ({
        offset: f.offset,
        transform: `translateY(${f.y}px)`,
        ...(f.opacity !== undefined ? { opacity: f.opacity } : {}),
      }))
      const a = el.animate(frames, { duration: PICK.ms, delay: PICK.delay, easing: 'linear', fill: 'backwards' })
      anim.current = a
      return () => {
        a.cancel()
        anim.current = null
      }
    },
    // 마운트될 때 한 번(다시 재생은 카드 층을 새로 그려 다시 마운트한다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useLayoutEffect(
    function followPause() {
      const a = anim.current
      if (!a) return
      if (paused) a.pause()
      else if (a.playState === 'paused') a.play()
    },
    [paused],
  )
  const h = rowH - 2
  const style = { transform: `translateY(${pick.index * rowH}px)`, ...(spinning ? { '--land': `${PICK.delay + PICK.ms}ms` } : {}) } as React.CSSProperties
  return (
    <g ref={ref} className={spinning ? 'pick-band is-spinning' : 'pick-band'} style={style} data-pick={pick.index}>
      <rect className="pick-band-face" x={inset} y={mid - h / 2} width={width - inset * 2} height={h} rx={h / 2} />
      <rect className="pick-band-line" x={inset} y={mid - h / 2} width={width - inset * 2} height={h} rx={h / 2} />
      {pick.who && (
        <g transform={`translate(${badgeX} ${mid})`}>
          <circle className="pick-badge" r={PICK_BADGE / 2} />
          <text className="pick-badge-text" y={4} fontSize={FONT_SMALL} textAnchor="middle">
            {pick.who[lang]}
          </text>
        </g>
      )}
    </g>
  )
}

const RichBars = ({ entity, body, lang, reducedMotion, paused }: { entity: BarsEntity; body: BarsLayout; lang: Lang; reducedMotion: boolean; paused: boolean }) => {
  const r = body.rich!
  const top = body.pad + (body.title ? r.titleH + BARS.titleGap : 0)
  const barX = body.pad + body.labelW + body.colGap
  const pctX = barX + body.barW + body.colGap + r.pctW
  const noteX = pctX + body.colGap
  // 막대 길이의 값: 언어마다 다른 값(8강)이 있으면 그 언어의 값
  const pOf = (it: BarsEntity['items'][number]) => it.pByLang?.[lang] ?? it.p
  const max = entity.scale === 'whole' ? 1 : Math.max(...entity.items.map(pOf), 1e-9)
  const barH = BARS.barH
  const barY = r.mid - barH / 2
  const base = r.mid + 5
  // 띠가 놓인 줄은 짙게 그린다. 오가다 멈추는 띠의 줄은 멈춘 뒤에 짙어진다(--land: 그때까지의 시간)
  const picks = entity.picks ?? []
  const landing = new Map<number, boolean>()
  for (const p of picks) landing.set(p.index, (landing.get(p.index) ?? false) || (!!p.spin && !reducedMotion))
  if (entity.picked !== undefined && !landing.has(entity.picked)) landing.set(entity.picked, false)
  // 잘라 낸 경계: 남은 후보와 빠진 후보 사이에 선을 긋는다(후보는 큰 것부터 놓여 있다). 뽑기는 남은 줄만 지난다
  const firstCut = entity.items.findIndex((it) => it.cut)
  const kept = entity.items.some((it) => it.cut) ? entity.items.flatMap((it, i) => (it.cut ? [] : [i])) : undefined
  // 아주 작은 값도 보이도록 최소 길이를 둔다. 100%일 때 꽉 차는 막대(whole)는 길이로 값을 비교하므로 최소 길이를 1px로 낮춘다(1·2강은 막대 높이).
  // 좁은 배치의 막대는 36px이라, 최소 길이가 2px이면 5%(1.8px)와 3%(1.1px)가 같은 길이가 된다
  const floor = entity.scale === 'whole' ? 1 / body.barW : barH / body.barW
  const scaleOf = (p: number) => (p <= 0 ? 0 : Math.max(floor, p / max))
  return (
    <g className={`card-bars is-rich${entity.size === 'large' ? ' is-large' : ''}${paused ? ' is-paused' : ''}`}>
      <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />
      {body.title && (
        <text className="card-title" x={body.pad} y={body.pad + r.titleFont} fontSize={r.titleFont}>
          {body.title}
        </text>
      )}
      <g transform={`translate(0 ${top})`}>
        {firstCut > 0 && (
          // 어디서 잘렸는지 한눈에 보이도록, 빠진 후보들을 한 칸(옅은 면)에 모으고 그 위에 선을 긋는다. 뽑기 띠를 가리지 않도록 띠보다 먼저 그린다
          <g className="bar-cut">
            <rect
              className="bar-cutzone"
              x={body.pad - 8}
              y={firstCut * body.rowH - 4}
              width={body.w - (body.pad - 8) * 2}
              height={(entity.items.length - firstCut) * body.rowH}
              rx={10}
            />
            <path className="bar-cutline" d={`M${body.pad - 8} ${firstCut * body.rowH - 4}H${body.w - body.pad + 8}`} />
          </g>
        )}
        {picks.map((p, i) => (
          <PickBand
            key={`${p.index}-${p.who?.en ?? ''}-${i}`}
            pick={p}
            count={entity.items.length}
            rows={kept}
            rowH={body.rowH}
            width={body.w}
            inset={body.pad - 8}
            badgeX={noteX + r.noteW / 2}
            mid={r.mid}
            lang={lang}
            reducedMotion={reducedMotion}
            paused={paused}
          />
        ))}
        {entity.items.map((item, i) => {
          const strong = landing.has(i)
          const late = landing.get(i) === true
          const cls = ['bar', strong ? 'is-picked' : '', late ? 'is-landing' : '', item.cut ? 'is-cut' : '', item.tone === 'bad' ? 'is-bad' : '', item.tone === 'answer' ? 'is-answer' : ''].filter(Boolean).join(' ')
          const style = late ? ({ '--land': `${PICK.delay + PICK.ms}ms` } as React.CSSProperties) : undefined
          const value = barValueText({ item, lang })
          const scale = scaleOf(pOf(item))
          const fillEnd = scale * body.barW
          return (
            <g key={i} className={cls} transform={`translate(0 ${i * body.rowH})`} style={style} data-bar={i}>
              <rect className="bar-track" x={barX} y={barY} width={body.barW} height={barH} rx={barH / 2} />
              <rect
                className="bar-fill"
                x={0}
                y={barY}
                width={body.barW}
                height={barH}
                rx={barH / 2}
                style={{ transform: `translate(${barX}px, 0) scaleX(${scale})` }}
                data-scale={scale.toFixed(4)}
              />
              {strong && (
                <rect
                  className="bar-fill bar-fill-strong"
                  x={0}
                  y={barY}
                  width={body.barW}
                  height={barH}
                  rx={barH / 2}
                  style={{ transform: `translate(${barX}px, 0) scaleX(${scale})` }}
                />
              )}
              {entity.ticks &&
                // 집계표의 칸 구분선은 채운 부분에만 긋는다. 빈 줄에 그으면 점선 막대처럼 보인다
                Array.from({ length: entity.ticks - 1 }, (_, t) => {
                  const x = ((t + 1) * body.barW) / entity.ticks!
                  return x < fillEnd - 1 ? <path key={t} className="bar-tick" d={`M${(barX + x).toFixed(1)} ${barY - 1}V${barY + barH + 1}`} /> : null
                })}
              {item.ref !== undefined && (
                // 모델이 매긴 원래 값의 자리(옅은 눈금). 무작위성으로 바뀐 막대와 비교할 수 있게 한다
                <path className="bar-ref" d={`M${(barX + item.ref * body.barW).toFixed(1)} ${barY - 3}V${barY + barH + 3}`} data-ref={item.ref.toFixed(3)} />
              )}
              <text className="bar-label bar-text-plain" x={body.pad} y={base} fontSize={FONT_BODY}>
                {item.label[lang]}
              </text>
              <text className="bar-pct mono bar-text-plain" x={pctX} y={base} fontSize={r.pctFont} textAnchor="end">
                {value}
              </text>
              {strong && (
                <>
                  <text className="bar-label bar-text-strong" x={body.pad} y={base} fontSize={FONT_BODY}>
                    {item.label[lang]}
                  </text>
                  <text className="bar-pct mono bar-text-strong" x={pctX} y={base} fontSize={r.pctFont} textAnchor="end">
                    {value}
                  </text>
                </>
              )}
              {item.cut && (
                <text className="bar-note" x={noteX} y={base} fontSize={FONT_SMALL}>
                  {CUT_TEXT[lang]}
                </text>
              )}
              {item.tone === 'answer' && (
                <text className="bar-note bar-note-answer" x={noteX} y={base} fontSize={FONT_SMALL} data-answer="true">
                  {ANSWER_TEXT[lang]}
                </text>
              )}
            </g>
          )
        })}
      </g>
    </g>
  )
}

// ── N3 순위 막대 ──────────────────────────────────────────

/** 나가는 줄이 앞 자리에서 사라지는 시간(Stage에서 요소가 나가는 시간과 같다). 동작 줄이기를 켜면 짧게 한다 */
const RANK_EXIT_MS = 250
const RANK_EXIT_MS_REDUCED = 150

/** 줄 하나: 번호, 순위 차이, 맞음/없음, 이름, 막대, 값, 태그. 줄 안 좌표를 쓴다(위가 0) */
const RankRowView = ({ row, rank, numbered, className, data }: { row: RankRow; rank: RankLayout; numbered: boolean; className: string; data: Record<string, string> }) => {
  const mid = (RANK.rowH - 4) / 2
  const base = mid + 5
  const valueY = rank.stacked ? base + RANK.stackH : base
  const tagMid = rank.stacked ? mid + RANK.stackH : mid
  const tagX0 = rank.stacked ? rank.labelX + row.valueW + rank.colGap : rank.tagsX
  const cls = ['bar', 'rank-row', className, row.tone === 'bad' ? 'is-bad' : '', row.tone === 'answer' ? 'is-answer' : ''].filter(Boolean).join(' ')
  return (
    <g className={cls} style={{ transform: `translateY(${row.y}px)` }} {...data}>
      {numbered && (
        <text className="rank-num mono" x={rank.numX} y={base} fontSize={FONT_SMALL}>
          {row.rank}
        </text>
      )}
      {row.delta && (
        <text className="rank-delta mono" x={rank.deltaX} y={base} fontSize={FONT_SMALL}>
          {row.delta}
        </text>
      )}
      {row.mark && (
        <g transform={`translate(${rank.markX + RANK.mark / 2} ${mid})`}>
          <ResultIcon kind={row.mark === 'hit' ? 'grounded' : 'unknown'} />
        </g>
      )}
      <text className="bar-label" x={rank.labelX} y={base} fontSize={FONT_BODY}>
        {row.label}
      </text>
      {rank.barW > 0 && (
        <>
          <rect className="bar-track" x={rank.barX} y={mid - BARS.barH / 2} width={rank.barW} height={BARS.barH} rx={BARS.barH / 2} />
          <rect
            className="bar-fill"
            x={0}
            y={mid - BARS.barH / 2}
            width={rank.barW}
            height={BARS.barH}
            rx={BARS.barH / 2}
            style={{ transform: `translate(${rank.barX}px, 0) scaleX(${row.fill})` }}
          />
        </>
      )}
      <text className="bar-pct mono" x={rank.stacked ? rank.labelX : rank.valueX} y={valueY} fontSize={FONT_SMALL} textAnchor={rank.stacked ? 'start' : 'end'}>
        {row.value}
      </text>
      {row.tags.map((t, i) => (
        <g key={i} className={`rank-tag${t.role ? ` ramp-${t.role}` : ''}`} transform={`translate(${tagX0 + t.x} ${tagMid - RANK.tagH / 2})`}>
          <rect width={t.w} height={RANK.tagH} rx={RANK.tagH / 2} />
          <text x={t.w / 2} y={13} fontSize={FONT_SMALL} textAnchor="middle">
            {t.text}
          </text>
        </g>
      ))}
    </g>
  )
}

/**
 * 순위 막대(N3): 줄은 id로 이어진다. 단계 사이에 자리가 바뀐 줄은 같은 요소의 translateY만 바뀌어 CSS 전환(420ms)으로 옮겨 가고,
 * 들어온 줄은 불투명도로 나타나고, 나간 줄은 앞 자리에서 250ms 동안 사라진다. 요소의 차례를 순위대로 두면 React가 요소를 옮겨 끼우고,
 * 옮겨 끼운 요소는 전환이 끊긴다. 그래서 요소는 늘 id 차례로 둔다. 동작 줄이기를 켜면 CSS가 전환을 꺼서 바로 새 자리에 놓인다.
 * "↑2" 같은 순위 차이 글자는 데이터(was)라서 움직임과 상관없이 단계 내내 남는다
 */
const RankBars = ({ entity, body, reducedMotion }: { entity: BarsEntity; body: BarsLayout; reducedMotion: boolean }) => {
  const rank = body.rank!
  const ids = rank.rows.map((r) => r.id)
  const sig = ids.join('\u0000')
  const last = useRef<{ sig: string; ids: string[]; rows: RankRow[]; rank: RankLayout }>({ sig, ids, rows: rank.rows, rank })
  // 들어온 줄은 줄 묶음이 바뀐 그 순간의 앞 묶음과 비교해 한 번만 정한다(같은 묶음으로 다시 그려도 바뀌지 않는다)
  const entered = useRef<{ sig: string; ids: Set<string> }>({ sig: '', ids: new Set() })
  if (entered.current.sig !== sig) {
    const before = new Set(last.current.ids)
    entered.current = { sig, ids: new Set(last.current.sig === sig ? [] : ids.filter((id) => !before.has(id))) }
  }
  const [leaving, setLeaving] = useState<{ rows: RankRow[]; rank: RankLayout } | null>(null)
  useEffect(
    function keepLeavingRows() {
      const prev = last.current
      last.current = { sig, ids, rows: rank.rows, rank }
      if (prev.sig === sig) return
      const gone = new Set(barsMoves({ prev: prev.ids, next: ids }).exited.map((e) => e.id))
      if (!gone.size) {
        setLeaving(null)
        return
      }
      setLeaving({ rows: prev.rows.filter((r) => gone.has(r.id)), rank: prev.rank })
      const t = window.setTimeout(() => setLeaving(null), reducedMotion ? RANK_EXIT_MS_REDUCED : RANK_EXIT_MS)
      return () => window.clearTimeout(t)
    },
    // 줄 묶음이 바뀔 때만
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sig],
  )
  const ordered = [...rank.rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const cutMid = RANK.cutH / 2 - 2
  return (
    <g className="card-bars is-ranked">
      <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />
      {body.title && (
        <text className="card-title" x={body.pad} y={body.pad + 12} fontSize={FONT_SMALL}>
          {body.title}
        </text>
      )}
      <g transform={`translate(0 ${rank.top})`}>
        {rank.cut && (
          <g className="rank-cut" style={{ transform: `translateY(${rank.cut.y}px)` }} data-rank-cut={entity.cutAfter}>
            <path className="rank-cut-line" d={`M${body.pad} ${cutMid}H${body.w - body.pad - rank.cut.textW - 8}`} />
            <text className="rank-cut-text" x={body.w - body.pad} y={cutMid + 4} fontSize={FONT_SMALL} textAnchor="end">
              {rank.cut.text}
            </text>
          </g>
        )}
        {leaving?.rows.map((r) => (
          <RankRowView key={`leaving-${r.id}`} row={r} rank={leaving.rank} numbered={!!entity.numbered} className="is-exiting" data={{ 'data-rank-leaving': r.id, 'aria-hidden': 'true' }} />
        ))}
        {ordered.map((r) => (
          <RankRowView key={r.id} row={r} rank={rank} numbered={!!entity.numbered} className={entered.current.ids.has(r.id) ? 'is-entering' : ''} data={{ 'data-rank-row': r.id, 'data-rank': String(r.rank) }} />
        ))}
        {rank.more && (
          <text className="rank-more" x={rank.labelX} y={rank.more.y + 14} fontSize={FONT_SMALL}>
            {rank.more.text}
          </text>
        )}
      </g>
    </g>
  )
}

export const Bars = ({
  entity,
  body,
  lang,
  reducedMotion = false,
  paused = false,
}: {
  entity: BarsEntity
  body: BarsLayout
  lang: Lang
  reducedMotion?: boolean
  paused?: boolean
}) =>
  body.rank ? (
    <RankBars entity={entity} body={body} reducedMotion={reducedMotion} />
  ) : body.rich ? (
    <RichBars entity={entity} body={body} lang={lang} reducedMotion={reducedMotion} paused={paused} />
  ) : (
    <PlainBars entity={entity} body={body} lang={lang} />
  )
