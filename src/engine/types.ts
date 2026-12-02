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
  /** 아직 나오지 않은 부품의 자리 — 점선 윤곽과 옅은 이름만 그린다 */
  ghost?: true
}

/** 넓은 배치와 좁은 배치에서 다를 수 있는 값 */
export type PerMode<T> = T | { wide: T; tall: T }

export type IconName =
  | 'model'
  | 'phone'
  | 'store'
  | 'tool'
  | 'search'
  | 'file'
  | 'user'
  | 'clock'
  | 'timer'
  | 'pen'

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
  maxWidth?: PerMode<number>
  /** 꼬리가 나오는 변. 기본 left */
  tail?: 'left' | 'right' | 'top' | 'bottom'
}

export type TokensEntity = EntityBase & {
  kind: 'tokens'
  items: Text[]
  caption?: Text
  shown?: number
  highlight?: number
  maxWidth?: PerMode<number>
  role?: Role
}

export type StripSegment = { label: Text; size: number; role: Role }

export type StripEntity = EntityBase & {
  kind: 'strip'
  title?: Text
  segments: StripSegment[]
  /** 없으면 띠 전체가 내용이다(구간의 비율만 보인다) */
  capacity?: number
  overflow?: boolean
  width?: { wide: number; tall: number }
}

export type BarItem = { label: Text; p: number }

export type BarsEntity = EntityBase & {
  kind: 'bars'
  title?: Text
  items: BarItem[]
  picked?: number
  role?: Role
}

/** split이 있으면 줄 아래에 두 부분으로 나뉜 막대를 그린다(예: 읽기 · 쓰기 초) */
export type PanelLine = { label: Text; value: Text; strong?: boolean; split?: [number, number] }

export type PanelEntity = EntityBase & {
  kind: 'panel'
  title: Text
  /** split 막대의 두 부분 이름과 색. 막대의 길이는 split 합의 최댓값에 맞춘다 */
  splitParts?: [{ label: Text; role: Role }, { label: Text; role: Role }]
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

/** 선의 끝점. auto는 상대 쪽을 향한 변, content-end는 띠의 채워진 부분의 끝 */
export type Anchor = 'auto' | 'top' | 'bottom' | 'left' | 'right' | 'content-end'

export type Link = {
  from: string
  to: string
  fromAnchor?: Anchor
  toAnchor?: Anchor
  label?: Text
  style?: 'solid' | 'dashed' | 'off'
  heads?: 'end' | 'both' | 'none'
}

export type PacketKind = 'prompt' | 'token' | 'call' | 'result' | 'chunk' | 'bad'

export type Flow = {
  /** 단계 사이에 같은 id·같은 내용이면 패킷을 지우지 않고 이어 간다 */
  id: string
  /** 지나는 선의 id 순서 */
  route: string[]
  kind: PacketKind
  /** stream: 하나씩 이어진다(rate). burst: 촘촘한 한 묶음이 한 번 지나간다(count·gap) */
  mode: 'stream' | 'burst'
  /** stream — 초당 개수 */
  rate?: number
  /** burst — 묶음의 패킷 수. 단계에 들어올 때와 다시 재생 때 한 번 */
  count?: number
  /** burst — 패킷 사이 간격(px), 기본 10 */
  gap?: number
  /** 끝에서 돌아온다 */
  bounce?: boolean
  /** 돌아올 때의 종류 */
  returnKind?: PacketKind
  /** 끝에서 머무는 초 */
  hold?: number
  /** 0~1, 끝에서 실패할 확률 */
  fail?: number
}

export type Scene = {
  entities: Record<string, Entity>
  links: Record<string, Link>
  flows: Flow[]
}

export type Packet = {
  id: number
  /** 흐름의 id */
  flow: string
  /** 지금 지나는 선의 route 안 순번 */
  leg: number
  /** 지금 선의 출발점에서 온 거리(px). 돌아오는 길이면 선의 끝에서 잰다. 0보다 작으면 아직 출발 전(묶음의 뒤쪽) */
  dist: number
  back: boolean
  kind: PacketKind
  /** 0보다 크면 숨어서 기다린다(부품을 통과하는 중) */
  wait: number
  /** 0보다 크면 끝에서 머문다(보인다) */
  hold: number
  /** 묶음의 마지막 패킷 — 도착 고리를 그린다 */
  last?: boolean
}

export type FlowState = { acc: number; started: boolean }

export type PacketState = {
  packets: Packet[]
  /** 흐름 id → 쌓인 발생량·묶음을 보냈는지 */
  flows: Record<string, FlowState>
  nextId: number
}

/** ring: 도착 고리를 그릴지(묶음의 마지막 패킷, 초당 2개 이하인 흐름) */
export type PacketEvent = { type: 'arrive' | 'fail'; link: string; back: boolean; ring: boolean }
