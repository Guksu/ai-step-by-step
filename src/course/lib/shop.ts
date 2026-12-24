// 쇼핑몰 고객센터 챗봇의 무대. 강의 전체에서 이어 쓰는 예시다(docs/design.md 7절).
// 01 기초의 레슨들이 같은 고객·같은 휴대폰·같은 모델·같은 선으로 이어지므로, 자리와 그림 요소와 선을 여기 한 곳에만 둔다.
// 숫자는 예시다. 1강의 처음 질문: 쇼핑몰 안내 820(영어 818) + 지난 대화 371 + 질문 9(영어 11) = 1,200
import type { CardEntity, DeviceEntity, Flow, Link, Placement, StripSegment, Text } from '../../engine/types'
import { segment } from './parts'
import { T } from './text'

// ── 숫자(예시) ────────────────────────────────────────────
// 같은 질문도 언어마다 토큰 수가 다르다(한국어 9, 영어 11). 쇼핑몰 안내를 그만큼 맞춰 합계는 두 언어 모두 1,200이다.

export const QUESTION = { ko: 9, en: 11 }
export const SHOP_NOTES = { ko: 820, en: 818 }
export const PAST_CHAT = 371
export const READ = 1200

/** 1강의 쓰는 속도(초당 토큰)와 첫 글자까지 걸리는 시간(초). 12강이 기다리는 시간을 같은 값으로 센다. 레슨마다 따로 적으면 한쪽만 고쳐질 수 있어서 여기에 둔다 */
export const WRITE_SPEED = 50
export const FIRST_WAIT = 0.4

// ── 자리 ──────────────────────────────────────────────────
// 물건은 바닥 좌표 [x, y](뒤 모서리), 카드는 격자 칸 [열, 행].
// 넓은 배치: 띠가 위에서 오른쪽 아래로 비스듬히 눕고, 휴대폰은 왼쪽, 모델은 가운데 앞. 말풍선은 왼쪽 아래, 후보·요약표는 오른쪽.
// 좁은 배치: 띠(위) → 모델(가운데) → 휴대폰(그 아래 앞). 범례는 맨 위, 카드는 맨 아래.

export const SHOP_AT: Record<'phone' | 'model' | 'window' | 'legend', Placement> = {
  phone: { wide: [-190, 240], tall: [0, 166] },
  model: { wide: [240, 240], tall: [162, 86] },
  window: { wide: [10, -10], tall: [-110, -66] },
  legend: { wide: [8.4, 0.15], tall: [0.12, 0.12] },
}

// ── 그림 요소 ─────────────────────────────────────────────

export const phone: DeviceEntity = { kind: 'device', label: T('고객', 'Customer'), at: SHOP_AT.phone }
export const model: CardEntity = { kind: 'card', icon: 'model', label: T('모델', 'Model'), role: 'model', at: SHOP_AT.model }
export const modelGhost: CardEntity = { ...model, ghost: true }

export const WINDOW_NAME = T('모델이 받는 글', 'Model input')
export const ASK = T('운동화 환불 며칠까지 돼요?', 'How many days do I have to return sneakers?')
/**
 * 1강의 답: 쇼핑몰 안내(모델이 받는 글의 앞부분)에 적힌 환불 규정에서 나온다. 40토큰이다(한글 47자, 토큰당 1~2자. 영어 34단어 + 문장부호).
 * 17강의 첫 고객이 받는 답도 같은 글이다(번호 없이 쇼핑몰 안내만으로 나오는 답)
 */
export const REFUND_ANSWER = T(
  '받은 날부터 7일 안에 환불을 신청하면 돼요. 신지 않은 새 상품이어야 하고, 상자와 구성품도 함께 보내 주세요.',
  'You can ask for a refund within 7 days of receiving them. They have to be new and unworn, and please send them back in the original box with all the parts that came with them.',
)

/** 위 답의 토큰 수. 30강의 비용 계산이 같은 값을 쓴다 */
export const REFUND_TOKENS = 40

/** 긴 답이 나오는 질문과 그 답의 토큰 수(1강 9단계). 31강이 같은 9.0초를 이어 쓴다 */
export const ASK_ALL = T('환불 규정 전부 알려 주세요', 'Tell me the whole return policy')
export const LONGEST_ANSWER = 430
/** 답 길이 다섯 가지(1강 9단계와 31강 5단계의 조절 막대). 긴 답은 앞부분만 적는다 */
export const ANSWER_LENGTHS: { pieces: number; name: Text; text: Text; partial?: true }[] = [
  {
    pieces: 20,
    name: T('한 문장', 'One sentence'),
    text: T(
      '받은 날부터 7일 안에, 신지 않은 새 상품이면 환불을 신청할 수 있어요.',
      'You can get a refund within 7 days of receiving them, if they are unworn.',
    ),
  },
  { pieces: REFUND_TOKENS, name: T('짧게', 'Short'), text: REFUND_ANSWER },
  {
    pieces: 120,
    partial: true,
    name: T('보통', 'Medium'),
    text: T(
      '받은 날부터 7일 안에 환불을 신청하면 돼요. 신지 않은 새 상품이어야 하고, 상자와 구성품도 함께 보내 주세요. 단순히 마음이 바뀐 경우에는 돌려보내는 배송비를 고객이 내요.',
      'You can ask for a refund within 7 days of receiving them. They must be new and unworn, with the box and all parts. If you simply changed your mind, you pay the return shipping.',
    ),
  },
  {
    pieces: 250,
    partial: true,
    name: T('자세히', 'Detailed'),
    text: T(
      '환불 규정을 자세히 알려 드릴게요. 받은 날부터 7일 안에 신청하면 되고, 신지 않은 새 상품이어야 해요. 상자와 구성품이 모두 있어야 하고,',
      'Here is the return policy in detail. You can apply within 7 days of receiving the item, and it must be new and unworn. The box and all parts must be included,',
    ),
  },
  {
    pieces: LONGEST_ANSWER,
    partial: true,
    name: T('규정 전부', 'Whole policy'),
    text: T(
      '환불 규정 전부를 알려 드릴게요. 첫째, 신청 기간이에요. 상품을 받은 날부터 7일 안에 신청해야 해요. 둘째, 상품의 상태예요.',
      'Here is the whole return policy. First, the time limit: you must apply within 7 days of receiving the item. Second, the condition of the item.',
    ),
  },
]

/** 받는 글의 구간 세 가지(1강의 처음 질문). id는 선의 끝점이 쓴다 */
export const shopSeg = {
  notes: (): StripSegment => segment({ id: 'notes', label: T('쇼핑몰 안내', 'Shop notes'), size: SHOP_NOTES, role: 'system' }),
  past: (size = PAST_CHAT): StripSegment => segment({ id: 'past', label: T('지난 대화', 'Past chat'), size, role: 'data' }),
  question: (size: StripSegment['size'] = QUESTION): StripSegment => segment({ id: 'question', label: T('질문', 'Question'), size, role: 'user' }),
}

// ── 선 ────────────────────────────────────────────────────
// 화살촉은 늘 물건의 보이는 변(bottom·right)에 닿는다. 넓은 배치와 좁은 배치에서 선의 경로가 다르다.

/** 질문은 받는 글의 끝, 질문 구간에 붙는다 */
export const askLink = (label: Text = T('질문', 'question')): Link => ({
  from: 'phone',
  to: 'window',
  fromAnchor: 'top',
  toAnchor: { segment: 'question' },
  bend: { wide: 150, tall: 50 },
  label,
})

/** 받는 글 전체가 모델로 간다 */
export const readLink = (label: Text = T('한꺼번에 읽기', 'read all at once')): Link => ({
  from: 'window',
  to: 'model',
  // 띠는 모델 뒤에 있다. 바닥으로 가면 모델의 보이는 변까지 멀리 돌아야 하므로 지붕 위로 건너간다
  // 받는 글 전체를 읽으므로 띠의 몸통에서 나간다(끝은 '끝에 붙이기'가 내려앉는 자리라 비워 둔다).
  // 빈 칸(남은 자리)에서 읽기가 나가지 않도록, 창이 있는 띠는 지붕 자리를 내용(구간) 위에서 잰다
  fromAnchor: { wide: { roof: 0.7 }, tall: { roof: 0.5 } },
  toAnchor: { roof: 0.2 },
  over: { wide: 40, tall: 18 },
  label,
})

/** 답이 휴대폰으로 간다 */
export const writeLink = (label: Text): Link => ({
  from: 'model',
  to: 'phone',
  fromAnchor: { wide: 'left', tall: { side: 'bottom', at: 0.15 } },
  toAnchor: { wide: 'right', tall: { side: 'right', at: 0.45 } },
  label,
})

/** 뽑은 토큰이 받는 글의 끝에 붙는다 */
export const appendLink: Link = {
  from: 'model',
  to: 'window',
  fromAnchor: { roof: 0.72 },
  toAnchor: 'content-end',
  over: { wide: 40, tall: 18 },
  label: T('끝에 붙이기', 'added to the end'),
}

// ── 흐름 ──────────────────────────────────────────────────

export const askBurst = (count: number): Flow => ({ id: 'ask', route: ['ask'], kind: 'prompt', mode: 'burst', count, gap: 12 })

/** 읽기 묶음. 같은 속도로 지나가므로 지나가는 데 걸리는 시간이 곧 길이다. 그래서 레슨이 읽는 양(시간)에 비례하게 길이를 정한다 */
export const READ_GAP = 6
export const readBurst = (count: number): Flow => ({ id: 'read', route: ['read'], kind: 'prompt', mode: 'burst', count, gap: READ_GAP })
