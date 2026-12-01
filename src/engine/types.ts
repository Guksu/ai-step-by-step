// 그림 엔진의 자료형. 레슨 데이터는 이 형태로 장면을 적고, 엔진은 장면을 비교해 그린다.

/** 화면에 보이는 글은 늘 한국어·영어 두 벌이다. */
export type Text = { ko: string; en: string }
export type Lang = keyof Text

export type Mode = 'wide' | 'tall'

/** 격자 칸. 소수도 된다(칸 사이에 놓을 때). */
export type Cell = [col: number, row: number]

export type Placement = { wide: Cell; tall: Cell }

export type Role = 'user' | 'model' | 'system' | 'data' | 'tool'

export type Tone = 'neutral' | 'good' | 'bad' | 'warn'

export type Tag = { text: Text; tone: Tone }

export type EntityState = 'normal' | 'busy' | 'dead'

type EntityBase = {
  at: Placement
  tags?: Tag[]
  state?: EntityState
}

export type IconName =
  | 'model'
  | 'phone'
  | 'store'
  | 'tool'
  | 'search'
  | 'file'
  | 'user'
  | 'clock'

export type CardEntity = EntityBase & {
  kind: 'card'
  icon: IconName
  label: Text
  sub?: Text
  role: Role
}

export type DeviceEntity = EntityBase & {
  kind: 'device'
  label: Text
}

export type StoreEntity = EntityBase & {
  kind: 'store'
  label: Text
  role: Role
}

export type BubbleEntity = EntityBase & {
  kind: 'bubble'
  text: Text
  from: 'user' | 'ai'
  /** 말풍선 위의 작은 이름(손님·챗봇) */
  name?: Text
  /** 보일 조각 수. 없으면 전부 보인다 */
  typing?: number
  /** 이보다 길면 줄임표로 자른다 */
  maxLines?: number
  maxWidth?: number
}

export type TokensEntity = EntityBase & {
  kind: 'tokens'
  items: Text[]
  caption?: Text
  shown?: number
  highlight?: number
  maxWidth?: number
}

export type StripSegment = { label: Text; size: number; role: Role }

export type StripEntity = EntityBase & {
  kind: 'strip'
  title?: Text
  segments: StripSegment[]
  capacity: number
  overflow?: boolean
  width?: { wide: number; tall: number }
}

export type BarItem = { label: Text; p: number }

export type BarsEntity = EntityBase & {
  kind: 'bars'
  title?: Text
  items: BarItem[]
  picked?: number
}

export type PanelLine = { label: Text; value: Text; strong?: boolean }

export type PanelEntity = EntityBase & {
  kind: 'panel'
  title: Text
  lines: PanelLine[]
  note?: Text
  width?: { wide: number; tall: number }
}

export type Entity =
  | CardEntity
  | DeviceEntity
  | StoreEntity
  | BubbleEntity
  | TokensEntity
  | StripEntity
  | BarsEntity
  | PanelEntity

export type EntityKind = Entity['kind']

export type Link = {
  from: string
  to: string
  label?: Text
  style?: 'solid' | 'dashed' | 'off'
  heads?: 'end' | 'both' | 'none'
}

export type PacketKind = 'prompt' | 'token' | 'call' | 'result' | 'chunk' | 'bad'

export type Flow = {
  /** 지나는 선의 id 순서 */
  route: string[]
  kind: PacketKind
  /** 초당 개수 */
  rate: number
  /** 끝에서 돌아온다 */
  bounce?: boolean
  /** 돌아올 때의 종류 */
  returnKind?: PacketKind
  /** 끝에서 머무는 초 */
  hold?: number
  /** 0~1, 끝에서 실패할 확률 */
  fail?: number
  /** 속도 배수. 설계 문서에 없던 칸 — 8단계처럼 "읽을 것이 많아 느린" 흐름을 보이려고 더했다 */
  speed?: number
}

export type Scene = {
  entities: Record<string, Entity>
  links: Record<string, Link>
  flows: Flow[]
}

export type Packet = {
  id: number
  /** 흐름의 순번(scene.flows의 index) */
  flow: number
  /** 지금 지나는 선의 route 안 순번 */
  leg: number
  /** 지금 선의 출발점에서 온 거리(px). 돌아오는 길이면 선의 끝에서 잰다 */
  dist: number
  back: boolean
  kind: PacketKind
  /** 0보다 크면 숨어서 기다린다(부품을 통과하는 중) */
  wait: number
  /** 0보다 크면 끝에서 머문다(보인다) */
  hold: number
}

export type PacketState = {
  packets: Packet[]
  /** 흐름마다 쌓인 발생량 */
  acc: number[]
  nextId: number
}

export type PacketEvent = { type: 'arrive' | 'fail'; link: string; back: boolean }
