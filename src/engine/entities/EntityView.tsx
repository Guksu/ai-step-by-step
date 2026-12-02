// 부품 하나를 그린다. 자리(transform)는 바깥 g가, 들어오고 나가는 움직임은 안쪽 g가 맡는다
import type { EntityLayout } from '../layout'
import { FONT } from '../measure'
import type { Entity, Lang } from '../types'
import { Bars } from './Bars'
import { Bubble } from './Bubble'
import { Card } from './Card'
import { Device } from './Device'
import { Panel } from './Panel'
import { Store } from './Store'
import { Strip } from './Strip'
import { Tags } from './Tags'
import { Tokens } from './Tokens'

const Body = ({ entity, layout, lang }: { entity: Entity; layout: EntityLayout; lang: Lang }) => {
  const body = layout.body
  switch (entity.kind) {
    case 'card':
      return <Card entity={entity} lang={lang} />
    case 'device':
      return <Device entity={entity} lang={lang} width={body.w} />
    case 'store':
      return <Store entity={entity} lang={lang} />
    case 'bubble':
      return body.kind === 'bubble' ? <Bubble entity={entity} body={body} /> : null
    case 'tokens':
      return body.kind === 'tokens' ? <Tokens entity={entity} body={body} /> : null
    case 'strip':
      return body.kind === 'strip' ? <Strip entity={entity} body={body} /> : null
    case 'bars':
      return body.kind === 'bars' ? <Bars entity={entity} body={body} lang={lang} /> : null
    case 'panel':
      return body.kind === 'panel' ? <Panel entity={entity} body={body} lang={lang} /> : null
  }
}

/** 아직 나오지 않은 부품의 자리: 점선 윤곽 + 옅은 이름. 띠는 막대 자리와 제목만 */
const Ghost = ({ entity, layout, lang }: { entity: Entity; layout: EntityLayout; lang: Lang }) => {
  const body = layout.body
  const a = body.anchor
  const name =
    entity.kind === 'strip'
      ? entity.title?.[lang]
      : entity.kind === 'card' || entity.kind === 'device' || entity.kind === 'store'
        ? entity.label[lang]
        : entity.kind === 'panel' || entity.kind === 'bars'
          ? entity.title?.[lang]
          : undefined
  if (entity.kind === 'strip') {
    return (
      <g className="ghost">
        {name && (
          <text className="ghost-label" y={13} fontSize={FONT}>
            {name}
          </text>
        )}
        <rect className="ghost-outline" x={a.x} y={a.y} width={a.w} height={a.h} rx={6} />
      </g>
    )
  }
  return (
    <g className="ghost">
      <rect className="ghost-outline" x={a.x} y={a.y} width={a.w} height={a.h} rx={12} />
      {name && (
        <text className="ghost-label" x={a.x + a.w / 2} y={a.y + a.h / 2 + 4.5} fontSize={FONT} textAnchor="middle">
          {name}
        </text>
      )}
    </g>
  )
}

export const EntityView = ({
  id,
  entity,
  layout,
  lang,
  exiting,
}: {
  id: string
  entity: Entity
  layout: EntityLayout
  lang: Lang
  exiting: boolean
}) => (
  <g
    className={`entity kind-${entity.kind}${entity.state === 'busy' ? ' is-busy' : ''}${entity.ghost ? ' is-ghost' : ''}`}
    data-entity={id}
    data-ghost={entity.ghost ? 'true' : undefined}
    style={{ transform: `translate(${layout.x}px, ${layout.y}px)` }}
  >
    {/* 자리 표시(ghost)에서 실제 부품으로 바뀌면 안쪽을 새로 그려 들어오는 움직임을 다시 보인다 */}
    <g key={entity.ghost ? 'ghost' : 'real'} className={exiting ? 'entity-motion is-exiting' : 'entity-motion'}>
      <g transform={`translate(${layout.bodyX} ${layout.bodyY})`}>
        {entity.ghost ? <Ghost entity={entity} layout={layout} lang={lang} /> : <Body entity={entity} layout={layout} lang={lang} />}
      </g>
      {!entity.ghost && <Tags row={layout.tags} width={layout.w} top={layout.body.h} />}
    </g>
  </g>
)
