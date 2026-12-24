// 레슨은 코드가 아니라 데이터다. 글은 모두 { ko, en } 두 가지 언어로 쓴다.
import type { IconName, PacketKind, Scene, Text } from '../engine/types'

export type { Text }

export type Level = 'beginner' | 'intermediate' | 'advanced'
export type Track = 'everyone' | 'builder'

export type Chapter = 'problem' | 'setup' | 'technique' | 'solution' | 'insight' | 'tradeoff' | 'recap'

export type MetricDef = { id: string; label: Text; icon: IconName }

export type MetricValue = { value: Text | string; tone?: 'good' | 'bad' }

export type Metrics = Record<string, MetricValue | null>

export type Control =
  | {
      type: 'slider'
      id: string
      label: Text
      min: number
      max: number
      step: number
      initial: number
      format: (v: number) => Text
    }
  | { type: 'toggle'; id: string; label: Text; initial: boolean }
  | { type: 'choice'; id: string; label: Text; options: { value: string; label: Text }[]; initial: string }

export type ControlValue = number | boolean | string

/** 조작이 있는 단계는 값에 따라 장면과 지표를 새로 낸다 */
/** announce: 값을 바꾼 뒤 스크린 리더가 조용히 읽어 줄 글(4강 9단계의 세 수). 없으면 알림 영역을 두지 않는다 */
export type ControlView = (value: ControlValue) => { scene: Scene; metrics: Metrics; announce?: Text }

export type Callout = { kind: 'insight' | 'tip' | 'warn' | 'next'; text: Text }

export type Step = {
  /** 단계 줄의 짧은 이름 */
  short: Text
  chapter: Chapter
  title: Text
  /** 문단. <code>·<b>·<em>·<span class="term">만 허용 */
  body: Text[]
  callout?: Callout
  /** 본문 아래 고정폭 상자 하나(개발자 레슨). 글은 글자 그대로 그리고 서식 태그를 해석하지 않는다 */
  snippet?: { title?: Text; text: Text }
  /** 무대의 표 카드(넷째 줄까지)보다 긴 표. 설명 칸에 HTML 표로 두고, 첫 칸이 행 제목이다. 칸의 글은 본문처럼 서식 태그를 해석한다 */
  /** captionHidden: 표 이름이 첫 열 제목과 같아 화면에서는 감추고 스크린 리더용 이름으로만 둔다(19강) */
  table?: { caption: Text; captionHidden?: true; head: Text[]; rows: Text[][] }
  /** 접힌 상자 "개발자 노트" */
  forBuilders?: Text
  /** '+ …', '~ …', '- …' */
  changes?: Text[]
  metrics: Metrics
  scene: Scene
  control?: Control
  view?: ControlView
}

export type Lesson = {
  id: string
  title: Text
  summary: Text
  minutes: number
  level: Level
  track: Track
  metrics: MetricDef[]
  legend: PacketKind[]
  /** 무대 아래 범례의 이름을 이 레슨에서만 바꾼다(2강부터 본문에서 "조각" 대신 "토큰"을 쓴다) */
  legendNames?: Partial<Record<PacketKind, Text>>
  /** step(1부터)을 지나면 체크 */
  goals: { text: Text; step: number }[]
  steps: Step[]
}

export type LessonMeta = {
  id: string
  title: Text
  track: Track
  level: Level
  ready: boolean
  /** 준비된 레슨의 단계 수. 레슨 데이터를 불러오기 전에 주소의 단계를 고칠 때 쓴다 */
  steps?: number
}

export type CourseModule = {
  id: string
  number: string
  title: Text
  line: Text
  lessons: LessonMeta[]
}
