// 무대: 장면을 SVG로 그리고 패킷 루프를 돌린다.
// viewBox는 늘 그려지는 칸의 실제 픽셀 크기와 같다. 그래서 그림 안의 13px 글자는 화면에서도 13px이다.
//
// 두 겹이다. 아래 SVG는 바탕·그림자·선·물건·라벨·카드를 그린다(단계가 바뀔 때만 다시 그린다).
// 위 SVG는 패킷만 그린다(매 프레임 바뀐다). 위 겹을 따로 합성해 두어 패킷이 움직여도 아래의 필터를 다시 계산하지 않는다.
// 패킷은 바닥 위를 지나므로, 물건 뒤로 지나는 구간(layout의 hidden)에서는 그리지 않아 물건에 가려진 것처럼 보이게 한다.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type SVGProps } from 'react'
import { buildPlan, type BuildPart, type BuildPlan } from './buildIn'
import { Bars } from './entities/Bars'
import { Blank } from './entities/Blank'
import { Board } from './entities/Board'
import { Curve } from './entities/Curve'
import { Timeline } from './entities/Timeline'
import { Bubble } from './entities/Bubble'
import { StageDefs, type ExtraOverlay } from './entities/Defs'
import { Legend } from './entities/Legend'
import { DropTag, Mark } from './entities/Mark'
import { Panel } from './entities/Panel'
import { PacketShape } from './entities/Packet'
import { BadgePill, Pill } from './entities/Pill'
import { chunkMotions, FloorShadow, ThingShape, type ChunkMotion } from './entities/Thing'
import { Tokens } from './entities/Tokens'
import type { Fit } from './iso'
import { fitScenes, isHiddenAt, layoutScene, pointAlong, type CardLayout, type LinkLayout, type SceneLayout, type ThingLayout } from './layout'
import { markWaits } from './markTiming'
import { bubbleLineWords, bubbleWords, FONT, liveShown, liveShownLines } from './measure'
import { emptyPacketState, prefillFlows, stepPackets, syncFlows } from './packets'
import type { BubbleEntity, Flow, Lang, Link, Packet, PacketKind, Scene } from './types'
import { segOverlay } from './strip'

const EXIT_MS = 250
const EXIT_MS_REDUCED = 150
const CROSSFADE_MS = 250
const RING_MS = 700
const FADE_MS = 150
/** 처음 그린 뒤 들어오는 움직임(420ms)이 다 끝날 때까지 */
const FRESH_MS = 450
/** jsdom처럼 크기를 잴 수 없는 곳에서 쓰는 크기 */
const FALLBACK = { w: 800, h: 468 }
/** 말풍선이 도착 수를 세는 흐름들. 하나이거나 여럿이다(12강은 풀이와 답을 채우는 두 흐름) */
const liveFlowsOf = (live: NonNullable<BubbleEntity['live']>): readonly string[] => (typeof live.flow === 'string' ? [live.flow] : live.flow)

type Size = { w: number; h: number }

const useSize = () => {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size | null>(null)
  useLayoutEffect(function measureStage() {
    const el = ref.current
    if (!el) return
    const read = () => {
      const r = el.getBoundingClientRect()
      const w = Math.round(r.width)
      const h = Math.round(r.height)
      setSize((prev) => {
        const next = w > 0 && h > 0 ? { w, h } : FALLBACK
        return prev && prev.w === next.w && prev.h === next.h ? prev : next
      })
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, size }
}

// ── 레슨 단위 맞춤(무대 크기마다 한 번) ───────────────────

const fitCache = new WeakMap<Scene[], Map<string, Fit>>()

const overlayCache = new WeakMap<Scene, ExtraOverlay[]>()
const sceneOverlays = (sc: Scene): ExtraOverlay[] => {
  let got = overlayCache.get(sc)
  if (!got) {
    const all = Object.values(sc.entities).flatMap((e) => (e.kind === 'strip' ? e.segments.map((s) => segOverlay(s)?.pattern) : []))
    got = (['cache', 'poison', 'summary'] as const).filter((p) => all.includes(p))
    overlayCache.set(sc, got)
  }
  return got
}
const usedOverlays = (list: Scene[]): ExtraOverlay[] => (['cache', 'poison', 'summary'] as const).filter((p) => list.some((sc) => sceneOverlays(sc).includes(p)))

export const lessonFit = ({ scenes, width, height }: { scenes: Scene[]; width: number; height: number }): Fit => {
  let bySize = fitCache.get(scenes)
  if (!bySize) {
    bySize = new Map()
    fitCache.set(scenes, bySize)
  }
  const key = `${width}x${height}`
  const hit = bySize.get(key)
  if (hit) return hit
  const { ox, oy, k } = fitScenes({ scenes, width, height })
  const fit = { ox, oy, k }
  bySize.set(key, fit)
  return fit
}

// ── 패킷 모양 ─────────────────────────────────────────────

export { PacketShape }

// ── 선 ────────────────────────────────────────────────────

const ptsPath = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')

// --build-delay: 안쪽의 늦는 움직임(7강 판 쌓기·모델 칩·올라가는 패킷, 5·6강 지도의 점·이름·당기는 선)이 자기 지연 시간에
// 쌓기 차례를 더한다(calc(var(--build-delay, 0ms) + …)). 더하지 않으면 아직 보이지 않는 물건 안에서 먼저 끝나 버린다
const buildStyle = (b: BuildPart) => ({ animationDelay: `${b.delay}ms`, '--build-y': `${b.y}px`, '--build-delay': `${b.delay}ms` }) as CSSProperties

/**
 * 쌓기에 쓰는 <g>. 쌓을지, 얼마나 기다릴지, 어느 높이에서 내려올지는 요소가 생길 때 한 번 정해 그 요소가 있는 동안 그대로 둔다.
 * 다 끝난 움직임의 시간(길이·곡선·지연)을 나중에 바꾸면 크로미움이 그 요소를 조금 다르게 칠해(가장자리 안티에일리어싱)
 * 단계 그림이 예전과 한 픽셀씩 달라진다. 그래서 쌓기를 마쳐도 이 요소의 시간은 그대로 두고, 새로 생기는 요소에만 쌓기를 붙이지 않는다.
 * 쌓는 중에 단계를 넘기면 남은 요소는 자기 쌓기를 마저 하고, 새 단계의 요소는 예전처럼 들어온다
 */
const BuildG = ({
  build,
  mark = 'build-in',
  className,
  style,
  children,
  ...rest
}: SVGProps<SVGGElement> & { build?: BuildPart; mark?: 'build-in' | 'build-fade' }) => {
  const [b] = useState(build)
  return (
    <g {...rest} className={b ? (className ? `${className} ${mark}` : mark) : className} style={b ? { ...style, ...buildStyle(b) } : style}>
      {children}
    </g>
  )
}

const LinkView = ({ link, geom, exiting, buildDelay }: { link: Link; geom: LinkLayout; exiting: boolean; buildDelay?: number }) => {
  const style = link.style ?? 'solid'
  const heads = link.heads ?? 'end'
  const n = geom.pts.length
  const end = geom.pts[n - 1]
  const before = geom.pts[n - 2]
  const angle = (Math.atan2(end.y - before.y, end.x - before.x) * 180) / Math.PI
  const s0 = geom.pts[0]
  const s1 = geom.pts[1]
  const back = (Math.atan2(s0.y - s1.y, s0.x - s1.x) * 180) / Math.PI
  return (
    <BuildG
      className={`link link-${style}${exiting ? ' is-exiting' : ''}`}
      data-link={exiting ? undefined : geom.id}
      data-visible={geom.visible.toFixed(2)}
      build={buildDelay !== undefined && !exiting ? { delay: buildDelay, y: 0 } : undefined}
    >
      <path className="link-line" d={ptsPath(geom.pts)} />
      {heads !== 'none' && <path className="link-head" d="M1 0L-9 -5.5L-9 5.5Z" transform={`translate(${end.x.toFixed(1)} ${end.y.toFixed(1)}) rotate(${angle.toFixed(1)})`} />}
      {heads === 'both' && <path className="link-head" d="M1 0L-9 -5.5L-9 5.5Z" transform={`translate(${s0.x.toFixed(1)} ${s0.y.toFixed(1)}) rotate(${back.toFixed(1)})`} />}
    </BuildG>
  )
}

// ── 물건 ──────────────────────────────────────────────────

/** 모양을 구별하는 키. 띠의 구간처럼 입체의 모양이 바뀌면 앞 모양과 뒤 모양을 겹쳐 불투명도로 바꾼다 */
const shapeKey = (t: ThingLayout, fit: Fit) =>
  `${t.entity.kind}:${t.entity.ghost ? 'g' : 'r'}:${JSON.stringify(t.geom.foot)}:${JSON.stringify((t.geom.parts ?? []).map((p) => [Math.round(p.x0), Math.round(p.x1), p.role]))}:${
    t.geom.strip ? JSON.stringify([t.geom.strip.room?.x0, t.geom.strip.over?.x1, t.geom.strip.dropped.map((p) => [p.id, Math.round(p.x0)])]) : ''
  }:${fit.ox},${fit.oy},${fit.k}`

const ThingView = ({
  t,
  fit,
  exiting,
  snap,
  paused,
  reducedMotion,
  build,
  fills,
  masking,
}: {
  t: ThingLayout
  fit: Fit
  exiting: boolean
  snap: boolean
  paused: boolean
  reducedMotion: boolean
  build?: BuildPart
  /** 띠의 빈 칸마다 찬 조각 수(9강) */
  fills?: Record<string, number>
  /** 빗금이 아직 나타나지 않은 가린 구간(17강) */
  masking?: string[]
}) => {
  const key = shapeKey(t, fit)
  const last = useRef({ key, t, fit })
  const [old, setOld] = useState<{ key: string; t: ThingLayout; fit: Fit } | null>(null)
  // 밀려난 구간의 움직임은 모양이 바뀌는 그 순간의 앞 모양과 비교해 한 번만 정한다(같은 모양으로 다시 그려도 바뀌지 않는다).
  // 크기나 언어가 바뀐 순간과 자리 표시가 실제 요소로 바뀔 때는 움직이지 않는다. 처음 그릴 때(다시 재생 포함)는 앞 모양 없이 원래 자리에서 들려 나온다
  const motion = useRef<{ key: string; m: ReturnType<typeof chunkMotions> }>({ key: '', m: { dropped: {}, parts: {}, copies: {}, filled: {}, entered: {} } })
  if (motion.current.key !== key) {
    const prev = last.current
    const fresh = prev.key === key
    const still = snap || (!fresh && (prev.t.entity.ghost !== t.entity.ghost || prev.fit.k !== fit.k))
    const m = still ? { dropped: {}, parts: {}, copies: {}, filled: {}, entered: {} } : chunkMotions({ t, prev: fresh ? null : prev.t, fit })
    motion.current = { key, m }
  }
  useEffect(
    function crossfadeOnShapeChange() {
      const prev = last.current
      last.current = { key, t, fit }
      if (prev.key === key) return
      // 겹쳐 바꾸는 것은 단계 사이에만 하고, 크기나 언어가 달라졌을 때는 그대로 바꾼다. 자리 표시가 실제 요소로 바뀔 때는 들어오는 움직임을 쓴다
      if (snap || prev.t.entity.ghost !== t.entity.ghost) {
        setOld(null)
        return
      }
      setOld(prev)
      const id = window.setTimeout(() => setOld(null), CROSSFADE_MS)
      return () => window.clearTimeout(id)
    },
    // 모양이 바뀔 때만
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  )
  return (
    <g className={`thing kind-${t.entity.kind}${t.entity.ghost ? ' is-ghost' : ''}`} data-entity={exiting ? undefined : t.id} data-depth={t.depth}>
      <BuildG key={t.entity.ghost ? 'ghost' : 'real'} className={exiting ? 'entity-motion is-exiting' : 'entity-motion'} build={exiting ? undefined : build}>
        <ThingShape t={t} fit={fit} motions={motion.current.m} paused={paused} reducedMotion={reducedMotion} fills={fills} masking={masking} />
      </BuildG>
      {old && !exiting && (
        // 새 모양의 구간이 움직이거나 나타나는 동안 같은 덩어리가 두 번 보이지 않도록, 옛 모양에서는 밀려난 구간·옮겨 온 구간·채워진 빈 칸을 그리지 않는다
        <g key={old.key} className="thing-crossfade" aria-hidden="true">
          <ThingShape t={old.t} fit={old.fit} hide={[...(t.geom.strip?.dropped ?? []).map((p) => p.id ?? ''), ...(t.geom.parts ?? []).flatMap((p) => p.movedFrom ?? []), ...Object.keys(motion.current.m.filled), ...slid(motion.current.m)]} />
        </g>
      )}
    </g>
  )
}

/** 미끄러져 오는 띠 안 구간(11강). 옛 모양에서는 그리지 않는다 */
const slid = (m: ReturnType<typeof chunkMotions>) => Object.keys(m.parts).filter((id) => m.parts[id]?.kind === 'slide')

// ── 카드 ──────────────────────────────────────────────────

const CardBodyView = ({ card, lang, reducedMotion, paused, waiting = false }: { card: CardLayout; lang: Lang; reducedMotion: boolean; paused: boolean; waiting?: boolean }) => {
  const e = card.entity
  const b = card.body
  if (e.kind === 'strip' && b.kind === 'legend') return <Legend body={b} ghost={!!e.ghost} />
  if (e.kind === 'bubble' && b.kind === 'bubble') return <Bubble entity={e} body={b} waiting={waiting} />
  if (e.kind === 'tokens' && b.kind === 'tokens') return <Tokens entity={e} body={b} />
  if (e.kind === 'bars' && b.kind === 'bars') return <Bars entity={e} body={b} lang={lang} reducedMotion={reducedMotion} paused={paused} />
  if (e.kind === 'panel' && b.kind === 'panel') return <Panel entity={e} body={b} lang={lang} />
  if (e.kind === 'board' && b.kind === 'board') return <Board entity={e} body={b} lang={lang} />
  if (e.kind === 'blank' && b.kind === 'blank') return <Blank body={b} />
  if (e.kind === 'curve' && b.kind === 'curve') return <Curve body={b} />
  if (e.kind === 'timeline' && b.kind === 'timeline') return <Timeline body={b} reducedMotion={reducedMotion} />
  return null
}

const CardView = ({
  card,
  lang,
  exiting,
  reducedMotion,
  paused,
  build,
  waiting = false,
}: {
  card: CardLayout
  lang: Lang
  exiting: boolean
  reducedMotion: boolean
  paused: boolean
  build?: BuildPart
  /** live.whole 말풍선의 흐름이 아직 다 닿지 않아 감춰 둔다 */
  waiting?: boolean
}) => {
  const legend = card.entity.kind === 'strip'
  const id = legend ? card.id.replace(/:legend$/, '') : card.id
  const late = !exiting && !reducedMotion && card.entity.enterDelay ? card.entity.enterDelay : 0
  return (
    <g
      className={`card kind-${legend ? 'legend' : card.entity.kind}`}
      data-entity={exiting || legend ? undefined : id}
      data-legend={exiting || !legend ? undefined : id}
      style={{ transform: `translate(${card.box.x}px, ${card.box.y}px)` }}
    >
      <BuildG
        key={card.entity.ghost ? 'ghost' : 'real'}
        // 늦게 들어오는 카드(3강 7단계의 틀린 답은 뽑기가 멈춘 뒤에, 7강 6단계의 후보 막대는 점이 맨 위에 닿은 뒤에 들어온다). 동작 줄이기를 켜면 늦추지 않는다.
        // 점은 멈췄는데 카드만 제때 들어오면 그림이 어긋나므로, 멈추면 지연 시간도 멈춘다(is-paused).
        // 쌓을 때는 쌓기 차례 뒤에 자기 지연 시간을 더한다
        className={exiting ? 'entity-motion is-exiting' : `entity-motion${late && paused ? ' is-paused' : ''}`}
        style={late ? { animationDelay: `${late}ms` } : undefined}
        build={build && !exiting ? { delay: build.delay + late, y: build.y } : undefined}
        data-enter-delay={late || undefined}
      >
        <CardBodyView card={card} lang={lang} reducedMotion={reducedMotion} paused={paused} waiting={waiting} />
      </BuildG>
    </g>
  )
}

const pillTone = ({ scene, linkId }: { scene: Scene; linkId: string }): 'plain' | 'model' => {
  const from = scene.entities[scene.links[linkId]?.from ?? '']
  return from && 'role' in from && from.role === 'model' ? 'model' : 'plain'
}

// ── 패킷 층 ───────────────────────────────────────────────

type Ring = { id: number; x: number; y: number; fail: boolean; born: number }
type Drawn = { x: number; y: number; kind: PacketKind; small: boolean }
type Fading = Drawn & { id: number; born: number }

/** 옅어지는 사본의 번호. 다시 재생하면 패킷 번호가 1부터 다시 시작하므로 따로 센다 */
let fadeSeq = 0

const lengthsOf = (links: Record<string, LinkLayout>) => {
  const lengths: Record<string, number> = {}
  for (const [id, g] of Object.entries(links)) lengths[id] = g.length
  return lengths
}

/** 패킷 하나의 자리. 숨어서 기다리는 것, 아직 출발하지 않은 묶음의 뒤쪽, 물건에 가려진 구간은 그리지 않는다 */
const placePacket = ({ p, flow, links }: { p: Packet; flow: Flow | undefined; links: Record<string, LinkLayout> }) => {
  const g = flow ? links[flow.route[p.leg]] : undefined
  if (!g || p.wait > 1e-9 || p.dist < 0) return null
  const d = p.back ? g.length - p.dist : p.dist
  if (isHiddenAt(g, d)) return null
  return pointAlong({ link: g, dist: d })
}

/** 동작 줄이기에서 보이는 멈춘 그림. 묶음이 있는 선에는 촘촘한 점 한 줄을, 하나씩 가는 흐름의 선에는 띄엄띄엄 놓은 네모 몇 개를 그린다 */
/** 멈춘 그림에서 실패 마름모와 묶음 머리 사이(px) */
const FAIL_GAP = 18

export const staticPackets = ({ flows, links }: { flows: Flow[]; links: Record<string, LinkLayout> }) => {
  const out: (Drawn & { link: string })[] = []
  for (const flow of flows) {
    // N12: 정해진 실패가 있는 흐름은 움직임이 없어도 같은 뜻이 보이도록 멈춘 그림에서도 실패 자리(경로 끝)에 빨간 마름모 하나를 그린다
    const last = flow.failAt?.length ? links[flow.route[flow.route.length - 1]] : undefined
    const badAt = last ? last.length * 0.94 : 0
    if (last) {
      const d = badAt
      if (!isHiddenAt(last, d)) {
        const p = pointAlong({ link: last, dist: d })
        out.push({ x: p.x, y: p.y, kind: 'bad', small: false, link: last.id })
      }
    }
    if (flow.mode === 'burst') {
      const g = links[flow.route[0]]
      if (!g) continue
      const gap = flow.gap ?? 10
      // 그대로 두면 2px 옆에 겹치므로, 실패 마름모와 같은 선이면 묶음의 머리를 마름모 뒤로 물린다(선이 하나인 경로. 23강 넣기)
      const head = last && last.id === g.id ? Math.min(g.length * 0.92, badAt - FAIL_GAP) : g.length * 0.92
      for (let i = 0; i < (flow.count ?? 1); i += 1) {
        const d = head - i * gap
        if (d < g.length * 0.06) break
        if (isHiddenAt(g, d)) continue
        const p = pointAlong({ link: g, dist: d })
        out.push({ x: p.x, y: p.y, kind: flow.kind, small: true, link: g.id })
      }
      continue
    }
    for (const id of flow.route) {
      const g = links[id]
      if (!g) continue
      for (const t of [0.3, 0.55, 0.8]) {
        const d = g.length * t
        if (isHiddenAt(g, d)) continue
        const p = pointAlong({ link: g, dist: d })
        out.push({ x: p.x, y: p.y, kind: flow.kind, small: false, link: g.id })
      }
    }
  }
  return out
}

const Glyph = ({ d, id, className }: { d: Drawn; id?: number; className?: string }) => (
  <g className={className ?? 'packet'} data-id={id} data-kind={d.kind} transform={`translate(${d.x.toFixed(1)} ${d.y.toFixed(1)})`}>
    {!d.small && <circle className={`pk-glow pk-glow-${d.kind}`} r={11} />}
    <PacketShape kind={d.kind} small={d.small} />
  </g>
)

const PacketLayer = ({
  flows,
  links,
  paused,
  replayKey,
  reducedMotion,
  width,
  height,
  onArrive,
  buildDelay,
}: {
  flows: Flow[]
  links: Record<string, LinkLayout>
  paused: boolean
  replayKey: number
  reducedMotion: boolean
  width: number
  height: number
  onArrive: (flow: string) => void
  /** 레슨에 들어와 쌓는 중이면 무대를 다 쌓은 뒤 나타난다(패킷은 그 사이에도 흐르고 있다) */
  buildDelay?: number
}) => {
  // 매 프레임 바뀌는 값은 ref에 두고, 다시 그릴 때만 상태를 바꾼다
  const stateRef = useRef(emptyPacketState())
  const prevFlowsRef = useRef<Flow[]>([])
  const replayRef = useRef(replayKey)
  const flowsRef = useRef(flows)
  const linksRef = useRef(links)
  const pausedRef = useRef(paused)
  const arriveRef = useRef(onArrive)
  const ringsRef = useRef<Ring[]>([])
  const fadingRef = useRef<Fading[]>([])
  const drawnRef = useRef(new Map<number, Drawn>())
  const ringId = useRef(1)
  const [, setFrame] = useState(0)

  useEffect(function syncRefs() {
    flowsRef.current = flows
    linksRef.current = links
    pausedRef.current = paused
    arriveRef.current = onArrive
  })

  // 단계가 바뀌면 같은 id·내용의 흐름은 이어 가고, 새 흐름은 빈 선으로 시작하지 않도록 미리 채운다.
  // 없어지는 패킷은 그 자리에서 150ms 동안 옅어진다. 다시 재생하면 모두 처음부터 시작한다
  const flowsKey = JSON.stringify(flows)
  useEffect(
    function startFlows() {
      const replay = replayRef.current !== replayKey
      replayRef.current = replayKey
      const before = stateRef.current
      const base = replay ? emptyPacketState() : syncFlows({ state: before, prev: prevFlowsRef.current, next: flows })
      const kept = new Set(base.packets.map((p) => p.id))
      const now = performance.now()
      for (const p of before.packets) {
        const d = drawnRef.current.get(p.id)
        if (!kept.has(p.id) && d) fadingRef.current.push({ ...d, id: (fadeSeq += 1), born: now })
      }
      if (replay) ringsRef.current = []
      stateRef.current = prefillFlows({ state: base, flows, lengths: lengthsOf(links), paused })
      prevFlowsRef.current = flows
      setFrame((n) => n + 1)
    },
    // 흐름의 내용(flowsKey)과 다시 재생만 본다. links·paused는 그 순간의 값을 쓰면 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [flowsKey, replayKey],
  )

  useEffect(
    function runLoop() {
      if (reducedMotion) return
      let raf = 0
      let last = performance.now()
      const tick = (now: number) => {
        const dt = (now - last) / 1000
        last = now
        const alive = stateRef.current.packets.length > 0 || ringsRef.current.length > 0 || fadingRef.current.length > 0
        const waiting = flowsRef.current.length > 0
        if (!pausedRef.current && (alive || waiting)) {
          const r = stepPackets({
            state: stateRef.current,
            dt,
            flows: flowsRef.current,
            lengths: lengthsOf(linksRef.current),
            random: Math.random,
          })
          stateRef.current = r.state
          for (const e of r.events) {
            if (e.end && e.type === 'arrive') arriveRef.current(e.flow)
            // 고리가 잦으면 깜빡이는 것처럼 보이므로 묶음의 마지막과 드문 흐름에만 그린다
            if (!e.ring && e.type !== 'fail') continue
            const g = linksRef.current[e.link]
            if (!g) continue
            const p = e.back ? g.pts[0] : g.pts[g.pts.length - 1]
            ringsRef.current.push({ id: ringId.current++, x: p.x, y: p.y, fail: e.type === 'fail', born: now })
          }
          ringsRef.current = ringsRef.current.filter((b) => now - b.born < RING_MS)
          fadingRef.current = fadingRef.current.filter((f) => now - f.born < FADE_MS)
          // 패킷도 고리도 없는 프레임에서는 다시 그리지 않는다
          const busy = stateRef.current.packets.length > 0 || ringsRef.current.length > 0 || fadingRef.current.length > 0
          if (busy || alive) setFrame((n) => (n + 1) % 1_000_000)
        }
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
      return () => cancelAnimationFrame(raf)
    },
    [reducedMotion],
  )

  const byId = new Map(flows.map((f) => [f.id, f]))
  const drawn = new Map<number, Drawn>()
  const items = reducedMotion
    ? []
    : stateRef.current.packets.flatMap((p) => {
        const at = placePacket({ p, flow: byId.get(p.flow), links })
        if (!at) return []
        const d: Drawn = { x: at.x, y: at.y, kind: p.kind, small: !!p.burst && p.kind === 'prompt' }
        drawn.set(p.id, d)
        return [{ id: p.id, flow: p.flow, d }]
      })
  drawnRef.current = drawn
  const still = reducedMotion ? staticPackets({ flows, links }) : []

  return (
    <svg
      className="stage-packets"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      focusable="false"
      // 물건은 쌓기를 끝까지 이어 가지만 패킷 층은 그러지 않는다. 쌓는 중에 단계를 넘기거나 다시 재생하면 쌓기가 풀려 패킷이 바로 보인다.
      // 패킷 층은 필터가 없는 따로 그린 층이라 지연 시간을 없애도 물건 가장자리의 칠이 바뀌지 않는다
      data-build={buildDelay !== undefined ? '' : undefined}
      style={buildDelay !== undefined ? { animationDelay: `${buildDelay}ms` } : undefined}
    >
      <defs>
        {(['prompt', 'token'] as const).map((k) => (
          <radialGradient key={k} id={`pk-glow-${k}`}>
            <stop offset="0" style={{ stopColor: `var(--pk-${k})`, stopOpacity: 0.38 }} />
            <stop offset="1" style={{ stopColor: `var(--pk-${k})`, stopOpacity: 0 }} />
          </radialGradient>
        ))}
      </defs>
      <g className="packets">
        {fadingRef.current.map((f) => (
          <Glyph key={`f${f.id}`} d={f} className="packet is-fading" />
        ))}
        {items.map(({ id, flow, d }) => (
          <g key={id} data-flow={flow}>
            <Glyph d={d} id={id} />
          </g>
        ))}
        {still.map((d, i) => (
          <g key={`s${i}`} data-flow="static" data-link={d.link}>
            <Glyph d={d} className="packet is-static" />
          </g>
        ))}
        {ringsRef.current.map((b) => (
          <g key={b.id} transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)})`}>
            {b.fail ? <path className="burst burst-fail" d="M-5 -5L5 5M5 -5L-5 5" /> : <circle className="burst" r={8} />}
          </g>
        ))}
      </g>
    </svg>
  )
}

// ── 표시 라벨의 움직임 ────────────────────────────────────

type TagMotion = { motion: ChunkMotion; fresh: boolean }

const stillTags = (layout: SceneLayout) => {
  const out: Record<string, TagMotion> = {}
  for (const t of Object.values(layout.things)) {
    for (const m of t.marks ?? []) out[`${t.id}:${m.seg}`] = { motion: null, fresh: false }
    if (t.dropTag) out[`${t.id}:droptag`] = { motion: null, fresh: false }
  }
  return out
}

/**
 * 앞 배치(before)와 비교해 움직임을 정한다. 같은 표시가 옮겨졌으면 앞 자리에서 출발한다. 띠 안과 밀려난 더미 사이를 오갔으면 들려 옮겨지고(lift),
 * 더미 안에서만 옮겨졌으면 미끄러진다(slide). 앞 배치가 없으면(처음 그림·다시 재생) 밀려난 표시는 원래 자리에서 들려 나온다.
 * 더미의 토큰 수 라벨은 새로 나오면 제자리에 내려놓이고(settle), 옮겨지면 미끄러진다
 */
const tagMotions = ({ layout, before }: { layout: SceneLayout; before: SceneLayout | null }) => {
  const out: Record<string, TagMotion> = {}
  for (const t of Object.values(layout.things)) {
    const was = before?.things[t.id]
    for (const m of t.marks ?? []) {
      const pm = was?.marks?.find((x) => x.seg === m.seg)
      const id = `${t.id}:${m.seg}`
      if (pm) {
        const dx = pm.box.x - m.box.x
        const dy = pm.box.y - m.box.y
        out[id] = { motion: Math.hypot(dx, dy) < 0.5 ? null : { kind: pm.dropped !== m.dropped ? 'lift' : 'slide', dx, dy }, fresh: false }
      } else if (!before && m.dropped && m.from) out[id] = { motion: { kind: 'lift', ...m.from }, fresh: true }
      else out[id] = { motion: null, fresh: true }
    }
    if (t.dropTag) {
      const pt = was?.dropTag
      const id = `${t.id}:droptag`
      if (pt) {
        const dx = pt.box.x - t.dropTag.box.x
        const dy = pt.box.y - t.dropTag.box.y
        out[id] = { motion: Math.hypot(dx, dy) < 0.5 ? null : { kind: 'slide', dx, dy }, fresh: false }
      } else out[id] = { motion: { kind: 'settle', dx: 0, dy: 0 }, fresh: true }
    }
  }
  return out
}

// ── 쌓기 ──────────────────────────────────────────────────

/** 처음 장면의 쌓기 시간표. 물건은 그리는 순서(깊이)대로, 카드는 그다음에, 선은 장면에 적힌 순서대로 들어온다 */
const planBuild = ({ layout, scene, k }: { layout: SceneLayout; scene: Scene; k: number }) =>
  buildPlan({
    things: layout.order
      .map((id) => layout.things[id])
      .sort((a, b) => a.depth - b.depth)
      .map((t) => ({ id: t.id, kind: t.entity.kind, ghost: !!t.entity.ghost })),
    cards: Object.values(layout.cards).map((c) => (c.entity.kind === 'strip' ? { id: c.id, of: c.id.replace(/:legend$/, '') } : { id: c.id })),
    links: Object.keys(scene.links)
      .filter((id) => layout.links[id])
      .map((id) => ({ id, from: scene.links[id].from, to: scene.links[id].to })),
    k,
  })

// ── 무대 ──────────────────────────────────────────────────

/** 나가는 중인 요소와 선. 나가기 시작한 순간의 배치(크기·언어)가 지금과 다르면 그리지 않는다 */
type Leaving = {
  layoutKey: string
  things: ThingLayout[]
  cards: CardLayout[]
  links: [Link, LinkLayout][]
}

const NOTHING_LEAVING: Leaving = { layoutKey: '', things: [], cards: [], links: [] }

export type StageProps = {
  scene: Scene
  /** 레슨의 모든 장면(단계·조작 값). 맞춤(ox·oy·k)을 레슨 단위로 한 번 정한다 */
  fitScenes: Scene[]
  lang: Lang
  label: string
  paused: boolean
  replayKey: number
  reducedMotion: boolean
  /**
   * 레슨에 들어오며 처음 그리는 무대면 참이다. 첫 장면을 레퍼런스처럼 차례로 쌓는다(buildIn.ts).
   * 같은 장면에 머무는 동안만 쌓고, 단계를 넘기거나 다시 재생하면 바로 풀어 예전 움직임으로 넘긴다
   */
  buildIn?: boolean
}

export const Stage = ({ scene, fitScenes: scenes, lang, label, paused, replayKey, reducedMotion, buildIn = false }: StageProps) => {
  const { ref, size } = useSize()
  const sceneKey = JSON.stringify(scene)
  const layoutKey = size ? `${size.w}x${size.h}:${lang}` : ''

  // 쌓기: 처음 그린 장면·재생 번호를 기억하고, 둘 다 그대로이고 시간이 다 되지 않았을 때만 쌓는 중이다.
  // 한 번 풀리면(시간·단계·재생·동작 줄이기) 다시 쌓지 않는다
  const [build, setBuild] = useState<{ sceneKey: string; replayKey: number } | null>(() => (buildIn ? { sceneKey, replayKey } : null))
  const building = build !== null && build.sceneKey === sceneKey && build.replayKey === replayKey && !reducedMotion
  if (build !== null && !building) setBuild(null)


  // 말풍선이 흐름의 도착 수로 글을 늘린다. 단계가 바뀌거나 다시 재생하면 처음부터 센다
  const arrivalToken = `${replayKey}|${sceneKey}`
  const [arrivals, setArrivals] = useState<{ token: string; counts: Record<string, number> }>({ token: arrivalToken, counts: {} })
  const counts = arrivals.token === arrivalToken ? arrivals.counts : {}
  // 9강: 띠의 빈 칸도 흐름의 도착 수로 찬다(12강: 크기가 있는 구간도 찬다. 모델이 쓴 풀이와 답이 챗봇 부분에 차오른다)
  const fillSegs = Object.entries(scene.entities).flatMap(([id, e]) =>
    e.kind === 'strip' ? e.segments.filter((s) => s.fill).map((s) => ({ id, seg: s.id ?? '', fill: s.fill! })) : [],
  )
  const liveFlows = new Set([
    ...Object.values(scene.entities)
      .filter((e): e is BubbleEntity => e.kind === 'bubble' && !!e.live)
      .flatMap((e) => liveFlowsOf(e.live!)),
    ...fillSegs.map((f) => f.fill.flow),
    // 17강: 가린 구간이 기다리는 흐름(그 묶음이 다 닿으면 빗금이 나타난다)
    ...Object.values(scene.entities).flatMap((e) => (e.kind === 'strip' ? e.segments.flatMap((s) => (segOverlay(s)?.after ? [segOverlay(s)!.after!] : [])) : [])),
    // 18강: 표시가 기다리는 흐름
    ...Object.values(scene.entities).flatMap((e) => (e.kind === 'strip' ? e.segments.flatMap((s) => (s.mark && s.markAfter ? [s.markAfter] : [])) : [])),
  ])
  const onArrive = (flow: string) => {
    if (!liveFlows.has(flow)) return
    setArrivals((prev) => {
      const base = prev.token === arrivalToken ? prev.counts : {}
      return { token: arrivalToken, counts: { ...base, [flow]: (base[flow] ?? 0) + 1 } }
    })
  }
  const shown: Record<string, number | undefined> = {}
  // whole(16강): 글을 단어 단위로 늘리지 않고, 다 닿으면 한꺼번에 보인다. 그 전에는 감춘다(자리는 글 전부로 잡는다)
  const waiting = new Set<string>()
  for (const [id, e] of Object.entries(scene.entities)) {
    if (e.kind !== 'bubble' || !e.live) continue
    if (e.live.whole) {
      const arrivedAll = liveFlowsOf(e.live).reduce((n, f) => n + (counts[f] ?? 0), 0)
      const need = typeof e.live.over === 'number' ? e.live.over : 1
      if (!reducedMotion && arrivedAll < need) waiting.add(id)
      continue
    }
    const from = typeof e.live.from === 'number' ? e.live.from : e.live.from[lang]
    const arrived = liveFlowsOf(e.live).reduce((n, f) => n + (counts[f] ?? 0), 0)
    const over = e.live.over
    // over가 흐름마다 있으면 흐름 i가 줄 i를 쓴다(13강: 인용한 줄 → 답 줄)
    shown[id] = reducedMotion
      ? undefined
      : typeof over === 'object'
        ? liveShownLines({ from, arrived: liveFlowsOf(e.live).map((f) => counts[f] ?? 0), lines: bubbleLineWords({ text: e.text, lang }), over })
        : liveShown({ from, arrived, words: bubbleWords({ text: e.text, lang }), over })
  }
  // markAfterFill(16강): 그 구간의 채우기 흐름이 다 닿기 전에는 표시를 감춘다
  const afterFill = Object.entries(scene.entities).flatMap(([id, e]) =>
    e.kind === 'strip' ? e.segments.filter((s) => s.mark && s.markAfterFill && s.fill).map((s) => ({ key: `${id}:${s.id ?? ''}`, fill: s.fill! })) : [],
  )
  const markAfter = new Set(afterFill.map((m) => m.key))
  const markWaiting = new Set(reducedMotion ? [] : afterFill.filter((m) => (counts[m.fill.flow] ?? 0) < m.fill.pieces).map((m) => m.key))
  // maskAfter(17강): 가린 구간의 빗금과 표시는 그 흐름의 묶음이 다 닿은 뒤에 나타난다. 그 흐름의 선이 이 배치에 없으면 다 지나간 것으로 보므로,
  // 기다릴지는 배치를 잰 뒤에 정한다(아래 masking)
  const maskSegs = Object.entries(scene.entities).flatMap(([id, e]) =>
    e.kind === 'strip' ? e.segments.filter((s) => segOverlay(s)?.after).map((s) => ({ id, seg: s.id ?? '', flow: scene.flows.find((f) => f.id === segOverlay(s)!.after) })) : [],
  )
  for (const m of maskSegs) if (m.flow) markAfter.add(`${m.id}:${m.seg}`)
  // markAfter(18강): 표시는 그 흐름의 묶음이 다 닿은 뒤에 나타난다(markAfterFill이 있으면 채우기도 기다린다). 기다릴지는 배치를 잰 뒤에 정한다(아래)
  const afterFlowSegs = Object.entries(scene.entities).flatMap(([id, e]) =>
    e.kind === 'strip'
      ? e.segments
          .filter((s) => s.mark && s.markAfter)
          .map((s) => ({ key: `${id}:${s.id ?? ''}`, fill: s.markAfterFill ? s.fill : undefined, flow: scene.flows.find((f) => f.id === s.markAfter) }))
      : [],
  )
  for (const m of afterFlowSegs) if (m.flow) markAfter.add(m.key)
  // 동작 줄이기를 켜면 빈 칸은 처음부터 꽉 차 있다(말풍선이 글 전부를 보이는 것과 같다)
  const fills: Record<string, Record<string, number>> = {}
  for (const f of fillSegs) fills[f.id] = { ...fills[f.id], [f.seg]: reducedMotion ? f.fill.pieces : (counts[f.fill.flow] ?? 0) }

  const fit = size ? lessonFit({ scenes: scenes.length ? scenes : [scene], width: size.w, height: size.h }) : null
  // N1 덮개 무늬는 레슨의 장면(맞춤 장면 + 지금 장면)에서 쓰는 것만 defs에 넣는다. 그래서 1~18강의 SVG는 그대로다
  const overlays = usedOverlays([...scenes, scene])
  const layout: SceneLayout | null = size && fit ? layoutScene({ scene, lang, width: size.w, height: size.h, fit, shown }) : null
  const plan: BuildPlan | null = building && layout && fit ? planBuild({ layout, scene, k: fit.k }) : null
  const masking: Record<string, string[]> = {}
  for (const m of maskSegs) {
    const f = m.flow
    const drawn = !!f && f.route.every((r) => !!layout?.links[r])
    if (reducedMotion || !f || !drawn || (counts[f.id] ?? 0) >= (f.count ?? 1)) continue
    masking[m.id] = [...(masking[m.id] ?? []), m.seg]
    markWaiting.add(`${m.id}:${m.seg}`)
  }
  for (const m of afterFlowSegs) {
    const f = m.flow
    if (!f) continue
    const drawn = f.route.every((r) => !!layout?.links[r])
    if (markWaits({ counts, fill: m.fill, after: { flow: f.id, count: f.count ?? 1, drawn }, reducedMotion })) markWaiting.add(m.key)
  }
  const buildTotal = plan?.total ?? null
  useEffect(
    function finishBuild() {
      if (buildTotal === null) return
      const id = window.setTimeout(() => setBuild(null), buildTotal)
      return () => window.clearTimeout(id)
    },
    [buildTotal],
  )

  // 그림자 필터를 건 묶음(라벨·카드)의 안이 모두 불투명도 0이면 크로미움이 필터 영역을 잡지 못해 무대 왼쪽 위에
  // 검은 네모를 칠한다(처음 그린 프레임, 그리고 쌓는 동안 내내). 그래서 처음 그린 뒤 들어오는 움직임이 끝날 때까지 무대 크기의
  // 칠하지 않는 사각형을 넣어 영역을 잡아 둔다. 쌓을 때는 쌓기가 끝날 때까지 둔다(중간에 단계를 넘겨도 남은 요소는 자기 쌓기를 마저 한다).
  // 그 뒤에는 빼서 필터 영역을 예전과 같게 한다(작은 카드 묶음의 그림자 끝이 달라지지 않는다)
  const [guardMs, setGuardMs] = useState<number | null>(null)
  if (guardMs === null && layout) setGuardMs(Math.max(FRESH_MS, plan?.total ?? 0))
  const [guarding, setGuarding] = useState(true)
  useEffect(
    function releaseGuard() {
      if (guardMs === null) return
      const id = window.setTimeout(() => setGuarding(false), guardMs)
      return () => window.clearTimeout(id)
    },
    [guardMs],
  )

  // 움직임은 단계가 바뀔 때만 쓰고, 크기나 언어가 바뀌면 움직임 없이 모든 것을 한꺼번에 바꾼다
  const seen = useRef({ layoutKey, sceneKey, snap: false })
  // 처음 크기를 잰 순간('' → 크기)은 바뀐 것이 아니라 첫 그림으로 본다. 그래야 밀려난 구간처럼 처음 그릴 때 움직이는 것이 움직인다
  if (seen.current.layoutKey !== layoutKey) seen.current = { layoutKey, sceneKey, snap: seen.current.layoutKey !== '' }
  else if (seen.current.sceneKey !== sceneKey) seen.current = { layoutKey, sceneKey, snap: false }
  const snap = seen.current.snap

  // 나가는 요소는 사라지는 동안만 앞 장면의 자리에 남겨 둔다
  const prevRef = useRef<{ sceneKey: string; scene: Scene; layout: SceneLayout; layoutKey: string } | null>(null)

  // 표시 라벨과 더미의 토큰 수 라벨의 움직임은 장면이 바뀐 그 순간의 앞 배치와 비교해 한 번만 정한다(밀려난 구간과 같은 규칙)
  const tagMotionRef = useRef<{ key: string; m: Record<string, TagMotion> }>({ key: '', m: {} })
  const tagKey = `${sceneKey}|${layoutKey}|${replayKey}`
  if (layout && tagMotionRef.current.key !== tagKey) {
    const prev = prevRef.current
    const before = prev && prev.layoutKey === layoutKey && prev.sceneKey !== sceneKey && !snap ? prev.layout : null
    tagMotionRef.current = { key: tagKey, m: snap ? stillTags(layout) : tagMotions({ layout, before }) }
  }
  const tagMotion = tagMotionRef.current.m
  const [leaving, setLeaving] = useState<Leaving>(NOTHING_LEAVING)
  useEffect(
    function collectExits() {
      if (!layout) return
      const prev = prevRef.current
      prevRef.current = { sceneKey, scene, layout, layoutKey }
      if (!prev || prev.sceneKey === sceneKey) return
      // 빠르게 오가도 사라지는 사본이 쌓이지 않도록, 크기나 언어가 바뀌었거나 나가는 것이 없으면 남겨 둔 것도 지운다
      const things = prev.layoutKey === layoutKey ? Object.values(prev.layout.things).filter((t) => !layout.things[t.id]) : []
      const cards = prev.layoutKey === layoutKey ? Object.values(prev.layout.cards).filter((c) => !layout.cards[c.id]) : []
      const links =
        prev.layoutKey === layoutKey
          ? Object.values(prev.layout.links)
              .filter((l) => !layout.links[l.id] && prev.scene.links[l.id])
              .map((l) => [prev.scene.links[l.id], l] as [Link, LinkLayout])
          : []
      if (things.length + cards.length + links.length === 0) {
        setLeaving(NOTHING_LEAVING)
        return
      }
      setLeaving({ layoutKey, things, cards, links })
      const t = window.setTimeout(() => setLeaving(NOTHING_LEAVING), reducedMotion ? EXIT_MS_REDUCED : EXIT_MS)
      return () => window.clearTimeout(t)
    },
    // layout은 scene·크기·언어에서 나온다. 장면이나 배치가 바뀔 때만 나가는 것을 모은다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sceneKey, layoutKey],
  )

  useEffect(
    function clearLeavingOnReplay() {
      setLeaving(NOTHING_LEAVING)
    },
    [replayKey],
  )

  // 크기·언어가 바뀌면 나가는 중인 것은 옛 자리라 그리지 않는다. 다시 들어온 id도 그리지 않는다
  const gone = layout && leaving.layoutKey === layoutKey ? leaving : NOTHING_LEAVING
  const goneThings = gone.things.filter((t) => !layout?.things[t.id])
  const goneCards = gone.cards.filter((c) => !layout?.cards[c.id])
  const goneLinks = gone.links.filter(([, l]) => !layout?.links[l.id])
  const w = size?.w ?? 0
  const h = size?.h ?? 0
  const guard = guarding ? <rect className="filter-guard" width={w} height={h} fill="none" /> : null

  const things = layout ? layout.order.map((id) => layout.things[id]) : []
  // 바닥 영역(N6)은 선보다도 아래에 그린다. 선이 그 위를 지나가고 다른 물건이 그 안에 선다
  const isZone = (t: ThingLayout) => t.entity.kind === 'zone'
  const drawAll = [...goneThings.map((t) => ({ t, exiting: true })), ...things.map((t) => ({ t, exiting: false }))].sort((a, b) => a.t.depth - b.t.depth)
  const drawZones = drawAll.filter(({ t }) => isZone(t))
  const drawThings = drawAll.filter(({ t }) => !isZone(t))
  const thingView = ({ t, exiting }: { t: ThingLayout; exiting: boolean }) => (
    <ThingView
      key={exiting ? `leaving-${t.id}` : t.id}
      t={t}
      fit={fit!}
      exiting={exiting}
      snap={snap}
      paused={paused}
      reducedMotion={reducedMotion}
      build={exiting ? undefined : plan?.parts[t.id]}
      fills={exiting ? undefined : fills[t.id]}
      masking={exiting ? undefined : masking[t.id]}
    />
  )

  return (
    <div className="stage-canvas" ref={ref}>
      {layout && fit && (
        <>
          <svg
            className={`stage-svg${snap ? ' is-snapping' : ''}`}
            role="img"
            aria-label={label}
            width={w}
            height={h}
            viewBox={`0 0 ${w} ${h}`}
            data-mode={layout.mode}
            data-fit={`${fit.ox},${fit.oy},${fit.k}`}
            data-build={plan ? '' : undefined}
          >
            <StageDefs k={fit.k} overlays={overlays} />
            <rect className="iso-canvas" width={w} height={h} fill="url(#iso-bg)" />
            <rect width={w} height={h} fill="url(#iso-grid)" transform={`translate(${fit.ox % 1} ${fit.oy % 1})`} />
            <rect width={w} height={h} fill="url(#iso-fade)" />
            {drawZones.length > 0 && (
              <g key={`zones-${replayKey}`} className="layer-zones">
                {drawZones.map(thingView)}
              </g>
            )}
            <g className="layer-shadows">
              {things
                .filter((t) => !t.entity.ghost && !isZone(t))
                .map((t) => (
                  // 그림자는 바닥에 있으므로 쌓을 때 내려앉지 않고 자기 물건과 함께 나타나기만 한다.
                  // 감싸는 <g>는 예전에 없던 것이라 끝난 뒤 아무 효과도 남지 않게 한다(build-fade, stage.css)
                  <BuildG key={t.id} mark="build-fade" build={plan?.parts[t.id] ? { delay: plan.parts[t.id].delay, y: 0 } : undefined}>
                    <FloorShadow t={t} fit={fit} />
                  </BuildG>
                ))}
            </g>
            <g key={`links-${replayKey}`} className="layer-links">
              {goneLinks
                .filter(([, geom]) => !geom.over)
                .map(([link, geom]) => (
                  <LinkView key={`leaving-${geom.id}`} link={link} geom={geom} exiting />
                ))}
              {Object.entries(scene.links).map(([id, link]) =>
                layout.links[id] && !layout.links[id].over ? (
                  <LinkView key={id} link={link} geom={layout.links[id]} exiting={false} buildDelay={plan?.links[id]} />
                ) : null,
              )}
            </g>
            <g key={`things-${replayKey}`} className="layer-things">
              {drawThings.map(thingView)}
            </g>
            {/* 다리 선은 물건 위로 넘어가므로 물건 다음에 그린다 */}
            <g key={`over-links-${replayKey}`} className="layer-links layer-links--over">
              {goneLinks
                .filter(([, geom]) => geom.over)
                .map(([link, geom]) => (
                  <LinkView key={`leaving-${geom.id}`} link={link} geom={geom} exiting />
                ))}
              {Object.entries(scene.links).map(([id, link]) =>
                layout.links[id]?.over ? <LinkView key={id} link={link} geom={layout.links[id]} exiting={false} buildDelay={plan?.links[id]} /> : null,
              )}
            </g>
            <g key={`pills-${replayKey}`} className="layer-pills" filter="url(#iso-soft)">
              {guard}
              {things.map((t) =>
                t.pill ? (
                  <BuildG key={t.id} className="entity-motion" data-pill={t.id} build={plan?.parts[t.id]}>
                    <Pill
                      box={t.pill.box}
                      text={t.pill.text}
                      tone={t.entity.kind === 'card' && t.entity.role === 'model' ? 'model' : 'plain'}
                      ghost={!!t.entity.ghost}
                    />
                  </BuildG>
                ) : null,
              )}
              {things.flatMap((t) =>
                (t.badges ?? []).map((b, i) => (
                  <BuildG key={`badge-${t.id}-${i}`} className="entity-motion" data-badge={`${t.id}:${i}`} build={plan?.parts[t.id]}>
                    <BadgePill badge={b} />
                  </BuildG>
                )),
              )}
              {things.flatMap((t) =>
                (t.marks ?? []).map((m) => {
                  // 움직이면 키를 바꿔 새로 그려서 앞 자리에서 출발하게 한다. 처음 나오는 표시만 들어오는 움직임(entity-motion)을 쓴다
                  const tm = tagMotion[`${t.id}:${m.seg}`] ?? { motion: null, fresh: true }
                  return (
                    <BuildG
                      key={`mark-${t.id}-${m.seg}-${m.dropped ? 'd' : 'k'}-${tm.motion ? `${tm.motion.kind}${Math.round(m.box.x)},${Math.round(m.box.y)}` : 'still'}`}
                      className={
                        [
                          tm.fresh && !tm.motion ? 'entity-motion' : '',
                          markAfter.has(`${t.id}:${m.seg}`) ? 'mark-after-fill' : '',
                          markWaiting.has(`${t.id}:${m.seg}`) ? 'is-waiting' : '',
                        ]
                          .filter(Boolean)
                          .join(' ') || undefined
                      }
                      build={plan?.parts[t.id]}
                      data-mark={`${t.id}:${m.seg}`}
                      data-dropped={m.dropped ? 'true' : undefined}
                    >
                      <Mark mark={m} motion={tm.motion} />
                    </BuildG>
                  )
                }),
              )}
              {things.map((t) => {
                if (!t.dropTag) return null
                const tm = tagMotion[`${t.id}:droptag`] ?? { motion: null, fresh: true }
                return (
                  <BuildG
                    key={`droptag-${t.id}-${tm.motion ? `${tm.motion.kind}${Math.round(t.dropTag.box.x)},${Math.round(t.dropTag.box.y)}` : 'still'}`}
                    className={tm.fresh && !tm.motion ? 'entity-motion' : undefined}
                    build={plan?.parts[t.id]}
                    data-droptag={t.id}
                  >
                    <DropTag box={t.dropTag.box} text={t.dropTag.text} motion={tm.motion} />
                  </BuildG>
                )
              })}
              {goneLinks.map(([, geom]) =>
                geom.label ? (
                  <g key={`leaving-${geom.id}`} className="entity-motion is-exiting">
                    <Pill box={geom.label.box} text={geom.label.text} tone="plain" />
                  </g>
                ) : null,
              )}
              {Object.values(layout.links).map((l) =>
                l.label ? (
                  <BuildG key={l.id} className="entity-motion" data-label={l.id} build={plan?.links[l.id] !== undefined ? { delay: plan.links[l.id], y: 0 } : undefined}>
                    <Pill box={l.label.box} text={l.label.text} tone={pillTone({ scene, linkId: l.id })} />
                  </BuildG>
                ) : null,
              )}
            </g>
            <g key={`cards-${replayKey}`} className="layer-cards" filter="url(#iso-soft)">
              {guard}
              {goneCards.map((c) => (
                <CardView key={`leaving-${c.id}`} card={c} lang={lang} exiting reducedMotion={reducedMotion} paused={paused} />
              ))}
              {Object.values(layout.cards).map((c) => (
                <CardView key={c.id} card={c} lang={lang} exiting={false} reducedMotion={reducedMotion} paused={paused} build={plan?.parts[c.id]} waiting={waiting.has(c.id)} />
              ))}
            </g>
          </svg>
          <PacketLayer
            flows={scene.flows}
            links={layout.links}
            paused={paused}
            replayKey={replayKey}
            reducedMotion={reducedMotion}
            width={w}
            height={h}
            onArrive={onArrive}
            buildDelay={plan?.packets}
          />
        </>
      )}
    </div>
  )
}

export { FONT }
