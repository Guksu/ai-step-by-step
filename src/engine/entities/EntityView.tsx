// 부품 하나를 그린다. 자리(transform)는 바깥 g가, 들어오고 나가는 움직임은 안쪽 g가 맡는다
import type { EntityLayout } from '../layout'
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
    className={`entity kind-${entity.kind}${entity.state === 'busy' ? ' is-busy' : ''}`}
    data-entity={id}
    style={{ transform: `translate(${layout.x}px, ${layout.y}px)` }}
  >
    <g className={exiting ? 'entity-motion is-exiting' : 'entity-motion'}>
      <g transform={`translate(${layout.bodyX} ${layout.bodyY})`}>
        <Body entity={entity} layout={layout} lang={lang} />
      </g>
      <Tags row={layout.tags} width={layout.w} top={layout.body.h} />
    </g>
  </g>
)
