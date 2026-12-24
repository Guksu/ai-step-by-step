// 움직임 시간 확인: 17강 maskAfter와 16·18강 markAfter(+ markAfterFill)가 기다렸다 나타나는 시각을 가짜 시계로 고정한다.
// 엔진을 바꾸다가(덮개 묶기, 새 요소) 이 시각이 달라지면 여기서 잡힌다. 시각은 흐름의 패킷이 다 닿은 첫 프레임이고, 바꾸려면 이유를 적고 고친다
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Stage } from './Stage'
import type { Scene } from './types'
import css from '../styles/stage.css?raw'

const T = (ko: string, en: string) => ({ ko, en })
const props = { lang: 'ko' as const, label: '그림', paused: false, replayKey: 0, reducedMotion: false }
const base: Scene['entities'] = {
  phone: { kind: 'device', label: T('고객', 'Customer'), at: { wide: [-150, 200], tall: [0, 160] } },
  model: { kind: 'card', icon: 'model', label: T('모델', 'Model'), role: 'model', at: { wide: [250, 200], tall: [160, 80] } },
}
const strip = (segments: Extract<Scene['entities'][string], { kind: 'strip' }>['segments'], tagged = false): Scene['entities'][string] => ({
  kind: 'strip',
  ...(tagged ? { tagged: true } : {}),
  segments,
  width: 400,
  at: { wide: [10, -10], tall: [-110, -66] },
  legendAt: { wide: [8, 4.3], tall: [0.1, 0.1] },
})

// 17강의 형태: 질문 네 묶음이 띠에 닿으면 가린 번호의 빗금이 나타난다
const masking: Scene = {
  entities: {
    ...base,
    window: strip(
      [
        { id: 'question', label: T('질문', 'Question'), size: 30, role: 'user' },
        { id: 'phone', label: T('가린 번호', 'Masked number'), size: 3, role: 'user', masked: true, maskAfter: 'ask', mark: T('[전화번호]', '[phone number]') },
      ],
      true,
    ),
  },
  links: { ask: { from: 'phone', to: 'window', fromAnchor: 'top', toAnchor: { segment: 'question' } } },
  flows: [{ id: 'ask', route: ['ask'], kind: 'prompt', mode: 'burst', count: 4, gap: 12 }],
}

// 16·18강의 형태: 도구 호출 쓰기(채움 네 조각)가 끝나고, 확인 묶음이 상담원에게 닿으면 표시가 나타난다
const awaiting: Scene = {
  entities: {
    ...base,
    staff: { kind: 'card', icon: 'user', label: T('상담원', 'Support team'), role: 'system', at: { wide: [250, -100], tall: [160, 200] } },
    window: strip([
      { id: 'notes', label: T('안내', 'Notes'), size: 200, role: 'system' },
      { id: 'call', label: T('도구 호출', 'Tool call'), size: 20, role: 'model', fill: { flow: 'w', pieces: 4 }, mark: T('확인 대기', 'Awaiting OK'), markAfterFill: true, markAfter: 'c' },
    ]),
  },
  links: {
    w: { from: 'model', to: 'window', toAnchor: { segment: 'call' }, over: 40 },
    c: { from: 'window', to: 'staff', fromAnchor: { segment: 'call' }, over: 40 },
  },
  flows: [
    { id: 'w', route: ['w'], kind: 'token', mode: 'burst', count: 4, gap: 30 },
    { id: 'c', route: ['c'], kind: 'call', mode: 'burst', count: 1, after: 'w' },
  ],
}

const FRAME = 16
/** 대기 표시(is-waiting)가 떨어지는 첫 시각(ms, 프레임 단위). 10초 안에 떨어지지 않으면 null */
const revealAt = ({ scene, selector }: { scene: Scene; selector: string }) => {
  const { container, unmount } = render(<Stage scene={scene} {...props} fitScenes={[scene]} />)
  const el = () => container.querySelector(selector)!
  expect(el().classList.contains('is-waiting')).toBe(true)
  let t = 0
  while (t < 10000 && el().classList.contains('is-waiting')) {
    act(() => {
      vi.advanceTimersByTime(FRAME)
    })
    t += FRAME
  }
  const done = el().classList.contains('is-waiting') ? null : t
  unmount()
  return done
}

describe('기다렸다 나타나는 덮개와 표시의 시각(가짜 시계)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('17강 maskAfter: 질문 묶음이 다 닿은 프레임에 빗금과 표시가 함께 나타난다', () => {
    const mask = revealAt({ scene: masking, selector: '[data-mask="window:phone"]' })
    const mark = revealAt({ scene: masking, selector: '[data-mark="window:phone"]' })
    expect(mask).not.toBeNull()
    expect(mark).toBe(mask)
    expect(mask).toMatchInlineSnapshot(`2816`)
  })

  it('16·18강 markAfter + markAfterFill: 채움이 끝난 뒤 확인 묶음이 닿은 프레임에 나타난다', () => {
    const at = revealAt({ scene: awaiting, selector: '[data-mark="window:call"]' })
    expect(at).not.toBeNull()
    expect(at).toMatchInlineSnapshot(`2896`)
  })
})

describe('나타나는 움직임의 길이', () => {
  // 기다리는 시간이 끝나면 불투명도만 250ms(--motion-base) 고르게 바뀐다. 자리는 처음부터 잡혀 있어 다른 것이 밀리지 않는다
  it.each(['.strip-mask', '.mark-after-fill'])('%s: opacity만, --motion-base linear', (sel) => {
    const rule = new RegExp(`${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`).exec(css)
    expect(rule?.[1]).toMatch(/transition:\s*opacity var\(--motion-base\) linear;/)
  })
})
