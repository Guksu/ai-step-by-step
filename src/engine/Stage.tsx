// 무대: 장면을 SVG로 그리고 패킷 루프를 돌린다.
// viewBox는 늘 그려지는 칸의 실제 픽셀 크기와 같다 — 그래서 그림 안 13px 글자는 화면에서도 13px이다.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { diff } from './diff'
import { EntityView } from './entities/EntityView'
import { layoutScene, pointOnLink, type EntityLayout, type LinkLayout } from './layout'
import { FONT_SMALL } from './measure'
import { emptyPacketState, prefillFlows, stepPackets, syncFlows } from './packets'
import type { Entity, Flow, Lang, Link, Packet, PacketKind, Scene } from './types'

const EXIT_MS = 250
const EXIT_MS_REDUCED = 150
const BURST_MS = 700
/** jsdom처럼 크기를 잴 수 없는 곳에서 쓰는 크기 */
const FALLBACK = { w: 800, h: 468 }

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

// ── 패킷 모양 ─────────────────────────────────────────────

export const PacketShape = ({ kind }: { kind: PacketKind }) => {
  switch (kind) {
    case 'prompt':
      return <circle className="pk pk-prompt" r={5} />
    case 'token':
      return <rect className="pk pk-token" x={-4} y={-4} width={8} height={8} rx={1} />
    case 'call':
      return <circle className="pk pk-call" r={4.5} />
    case 'result':
      return <rect className="pk pk-result" x={-4.5} y={-4.5} width={9} height={9} rx={1} />
    case 'chunk':
      return <rect className="pk pk-chunk" x={-3} y={-6.5} width={6} height={13} rx={1} />
    case 'bad':
      return <path className="pk pk-bad" d="M0 -6 L6 0 L0 6 L-6 0 Z" />
  }
}

// ── 선 ────────────────────────────────────────────────────

const arrow = ({ x, y, angle }: { x: number; y: number; angle: number }) => {
  const L = 8
  const W = 4.5
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const bx = x - c * L
  const by = y - s * L
  return `M${x} ${y} L${bx - s * W} ${by + c * W} L${bx + s * W} ${by - c * W} Z`
}

const LinkView = ({ id, link, geom, exiting }: { id?: string; link: Link; geom: LinkLayout; exiting: boolean }) => {
  const style = link.style ?? 'solid'
  const heads = link.heads ?? 'end'
  const angle = Math.atan2(geom.y2 - geom.y1, geom.x2 - geom.x1)
  return (
    <g className={`link link-${style}${exiting ? ' is-exiting' : ''}`} data-link={id}>
      <line className="link-line" x1={geom.x1} y1={geom.y1} x2={geom.x2} y2={geom.y2} />
      {heads !== 'none' && <path className="link-head" d={arrow({ x: geom.x2, y: geom.y2, angle })} />}
      {heads === 'both' && <path className="link-head" d={arrow({ x: geom.x1, y: geom.y1, angle: angle + Math.PI })} />}
    </g>
  )
}

const LinkLabel = ({ geom, exiting }: { geom: LinkLayout; exiting: boolean }) => {
  if (!geom.label) return null
  const { box, text } = geom.label
  return (
    <g className={`link-label${exiting ? ' is-exiting' : ''}`} transform={`translate(${box.x} ${box.y})`}>
      <rect width={box.w} height={box.h} rx={6} />
      <text x={box.w / 2} y={13} fontSize={FONT_SMALL} textAnchor="middle">
        {text}
      </text>
    </g>
  )
}

// ── 패킷 층 ───────────────────────────────────────────────

type Ring = { id: number; x: number; y: number; fail: boolean; born: number }

const lengthsOf = (links: Record<string, LinkLayout>) => {
  const lengths: Record<string, number> = {}
  for (const [id, g] of Object.entries(links)) lengths[id] = g.length
  return lengths
}

const PacketLayer = ({
  flows,
  links,
  paused,
  replayKey,
}: {
  flows: Flow[]
  links: Record<string, LinkLayout>
  paused: boolean
  replayKey: number
}) => {
  // 매 프레임 바뀌는 값은 ref에 두고, 그리기만 상태로 일으킨다
  const stateRef = useRef(emptyPacketState())
  const prevFlowsRef = useRef<Flow[]>([])
  const replayRef = useRef(replayKey)
  const flowsRef = useRef(flows)
  const linksRef = useRef(links)
  const pausedRef = useRef(paused)
  const ringsRef = useRef<Ring[]>([])
  const ringId = useRef(1)
  const [, setFrame] = useState(0)

  useEffect(function syncRefs() {
    flowsRef.current = flows
    linksRef.current = links
    pausedRef.current = paused
  })

  // 단계가 바뀌면: 같은 id·내용의 흐름은 이어 가고, 새 흐름은 미리 채운다(빈 선으로 시작하지 않게).
  // 다시 재생이면 모두 처음부터. 멈춘 채 바뀌어도 새 흐름의 패킷이 선 위에 보인다
  const flowsKey = JSON.stringify(flows)
  useEffect(
    function startFlows() {
      const replay = replayRef.current !== replayKey
      replayRef.current = replayKey
      const base = replay
        ? emptyPacketState()
        : syncFlows({ state: stateRef.current, prev: prevFlowsRef.current, next: flows })
      if (replay) ringsRef.current = []
      stateRef.current = prefillFlows({ state: base, flows, lengths: lengthsOf(links), paused })
      prevFlowsRef.current = flows
      setFrame((n) => n + 1)
    },
    // 흐름의 내용(flowsKey)과 다시 재생만 본다. links·paused는 그 순간의 값을 쓰면 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [flowsKey, replayKey],
  )

  useEffect(function runLoop() {
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      if (!pausedRef.current) {
        const r = stepPackets({
          state: stateRef.current,
          dt,
          flows: flowsRef.current,
          lengths: lengthsOf(linksRef.current),
          random: Math.random,
        })
        stateRef.current = r.state
        for (const e of r.events) {
          // 고리는 묶음의 마지막과 드문 흐름에만 — 잦은 고리는 깜빡임이 된다
          if (!e.ring && e.type !== 'fail') continue
          const g = linksRef.current[e.link]
          if (!g) continue
          const p = e.back ? { x: g.x1, y: g.y1 } : { x: g.x2, y: g.y2 }
          ringsRef.current.push({ id: ringId.current++, ...p, fail: e.type === 'fail', born: now })
        }
        ringsRef.current = ringsRef.current.filter((b) => now - b.born < BURST_MS)
        setFrame((n) => (n + 1) % 1_000_000)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  const byId = new Map(flows.map((f) => [f.id, f]))
  const position = (p: Packet) => {
    const flow = byId.get(p.flow)
    const g = flow ? links[flow.route[p.leg]] : undefined
    // 숨어서 기다리는 패킷과 묶음의 아직 출발 전인 뒤쪽은 그리지 않는다
    if (!g || p.wait > 1e-9 || p.dist < 0) return null
    return pointOnLink({ geom: g, dist: p.dist, back: p.back })
  }

  return (
    <g className="packets" aria-hidden="true">
      {stateRef.current.packets.map((p) => {
        const at = position(p)
        if (!at) return null
        return (
          <g
            key={p.id}
            className="packet"
            data-id={p.id}
            data-kind={p.kind}
            data-flow={p.flow}
            transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`}
          >
            <PacketShape kind={p.kind} />
          </g>
        )
      })}
      {ringsRef.current.map((b) => (
        <g key={b.id} transform={`translate(${b.x.toFixed(1)} ${b.y.toFixed(1)})`}>
          {b.fail ? <path className="burst burst-fail" d="M-5 -5L5 5M5 -5L-5 5" /> : <circle className="burst" r={7} />}
        </g>
      ))}
    </g>
  )
}

// ── 무대 ──────────────────────────────────────────────────

/** 나가는 중인 부품·선. 잡은 순간의 배치(크기·언어)가 지금과 다르면 그리지 않는다 */
type Leaving = {
  layoutKey: string
  entities: [string, Entity, EntityLayout][]
  links: [string, Link, LinkLayout][]
}

const NOTHING_LEAVING: Leaving = { layoutKey: '', entities: [], links: [] }

export type StageProps = {
  scene: Scene
  lang: Lang
  label: string
  paused: boolean
  replayKey: number
  reducedMotion: boolean
}

export const Stage = ({ scene, lang, label, paused, replayKey, reducedMotion }: StageProps) => {
  const { ref, size } = useSize()
  const layout = size ? layoutScene({ scene, lang, width: size.w, height: size.h }) : null
  const layoutKey = size ? `${size.w}x${size.h}:${lang}` : ''

  // 나가는 부품은 앞 장면의 자리에서 사라지는 동안만 남겨 둔다
  const prevRef = useRef<{ scene: Scene; layout: ReturnType<typeof layoutScene>; layoutKey: string } | null>(null)
  const [leaving, setLeaving] = useState<Leaving>(NOTHING_LEAVING)

  useEffect(
    function collectExits() {
      const prev = prevRef.current
      if (!layout) return
      prevRef.current = { scene, layout, layoutKey }
      if (!prev || prev.scene === scene || prev.layoutKey !== layoutKey) return
      const d = diff({ prev: prev.scene, next: scene })
      const entities = d.entities
        .filter((e) => e.status === 'exit' && prev.layout.boxes[e.id])
        .map((e) => [e.id, prev.scene.entities[e.id], prev.layout.boxes[e.id]] as Leaving['entities'][number])
      const links = d.links
        .filter((l) => l.status === 'exit' && prev.layout.links[l.id])
        .map((l) => [l.id, prev.scene.links[l.id], prev.layout.links[l.id]] as Leaving['links'][number])
      if (entities.length === 0 && links.length === 0) return
      setLeaving({ layoutKey, entities, links })
      const t = window.setTimeout(() => setLeaving(NOTHING_LEAVING), reducedMotion ? EXIT_MS_REDUCED : EXIT_MS)
      return () => window.clearTimeout(t)
    },
    // layout은 scene·크기·언어에서 나온다. 장면이나 배치가 바뀔 때만 나감을 모은다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scene, layoutKey],
  )

  useEffect(
    function clearLeavingOnReplay() {
      setLeaving(NOTHING_LEAVING)
    },
    [replayKey],
  )

  // 크기·언어가 바뀌면 나가는 중인 것은 옛 자리라 그리지 않는다
  const gone = leaving.layoutKey === layoutKey ? leaving : NOTHING_LEAVING
  const w = size?.w ?? 0
  const h = size?.h ?? 0

  return (
    <div className="stage-canvas" ref={ref}>
      {layout && (
        <svg
          className="stage-svg"
          role="img"
          aria-label={label}
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          data-mode={layout.mode}
        >
          <g key={`links-${replayKey}`} className="layer-links">
            {gone.links.map(([id, link, geom]) => (
              <LinkView key={`leaving-${id}`} link={link} geom={geom} exiting />
            ))}
            {Object.entries(scene.links).map(([id, link]) =>
              layout.links[id] ? <LinkView key={id} id={id} link={link} geom={layout.links[id]} exiting={false} /> : null,
            )}
          </g>
          {!reducedMotion && <PacketLayer flows={scene.flows} links={layout.links} paused={paused} replayKey={replayKey} />}
          <g key={`entities-${replayKey}`} className="layer-entities">
            {gone.entities.map(([id, entity, box]) => (
              <EntityView key={`leaving-${id}`} id={id} entity={entity} layout={box} lang={lang} exiting />
            ))}
            {Object.entries(scene.entities).map(([id, entity]) => (
              <EntityView key={id} id={id} entity={entity} layout={layout.boxes[id]} lang={lang} exiting={false} />
            ))}
          </g>
          <g key={`labels-${replayKey}`} className="layer-labels">
            {gone.links.map(([id, , geom]) => (
              <LinkLabel key={`leaving-${id}`} geom={geom} exiting />
            ))}
            {Object.keys(scene.links).map((id) =>
              layout.links[id] ? <LinkLabel key={id} geom={layout.links[id]} exiting={false} /> : null,
            )}
          </g>
        </svg>
      )}
    </div>
  )
}
