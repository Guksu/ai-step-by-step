import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { diff } from '../engine/diff'
import { boxesOverlap, polygonHitsBox, polygonsOverlap, segmentHitsBox, type Box, type Point } from '../engine/iso'
import { fitScenes, isHiddenAt, layoutScene, modeFor, outlineBulge, pointAlong, thingGeom, type SceneLayout } from '../engine/layout'
import { legendEntries, stripTotals } from '../engine/strip'
import { DT_MAX, emptyPacketState, MAX_PACKETS, prefillFlows, stepPackets } from '../engine/packets'
import { FONT, measureBubble, panelDims, textWidth } from '../engine/measure'
import { boxToPoint, labelInk, mapFlats } from '../engine/mapLayout'
import { rowFlats } from '../engine/rowLayout'
import { stackFlats } from '../engine/stackLayout'
import type { Lang, Scene, Text } from '../engine/types'
import { controlValues, dropOldest, fmt, lessonScenes } from './lib'
import { ANSWER_ROOM, TURNS, WINDOW_SIZES } from './lessons/tokens-and-memory'
import {
  CANDIDATES,
  MADE_UP,
  NOTES_LENGTH,
  oddsAt,
  settingStrip,
  SIZE,
  TEST_QUESTIONS,
  testBoard,
  testCounts,
  testResults,
  TOTAL,
} from './lessons/why-it-makes-things-up'
import { SETTINGS } from './lib/grounding'
import { ANSWER as ANSWER_5, ASK as ASK_5, CHOICES, LIST_START, NEXT_NUMBER, QUESTION_TOKENS, REFUND_NUMBER, SIZE as SIZE_5, TOTAL as TOTAL_5 } from './lessons/words-as-numbers'
import { distance, nearest, WORDS, type WordId } from './lib/wordMap'
import type { MapEntity, BlankEntity, TokensEntity } from '../engine/types'
import { ANSWER_14, CUT_UNTIL, digitAt, digitCutAt, firstAt, INPUT, LOW_R, RANDOMNESS, tallyAt, WRONG, wrongAt } from './lessons/why-answers-differ'
import { PICK } from '../engine/pick'
import type { BarsEntity, BoardEntity, BubbleEntity, PanelEntity, StoreEntity, StripEntity } from '../engine/types'
import { SHOP_AT } from './lib/shop'
import { ALL_LESSONS, LESSON_STEPS, MODULES, nextLessonMeta, nextReadyLessonMeta } from './modules'
import { loadLesson, READY_LESSON_IDS } from './lessons'
import type { Lesson, Step } from './types'
import { ASK as ASK_6, ANSWER as ANSWER_6, SIZE as SIZE_6, TOTAL as TOTAL_6 } from './lessons/looking-around'
import { CONTEXT_ROWS, FOCUS_IDS, focusIndex, LINK_TABLE, linkCount, MIXED_FROM, mixedNearest, mixedPulls, ROW as ROW_6, strengthsOf, strongestOf } from './lib'
import type { RowEntity } from '../engine/types'
import { ANSWER_BIG as ANSWER_7, ANSWER_SMALL as WRONG_7, ASK as ASK_7, EASY_ANSWER as EASY_ANSWER_7, EASY_ASK as EASY_ASK_7 } from './lessons/stacking-layers'
import { computeText, firstOf, GATHER, groupsOf, MODEL_IDS, MODELS, numbersOf, numbersText, STRIP_SIZE as SIZE_7, STRIP_TOTAL as TOTAL_7 } from './lib'
import type { StackEntity } from '../engine/types'
import type { CurveEntity, SheetEntity } from '../engine/types'
import type { CardEntity } from '../engine/types'
import { lessonMeta } from './modules'
import {
  candidatesAt,
  CURVE,
  curveIndex,
  DATES,
  errorAt,
  LEARNED,
  PRACTICE,
  readAt,
  readChip,
  sciText,
  SHEET_TOKENS,
  SHEETS,
  SHIP_RIGHT,
  SHIP_WRONG,
  STRIP_AFTER,
  STRIP_BEFORE,
  TEXT_READ,
  tokenAmount,
  TOKENS_PER_NUMBER,
  TRAIN_COMPUTE,
} from './lib'
import { INPUT as ROLE_INPUT, LONG_ANSWER_TOKENS, partTokens, ruleCount, RULES_KEPT, SENTENCES, TAG_COUNT, TOKENS as ROLE_TOKENS } from './lib'
import {
  ASK_2,
  CHAT as CHAT_9,
  FAKE_ANSWER,
  FAKE_ASK,
  FORGET,
  LONG_ANSWER,
  MARK as MARK_9,
  NOTES_LENGTH as NOTES_LENGTH_9,
  SETUP as SETUP_9,
  SHORT_ANSWER,
  TOTAL as TOTAL_9,
} from './lessons/what-the-model-receives'
import { ANSWERS, ASK_FIRST, ASKED_ON, FIRST_WORDS, infoGiven, OMIT, OMIT_ANSWERS, PIECE_TOKENS, PIECES, QUESTIONS, reAsks, requestLength, RESTART, STAGES, STORY_SENTENCE } from './lib'
import { ASK_LENGTH as ASK_LENGTH_10, LENGTH as LENGTH_10, MARK as MARK_10, PER_TOKEN as PER_TOKEN_10, PIECE_LABEL } from './lessons/being-specific'
import {
  CARD_BUBBLES as CARD_BUBBLES_11,
  CARD_RESULTS as CARD_RESULTS_11,
  cardRequest,
  EXAMPLE_COUNTS as EXAMPLE_COUNTS_11,
  EXAMPLE_FIRST_WORDS as EXAMPLE_FIRST_WORDS_11,
  EXAMPLE_SETS as EXAMPLE_SETS_11,
  EXAMPLE_TOKENS as EXAMPLE_TOKENS_11,
  FORMAT_IN_WORDS as FORMAT_IN_WORDS_11,
  NEW_PRODUCTS as NEW_PRODUCTS_11,
  NO_EXAMPLE_FIRST_WORDS as NO_EXAMPLE_FIRST_WORDS_11,
  TRICKY_SET as TRICKY_SET_11,
  TWO_LINE_FORMAT as TWO_LINE_FORMAT_11,
} from './lib'
import {
  BOARD_TITLE as BOARD_TITLE_11,
  countsOf,
  FORMAT_LENGTH as FORMAT_LENGTH_11,
  LENGTH as LENGTH_11,
  MARK as MARK_11,
  PER_TOKEN as PER_TOKEN_11,
  RESULT_NAME as RESULT_NAME_11,
  SEG_LABEL as SEG_LABEL_11,
} from './lessons/teaching-by-example'

import {
  arrivalDay as arrivalDay_12,
  CUES as CUES_12,
  DATE_CANDIDATES as DATE_CANDIDATES_12,
  dayLong as dayLong_12,
  dayName as dayName_12,
  FIRST_WAIT as FIRST_WAIT_12,
  REASONING_TOKENS as REASONING_TOKENS_12,
  resultsOf as resultsOf_12,
  s1,
  SHIPPING_RULES as SHIPPING_RULES_12,
  SHORT as SHORT_12,
  STORY as STORY_12,
  STORY_DATE as STORY_DATE_12,
  TEST_SET as TEST_SET_12,
  WAITS as WAITS_12,
  WRITE_SPEED as WRITE_SPEED_12,
} from './lib'
import {
  board as board_12,
  BOARD_TITLE as BOARD_TITLE_12,
  BUBBLE as BUBBLE_12,
  CUE_LABEL as CUE_LABEL_12,
  MARK as MARK_12,
  PER_TOKEN as PER_TOKEN_12,
  RESULT_NAME as RESULT_NAME_12,
  rightOn as rightOn_12,
  RULES_LENGTH as RULES_LENGTH_12,
  SEG_LABEL as SEG_LABEL_12,
  TOGGLE_LABEL as TOGGLE_LABEL_12,
  totalOf as totalOf_12,
  WRONG_DATE as WRONG_DATE_12,
} from './lessons/room-to-think'
import {
  AMOUNT_LABEL as AMOUNT_LABEL_13,
  AMOUNTS as AMOUNTS_13,
  amountParts as amountParts_13,
  CANDIDATES as CANDIDATES_13,
  COLUMNS as COLUMNS_13,
  LONG_TOKENS as LONG_TOKENS_13,
  MATERIAL_CUES as MATERIAL_CUES_13,
  MATERIAL_IDS as MATERIAL_IDS_13,
  MATERIALS as MATERIALS_13,
  materialOf as materialOf_13,
  NOTICES as NOTICES_13,
  POSITION_TRIES as POSITION_TRIES_13,
  POSITIONS as POSITIONS_13,
  PRODUCT_FACTS as PRODUCT_FACTS_13,
  QUESTIONS as QUESTIONS_13,
  QUOTE as QUOTE_13,
  relevantPct as relevantPct_13,
  rightCount as rightCount_13,
  SHOP_NOTES_TEXT as SHOP_NOTES_TEXT_13,
  STORY as STORY_13,
  WINDOW as WINDOW_13,
  WRONG_DAYS as WRONG_DAYS_13,
} from './lib/material'
import { LESSON_13, MARK as MARK_13, MATERIAL_LABEL as MATERIAL_LABEL_13 } from './lessons/long-material'
import { ASK as ASK_1 } from './lib/shop'
import * as CK from './lib/checking'
import { CUE_LABEL as CUE_LABEL_14, LESSON_14, MATCHER as MATCHER_14 } from './lessons/checking-answers'
import { CHOICES as CHOICES_15, LESSON_15, questionView, SEG_LABEL as SEG_LABEL_15 } from './lessons/tool-use'
import { CASES, GUESS, readsOf, TOOL_TOKENS, TOOLS as TOOLS_15, tripsOf, WEEK } from './lib/tools'
import { toolUse } from './lessons/tool-use'
import { LESSON_16, limitView, NOT_RUN, PRESET_NAME, whatIsAnAgent } from './lessons/what-is-an-agent'
import { LESSON_17, MASKED_LABEL, maskView, NUM_LABEL, PROVIDER } from './lessons/what-not-to-share'
import { CHECK_PAUSE, gateView, howMuchToTrust, LESSON_18 } from './lessons/how-much-to-trust'
import { ANSWER_A, ANSWER_B, CHECK_MINUTES, gateCounts, PRESET_18, QUESTION_B, TODAY_LINE_18, TRUST_TOOLS, WEEK_CALLS } from './lib/trust'
import { REFUND_ANSWER } from './lib/shop'
import { ANSWER_TEXT as ANSWER_16, LIMIT as LIMIT_16, LIMITS as LIMITS_16, PRESET as PRESET_16, runOf as runOf16, STUCK_WAIT } from './lib/agent'

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힣]/
/** 모든 레슨·무대·언어를 한꺼번에 놓아 보는 시험의 시간 한도(5강의 낱말 지도는 좁은 배치에서 이름 자리 찾기에 수십 ms가 든다) */
const SLOW = 30000

type Found = { path: string; ko: string; en: string }

/** 객체를 돌며 { ko, en } 꼴의 글을 모두 모은다 */
const collectTexts = (value: unknown, path = ''): Found[] => {
  if (!value || typeof value !== 'object') return []
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj)
  if (keys.length === 2 && keys.includes('ko') && keys.includes('en')) {
    return [{ path, ko: String(obj.ko), en: String(obj.en) }]
  }
  return keys.flatMap((k) => collectTexts(obj[k], `${path}.${k}`))
}

/** 조작이 있는 단계는 모든 값의 장면을 펼친다 */
const stepScenes = (step: Step): { label: string; scene: Scene; extra: unknown }[] => {
  const base = [{ label: 'scene', scene: step.scene, extra: step.metrics }]
  const c = step.control
  if (!c || !step.view) return base
  return [
    ...base,
    ...controlValues(step).map((v) => {
      const view = step.view!(v)
      const extra = c.type === 'slider' ? [view.metrics, c.format(v as number)] : view.metrics
      return { label: `view(${String(v)})`, scene: view.scene, extra }
    }),
  ]
}

const lessons: Lesson[] = []
beforeAll(async () => {
  for (const id of READY_LESSON_IDS) lessons.push((await loadLesson(id))!)
})
// 시험마다 이벤트 루프에 한 번 돌려준다. 이 파일의 시험은 모두 동기라 마이크로태스크로만 이어져, 파일 하나가 1분 가까이
// 일꾼의 연락(vitest의 onTaskUpdate)을 받지 못했다 — 14강을 더하자 전체 실행에서 "Timeout calling onTaskUpdate"가 났다
afterEach(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))

describe('모듈 목록', () => {
  it('9모듈 · 40레슨, id가 겹치지 않는다', () => {
    expect(MODULES).toHaveLength(9)
    expect(ALL_LESSONS).toHaveLength(40)
    expect(new Set(ALL_LESSONS.map((l) => l.id)).size).toBe(40)
  })

  it('"모두" 길은 18레슨이다', () => {
    expect(ALL_LESSONS.filter((l) => l.track === 'everyone')).toHaveLength(18)
  })

  it('준비 표시·단계 수와 레슨 데이터가 맞는다', () => {
    const ready = ALL_LESSONS.filter((l) => l.ready).map((l) => l.id).sort()
    expect(ready).toEqual([...READY_LESSON_IDS].sort())
    for (const l of lessons) expect(LESSON_STEPS[l.id]).toBe(l.steps.length)
  })

  it('마지막 버튼의 다음 레슨은 목록 순서로 다음 "준비된" 레슨이고, 없으면 null(첫 화면). 레슨 글의 다음 레슨은 준비와 상관없이 바로 다음', () => {
    // 14강 다음은 04의 만드는 사람 레슨(준비 중)을 건너 05의 도구 쓰기
    expect(nextLessonMeta('checking-answers')!.id).toBe('chunking')
    expect(nextReadyLessonMeta('checking-answers')!.id).toBe('tool-use')
    expect(nextReadyLessonMeta('room-to-think')!.id).toBe('long-material')
    // 준비된 레슨만 고른다
    for (const l of ALL_LESSONS.filter((x) => x.ready)) {
      const n = nextReadyLessonMeta(l.id)
      if (n) expect(n.ready, l.id).toBe(true)
    }
    expect(nextReadyLessonMeta('tool-use')!.id).toBe('what-is-an-agent')
    expect(nextReadyLessonMeta('what-is-an-agent')!.id).toBe('what-not-to-share')
    expect(nextReadyLessonMeta('what-not-to-share')!.id).toBe('how-much-to-trust')
    expect(nextReadyLessonMeta('how-much-to-trust')).toBeNull()
    expect(nextReadyLessonMeta('없는 레슨')).toBeNull()
  })

  it('목록의 글도 두 벌이고 영어 칸에 한글이 없다', () => {
    for (const t of collectTexts(MODULES)) {
      expect(t.ko.trim(), t.path).not.toBe('')
      expect(t.en.trim(), t.path).not.toBe('')
      expect(HANGUL.test(t.en), `${t.path}: ${t.en}`).toBe(false)
    }
  })
})

/** 지난 예시(국수집)의 낱말이 남지 않았는지 — 1강의 예시는 온라인 쇼핑몰 고객센터다 */
const OLD_EXAMPLE = /국수|매워|맵게|맵기|비빔|칼국수|만두|noodle|spicy|guksu|kalguksu|dumpling|menu|메뉴/i

describe('레슨 글', () => {
  it.each(READY_LESSON_IDS)('%s: 모든 글에 ko·en이 있고, 영어 칸에 한글이 없다', (id) => {
    const lesson = lessons.find((l) => l.id === id)!
    const everyText = [
      ...collectTexts(lesson),
      ...lesson.steps.flatMap((s, i) => stepScenes(s).flatMap((v) => collectTexts([v.scene, v.extra], `steps[${i}].${v.label}`))),
    ]
    expect(everyText.length).toBeGreaterThan(50)
    for (const t of everyText) {
      expect(t.ko.trim(), t.path).not.toBe('')
      expect(t.en.trim(), t.path).not.toBe('')
      expect(HANGUL.test(t.en), `${t.path}: ${t.en}`).toBe(false)
      expect(OLD_EXAMPLE.test(t.ko) || OLD_EXAMPLE.test(t.en), `${t.path}: ${t.ko} / ${t.en}`).toBe(false)
    }
    // "모두" 레슨의 한국어 본문에는 영어(코드·약어)가 없다 — 용어 뒤 괄호 한 번만 허용.
    // 이름표로 쓰는 로마자 한 글자(3강의 고객 A·B)는 영어 낱말이 아니다
    if (lesson.track === 'everyone') {
      const strip = (s: string) =>
        s
          .replace(/<[^>]+>/g, '')
          .replace(/\(([a-z ]+)\)/g, '')
          .replace(/(?<![A-Za-z])[A-Z](?![A-Za-z])/g, '')
      const forBuilders = new Set(lesson.steps.map((s) => s.forBuilders?.ko))
      for (const t of everyText) {
        if (forBuilders.has(t.ko)) continue
        expect(/[A-Za-z]/.test(strip(t.ko)), `${t.path}: ${t.ko}`).toBe(false)
      }
    }
  })
})

describe('레슨 데이터', () => {
  it.each(READY_LESSON_IDS)('%s: 목표·지표·선·흐름·범례가 맞는다', (id) => {
    const lesson = lessons.find((l) => l.id === id)!
    for (const g of lesson.goals) {
      expect(g.step).toBeGreaterThanOrEqual(1)
      expect(g.step).toBeLessThanOrEqual(lesson.steps.length)
    }
    const ids = new Set(lesson.metrics.map((m) => m.id))
    lesson.steps.forEach((step, i) => {
      for (const { label, scene, extra } of stepScenes(step)) {
        const where = `steps[${i}].${label}`
        const m = Array.isArray(extra) ? extra[0] : extra
        for (const k of Object.keys(m as object)) expect(ids.has(k), `${where} metric ${k}`).toBe(true)
        for (const [eid, e] of Object.entries(scene.entities)) {
          expect(e.at.wide, `${where}.${eid}`).toHaveLength(2)
          expect(e.at.tall, `${where}.${eid}`).toHaveLength(2)
        }
        for (const [lid, link] of Object.entries(scene.links)) {
          expect(scene.entities[link.from], `${where}.links.${lid}.from`).toBeDefined()
          expect(scene.entities[link.to], `${where}.links.${lid}.to`).toBeDefined()
          // 점선은 한 가지 뜻(앞으로 나올 자리)만 — 선은 늘 실선이다
          expect(link.style ?? 'solid', `${where}.links.${lid}`).toBe('solid')
        }
        const fids = scene.flows.map((f) => f.id)
        expect(new Set(fids).size).toBe(fids.length)
        for (const f of scene.flows) {
          for (const r of f.route) expect(scene.links[r], `${where} flow ${f.id} → ${r}`).toBeDefined()
          if (f.mode === 'stream') expect((f.rate ?? 0) > 0 || f.follow !== undefined, f.id).toBe(true)
          else expect(f.count, f.id).toBeGreaterThan(0)
          for (const a of f.after === undefined ? [] : [f.after].flat()) expect(scene.flows.some((g) => g.id === a && g.mode === 'burst'), `${where} ${f.id} after ${a}`).toBe(true)
          if (f.follow) expect(scene.flows.some((g) => g.id === f.follow), `${where} ${f.id} follow`).toBe(true)
        }
      }
    })
    const kinds = new Set(lesson.steps.flatMap((s) => s.scene.flows.flatMap((f) => [f.kind, f.returnKind].filter(Boolean))))
    for (const k of kinds) expect(lesson.legend).toContain(k)
  })

  it.each(READY_LESSON_IDS)('%s: 부품·선·조작이 들어오면 "바뀐 것"에 + 줄이, 나가면 − 줄이 있다', (id) => {
    const lesson = lessons.find((l) => l.id === id)!
    const problems: string[] = []
    lesson.steps.forEach((step, i) => {
      const prev = i === 0 ? null : lesson.steps[i - 1]
      const d = diff({ prev: prev?.scene ?? null, next: step.scene })
      const entered = [...d.entities, ...d.links].filter((x) => x.status === 'enter').map((x) => x.id)
      const exited = [...d.entities, ...d.links].filter((x) => x.status === 'exit').map((x) => x.id)
      if (step.control && !prev?.control) entered.push('control')
      if (prev?.control && !step.control) exited.push('control')
      const lines = (step.changes ?? []).map((c) => c.ko.trim()[0])
      if (entered.length && !lines.includes('+')) problems.push(`step ${i + 1}: 들어옴 ${entered.join(',')} — + 줄 없음`)
      if (exited.length && !lines.includes('-')) problems.push(`step ${i + 1}: 나감 ${exited.join(',')} — − 줄 없음`)
    })
    expect(problems).toEqual([])
  })
})

// ── 1강의 단계별 약속(docs/design.md 7절) ─────────────────

describe('1강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'question-journey')!
  const step = (n: number) => lesson().steps[n - 1]
  const readChip = (s: { metrics: Step['metrics'] }, lang: Lang) => {
    const v = s.metrics.read?.value
    return v === undefined ? undefined : typeof v === 'string' ? v : v[lang]
  }

  it('띠 제목의 수는 칩 "읽은 양"과 같다(답이 붙은 단계는 "+ 답 N"으로 나눠 적는다)', () => {
    lesson().steps.forEach((s, i) => {
      for (const { scene, extra } of stepScenes(s)) {
        const w = scene.entities.window
        const m = (Array.isArray(extra) ? extra[0] : extra) as Step['metrics']
        if (!w || w.kind !== 'strip' || w.ghost || !m.read) continue
        for (const lang of ['ko', 'en'] as const) {
          const chip = readChip({ metrics: m }, lang)!.replace(/조각| tokens/, '')
          expect(w.title![lang], `step ${i + 1}`).toContain(` · ${chip}`)
          const hasAnswer = w.segments.some((x) => x.id === 'answer')
          expect(/\+/.test(w.title![lang]), `step ${i + 1}`).toBe(hasAnswer)
        }
      }
    })
  })

  it('3단계: 질문은 받는 글의 질문 구간(끝)에 닿는다', () => {
    expect(step(3).scene.links.ask.toAnchor).toEqual({ segment: 'question' })
  })

  it('8단계: 읽기 묶음이 먼저, 쓰기·끝에 붙이기는 그 뒤. 띠에 답 구간이 없고 말풍선은 "…"에서 시작한다', () => {
    const s = step(8).scene
    const w = s.entities.window
    expect(w.kind === 'strip' && w.segments.some((x) => x.id === 'answer')).toBe(false)
    const read = s.flows.find((f) => f.id === 'read')!
    expect(read.mode).toBe('burst')
    for (const f of s.flows.filter((f) => f.id !== 'read')) expect(f.after, f.id).toBe('read')
    const answer = s.entities.answer
    expect(answer.kind === 'bubble' && answer.live).toEqual({ flow: 'write', from: 0 })
    expect(read.count!).toBeGreaterThan(step(4).scene.flows.find((f) => f.id === 'read')!.count!)
  })

  it('6·9단계: 끝에 붙인 조각이 다시 모델로 읽힌다(한 바퀴에 한 조각), 쓰기는 그 바퀴를 따른다', () => {
    for (const n of [6, 9]) {
      const flows = step(n).scene.flows
      const append = flows.find((f) => f.id === 'append')!
      expect(append.route).toEqual(['append', 'read'])
      expect(append.max).toBe(1)
      expect(flows.find((f) => f.id === 'write')!.follow).toBe('append')
    }
  })

  it('7·10단계: 답이 끝나 흐름이 없다', () => {
    expect(step(7).scene.flows).toEqual([])
    expect(step(10).scene.flows).toEqual([])
  })

  it('9단계 조절 막대: 빈도는 같고, 조각 수 막대·띠의 답 구간이 자라고, 첫 글자까지는 그대로다', () => {
    const s = step(9)
    const values = controlValues(s) as number[]
    expect(values.length).toBeGreaterThan(2)
    const views = values.map((v) => s.view!(v))
    expect(new Set(views.map((v) => JSON.stringify(v.scene.flows))).size).toBe(1)
    expect(new Set(views.map((v) => JSON.stringify(v.metrics.first))).size).toBe(1)
    const bars = views.map((v) => {
      const a = v.scene.entities.answer
      return a.kind === 'bubble' ? a.pieces!.total / a.pieces!.max : 0
    })
    for (let i = 1; i < bars.length; i += 1) expect(bars[i]).toBeGreaterThan(bars[i - 1])
    const answerSize = views.map((v) => {
      const w = v.scene.entities.window
      return w.kind === 'strip' ? Number(w.segments.find((x) => x.id === 'answer')!.size) : 0
    })
    for (let i = 1; i < answerSize.length; i += 1) expect(answerSize[i]).toBeGreaterThan(answerSize[i - 1])
  })

  it('9단계 말풍선: 한 문장 답은 "+N조각"이 없고, 앞부분만 적은 긴 답은 남은 조각 수를 보인다', () => {
    const s = step(9)
    const more = (v: number, lang: Lang) => {
      const a = s.view!(v).scene.entities.answer
      return a.kind === 'bubble' ? measureBubble({ entity: a, lang, mode: 'wide', maxWidth: 400 }).more : undefined
    }
    for (const lang of LANGS) {
      expect(more(1, lang), lang).toBeUndefined()
      expect(more(5, lang), lang).toMatch(/\+[\d,]+/)
    }
  })

  it('3단계 본문은 "컨텍스트 창"이라는 말을 쓰지 않는다', () => {
    for (const p of step(3).body) expect(p.ko).not.toContain('컨텍스트 창')
  })

  it('10단계 제목은 시간만 말하고, 정산표의 세 경우를 본문에도 적는다', () => {
    expect(step(10).title.ko).not.toContain('돈')
    expect(step(10).title.en.toLowerCase()).not.toContain('money')
    const body = step(10).body.map((p) => p.ko).join(' ')
    for (const n of ['0.4', '0.8', '1.2', '1.1', '1.9', '8.6', '9.0']) expect(body).toContain(n)
  })
})

// ── 2강의 단계별 약속(docs/lessons/02-tokens-and-memory.md 5·6절) ──

describe('2강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'tokens-and-memory')!
  const step = (n: number) => lesson().steps[n - 1]
  // 1단계의 자리 표시 띠는 id가 다르다(soon) — 범례 이름이 띠 옆에 있다가 2단계에서 미끄러지지 않고 바뀌게
  const win = (scene: Scene) => {
    const w = scene.entities.window ?? scene.entities.soon
    if (!w || w.kind !== 'strip') throw new Error('no strip')
    return w
  }
  const chip = (m: Step['metrics'], id: string, lang: Lang) => {
    const v = m[id]?.value
    return v === undefined ? undefined : typeof v === 'string' ? v : v[lang]
  }
  const num = (s: string | undefined) => (s === undefined ? undefined : Number(s.replace(/[^\d−-]/g, '').replace('−', '-')))
  const total = (n: number, lang: Lang = 'ko') => stripTotals({ entity: win(step(n).scene), lang })

  it('칩 = 띠의 수 = 범례 제목: 창 크기·채운 양·남은 자리(넘치면 음수)·밀려난 양, 두 언어 모두', () => {
    lesson().steps.forEach((s, i) => {
      for (const { scene, extra } of stepScenes(s)) {
        const w = win(scene)
        if (w.ghost) continue
        const m = (Array.isArray(extra) ? extra[0] : extra) as Step['metrics']
        for (const lang of LANGS) {
          const t = stripTotals({ entity: w, lang })
          const where = `step ${i + 1} ${lang}`
          if (m.window) expect(num(chip(m, 'window', lang)), where).toBe(t.capacity)
          if (m.used) expect(num(chip(m, 'used', lang)), where).toBe(t.used)
          if (m.room) expect(num(chip(m, 'room', lang)), where).toBe(t.over > 0 ? -t.over : t.room)
          if (m.dropped) expect(num(chip(m, 'dropped', lang)), where).toBe(t.dropped)
          expect(m.room?.tone === 'bad', where).toBe(t.over > 0)
          expect(m.dropped?.tone === 'bad', where).toBe(t.dropped > 0)
          // 띠 제목: 창이 보이기 전은 "모델이 받는 글 · 채운 양", 창이 나온 뒤는 "창 · 채운 양 / 창"
          const title = w.title![lang]
          if (w.hideRoom) expect(title, where).toBe(lang === 'ko' ? `모델이 받는 글 · ${fmt(t.used)}토큰` : `Model input · ${fmt(t.used)} tokens`)
          else expect(title, where).toBe(lang === 'ko' ? `창 · ${fmt(t.used)} / ${fmt(t.capacity!)}토큰` : `Window · ${fmt(t.used)} / ${fmt(t.capacity!)} tokens`)
          // 범례 칸의 남은 자리·넘침·밀려남이 같은 수
          const legend = legendEntries({ entity: w, lang })
          if (t.over > 0) expect(legend.find((e) => e.swatch === 'over')?.value, where).toBe(fmt(t.over))
          else if (!w.hideRoom) expect(legend.find((e) => e.swatch === 'room')?.value, where).toBe(fmt(t.room))
          if (t.dropped > 0) expect(legend.find((e) => e.swatch === 'dropped')?.value, where).toBe(fmt(t.dropped))
        }
      }
    })
  })

  it('두 언어의 수가 같다(영어는 안내 818 + 질문 11, 마지막 주고받기 66)', () => {
    lesson().steps.forEach((s, i) => {
      for (const { scene } of stepScenes(s)) {
        const w = win(scene)
        expect(stripTotals({ entity: w, lang: 'en' }), `step ${i + 1}`).toEqual(stripTotals({ entity: w, lang: 'ko' }))
      }
    })
    expect(TURNS.ko).toHaveLength(42)
    expect(TURNS.ko.reduce((a, b) => a + b, 0)).toBe(2680)
    expect(TURNS.en.reduce((a, b) => a + b, 0)).toBe(2682)
    expect(TURNS.ko.slice(0, 20).reduce((a, b) => a + b, 0)).toBe(1264)
  })

  it('설계 3절의 숫자: 1,200 → 창 4,000 · 남은 2,800 → 답 자리 500 → 질문 없이 딱 4,000 → 4,012(넘침 12) → 3,948(밀려남 64) → 요약 2,828', () => {
    expect(total(2)).toMatchObject({ used: 1200 })
    expect(total(3)).toMatchObject({ used: 1200, capacity: 4000, room: 2800 })
    expect(total(4)).toMatchObject({ used: 1700, room: 2300 })
    expect(total(5)).toMatchObject({ used: 4000, room: 0, over: 0 })
    // 5단계는 다음 질문이 오기 전: 질문 칸이 없다
    expect(win(step(5).scene).segments.some((x) => x.id === 'question')).toBe(false)
    expect(total(6)).toMatchObject({ used: 4012, over: 12, dropped: 0 })
    expect(total(7)).toMatchObject({ used: 3948, room: 52, dropped: 64 })
    expect(total(8)).toEqual(total(7))
    expect(total(10)).toMatchObject({ used: 2828, room: 1172, dropped: 0 })
    for (const lang of LANGS) expect(total(10, lang).used).toBe(2828)
  })

  it('본문이 그 단계의 수를 말한다(그림을 못 보는 사람도 같은 수를 읽게)', () => {
    const says: [number, Record<Lang, number[]>][] = [
      [2, { ko: [1200], en: [1200] }],
      [3, { ko: [4000, 1200, 2800], en: [4000, 1200, 2800] }],
      [4, { ko: [500, 1700, 2300], en: [500, 1700, 2300] }],
      [5, { ko: [2680, 64, 2616, 820, 500, 4000], en: [2682, 64, 2618, 818, 500, 4000] }],
      [6, { ko: [12, 4012], en: [12, 4012] }],
      [7, { ko: [64, 3448, 3948, 52], en: [64, 3448, 3948, 52] }],
      [8, { ko: [3448], en: [3448] }],
      [9, { ko: [2040, 32, 64], en: [2040, 32, 64] }],
      [10, { ko: [64, 1200, 1264, 80, 2328, 2828, 1172], en: [64, 1200, 1264, 80, 2328, 2828, 1172] }],
    ]
    for (const [n, byLang] of says)
      for (const lang of LANGS) {
        const body = step(n).body.map((p) => p[lang]).join(' ')
        for (const x of byLang[lang]) expect(body, `step ${n} ${lang}`).toContain(fmt(x))
      }
  })

  it('"모델이 받는 글"은 답 자리를 넣지 않는다: 본문의 그 수와 읽기 묶음은 채운 양 − 답 자리', () => {
    for (const n of [7, 8, 10]) {
      const input = total(n).used - ANSWER_ROOM
      const ko = step(n).body.map((p) => p.ko).join(' ')
      for (const m of ko.matchAll(/모델이 받는 글은 ([\d,]+)토큰|모델은 이 ([\d,]+)토큰만/g)) expect(m[1] ?? m[2], `step ${n}`).toBe(fmt(input))
      const en = step(n).body.map((p) => p.en).join(' ')
      for (const m of en.matchAll(/model input (?:is now|comes to) ([\d,]+) tokens|reads only these ([\d,]+) tokens/g)) expect(m[1] ?? m[2], `step ${n} en`).toBe(fmt(input))
      const read = step(n).scene.flows.find((f) => f.id === 'read')
      if (read) expect(read.count, `step ${n}`).toBe(Math.round((16 * input) / 1200))
    }
  })

  it('6단계: 넘친 조각(12)이 띠 끝 너머에 보이고, 질문 묶음이 질문 구간에 닿는다', () => {
    const s = step(6).scene
    for (const lang of LANGS) {
      const g = thingGeom({ entity: win(s), mode: 'wide', lang })
      expect(g.strip?.over?.size, lang).toBe(12)
      expect(g.strip!.over!.x0).toBeCloseTo(g.foot.x1)
    }
    expect(s.links.ask.toAnchor).toEqual({ segment: 'question' })
    expect(s.flows.map((f) => f.id)).toEqual(['ask'])
    expect(step(6).metrics.room?.tone).toBe('bad')
  })

  it('5~7단계는 띠 → 모델 선이 없다(창이 차서 보내지 못한다). 읽기는 8단계에서 묶음과 함께 나온다', () => {
    for (const n of [5, 6, 7]) expect(step(n).scene.links.read, `step ${n}`).toBeUndefined()
    expect(step(8).scene.links.read).toBeDefined()
  })

  it('7단계: 밀려난 구간이 "270" 표시를 지니고 띠 앞에 놓인다. 10단계: 요약이 "270" 표시를 지닌다', () => {
    for (const lang of LANGS) {
      const g7 = thingGeom({ entity: win(step(7).scene), mode: 'wide', lang })
      expect(g7.strip!.dropped.map((p) => p.id)).toEqual(['first'])
      expect(g7.strip!.dropped[0].mark, lang).toContain('270')
      expect(g7.strip!.dropped[0].x1).toBeLessThan(g7.foot.x0)
      expect(g7.parts!.some((p) => p.mark), lang).toBe(false)
      const g10 = thingGeom({ entity: win(step(10).scene), mode: 'wide', lang })
      expect(g10.strip!.dropped).toEqual([])
      expect(g10.parts!.find((p) => p.id === 'summary')?.mark, lang).toContain('270')
    }
  })

  it('8단계: 읽기 묶음은 띠의 내용(밀려나지 않은 구간)에서만 나가고, 대화 맨 처음의 말은 남아 있다', () => {
    const s = step(8).scene
    expect(s.flows.map((f) => f.route.join('>'))).toEqual(['read'])
    expect(s.entities.past?.kind).toBe('bubble')
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      const l = layoutScene({ scene: s, lang: 'ko', width, height, fit })
      const g = l.things.window.geom
      const start = l.links.read.pts[0]
      const P = (x: number) => fit.ox + (x - (g.foot.y0 + g.foot.y1) / 2) * 0.866 * fit.k
      // 바닥 x로 따져 띠 내용 안(시작 ~ 구간 끝)이다 — 밀려난 덩어리(시작보다 앞)가 아니다
      expect(start.x, `${width}`).toBeGreaterThan(P(g.foot.x0))
      expect(start.x, `${width}`).toBeLessThan(P(g.strip!.contentEnd) + 0.01)
    }
  })

  it('1단계의 자리 표시 띠는 이름(범례)이 1강처럼 띠 옆에 있다', () => {
    const ghost = win(step(1).scene)
    expect(ghost.ghost).toBe(true)
    expect(ghost.legendAt).toEqual(SHOP_AT.legend)
  })

  it('9단계 조절 막대: 가장 오래된 주고받기부터 통째로 빼고(2,000 → 2,040(32번) · 4,000 → 64 · 8,000부터 0), 띠의 화면 길이는 같다', () => {
    const s = step(9)
    const values = controlValues(s) as number[]
    expect(values.map((v) => s.control!.type === 'slider' && s.control!.format(v).ko)).toEqual(['2,000토큰', '4,000토큰', '8,000토큰', '16,000토큰'])
    const views = values.map((v) => s.view!(v))
    for (const lang of LANGS) {
      const totals = views.map((v) => stripTotals({ entity: win(v.scene), lang }))
      expect(totals.map((x) => x.dropped)).toEqual([2040, 64, 0, 0])
      expect(totals.map((x) => x.used)).toEqual([1972, 3948, 4012, 4012])
      expect(totals.map((x) => x.room)).toEqual([28, 52, 3988, 11988])
      expect(totals.map((x) => x.capacity)).toEqual(WINDOW_SIZES)
      for (const x of totals) expect(x.over).toBe(0)
      // 주고받기 단위: 뺀 양이 주고받기의 앞쪽 합과 같다
      const sums = TURNS[lang].map((_, i) => TURNS[lang].slice(0, i).reduce((a, b) => a + b, 0))
      for (const x of totals) expect(sums).toContain(x.dropped)
    }
    expect(dropOldest({ window: 2000, fixed: 1332, turns: TURNS.ko }).count).toBe(32)
    const lengths = views.map((v) => {
      const g = thingGeom({ entity: win(v.scene), mode: 'wide', lang: 'ko' })
      return g.foot.x1 - g.foot.x0
    })
    expect(new Set(lengths).size).toBe(1)
    // 창이 클수록 같은 대화가 띠의 앞쪽만 차지한다
    const ends = views.map((v) => thingGeom({ entity: win(v.scene), mode: 'wide', lang: 'ko' }).strip!.contentEnd)
    for (let i = 2; i < ends.length; i += 1) expect(ends[i]).toBeLessThan(ends[i - 1])
    expect(s.control!.initial).toBe(3)
  })

  it('9단계: 그린 내용의 길이가 토큰 몫과 맞는다(8,000에서 55% 이하, 16,000에서 32% 이하), 더미가 상한에 걸리면 양을 글로 붙인다', () => {
    const s = step(9)
    for (const mode of ['wide', 'tall'] as const)
      for (const v of controlValues(s) as number[]) {
        const w = win(s.view!(v).scene)
        const g = thingGeom({ entity: w, mode, lang: 'ko' })
        const L = g.foot.x1 - g.foot.x0
        const t = stripTotals({ entity: w, lang: 'ko' })
        const drawn = (g.strip!.contentEnd - g.foot.x0) / L
        const truth = t.used / t.capacity!
        const where = `${mode} ${t.capacity}`
        expect(drawn, where).toBeLessThanOrEqual(truth + 0.07)
        expect(drawn, where).toBeGreaterThanOrEqual(truth - 0.12)
        if (t.capacity === 8000) expect(drawn, where).toBeLessThanOrEqual(0.55)
        if (t.capacity === 16000) expect(drawn, where).toBeLessThanOrEqual(0.32)
        // 가장 큰 구간(그 뒤 대화)의 길이는 제 몫의 ±30% 안(작은 구간들의 최소 길이만큼 줄어든다)
        const later = g.parts!.find((p) => p.id === 'later')!
        const share = later.size / t.capacity!
        expect((later.x1 - later.x0) / L / share, where).toBeGreaterThan(0.7)
        expect((later.x1 - later.x0) / L / share, where).toBeLessThan(1.3)
        // 밀려난 더미: 상한에 걸리면 "밀려남 2,040" 알약
        if (t.capacity === 2000) {
          expect(g.strip!.dropCapped, where).toBe(true)
          const fit = { ox: 0, oy: 0, k: 1 }
          const l = layoutScene({ scene: s.view!(v).scene, lang: 'ko', width: mode === 'wide' ? 950 : 398, height: 600, fit })
          expect(l.things.window.dropTag?.text).toBe('밀려남 2,040')
        } else expect(g.strip!.dropCapped, where).toBe(false)
      }
  })

  it('9단계에서 쓰는 창 크기 칩은 막대의 값과 같다', () => {
    const s = step(9)
    for (const v of controlValues(s) as number[]) {
      const m = s.view!(v).metrics
      expect(m.window?.value).toEqual(s.control!.type === 'slider' ? s.control!.format(v) : undefined)
    }
  })

  it('11단계: 정산표의 세 줄은 빠지거나 바뀐 양을 값으로, 창 크기는 설명 줄에 적는다', () => {
    const bill = step(11).scene.entities.bill
    expect(bill.kind).toBe('panel')
    if (bill.kind !== 'panel') return
    expect(bill.lines.map((l) => l.value.ko)).toEqual(['밀려남 64', '밀려남 0', '1,264 → 80'])
    expect(bill.lines.map((l) => l.value.en)).toEqual(['Dropped 64', 'Dropped 0', '1,264 → 80'])
    expect(bill.lines[1].detail?.ko).toContain('창 8,000')
  })

  it('본문은 이 레슨 안에서 "조각"을 쓰지 않는다(2단계에서 한 번 잇는 말만)', () => {
    lesson().steps.forEach((s, i) => {
      const texts = [...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => t.ko)
      const hits = texts.filter((t) => t.includes('조각'))
      if (i === 1) expect(hits.length).toBeLessThanOrEqual(1)
      else expect(hits, `step ${i + 1}`).toEqual([])
    })
  })

  it('챗봇이 하는 일은 "빼다" 하나: 본문·콜아웃은 덜어 내다·밀려나다를 쓰지 않고, 영어는 drop만(trim·push out 없음)', () => {
    lesson().steps.forEach((s, i) => {
      const prose = [...s.body, ...(s.callout ? [s.callout.text] : [])]
      for (const p of prose) {
        expect(/덜어|밀려/.test(p.ko), `step ${i + 1}: ${p.ko}`).toBe(false)
        expect(/\btrim|push(ed)? out|\bmark\b/i.test(p.en), `step ${i + 1}: ${p.en}`).toBe(false)
      }
      // "사이즈 270"은 한국어 "표시", 영어 "tag"
      for (const c of [...prose, ...(s.changes ?? [])]) expect(/\bmark(ed)?\b/i.test(c.en), `step ${i + 1}: ${c.en}`).toBe(false)
    })
  })
})

// ── 3강의 단계별 약속(docs/lessons/03-why-answers-differ.md) ──

describe('3강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'why-answers-differ')!
  const step = (n: number) => lesson().steps[n - 1]
  const view = (v: number) => step(6).view!(v)
  const bars = (scene: Scene, id = 'next') => scene.entities[id] as BarsEntity
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const chip = (m: unknown, id: string, lang: 'ko' | 'en' = 'ko') => {
    const v = (m as Record<string, { value: { ko: string; en: string } | string; tone?: string } | null>)[id]
    return v === null ? null : { text: typeof v.value === 'string' ? v.value : v.value[lang], bad: v.tone === 'bad' }
  }

  it('설계 3절의 수: 식으로 셈하고 정수 %로 반올림, 합이 100이 아니면 가장 큰 값이 맞춘다', () => {
    expect(RANDOMNESS).toEqual([0, 0.5, 1, 1.5])
    expect(RANDOMNESS.map((r) => firstAt(r).pct)).toEqual([
      [100, 0, 0, 0, 0],
      [74, 11, 7, 5, 3],
      [46, 18, 14, 12, 10],
      [37, 19, 16, 15, 13],
    ])
    expect(digitAt(1).pct).toEqual([97, 1.5, 1, 0.5])
    expect(digitAt(1.5).pct).toEqual([88, 5.5, 4, 2.5])
    expect(digitAt(0.5).p[0]).toBeCloseTo(0.9996, 4)
    expect(wrongAt({ r: 1.5 })).toBe(12)
    expect(wrongAt({ r: 1, cut: true })).toBe(0)
    expect(INPUT).toEqual({ ko: 829, en: 829 })
  })

  it('6단계 조절 막대: 값 넷, 맞춤은 레슨 전체에서 하나(장면 목록에 네 값이 모두 든다)', () => {
    const c = step(6).control!
    expect(controlValues(step(6))).toEqual(RANDOMNESS)
    expect(c.type).toBe('slider')
    const scenes = lessonScenes(lesson())
    for (const v of RANDOMNESS) expect(scenes).toContainEqual(view(v).scene)
  })

  it('무작위 정도를 바꿔도 순위는 그대로다(1등은 늘 "받은", 막대는 큰 것부터)', () => {
    for (const v of RANDOMNESS) {
      const items = bars(view(v).scene).items
      for (let i = 1; i < items.length; i += 1) expect(items[i].p).toBeLessThanOrEqual(items[i - 1].p)
      expect(items[0].label.ko).toBe('받은')
      expect(chip(view(v).metrics, 'top')?.text).toBe(`"받은" ${firstAt(v).pct[0]}%`)
    }
  })

  it('6단계: 막대·셈판·칩·조절 막대 글자가 같은 값 하나를 쓴다. 셈판 = round(p × 100)(p는 반올림 규칙을 거친 값), 뽑을 후보는 늘 1등', () => {
    for (const v of RANDOMNESS) {
      const { pct, p } = firstAt(v)
      const b = bars(view(v).scene)
      const t = bars(view(v).scene, 'tally')
      expect(b.scale).toBe('whole')
      expect(b.picked).toBe(0)
      // 막대 길이도 같은 값(반올림한 %)이다
      expect(b.items.map((it) => it.p)).toEqual(pct.map((n) => n / 100))
      expect(b.items.map((it) => it.text?.ko.replace('거의 ', ''))).toEqual(pct.map((n) => `${n}%`))
      // 셈판 = round(보이는 가능성 × 100번). 보이는 가능성은 반올림 규칙을 거친 %(0.5의 "받은"은 73.5% → 74%)
      expect(tallyAt(v)).toEqual(pct.map((x) => Math.round((x / 100) * 100)))
      tallyAt(v).forEach((n, i) => expect(Math.abs(n - p[i] * 100)).toBeLessThanOrEqual(1))
      expect(t.items.map((it) => it.text?.ko)).toEqual(pct.map((n) => `${n}번`))
      expect(t.items.map((it) => it.p)).toEqual(pct.map((n) => n / 100))
      expect(tallyAt(v).reduce((a, n) => a + n, 0)).toBe(100)
      const c = step(6).control!
      expect(c.type === 'slider' ? c.format(v).ko : '').toBe(`${v === 1 ? '1.0' : v === 1.5 ? '1.5' : v} · "받은" ${pct[0]}%`)
      // 무작위 정도는 모델이 매긴 가능성을 바꾸지 않는다 — 옅은 눈금은 늘 1.0의 자리
      expect(b.items.map((it) => it.ref)).toEqual(firstAt(1).pct.map((n) => n / 100))
      expect(b.title?.ko).toBe('뽑힐 가능성 · 챗봇')
    }
  })

  it('3단계: 뽑기는 "받은"(A)에 멈춘다. 4단계: A는 "받은"에 그대로, B는 "상품"에 멈추고 쓰기 둘이 뽑기 뒤에 흐른다', () => {
    expect(bars(step(3).scene).picks).toEqual([{ index: 0, who: { ko: 'A', en: 'A' }, spin: true }])
    expect(chip(step(3).metrics, 'picked')?.text).toBe('"받은"(A)')
    const picks = bars(step(4).scene).picks!
    expect(picks.map((p) => [p.index, p.who?.en, !!p.spin])).toEqual([
      [0, 'A', false],
      [1, 'B', true],
    ])
    expect(chip(step(4).metrics, 'picked')?.text).toBe('"받은"(A)·"상품"(B)')
    const flows = step(4).scene.flows
    // 쓰기 둘과, 한 토큰 늘어난 글을 다시 읽는 묶음 — 모두 뽑기가 멈춘 뒤에
    expect(flows.map((f) => f.route[0]).sort()).toEqual(['read', 'writeA', 'writeB'])
    for (const f of flows) expect(f.delay! * 1000).toBeGreaterThanOrEqual(PICK.delay + PICK.ms)
    expect(Object.keys(step(4).scene.links).sort()).toEqual(['read', 'writeA', 'writeB'])
    // 뽑힌 토큰이 받는 글 끝에 붙는다: 띠 끝의 꼬리, 띠 제목 "829 + 답 1"
    const w4 = step(4).scene.entities.window as StripEntity
    expect(w4.segments.map((x) => x.id)).toEqual(['notes', 'question', 'picked'])
    expect(w4.title).toEqual({ ko: '모델이 받는 글 · 829토큰 + 답 1토큰', en: 'Model input · 829 tokens + answer 1 token' })
    const out = (id: string) => step(4).scene.entities[id] as BubbleEntity
    expect([out('outA').live?.flow, out('outB').live?.flow]).toEqual(['writeA', 'writeB'])
  })

  it('7단계: 무작위 1.5, 뽑기는 "14"에 멈추고 말풍선은 틀린 답(빨강). 띠의 쇼핑몰 안내 표시는 그대로 7일', () => {
    const d = bars(step(7).scene, 'digit')
    expect(d.items.map((it) => it.label.ko)).toEqual(['7', '14', '3', '30'])
    expect(d.picks).toEqual([{ index: 1, spin: true }])
    expect(d.items.map((it) => it.text?.ko)).toEqual(['88%', '5.5%', '4%', '2.5%'])
    expect(d.items.map((it) => it.tone ?? '')).toEqual(['', 'bad', 'bad', 'bad'])
    const w = step(7).scene.entities.wrongAnswer as BubbleEntity
    expect(w.tone).toBe('bad')
    // 1.5였다면의 이야기다: 고객 휴대폰으로 가는 선이 없고, 말풍선은 뽑기가 멈춘 뒤에 나타난다
    expect(Object.keys(step(7).scene.links)).toEqual(['read'])
    expect(w.live).toBeUndefined()
    expect(w.enterDelay).toBe(PICK.delay + PICK.ms)
    expect(w.name?.ko).toBe('1.5였다면 · 틀린 답')
    expect(bodyOf(7)).toContain('1.5였다면')
    expect(w.text).toEqual(ANSWER_14)
    expect(ANSWER_14.ko).toContain('14일')
    const notes = (step(7).scene.entities.window as StripEntity).segments.find((s) => s.id === 'notes')!
    expect(notes.mark).toEqual({ ko: '7일', en: '7 days' })
    expect(chip(step(7).metrics, 'wrong')).toEqual({ text: '12%', bad: true })
    expect(chip(step(7).metrics, 'randomness')?.text).toBe('1.5')
  })

  it(`8단계: 이 챗봇의 1.0 그대로 잘라 내기(위에서부터 ${CUT_UNTIL}%) → "7"만 남아 100%, 틀린 숫자 3% → 0%`, () => {
    expect(WRONG.at1).toBe(3)
    expect(WRONG.at15).toBe(12)
    expect(WRONG.at1Cut).toBe(0)
    expect(digitCutAt(1).pct).toEqual([100, 0, 0, 0])
    const d = bars(step(8).scene, 'digit')
    expect(d.items.map((it) => !!it.cut)).toEqual([false, true, true, true])
    expect(d.picks).toEqual([{ index: 0, spin: true }])
    expect(d.items.map((it) => it.text?.en)).toEqual(['→100%', '1.5%', '1%', '0.5%'])
    expect(d.items[0].p).toBe(1)
    expect(d.items[0].ref).toBe(0.97)
    expect(chip(step(8).metrics, 'wrong')).toEqual({ text: '3%→0%', bad: false })
    expect(chip(step(8).metrics, 'randomness')?.text).toBe('1.0')
    expect(bodyOf(8)).toContain('1.0에서도 잘라 내기 전에는 틀린 숫자가 나올 가능성이 3%였어요')
    // 1.5에서는 "14"가 남는다(만드는 사람에게)
    expect(step(8).forBuilders!.ko).toContain(`"14"(${digitAt(1.5).pct[1]}%)도 남고`)
    expect(step(8).forBuilders!.ko).toContain(`약 ${Math.round(WRONG.at15Cut)}%`)
  })

  it('9단계: 이 챗봇(1.0)은 잘라 내기 없이 100번 중 3번쯤 틀린 숫자, 표 둘에 0.3·1.0의 뽑힐 가능성 작은 막대', () => {
    expect(bodyOf(9)).toContain(`100번 중 ${WRONG.at1}번쯤`)
    const low = step(9).scene.entities.low as PanelEntity
    const high = step(9).scene.entities.high as PanelEntity
    expect(low.spark).toEqual(firstAt(LOW_R).pct.map((n) => n / 100))
    expect(high.spark).toEqual(firstAt(1).pct.map((n) => n / 100))
    expect(low.note!.ko).toContain('거의 같은 말')
    expect(low.note!.ko).not.toContain('늘 같은 말')
  })

  it('10단계 정산표: 틀린 숫자를 막는 두 방법을 따로(낮추기 12%→3%, 잘라 내기 3%→0%)', () => {
    const recap = step(10).scene.entities.recap as PanelEntity
    expect(recap.lines.map((l) => l.value.ko)).toEqual(['같음', '다름', '12%→3%', '3%→0%'])
  })

  it('좁은 배치의 9단계 표 둘은 윗변이 맞는다', () => {
    for (const [width, height] of SIZES.filter(([w]) => w < 600)) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      for (const lang of LANGS) {
        const l = layoutScene({ scene: step(9).scene, lang, width, height, fit })
        expect(l.cards.low.box.y, `${width} ${lang}`).toBe(l.cards.high.box.y)
      }
    }
  })

  it('후보 막대 카드의 폭은 2~6단계 내내 같다(단계·조절 막대 값이 바뀌어도 흔들리지 않는다)', () => {
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      for (const lang of LANGS) {
        const scenes = [2, 3, 4, 5].map((n) => step(n).scene).concat(RANDOMNESS.map((v) => view(v).scene))
        const ws = new Set(scenes.map((scene) => Math.round(layoutScene({ scene, lang, width, height, fit }).cards.next.box.w)))
        expect([...ws], `${width} ${lang}`).toHaveLength(1)
      }
    }
  })

  it('이름이 있는 선(한꺼번에 읽기)은 모든 배치·언어에서 이름이 그려진다 — 이름 없이 그리는 일이 없다', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          for (const [id, link] of Object.entries(scene.links)) if (link.label && !l.links[id]?.label) missing.push(`${width} ${lang} scene ${i} ${id}`)
        }
      })
    }
    expect(missing).toEqual([])
  })

  it('모델은 매기고 챗봇이 뽑는다: 본문·콜아웃에 모델이 뽑는 문장이 없다(3단계 첫 문단은 1강의 말을 되짚는다)', () => {
    lesson().steps.forEach((s, i) => {
      ;[...s.body, ...(s.callout ? [s.callout.text] : [])].forEach((t, j) => {
        if (i === 2 && j === 0) return
        // "모델이 매긴 가능성"은 이름이다(모델이 하는 일은 매기기) — 그 말을 뺀 문장에서 모델이 주어인데 뽑는지 본다
        for (const sentence of plain(t.ko).replace(/모델이 매긴/g, '').split(/(?<=요\.)\s/))
          expect(/모델(이|은|는)/.test(sentence) && /뽑(아요|았|고|는다|을)/.test(sentence), `step ${i + 1}: ${sentence}`).toBe(false)
        expect(/\bthe model (picks|picked|pick)\b/i.test(t.en), `step ${i + 1}: ${t.en}`).toBe(false)
      })
    })
    expect(lesson().summary.ko).toContain('챗봇이 다음 토큰을 뽑는')
  })

  it('토큰을 따옴표로 적고, 따옴표 바로 뒤에 조사를 붙이지 않는다(칩·조절 막대·바뀐 것·본문)', () => {
    const texts = lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => plain(t.ko)))
    for (const t of texts) expect(/"(받은|상품|7|14|3|30)"[이가을를은는에의와과로도만]/.test(t), t).toBe(false)
    // 수 옆의 "받은"은 늘 따옴표 안
    for (const t of texts) expect(/(^|[^"])받은 \d/.test(t), t).toBe(false)
  })

  it('띠 제목은 두 언어 모두 829토큰(쇼핑몰 안내 + 질문, 지난 대화 없음)', () => {
    const w = step(2).scene.entities.window as StripEntity
    expect(w.title).toEqual({ ko: '모델이 받는 글 · 829토큰', en: 'Model input · 829 tokens' })
  })

  it('본문이 그 단계의 수를 말한다(그림을 못 보는 사람도 같은 수를 읽게)', () => {
    const has = (n: number, xs: string[], lang: 'ko' | 'en' = 'ko') => for_(xs, (x) => expect(bodyOf(n, lang), `step ${n} ${lang}`).toContain(x))
    const for_ = (xs: string[], f: (x: string) => void) => xs.forEach(f)
    for (const lang of ['ko', 'en'] as const) {
      has(2, ['829', '46%', '18%'], lang)
      has(3, ['46', '18'], lang)
      has(5, ['46%', '74%', '11%'], lang)
      has(6, [`${tallyAt(1)[0]}`, `${tallyAt(0.5)[0]}`, `${tallyAt(1.5)[0]}`, `${tallyAt(0)[0]}`], lang)
      has(7, ['97%', '88%', '12%', '5.5%'], lang)
      has(8, ['97%', '90%', '3%', '0%', '100%'], lang)
      has(10, ['829', '46%', '18%', '12%', '3%', '0%'], lang)
    }
  })

  it('본문은 "토큰"만 쓴다(조각은 2단계의 풀이 한 번), 뽑는 일은 "뽑다"(고르다는 1강의 말을 되짚는 3단계 첫 문단에만)', () => {
    lesson().steps.forEach((s, i) => {
      const texts = [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => t.ko)
      texts.forEach((t, j) => {
        if (!(i === 1 && j === 0)) expect(t, `step ${i + 1}`).not.toMatch(/조각/)
        if (!(i === 2 && j === 0)) expect(t, `step ${i + 1}`).not.toMatch(/고르|고른|골라|골랐/)
      })
    })
  })

  it('1강 5단계의 예고와 2강 11단계의 다음 레슨 안내가 3강을 가리킨다', () => {
    const l1 = lessons.find((l) => l.id === 'question-journey')!
    expect(l1.steps[4].body.map((b) => b.ko).join(' ')).toContain('세 번째 레슨')
    const l2 = lessons.find((l) => l.id === 'tokens-and-memory')!
    expect(l2.steps[10].callout!.text.ko).toContain(lesson().title.ko)
    expect(l2.steps[10].callout!.text.en).toContain(lesson().title.en)
  })
})

describe('4강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'why-it-makes-things-up')!
  const step = (n: number) => lesson().steps[n - 1]
  const view = (v: string) => step(9).view!(v)
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const chip = (m: unknown, id: string, lang: 'ko' | 'en' = 'ko') => {
    const v = (m as Record<string, { value: { ko: string; en: string } | string; tone?: string } | null>)[id]
    return v === null ? null : { text: typeof v.value === 'string' ? v.value : v.value[lang], bad: v.tone === 'bad' }
  }
  const segIds = (scene: Scene) => (scene.entities.window as StripEntity).segments.map((x) => x.id)

  it('설계 3절의 수: 띠의 구간 · 네 후보 표(1.0과 0) · 지어낸 답으로 가는 몫', () => {
    expect(SIZE).toEqual({ notes: 820, question1: 7, question2: 8, events: 120, rule: 40, test: 8 })
    expect(TOTAL).toEqual({ q1: 827, q1Events: 947, q2: 948, q2Rule: 988 })
    expect(oddsAt({ c: CANDIDATES.Q1_SHOP, r: 1 }).pct).toEqual([58, 16, 12, 8, 6])
    expect(oddsAt({ c: CANDIDATES.Q1_SHOP, r: 0 }).pct).toEqual([100, 0, 0, 0, 0])
    expect(oddsAt({ c: CANDIDATES.Q1_EVENTS, r: 1 }).pct).toEqual([72, 14, 7, 4, 3])
    expect(oddsAt({ c: CANDIDATES.Q2_EVENTS, r: 1 }).pct).toEqual([52, 18, 12, 10, 8])
    expect(oddsAt({ c: CANDIDATES.Q2_RULE, r: 1 }).pct).toEqual([61, 17, 14, 5, 3])
    expect(MADE_UP).toEqual({ q1: 94, q1at0: 100, q1e: 0, q2: 64, q2r: 8 })
    // 시험 질문 표(설계 3절): 0/0/10 · 4/0/6 · 7/0/3 · 7/2/1
    expect(SETTINGS.map((id) => testCounts(id))).toEqual([
      { grounded: 0, unknown: 0, madeUp: 10 },
      { grounded: 4, unknown: 0, madeUp: 6 },
      { grounded: 7, unknown: 0, madeUp: 3 },
      { grounded: 7, unknown: 2, madeUp: 1 },
    ])
    expect(TEST_QUESTIONS.map((x) => x.label.ko)).toEqual(['환불 기간', '사이즈 교환', '배송 기간', '반품 배송비', '첫 구매 쿠폰', '무료 배송', '이번 달 행사', '다음 달 행사', '끈만 교환', '매장에서 입어 보기'])
  })

  it('띠 제목: 1~5단계 827, 6단계 947, 7단계 948, 8단계 988(두 언어 같은 수)', () => {
    const title = (n: number) => (step(n).scene.entities.window as StripEntity).title
    for (const n of [2, 3, 4, 5]) expect(title(n)).toEqual({ ko: '모델이 받는 글 · 827토큰', en: 'Model input · 827 tokens' })
    expect(title(6)).toEqual({ ko: '모델이 받는 글 · 947토큰', en: 'Model input · 947 tokens' })
    expect(title(7)).toEqual({ ko: '모델이 받는 글 · 948토큰', en: 'Model input · 948 tokens' })
    expect(title(8)).toEqual({ ko: '모델이 받는 글 · 988토큰', en: 'Model input · 988 tokens' })
  })

  it('쇼핑몰 안내 구간의 바닥 길이는 모든 단계·설정에서 같다(구간이 붙으면 띠가 길어진다)', () => {
    const scenes = lessonScenes(lesson()).filter((sc) => sc.entities.window && !(sc.entities.window as StripEntity).ghost)
    for (const mode of ['wide', 'tall'] as const) {
      for (const lang of LANGS) {
        const lengths = scenes.flatMap((sc) => {
          const g = thingGeom({ entity: sc.entities.window as StripEntity, mode, lang })
          const notes = (g.parts ?? []).find((p) => p.id === 'notes')
          return notes ? [Math.round((notes.x1 - notes.x0) * 10) / 10] : []
        })
        expect(new Set(lengths), `${mode} ${lang}`).toEqual(new Set([NOTES_LENGTH[mode]]))
      }
    }
  })

  it('본문이 그 단계의 수를 말한다(그림을 못 보는 사람도 같은 수를 읽게)', () => {
    const has = (n: number, xs: string[], lang: 'ko' | 'en') => xs.forEach((x) => expect(bodyOf(n, lang), `step ${n} ${lang}`).toContain(x))
    for (const lang of ['ko', 'en'] as const) {
      has(2, ['820', '7', '827'], lang)
      has(3, ['58%', '16%', '12%', '94%', '6%'], lang)
      has(5, ['94', '100'], lang)
      has(6, ['120', '947', '72%'], lang)
      has(7, ['948', '52%', '12%', '64%'], lang)
      has(8, ['40', '988', '61%', '17%', '14%', '5%', '3%', '8'], lang)
      has(9, ['10', '4', '7', '6', '3', '2', '1'], lang)
      has(11, ['827', '58%', '94', '100', '6', '3', '1'], lang)
    }
  })

  it('칩: 1~8단계는 답의 근거와 1등 후보, 9단계부터 근거 있는 답 · 지어낸 답(0보다 크면 나쁨)', () => {
    const src = [null, '없음', '없음', '없음', '없음', '행사 안내', '없음', '규칙']
    const top = [null, null, '"네" 58%', '"네" 58%', '"네" 100%', '"지금은" 72%', '"네" 52%', '"아직" 61%']
    src.forEach((v, i) => {
      expect(chip(step(i + 1).metrics, 'source')?.text ?? null, `step ${i + 1}`).toBe(v)
      expect(chip(step(i + 1).metrics, 'source')?.bad ?? false, `step ${i + 1}`).toBe(v === '없음')
      expect(chip(step(i + 1).metrics, 'top')?.text ?? null, `step ${i + 1}`).toBe(top[i])
      expect(chip(step(i + 1).metrics, 'grounded'), `step ${i + 1}`).toBeNull()
    })
    expect(chip(step(10).metrics, 'grounded')?.text).toBe('7/10')
    expect(chip(step(10).metrics, 'madeUp')).toEqual({ text: '1/10', bad: true })
    for (const n of [9, 10, 11]) expect(chip(step(n).metrics, 'source'), `step ${n}`).toBeNull()
    for (const k of ['source', 'top', 'grounded', 'madeUp']) expect(chip(step(11).metrics, k)).toBeNull()
  })

  it('9단계 고르기: 값 넷, 기본은 "+ 행사 안내", 맞춤은 레슨 전체에서 하나(장면 목록에 네 값이 모두 든다)', () => {
    const c = step(9).control!
    expect(c.type).toBe('choice')
    expect(controlValues(step(9))).toEqual([...SETTINGS])
    if (c.type !== 'choice') throw new Error('choice')
    expect(c.initial).toBe('events')
    expect(c.options.map((o) => o.label.ko)).toEqual(['안내 없이', '쇼핑몰 안내', '+ 행사 안내', '+ 규칙'])
    expect(step(9).scene).toEqual(view('events').scene)
    const scenes = lessonScenes(lesson())
    for (const v of SETTINGS) expect(scenes).toContainEqual(view(v).scene)
  })

  it('9단계: 설정마다 띠의 구간 · 판의 칸 · 칩이 같은 결과를 말한다', () => {
    const want: Record<string, string[]> = { none: ['question'], shop: ['notes', 'question'], events: ['notes', 'events', 'question'], rule: ['notes', 'events', 'rule', 'question'] }
    const titles: Record<string, number> = { none: 8, shop: 828, events: 948, rule: 988 }
    for (const id of SETTINGS) {
      const v = view(id)
      expect(segIds(v.scene), id).toEqual(want[id])
      expect(v.scene, id).toEqual(expect.objectContaining({}))
      expect((v.scene.entities.window as StripEntity).title?.ko).toBe(`모델이 받는 글 · ${titles[id]}토큰`)
      const board = v.scene.entities.board as BoardEntity
      expect(board.cells.map((x) => x.result), id).toEqual(testResults(id))
      const n = testCounts(id)
      expect(chip(v.metrics, 'grounded')?.text, id).toBe(`${n.grounded}/10`)
      expect(chip(v.metrics, 'madeUp'), id).toEqual({ text: `${n.madeUp}/10`, bad: n.madeUp > 0 })
      // 막대·말풍선은 없다 — 판이 결과를 말한다
      for (const gone of ['next', 'ask', 'answer']) expect(v.scene.entities[gone], `${id} ${gone}`).toBeUndefined()
      expect(settingStrip(id)).toEqual(v.scene.entities.window)
      expect(testBoard(id)).toEqual(board)
    }
  })

  it('근거 줄: 지어낸 답은 "근거 없음"(나쁨), 근거 있는 답은 기대는 안내, 모른다고 한 답은 "모름"(판의 아이콘 이름과 같다)', () => {
    const src = (n: number) => (step(n).scene.entities.answer as BubbleEntity | undefined)?.source
    for (const n of [4, 7, 10]) expect(src(n), `step ${n}`).toEqual({ text: { ko: '근거 없음', en: 'No source' }, tone: 'bad' })
    expect(src(6)).toEqual({ text: { ko: '근거 · 행사 안내', en: 'Source · event notes' } })
    expect(src(8)).toEqual({ text: { ko: '모름 · 규칙대로', en: "Don't know · per the rule" }, tone: 'unknown' })
    // 1단계는 문제 장면(근거 줄은 4단계에서 처음 나온다), 5단계는 답 대신 셈판
    expect(src(1)).toBeUndefined()
    expect(step(5).scene.entities.answer).toBeUndefined()
  })

  it('4단계: 뽑기 상자는 3단계처럼 "네" 줄에 그대로 있다(돌지 않는다) — "바뀐 것"이 그렇게 말한다', () => {
    const bars = step(4).scene.entities.next as BarsEntity
    expect(bars.picks).toEqual([{ index: 0 }])
    expect(bars.picked).toBeUndefined()
    expect(step(4).changes!.map((c) => c.ko).join(' ')).toContain('뽑기 상자는 "네" 토큰에 그대로')
  })

  it('4단계: 근거 줄은 말풍선 안 아래쪽에 있고, 이 레슨의 그림에만 있는 줄이라 고객의 채팅에는 보이지 않는다고 말한다', () => {
    expect(bodyOf(4)).toContain('말풍선 안 아래쪽')
    expect(bodyOf(4)).toContain('고객의 채팅 화면에는 보이지 않아요')
    expect(bodyOf(4, 'en')).toContain('inside it at the bottom')
    expect(bodyOf(4, 'en')).toContain("The customer's chat doesn't show it")
    expect(bodyOf(4)).not.toContain('말풍선 아래에')
  })

  it('10단계 표: 이름과 값만 읽어도 뜻이 통한다(본문 · 11단계와 같은 말, 돈 낱말 없이)', () => {
    const methods = step(10).scene.entities.methods as PanelEntity
    expect(methods.lines.map((l) => [l.label.ko, l.value.ko])).toEqual([
      ['근거 문장 붙이기', '모든 답'],
      ['사람이 확인', '규정이 걸린 답'],
      ['시험 질문 다시 묻기', '고칠 때마다'],
    ])
    expect(methods.lines.map((l) => [l.label.en, l.value.en])).toEqual([
      ['Attach the source', 'Every answer'],
      ['Human check', 'Policy answers'],
      ['Ask test questions', 'After each fix'],
    ])
    expect(bodyOf(10)).toContain('규정이 걸린 답')
    expect(bodyOf(11)).toContain('규정이 걸린 답')
  })

  // 글쓰기 안내 3절의 "빈 강조"·"꾸밈 장치"
  const prose = (lang: 'ko' | 'en') =>
    lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])].map((t) => plain(t[lang])))

  it('"셈이에요"·"고르다" 꼴을 쓰지 않는다(뽑기와 헷갈린다)', () => {
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/셈이/)
      expect(t, t).not.toMatch(/고르/)
    }
  })

  it('"A가 아니라 B"·"~뿐 ~지는" 대조는 레슨 전체에서 둘까지(3단계 · 5단계), 영어에 "It\'s not X — it\'s Y"가 없다', () => {
    const ko = prose('ko').flatMap((t) => t.match(/뜻이지|뿐[^.]*(지는|지 않|아니)|아니라|, not /g) ?? [])
    expect(ko.length).toBeLessThanOrEqual(2)
    const en = prose('en').flatMap((t) => t.match(/, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—/g) ?? [])
    expect(en.length).toBeLessThanOrEqual(2)
  })

  it('3·5단계의 콜아웃은 본문을 되풀이하지 않는다(새 내용)', () => {
    expect(step(3).callout!.text.ko).not.toMatch(/사실/)
    expect(step(5).callout!.text.ko).not.toMatch(/매번 똑같이|고르게/)
  })

  it('5단계: 0에서 100%가 되는 것은 "네" 토큰의 뽑힐 가능성이다(모델이 매긴 가능성은 그대로)', () => {
    expect(bodyOf(5)).toContain('"네" 토큰의 뽑힐 가능성이 100%가 돼요')
    expect(bodyOf(5, 'en')).toContain('pick odds')
    expect(bodyOf(5, 'en')).not.toMatch(/\bat \d+ at\b/)
  })

  it('영어 손질: 9단계 설정 설명, 10단계 콜아웃, 후보 막대 제목, 7~8단계 표시', () => {
    expect(bodyOf(9, 'en')).not.toContain('each adding')
    expect(step(10).callout!.text.en).not.toContain('alongside')
    // 본문의 말("candidate")과 같은 낱말. "First-token candidates"·"1st-token candidates"는 294 무대에서 카드를 넓혀 맞춤이 깨졌다
    expect((step(3).scene.entities.next as BarsEntity).title!.en).toBe('Token candidates')
    // "This month only"는 294 무대 영어에서 읽기 선의 이름을 가려 그대로 둔다
    expect((step(7).scene.entities.window as StripEntity).segments.find((x) => x.mark)!.mark!.en).toBe('This month')
  })

  it('4단계 "앞 글에 자연스럽게 이어지는 말", 7단계 "질문 뒤에는"(후보 "다음" 토큰과 섞이지 않게)', () => {
    expect(bodyOf(4)).toContain('앞 글에 자연스럽게 이어지는 말')
    expect(bodyOf(7)).not.toContain('질문 다음에는')
  })

  it('9단계: 설정마다 세 수를 알리는 글(조용히 읽어 준다)', () => {
    expect(view('none').announce).toEqual({ ko: '근거 있는 답 0 · 모른다고 한 답 0 · 지어낸 답 10', en: 'Backed 0 · "don\'t know" 0 · made up 10' })
    expect(view('rule').announce!.ko).toBe('근거 있는 답 7 · 모른다고 한 답 2 · 지어낸 답 1')
  })

  it('11단계 정산표: 단위를 줄 이름에 넣고 덧말은 없다', () => {
    const recap = step(11).scene.entities.recap as PanelEntity
    expect(recap.note).toBeUndefined()
    expect(recap.lines[1].label.ko).toContain('(100번 중)')
    expect(recap.lines[2].label.ko).toContain('(10개 중)')
    expect(recap.lines[3].label.ko).toContain('(10개 중)')
    expect(recap.lines[1].label.en).toContain('(of 100)')
  })

  it('구간 표시: 2~5단계 "쿠폰: 없음", 7~8단계 "이번 달만", 10단계 "교환: 사이즈만"', () => {
    const marks = (n: number) => (step(n).scene.entities.window as StripEntity).segments.filter((x) => x.mark).map((x) => `${x.id}:${x.mark!.ko}`)
    for (const n of [2, 3, 4, 5]) expect(marks(n), `step ${n}`).toEqual(['notes:쿠폰: 없음'])
    expect(marks(6)).toEqual([])
    for (const n of [7, 8]) expect(marks(n), `step ${n}`).toEqual(['events:이번 달만'])
    expect(marks(10)).toEqual(['notes:교환: 사이즈만'])
    expect(marks(11)).toEqual([])
  })

  it('8단계만 지어낸 답으로 가는 막대를 빨갛게 칠한다(본문이 "빨갛게 칠한"이라 말하는 단계)', () => {
    const bad = (n: number) => ((step(n).scene.entities.next as BarsEntity | undefined)?.items ?? []).filter((x) => x.tone === 'bad').map((x) => x.label.ko)
    expect([3, 4, 5, 6, 7].map(bad)).toEqual([[], [], [], [], []])
    // 8단계: 지어낸 답으로 가는 두 후보("네" 5% · "매달" 3%)만
    expect(bad(8)).toEqual(['네', '매달'])
    expect(bodyOf(8)).toContain('빨갛게')
  })

  it('모델은 매기고 챗봇이 뽑는다: 본문·콜아웃에 모델이 뽑는 문장이 없다', () => {
    lesson().steps.forEach((s, i) => {
      ;[...s.body, ...(s.callout ? [s.callout.text] : [])].forEach((t) => {
        for (const sentence of plain(t.ko).replace(/모델이 매긴/g, '').split(/(?<=요\.)\s/))
          expect(/모델(이|은|는)/.test(sentence) && /뽑(아요|았|고|는다|을)/.test(sentence), `step ${i + 1}: ${sentence}`).toBe(false)
        expect(/\bthe model (picks|picked|pick)\b/i.test(t.en), `step ${i + 1}: ${t.en}`).toBe(false)
      })
    })
  })

  it('토큰을 따옴표로 적고, 따옴표 바로 뒤에 조사를 붙이지 않는다', () => {
    const tokens = Object.values(CANDIDATES).flatMap((c) => c.labels.map((x) => x.ko))
    const re = new RegExp(`"(${[...new Set(tokens)].join('|')})"[이가을를은는에의와과로도만]`)
    const texts = lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => plain(t.ko)))
    for (const t of texts) expect(re.test(t), t).toBe(false)
  })

  it('이 레슨은 "지어낸 답"·"근거"·"뽑기"를 한 이름으로 쓴다(환각·할루시네이션은 개발자 칸에만)', () => {
    lesson().steps.forEach((s, i) => {
      for (const t of [...s.body, ...(s.callout ? [s.callout.text] : [])]) {
        expect(t.ko, `step ${i + 1}`).not.toMatch(/환각|할루시네이션|거짓말/)
        expect(t.en, `step ${i + 1}`).not.toMatch(/hallucinat|\blie\b|\blies\b/i)
      }
    })
  })

  it('3강 10단계의 다음 레슨 안내가 4강을 가리킨다', () => {
    const l3 = lessons.find((l) => l.id === 'why-answers-differ')!
    const last = l3.steps[l3.steps.length - 1]
    expect(last.callout!.text.ko).toContain(lesson().title.ko)
    expect(last.callout!.text.en).toContain(lesson().title.en)
  })

  it('이름이 있는 선은 모든 배치·언어에서 이름이 그려진다', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          for (const [id, link] of Object.entries(scene.links)) if (link.label && !l.links[id]?.label) missing.push(`${width} ${lang} scene ${i} ${id}`)
        }
      })
    }
    expect(missing).toEqual([])
  })

})

// ── 표 카드의 줄(이름 ↔ 값) ─────────────────────────────

describe('표 카드의 줄', () => {
  it('4강의 표는 모든 배치·언어에서 이름과 값 사이가 16px 넘게 비거나 값이 이름 아래 줄로 내려가고(내린 줄의 이름·값은 카드 안에 든다), 1~3강의 표는 내려가는 줄이 없다', () => {
    const tight: string[] = []
    const stacked: string[] = []
    for (const lesson of lessons) {
      const scenes = lessonScenes(lesson)
      for (const [width, height] of SIZES) {
        const fit = fitScenes({ scenes, width, height })
        scenes.forEach((scene, i) => {
          for (const lang of LANGS) {
            const l = layoutScene({ scene, lang, width, height, fit })
            for (const [id, card] of Object.entries(l.cards)) {
              if (card.body.kind !== 'panel') continue
              const body = card.body
              const e = scene.entities[id] as PanelEntity
              const inner = body.w - panelDims(body.compact).pad * 2
              e.lines.forEach((line, j) => {
                if (line.split && body.compact) return
                const where = `${lesson.id} ${width} ${lang} scene ${i} ${line.label[lang]}`
                const label = textWidth({ text: line.label[lang], size: FONT, bold: true })
                const value = textWidth({ text: line.value[lang], size: FONT, ...(line.word ? { bold: true } : { mono: true }) })
                // 내린 줄은 이름과 값이 저마다 한 줄로 카드 안에 든다(6강 영어 "This question · 7 words"가 294 무대의 카드 밖으로 나갔다).
                // 6강부터 본다 — 4강 294 무대의 내린 줄 셋은 어림으로는 넘지만 브라우저에서는 카드 안이고, 4강의 그림은 바꾸지 않는다
                if (body.rows[j].stacked) {
                  if (['looking-around', 'stacking-layers', 'where-it-learned', 'what-the-model-receives', 'being-specific', 'teaching-by-example', 'room-to-think', 'long-material', 'checking-answers', 'tool-use', 'what-is-an-agent', 'what-not-to-share', 'how-much-to-trust'].includes(lesson.id) && Math.max(label, value) > inner) tight.push(`${where} (내린 줄)`)
                  return void stacked.push(where)
                }
                // 1~3강의 표는 그림을 바꾸지 않는다(내리지 않는다) — 이 시험은 4강의 표에만
                if (!e.stackTight) return
                if (label + value + 16 > inner) tight.push(where)
              })
            }
          }
        })
      }
    }
    expect(tight).toEqual([])
    // 1~3강의 표는 한 줄 그대로(그림이 바뀌지 않는다). 내려가는 줄은 4강의 좁은 배치와,
    // 카드를 좁게 써서 낱말 줄 옆에 두는 6강(값이 늘 이름 아래), 낱말 값이 긴 7강의 표(한 층이 하는 일 · 모델 카드 · 복습 표),
    // 8강의 표(남은 것 · 배운 시점 · 복습 표 — 값이 낱말이고 이름 아래에 둔다), 9강 · 10강 · 11강의 표(대화 예시 · 복습 표 — 값이 낱말),
    // 12강의 표(배송 규칙 · 복습 표 — 값이 낱말), 14강의 표(틀린 답 · 확인에 드는 시간 · 복습 표 — 값이 낱말),
    // 15강의 표(모델이 받는 글에 든 것 · 도구 설명 — 값이 설명 글이라 이름 아래)에만
    expect(stacked.filter((w) => !['why-it-makes-things-up', 'looking-around', 'stacking-layers', 'where-it-learned', 'what-the-model-receives', 'being-specific', 'teaching-by-example', 'room-to-think', 'long-material', 'checking-answers', 'tool-use', 'what-is-an-agent', 'what-not-to-share', 'how-much-to-trust'].some((id) => w.startsWith(id)))).toEqual([])
  }, SLOW)
})

describe('5강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'words-as-numbers')!
  const step = (n: number) => lesson().steps[n - 1]
  const view = (v: string) => step(9).view!(v)
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const chips = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    ['word', 'nearest', 'distance'].map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } } | null>)[id]
      return v ? v.value[lang] : null
    })
  const mapOf = (scene: Scene) => scene.entities.map as MapEntity
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const near3 = (id: WordId) => nearest({ id, count: 3 }).map((n) => `${n.id} ${n.d.toFixed(1)}`)

  it('단계 꼬리표는 글쓰기 안내 7.6절과 같다(1 문제 · 2 준비 · 3~7 원리 · 8 해결 · 9 원리 · 10 맞바꿈 · 11 복습)', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'insight', 'insight', 'insight', 'insight', 'solution', 'insight', 'tradeoff', 'recap'])
  })

  it('설계 3절의 수: 띠의 구간 · 토큰 번호 · 숫자 목록', () => {
    expect(SIZE_5).toEqual({ notes: 820, question: { ko: 3, en: 4 } })
    expect(TOTAL_5).toEqual({ ko: 823, en: 824 })
    expect(QUESTION_TOKENS.ko).toEqual({ items: ['운동화', '반품', '하고 싶어요'], numbers: ['18342', '9071', '512'] })
    expect(QUESTION_TOKENS.en).toEqual({ items: ['I want to', 'return', 'my', 'sneakers'], numbers: ['512', '9071', '1301', '18342'] })
    expect([REFUND_NUMBER, NEXT_NUMBER]).toEqual(['30552', '9072'])
    expect(LIST_START).toEqual(['0.12', '−0.48', '0.91', '0.05'])
    expect(ASK_5).toEqual({ ko: '운동화 반품하고 싶어요', en: 'I want to return my sneakers' })
    expect(ANSWER_5.ko).toBe('받은 날부터 7일 안에 환불할 수 있어요.')
  })

  it('설계 3절의 지도: 13개 좌표와 계산된 거리 표', () => {
    expect(WORDS.map((w) => [w.label.ko, w.label.en, w.x, w.y])).toEqual([
      ['환불', 'refund', 2.0, 7.4], ['반품', 'return', 2.5, 7.8], ['교환', 'exchange', 1.6, 8.4],
      ['배송', 'delivery', 6.8, 7.6], ['택배', 'parcel', 7.4, 8.2], ['도착', 'arrive', 7.6, 7.1],
      ['운동화', 'sneakers', 2.2, 2.6], ['신발', 'shoes', 2.8, 2.2], ['샌들', 'sandals', 3.0, 3.0],
      ['쿠폰', 'coupon', 7.0, 2.6], ['할인', 'discount', 7.6, 2.0], ['무료', 'free', 6.3, 4.9], ['유료', 'paid', 6.8, 4.6],
    ])
    expect(near3('return')).toEqual(['refund 0.6', 'exchange 1.1', 'delivery 4.3'])
    expect(near3('parcel')).toEqual(['delivery 0.8', 'arrive 1.1', 'free 3.5'])
    expect(near3('shoes')).toEqual(['sneakers 0.7', 'sandals 0.8', 'coupon 4.2'])
    expect(near3('discount')).toEqual(['coupon 0.8', 'paid 2.7', 'free 3.2'])
    expect(near3('free')).toEqual(['paid 0.6', 'coupon 2.4', 'arrive 2.6'])
    expect([distance('return', 'parcel'), distance('return', 'coupon')]).toEqual([4.9, 6.9])
    expect(distance('free', 'paid')).toBe(distance('return', 'refund'))
  })

  it('띠 제목: 823토큰(영어 824), 쇼핑몰 안내 위 표시는 1·8단계만', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) expect((step(n).scene.entities.window as StripEntity).title, `step ${n}`).toEqual({ ko: '모델이 받는 글 · 823토큰', en: 'Model input · 824 tokens' })
    const marks = (n: number) => (step(n).scene.entities.window as StripEntity | undefined)?.segments.filter((x) => x.mark).map((x) => x.mark!.ko) ?? []
    expect(lesson().steps.map((_, i) => marks(i + 1).join())).toEqual(['환불·교환: 7일', '', '', '', '', '', '', '환불·교환: 7일', '', '', ''])
  })

  it('지표 칩(설계 4절): 1단계 모두 —, 2~4단계 보는 낱말만, 5단계부터 가장 가까운 낱말·거리', () => {
    expect(chips(step(1).metrics)).toEqual([null, null, null])
    for (const n of [2, 3, 4]) expect(chips(step(n).metrics), `step ${n}`).toEqual(['"반품"', null, null])
    expect(chips(step(5).metrics)).toEqual(['"반품"', '"환불"', null])
    for (const n of [6, 7, 8, 9]) expect(chips(step(n).metrics), `step ${n}`).toEqual(['"반품"', '"환불"', '0.6'])
    expect(chips(step(10).metrics)).toEqual(['"무료"', '"유료"', '0.6'])
    expect(chips(step(10).metrics, 'en')).toEqual(['"free"', '"paid"', '0.6'])
    expect(chips(step(11).metrics)).toEqual([null, null, null])
  })

  it('지도: 1~3단계 점선 자리, 4단계 "반품" 하나, 5단계 13개가 묶음 순서로, 6단계 거리 선 넷, 8단계 반품–환불 한 줄', () => {
    for (const n of [1, 2, 3]) expect(mapOf(step(n).scene).ghost, `step ${n}`).toBe(true)
    expect(mapOf(step(4).scene).shown).toEqual(['return'])
    expect(mapOf(step(5).scene).appear).toEqual(WORDS.map((w) => w.id).filter((id) => id !== 'return'))
    expect((mapOf(step(6).scene).lines ?? []).map((l) => `${l.to} ${l.text}`)).toEqual(['refund 0.6', 'exchange 1.1', 'delivery 4.3', 'coupon 6.9'])
    expect(mapOf(step(7).scene)).toMatchObject({ focus: 'return', near: ['refund', 'exchange'], dim: true })
    expect((mapOf(step(8).scene).lines ?? []).map((l) => `${l.from}-${l.to} ${l.text}`)).toEqual(['return-refund 0.6'])
    expect((mapOf(step(10).scene).lines ?? []).map((l) => `${l.to} ${l.text}`)).toEqual(['paid 0.6', 'coupon 2.4', 'arrive 2.6'])
    // 4단계부터 모델 → 지도 선 "번호로 꺼내기"
    for (const n of [4, 5, 6, 7, 8, 9, 10, 11]) expect(step(n).scene.links.lookup?.label, `step ${n}`).toEqual({ ko: '번호로 꺼내기', en: 'look up by number' })
    for (const n of [1, 2, 3]) expect(step(n).scene.links.lookup, `step ${n}`).toBeUndefined()
  })

  it('카드: 2단계 토큰 번호 · 3단계 숫자 목록 · 7·10단계 빈칸 문장 · 11단계 정산표', () => {
    const tokens = step(2).scene.entities.tokens as TokensEntity
    expect(tokens.numbers).toEqual({ ko: ['18342', '9071', '512'], en: ['512', '9071', '1301', '18342'] })
    expect(tokens.note).toEqual({ ko: '환불 30552 · 구름 9072', en: 'refund 30552 · cloud 9072' })
    expect((step(3).scene.entities.list as TokensEntity).note).toEqual({ ko: '모두 수백~수천 개', en: 'Hundreds to thousands in all' })
    expect((step(7).scene.entities.blank as BlankEntity).options.map((o) => o.ko)).toEqual(['환불', '반품', '교환'])
    expect((step(10).scene.entities.blank as BlankEntity).options.map((o) => o.en)).toEqual(['free', 'paid'])
    const recap = step(11).scene.entities.recap as PanelEntity
    expect(recap.lines.map((l) => [l.label.ko, l.value.ko])).toEqual([
      ['토큰 번호', '이름표일 뿐'],
      ['반품–환불', '0.6'],
      ['자리를 정한 것', '읽은 글'],
      ['무료–유료', '0.6'],
    ])
  })

  it('9단계 만져 보기: 반품 · 택배 · 신발 · 할인(기본 반품). 보는 낱말·가까운 셋·거리 선·칩·알리는 글이 함께 바뀐다', () => {
    expect(CHOICES).toEqual(['return', 'parcel', 'shoes', 'discount'])
    expect(step(9).control).toMatchObject({ type: 'choice', initial: 'return' })
    expect(JSON.stringify(step(9).scene)).toBe(JSON.stringify(view('return').scene))
    for (const id of CHOICES) {
      const v = view(id)
      const m = mapOf(v.scene)
      const n3 = nearest({ id, count: 3 })
      expect(m.focus).toBe(id)
      expect(m.near).toEqual(n3.map((n) => n.id))
      expect((m.lines ?? []).map((l) => `${l.from}-${l.to} ${l.text}`)).toEqual(n3.map((n) => `${id}-${n.id} ${n.d.toFixed(1)}`))
      expect(chips(v.metrics)[2]).toBe(n3[0].d.toFixed(1))
    }
    expect(view('return').announce).toEqual({ ko: '"반품"에서 가까운 낱말: 환불 0.6 · 교환 1.1 · 배송 4.3', en: 'Nearest to "return": refund 0.6 · exchange 1.1 · delivery 4.3' })
    expect(view('discount').announce!.ko).toBe('"할인"에서 가까운 낱말: 쿠폰 0.8 · 유료 2.7 · 무료 3.2')
  })

  it('본문의 수는 계산과 같다: 6단계 거리 넷, 9단계 묶음 안·밖, 10단계 0.6이 둘', () => {
    for (const d of ['0.6', '1.1', '4.3', '6.9']) expect(bodyOf(6)).toContain(d)
    expect(bodyOf(9)).toContain('1.1 안쪽')
    expect(bodyOf(9)).toContain('3.5 이상')
    expect(bodyOf(9, 'en')).toContain('at least 3.5')
    expect(bodyOf(9)).toContain('"쿠폰"까지만 0.8')
    expect(bodyOf(10).match(/0\.6/g)).toHaveLength(2)
    expect(bodyOf(2)).toContain('823토큰')
    expect(bodyOf(2, 'en')).toContain('824 tokens')
  })

  it('지도의 이름은 4~11단계와 9단계 고르기 넷의 모든 배치·언어에서 제 점에 가장 가깝고(다른 점은 1px 넘게 더 멀다), 어느 점도 덮지 않는다', () => {
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      lesson().steps.forEach((st, i) => {
        if (i < 3) return
        for (const { label, scene } of stepScenes(st))
          for (const lang of LANGS) {
            const m = layoutScene({ scene, lang, width, height, fit }).things.map?.map
            if (!m) continue
            for (const d of m.dots) {
              const ink = labelInk(d.label)
              const own = boxToPoint(ink, d.c)
              const where = `${width} ${lang} ${i + 1} ${label} ${d.id}`
              for (const o of m.dots) {
                if (o === d) continue
                if (boxToPoint(ink, o.c) < own + 1) bad.push(`${where}: ${o.id}가 더 가깝다`)
              }
              for (const o of m.dots) if (boxesOverlap(ink, { x: o.c.x - o.rx, y: o.c.y - o.ry, w: o.rx * 2, h: o.ry * 2 })) bad.push(`${where}: ${o.id} 점을 덮는다`)
            }
          }
      })
    }
    expect(bad).toEqual([])
  }, SLOW)

  it('거리 선의 끝 낱말은 이름 뒤에 거리를 단다(알약은 없다): 6단계 넷, 8단계 하나, 9단계 고르기마다 셋, 10단계 셋', () => {
    const fit = fitScenes({ scenes: lessonScenes(lesson()), width: 822, height: 522 })
    const dists = (scene: Scene) => {
      const m = layoutScene({ scene, lang: 'ko', width: 822, height: 522, fit }).things.map!.map!
      return m.dots.filter((d) => d.dist).map((d) => `${d.id} ${d.dist}`)
    }
    expect(dists(step(6).scene).sort()).toEqual(['coupon 6.9', 'delivery 4.3', 'exchange 1.1', 'refund 0.6'])
    expect(dists(step(8).scene)).toEqual(['refund 0.6'])
    for (const id of CHOICES) expect(dists(view(id).scene).length).toBe(3)
    expect(dists(step(10).scene).sort()).toEqual(nearest({ id: 'free', count: 3 }).map((n) => `${n.id} ${n.d.toFixed(1)}`).sort())
  })

  it('계산에서 온 수 바로 뒤에 받침 따라 바뀌는 조사가 없다("0.6"은 받침이 있고 "6.9"는 없다 — 수가 바뀌어도 맞게 "만큼"·"보다"를 쓴다)', () => {
    const texts = [
      ...lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => plain(t.ko))),
      ...CHOICES.map((c) => view(c).announce!.ko),
    ]
    const bad = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(bad).toEqual([])
  })

  it('"A가 아니라 B" 대조는 둘까지(2단계 번호 · 10단계 반대말), 수사 의문문과 "셈이"가 없다', () => {
    const ko = prose('ko').flatMap((t) => t.match(/뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|, not /g) ?? [])
    expect(ko.length).toBeLessThanOrEqual(2)
    const en = prose('en').flatMap((t) => t.match(/, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean/g) ?? [])
    expect(en.length).toBeLessThanOrEqual(2)
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/셈이/)
      expect(t, t).not.toMatch(/\?/)
    }
    for (const t of prose('en')) expect(t, t).not.toMatch(/\?/)
  })

  it('모델은 매기고 챗봇이 뽑는다. 모델이 뜻을 이해하거나 사실을 확인한다고 쓰지 않는다', () => {
    lesson().steps.forEach((s, i) => {
      ;[...s.body, ...(s.callout ? [s.callout.text] : [])].forEach((t) => {
        for (const sentence of plain(t.ko).split(/(?<=요\.)\s/)) {
          expect(/모델(이|은|는)/.test(sentence) && /뽑(아요|았|고|는다|을)/.test(sentence), `step ${i + 1}: ${sentence}`).toBe(false)
          expect(/뜻을 (이해|알아)|사실을 확인/.test(sentence), `step ${i + 1}: ${sentence}`).toBe(false)
        }
        expect(/\bthe model (picks|picked|pick)\b/i.test(t.en), `step ${i + 1}: ${t.en}`).toBe(false)
        expect(/\bunderstands? (the )?meaning|\bchecks? (the )?facts?\b/i.test(t.en), `step ${i + 1}: ${t.en}`).toBe(false)
      })
    })
    // 8단계: 알아듣는 까닭 "가운데 하나"
    expect(bodyOf(8)).toContain('까닭 가운데 하나')
    expect(bodyOf(8, 'en')).toContain('one of the reasons')
  })

  it('"누구나" 본문에 개발자 낱말이 없다(벡터·임베딩·좌표는 만드는 사람에게 상자에만)', () => {
    for (const t of prose('ko')) expect(t, t).not.toMatch(/벡터|임베딩|좌표|차원|ID/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/vector|embedding|coordinate|dimension|\bID\b/i)
  })

  it('4강 마지막 콜아웃이 5강을 가리키고, 5강 마지막 콜아웃은 6강과 같은 예("배" · "case")로 "앞뒤를 보는 법"을 가리킨다', () => {
    const l4 = lessons.find((l) => l.id === 'why-it-makes-things-up')!
    const last4 = l4.steps[l4.steps.length - 1]
    expect(last4.callout!.text.ko).toContain(lesson().title.ko)
    expect(last4.callout!.text.en).toContain(lesson().title.en)
    const last = step(11).callout!
    expect(last.kind).toBe('next')
    expect(last.text.ko).toContain('앞뒤를 보는 법')
    expect(last.text.ko).toContain('과일 세트에 배가 빠졌어요')
    expect(last.text.ko).toContain('많이 먹어서 배가 아파요')
    expect(last.text.en).toContain('a case for a cracked phone')
    expect(last.text.en).toContain('a case of water')
    expect(last.text.en).not.toMatch(/bank/)
  })

  it('이름이 있는 선은 그 이름을 그리는 배치의 모든 크기·언어에서 이름이 그려진다(번호로 꺼내기는 넓은 배치만, 한꺼번에 읽기는 356 무대에서 모든 단계에 없다)', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          for (const [id, link] of Object.entries(scene.links)) {
            if (!link.label) continue
            const drawn = !!l.links[id]?.label
            // 356 무대(390 화면)의 좁은 배치는 "한꺼번에 읽기"가 범례 카드와 모델 사이에 들어가지 않는다 — 모든 단계에서 똑같이 없다(단계마다 나왔다 사라지지 않는다)
            const want = (!link.labelOnly || link.labelOnly === l.mode) && !(id === 'read' && width === 356)
            if (drawn !== want) missing.push(`${width} ${lang} scene ${i} ${id} ${drawn ? '그려짐' : '없음'}`)
          }
        }
      })
    }
    expect(missing).toEqual([])
  }, SLOW)
})

describe('말풍선의 글', () => {
  /** 말풍선에 그려진 글이 글 전체인가(줄임표 없이) */
  const cut = (lesson: Lesson) => {
    const out: string[] = []
    const scenes = lessonScenes(lesson)
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes, width, height })
      scenes.forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          for (const [id, card] of Object.entries(l.cards)) {
            if (card.body.kind !== 'bubble') continue
            const e = scene.entities[id] as BubbleEntity
            if (e.pieces) continue
            const drawn = card.body.lines.join(' ').replace(/\s+/g, ' ').trim()
            const full = e.text[lang].replace(/\s+/g, ' ').trim()
            if (drawn !== full) out.push(`${lesson.id} ${width} ${lang} scene ${i} ${id}: ${drawn.slice(-24)}`)
          }
        }
      })
    }
    return out
  }

  it('4강의 말풍선은 모든 배치·언어에서 글 전체를 보인다(줄임표 없이)', () => {
    expect(cut(lessons.find((l) => l.id === 'why-it-makes-things-up')!)).toEqual([])
  }, SLOW)

  it('5강의 말풍선도 모든 배치·언어에서 글 전체를 보인다', () => {
    expect(cut(lessons.find((l) => l.id === 'words-as-numbers')!)).toEqual([])
  }, SLOW)

  it('6강의 말풍선도 모든 배치·언어에서 글 전체를 보인다', () => {
    expect(cut(lessons.find((l) => l.id === 'looking-around')!)).toEqual([])
  }, SLOW)

  it('7강의 말풍선도 모든 배치·언어에서 글 전체를 보인다', () => {
    expect(cut(lessons.find((l) => l.id === 'stacking-layers')!)).toEqual([])
  }, SLOW)
})

describe('표 카드의 제목', () => {
  it('모든 레슨·배치·언어에서 표 제목이 카드 안쪽 폭에 들어간다(4강 11단계 영어 제목이 600 무대에서 카드 밖으로 나가던 곳)', () => {
    const over: string[] = []
    for (const lesson of lessons) {
      const scenes = lessonScenes(lesson)
      for (const [width, height] of SIZES) {
        const fit = fitScenes({ scenes, width, height })
        scenes.forEach((scene, i) => {
          for (const lang of LANGS) {
            const l = layoutScene({ scene, lang, width, height, fit })
            for (const [id, card] of Object.entries(l.cards)) {
              if (card.body.kind !== 'panel') continue
              const e = scene.entities[id] as PanelEntity
              const title = textWidth({ text: e.title[lang], size: FONT, bold: true })
              if (title > card.body.w - panelDims(card.body.compact).pad * 2) over.push(`${lesson.id} ${width} ${lang} scene ${i} ${e.title[lang]}`)
            }
          }
        })
      }
    }
    expect(over).toEqual([])
  }, SLOW)
})

describe('6강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'looking-around')!
  const step = (n: number) => lesson().steps[n - 1]
  const view = (v: string) => step(9).view!(v)
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const chips = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    ['word', 'strongest', 'links'].map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } } | null>)[id]
      return v ? v.value[lang] : null
    })
  const rowOf = (scene: Scene, id = 'row') => scene.entities[id] as RowEntity | undefined
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const fitAt = (width: number, height: number) => fitScenes({ scenes: lessonScenes(lesson()), width, height })

  it('단계 꼬리표(글쓰기 안내 7.7절): 1 문제 · 2 준비 · 3~7 원리 · 8 해결 · 9 원리 · 10 맞바꿈 · 11 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'insight', 'insight', 'insight', 'insight', 'solution', 'insight', 'tradeoff', 'recap'])
  })

  it('설계 3절의 수: 띠 800 · 20 · 7 = 827, 질문·답, 낱말 줄 일곱 낱말, 연결 수 표', () => {
    expect(SIZE_6).toEqual({ notes: 800, orders: 20, question: 7 })
    expect(TOTAL_6).toBe(827)
    expect(ASK_6.ko).toBe('운동화랑 양말을 주문했는데 운동화만 왔어요. 그건 언제 와요?')
    expect(ANSWER_6.en).toBe('Your socks are arriving tomorrow.')
    expect([ROW_6.ko.length, ROW_6.en.length]).toEqual([7, 7])
    expect(LINK_TABLE.map((r) => `${r.words}→${r.links}`)).toEqual(['7→28', '14→105', '28→406', '827→342378'])
    for (const id of FOCUS_IDS) for (const lang of LANGS) expect(strengthsOf({ id, lang }).reduce((a, b) => a + b, 0), `${id} ${lang}`).toBe(100)
  })

  it('띠 제목은 827토큰, 주문 내역 위 "양말: 내일 도착" 표시는 1·8단계만', () => {
    const strips = lesson().steps.map((s) => s.scene.entities.window as StripEntity | undefined)
    for (const w of strips) if (w) expect(w.title).toEqual({ ko: '모델이 받는 글 · 827토큰', en: 'Model input · 827 tokens' })
    const marks = strips.map((w) => w?.segments.filter((x) => x.mark).map((x) => x.mark!.ko).join() ?? '')
    expect(marks).toEqual(['양말: 내일 도착', '', '', '', '', '', '', '양말: 내일 도착', '', '', ''])
  })

  it('지표 칩: 1단계 모두 —, 2·3단계 보는 낱말만, 4단계부터 가장 센 연결, 7단계 "배가", 10단계 연결 수 28, 11단계 모두 —', () => {
    expect(chips(step(1).metrics)).toEqual([null, null, null])
    for (const n of [2, 3]) expect(chips(step(n).metrics), `step ${n}`).toEqual(['"그건"', null, null])
    for (const n of [4, 5, 6, 8, 9]) expect(chips(step(n).metrics), `step ${n}`).toEqual(['"그건"', '"양말을" 46%', null])
    expect(chips(step(4).metrics, 'en')).toEqual(['"them"', '"and socks" 44%', null])
    expect(chips(step(7).metrics)).toEqual(['"배가"', '"과일" 58%', null])
    expect(chips(step(7).metrics, 'en')).toEqual(['"case"', '"Phone" 60%', null])
    expect(chips(step(10).metrics)).toEqual(['"그건"', '"양말을" 46%', String(linkCount(7))])
    expect(chips(step(11).metrics)).toEqual([null, null, null])
  })

  it('낱말 줄: 1단계 점선 자리, 2단계 보는 낱말, 3단계 같은 굵기, 4·5·9단계 세기, 6·10단계 모두 보기, 8·11단계 가장 센 연결 하나', () => {
    expect(rowOf(step(1).scene)!.ghost).toBe(true)
    expect(rowOf(step(2).scene)).toMatchObject({ focus: { ko: 5, en: 6 } })
    expect(rowOf(step(2).scene)!.look).toBeUndefined()
    expect(rowOf(step(3).scene)!.look).toBe('even')
    for (const n of [4, 5, 9]) expect(rowOf(step(n).scene), `step ${n}`).toMatchObject({ look: 'strength', strengths: { ko: strengthsOf({ id: 'them', lang: 'ko' }) } })
    expect(rowOf(step(6).scene)).toMatchObject({ all: true, numbers: false, look: 'strength' })
    expect(rowOf(step(10).scene)).toMatchObject({ all: true })
    expect(rowOf(step(10).scene)!.look).toBeUndefined()
    for (const n of [8, 11]) expect(rowOf(step(n).scene)!.links, `step ${n}`).toEqual({ ko: [1], en: [2] })
    // 7단계: 두 줄, 보는 낱말은 "배가" / "case."
    const a = rowOf(step(7).scene, 'rowA')!
    const b = rowOf(step(7).scene, 'rowB')!
    expect(a.words).toEqual(CONTEXT_ROWS.a.words)
    expect(b.words).toEqual(CONTEXT_ROWS.b.words)
    expect(rowOf(step(7).scene)).toBeUndefined()
  })

  it('5단계 지도: 섞은 점은 "그건"의 처음 자리에서 미끄러져 오고, 처음 자리는 옅게 이름 없이, 가까운 낱말은 양말', () => {
    const m = step(5).scene.entities.map as MapEntity
    const mixed = m.dots.find((d) => d.id === m.focus)!
    expect(mixed.from).toEqual(MIXED_FROM)
    expect(mixed.label).toEqual({ ko: '그건 · 섞은 뒤', en: 'them · mixed' })
    expect(m.faint).toEqual(['them'])
    expect(m.near).toEqual(['socks'])
    for (const lang of LANGS) {
      const [first] = mixedNearest({ lang, count: 1 })
      expect(first.id).toBe('socks')
      const line = m.lines![0]
      expect(typeof line.text === 'string' ? line.text : line.text[lang]).toBe(first.d.toFixed(1))
    }
    expect(mixedNearest({ lang: 'ko', count: 1 })[0].d).toBe(0.5)
    // 5단계에는 지도와 낱말 줄만(띠·모델 없이)
    expect(Object.keys(step(5).scene.entities).sort()).toEqual(['map', 'row'])
  })

  it('5단계 지도의 이름은 모든 크기·언어에서 제 점에 가장 가깝고(옅은 처음 자리까지 포함해 다른 점은 2px 넘게 더 멀다), 어느 점도 덮지 않는다', () => {
    // 브라우저의 글자 상자는 어림보다 0.5px쯤 불리하다 — 2px을 지키면 화면에서도 1.5px 넘게 남는다(320 화면에서 잼)
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      for (const lang of LANGS) {
        const m = Object.values(layoutScene({ scene: step(5).scene, lang, width, height, fit }).things).find((t) => t.map)!.map!
        for (const d of m.dots) {
          if (d.bare) continue
          const ink = labelInk(d.label)
          const own = boxToPoint(ink, d.c)
          for (const o of m.dots) if (o !== d && boxToPoint(ink, o.c) < own + 2) bad.push(`${width} ${lang} ${d.id}: ${o.id}가 더 가깝다`)
          for (const o of m.dots) if (boxesOverlap(ink, { x: o.c.x - o.rx, y: o.c.y - o.ry, w: o.rx * 2, h: o.ry * 2 })) bad.push(`${width} ${lang} ${d.id}: ${o.id} 점을 덮는다`)
        }
      }
    }
    expect(bad).toEqual([])
  }, SLOW)

  it('9단계 만져 보기: 그건 · 왔어요 · 운동화만 · 언제 와요?(기본 그건). 줄·칩·알리는 글이 함께 바뀐다', () => {
    expect([...FOCUS_IDS]).toEqual(['them', 'came', 'only', 'when'])
    expect(step(9).control).toMatchObject({ type: 'choice', id: 'focus', initial: 'them' })
    expect(JSON.stringify(step(9).scene)).toBe(JSON.stringify(view('them').scene))
    for (const id of FOCUS_IDS) {
      const v = view(id)
      const r = rowOf(v.scene)!
      for (const lang of LANGS) {
        expect((r.focus as { ko: number; en: number })[lang]).toBe(focusIndex({ id, lang }))
        const st = strongestOf({ id, lang })
        expect(chips(v.metrics, lang)[1]).toBe(`"${ROW_6[lang][st.index].replace(/[,.?]+$/, '')}" ${st.pct}%`)
        for (const pct of strengthsOf({ id, lang })) expect(v.announce![lang]).toContain(`${pct}%`)
      }
    }
    expect(view('them').announce!.ko).toBe('"그건"에서 가는 연결: 운동화랑 9% · 양말을 46% · 주문했는데 7% · 운동화만 18% · 왔어요 14% · 그건 6% · 가장 센 연결: 양말을 46%')
    expect(view('only').announce!.en).toContain(' · Strongest link: sneakers 48%')
    // 고르는 이름·칩·알리는 글이 같은 낱말을 쓴다("only the sneakers"와 "but only the sneakers"가 섞이지 않게, "언제 와요?"와 "언제 와요"가 섞이지 않게)
    const c = step(9).control as { options: { value: string; label: { ko: string; en: string } }[] }
    for (const o of c.options)
      for (const lang of LANGS) {
        expect(chips(view(o.value).metrics, lang)[0]).toBe(`"${o.label[lang]}"`)
        expect(view(o.value).announce![lang]).toContain(`"${o.label[lang]}"`)
        expect(bodyOf(9, lang)).toContain(`"${o.label[lang]}`)
      }
    expect(c.options.map((o) => o.label.ko)).toEqual(['그건', '왔어요', '운동화만', '언제 와요'])
    expect(c.options.map((o) => o.label.en)).toEqual(['them', 'came', 'but only the sneakers', 'When do I get'])
  })

  it('본문의 수는 계산과 같다: 4단계 세기, 5단계 거리, 7단계 두 줄의 세기, 9단계 고르기, 10·11단계 연결 수', () => {
    expect(bodyOf(4)).toContain('"양말을"(46%)')
    expect(bodyOf(4)).toContain('"운동화만"(18%)이에요')
    expect(bodyOf(4, 'en')).toContain('"and socks" (44%)')
    expect(bodyOf(5)).toContain(`${mixedNearest({ lang: 'ko', count: 1 })[0].d}만큼`)
    expect(bodyOf(7)).toContain('58%')
    expect(bodyOf(7)).toContain('62%')
    expect(bodyOf(9)).toContain('52%')
    for (const n of ['28', '105', '406', '342,378']) expect(bodyOf(10)).toContain(n)
    expect(bodyOf(11)).toContain('342,378')
    expect(bodyOf(11, 'en')).toContain('an 827-token')
  })

  it('계산에서 온 수 바로 뒤에 받침 따라 바뀌는 조사가 없다', () => {
    const texts = [
      ...lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => plain(t.ko))),
      ...FOCUS_IDS.map((c) => view(c).announce!.ko),
    ]
    const bad = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(bad).toEqual([])
  })

  it('대조는 둘까지(3단계 앞·뒤, 4단계 가까움·세기), 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    // "X 하지 않고 Y", "X만 하지 않아요", "X지는 않아요", "doesn't …. It …" 같은 맞대는 문장도 센다
    const ko = prose('ko').flatMap((t) => t.match(/뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|, not |지 않고|만 하지 않|지는 않|지 않거든|똑같이 보지 않/g) ?? [])
    expect(ko).toEqual(['지 않거든', '지는 않'])
    const en = prose('en').flatMap(
      (t) => t.match(/, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|never at|doesn't make|doesn't look at every/g) ?? [],
    )
    expect(en).toEqual(['never at', "doesn't make"])
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b/i)
  })

  it('"누구나" 본문에 개발자 낱말이 없고, 한국어 본문에 로마자가 없다', () => {
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/벡터|임베딩|좌표|차원|어텐션|쿼리|소프트맥스|ID/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of prose('en')) expect(t, t).not.toMatch(/vector|embedding|coordinate|dimension|attention|query|softmax|\bID\b/i)
  })

  it('4단계: 그림은 질문 안의 연결만 그리고 세기는 질문 안의 몫이라고 밝힌다. 8단계도 같은 말로 답의 토큰이 받는 글 전체를 본다고 쓴다', () => {
    expect(bodyOf(4)).toContain(`쇼핑몰 안내와 주문 내역의 토큰 ${SIZE_6.notes + SIZE_6.orders}개도 모두 봐요`)
    expect(bodyOf(4)).toContain('세기는 질문 안에서 나눈 몫이에요')
    expect(bodyOf(4, 'en')).toContain(`also looks at all ${SIZE_6.notes + SIZE_6.orders} tokens of the shop notes and order history`)
    expect(bodyOf(4, 'en')).toContain('shares within the question')
    expect(bodyOf(8)).toContain('질문의 낱말처럼 답의 토큰도')
    expect(bodyOf(8, 'en')).toContain('Like the words of the question, each token of the answer')
  })

  it('8단계: 주문 내역의 표시를 가장 센 칸과 같은 강조 색으로(그 단계만)', () => {
    const accent = lesson().steps.map((s) => (s.scene.entities.window as StripEntity | undefined)?.segments.some((x) => x.markAccent) ?? false)
    expect(accent).toEqual([false, false, false, false, false, false, false, true, false, false, false])
  })

  it('7·10·11단계에는 모델이 없다(낱말 줄이 그림의 주인공). 7단계 두 줄은 넓은 배치에서 나란히 선다', () => {
    for (const n of [7, 10, 11]) expect(step(n).scene.entities.model, `step ${n}`).toBeUndefined()
    const fit = fitAt(822, 522)
    const l = layoutScene({ scene: step(7).scene, lang: 'ko', width: 822, height: 522, fit })
    const a = l.things.rowA.row!.cells
    const b = l.things.rowB.row!.cells
    // 같은 높이(첫 칸의 y가 칸 사이 하나보다 덜 어긋난다), 둘째 줄이 오른쪽
    expect(Math.abs(a[0].c.y - b[0].c.y)).toBeLessThan(a[1].c.y - a[0].c.y)
    expect(b[0].c.x).toBeGreaterThan(a[0].c.x)
  })

  it('5단계 지도: 섞은 점에서 섞인 낱말마다 당기는 선(한국어 넷, 영어 다섯), 가장 센 것은 양말', () => {
    const fit = fitAt(822, 522)
    for (const lang of LANGS) {
      const m = Object.values(layoutScene({ scene: step(5).scene, lang, width: 822, height: 522, fit }).things).find((t) => t.map)!.map!
      expect(m.pulls.map((p) => [p.to, p.pct]), lang).toEqual(mixedPulls(lang).map((p) => [p.id, p.pct]))
      expect(m.pulls.filter((p) => p.strong).map((p) => p.to)).toEqual(['socks'])
      // 거리 선은 양말로 가는 당기는 선과 같은 두 점이라 긋지 않고, 거리 글자는 양말 이름 뒤에 남는다
      expect(m.lines).toEqual([])
      expect(m.dots.find((d) => d.id === 'socks')!.dist).toBe(mixedNearest({ lang, count: 1 })[0].d.toFixed(1))
    }
    expect(mixedPulls('ko')).toHaveLength(4)
    expect(mixedPulls('en')).toHaveLength(5)
  })

  it('8단계: 알아들은 까닭 "가운데 하나". 모델은 매기고 챗봇이 뽑는다', () => {
    expect(bodyOf(8)).toContain('까닭 가운데 하나')
    expect(bodyOf(8, 'en')).toContain('one of the reasons')
    expect(bodyOf(11)).toContain('까닭 가운데 하나')
    expect(bodyOf(11, 'en')).toContain('one reason')
    for (const t of prose('ko'))
      for (const sentence of t.split(/(?<=요\.)\s/)) expect(/모델(이|은|는)/.test(sentence) && /뽑(아요|았|고|는다|을)/.test(sentence), sentence).toBe(false)
  })

  it('5강 마지막 콜아웃이 6강을, 6강 마지막 콜아웃이 "층을 쌓으면"을 가리킨다', () => {
    const l5 = lessons.find((l) => l.id === 'words-as-numbers')!
    expect(l5.steps[10].callout!.text.ko).toContain(lesson().title.ko)
    expect(l5.steps[10].callout!.text.en).toContain(lesson().title.en)
    expect(step(11).callout).toMatchObject({ kind: 'next' })
    expect(step(11).callout!.text.ko).toContain('층을 쌓으면')
  })

  it('맞춤: 넓은 배치 822·662에서 0.74 이상, 좁은 배치 584·356에서 0.62, 326에서 0.60, 294에서 0.54 이상(레슨 전체에서 크기마다 하나)', () => {
    const want: [number, number, number][] = [[822, 522, 0.74], [662, 520, 0.74], [584, 600, 0.62], [356, 600, 0.62], [326, 640, 0.6], [294, 640, 0.54]]
    for (const [w, h, k] of want) {
      const fit = fitAt(w, h)
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k)
    }
  })
})

describe('7강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'stacking-layers')!
  const step = (n: number) => lesson().steps[n - 1]
  const view = (v: number) => step(9).view!(v)
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const chips = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    ['layers', 'correct', 'speed'].map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } } | null>)[id]
      return v ? v.value[lang] : null
    })
  const stackOf = (scene: Scene, id: string) => scene.entities[id] as StackEntity | undefined
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const fitAt = (width: number, height: number) => fitScenes({ scenes: lessonScenes(lesson()), width, height })

  it('단계 꼬리표(글쓰기 안내 7.8절): 1 문제 · 2 준비 · 3~7 원리 · 8 해결 · 9 원리 · 10 맞바꿈 · 11 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'insight', 'insight', 'insight', 'insight', 'solution', 'insight', 'tradeoff', 'recap'])
  })

  it('설계 3절의 수: 띠 800 · 6 · 14 = 820, 모델 셋의 층 수·목록 길이·맞힌 비율·속도, 숫자 수 = 12 × 층 수 × 목록 길이²', () => {
    expect(SIZE_7).toEqual({ notes: 800, date: 6, question: 14 })
    expect(TOTAL_7).toBe(820)
    expect(MODEL_IDS.map((id) => [MODELS[id].layers, MODELS[id].width, MODELS[id].correct, MODELS[id].speed])).toEqual([
      [12, 768, 24, 150],
      [32, 4096, 71, 80],
      [80, 8192, 93, 50],
    ])
    for (const id of MODEL_IDS) expect(numbersOf(id)).toBe(12 * MODELS[id].layers * MODELS[id].width ** 2)
    expect(ASK_7.ko).toBe('11월 28일에 받은 운동화, 오늘 반품할 수 있나요?')
    expect(ANSWER_7.ko).toBe('네, 받은 지 5일이라 12월 5일까지 반품할 수 있어요.')
    expect(WRONG_7.ko).toBe('아니요, 반품 기간이 지났어요.')
    // 첫 토큰 후보: 큰 모델은 "네"가 1등, 작은 모델은 틀린 답의 첫 토큰 "아니요"가 1등
    expect(firstOf('big').map((c) => [c.label.ko, c.pct])).toEqual([['네', 88], ['아니요', 9], ['음', 3]])
    expect(firstOf('small').map((c) => [c.label.ko, c.pct, !!c.wrong])).toEqual([['아니요', 52, true], ['네', 40, false], ['음', 8, false]])
    for (const id of MODEL_IDS) expect(firstOf(id).reduce((a, c) => a + c.pct, 0), id).toBe(100)
  })

  it('띠 제목은 820토큰, "환불·교환: 7일"·"오늘: 12월 3일" 표시는 1단계만', () => {
    const strips = lesson().steps.map((s) => s.scene.entities.window as StripEntity | undefined)
    for (const w of strips) if (w) expect(w.title).toEqual({ ko: '모델이 받는 글 · 820토큰', en: 'Model input · 820 tokens' })
    const marks = strips.map((w) => w?.segments.filter((x) => x.mark).map((x) => x.mark!.ko).join() ?? '')
    expect(marks).toEqual(['환불·교환: 7일,오늘: 12월 3일', '', '', '', '', '', '', '', '', '', ''])
    // 띠는 1·2·8단계에만
    expect(strips.map((w) => !!w)).toEqual([true, true, false, false, false, false, false, true, false, false, false])
  })

  it('지표 칩: 1·11단계 모두 —, 2~6·8단계 층 수 80, 7단계 12, 9단계 셋 다, 10단계 쉬운 질문의 맞힌 비율', () => {
    for (const n of [1, 11]) expect(chips(step(n).metrics), `step ${n}`).toEqual([null, null, null])
    for (const n of [2, 3, 4, 5, 6, 8]) expect(chips(step(n).metrics), `step ${n}`).toEqual(['80', null, null])
    expect(chips(step(7).metrics)).toEqual(['12', null, null])
    expect(chips(step(9).metrics)).toEqual(['80', '93%', '초당 50토큰'])
    expect(chips(step(9).metrics, 'en')).toEqual(['80', '93%', '50 tokens/s'])
    expect(chips(step(10).metrics)).toEqual(['80', '99%', '초당 50토큰'])
  })

  it('층 더미: 큰 모델은 1~6·8~11단계, 작은 모델은 1·7·10·11단계(1단계는 넓은 배치에만), 3단계 꺼낸 판 40층, 5·7단계 괄호 셋', () => {
    expect(lesson().steps.map((s) => !!stackOf(s.scene, 'big'))).toEqual([true, true, true, true, true, true, false, true, true, true, true])
    expect(lesson().steps.map((s) => !!stackOf(s.scene, 'small'))).toEqual([true, false, false, false, false, false, true, false, false, true, true])
    expect(stackOf(step(1).scene, 'small')!.only).toBe('wide')
    expect(step(1).scene.entities.ask!.only).toBe('wide')
    expect(step(8).scene.entities.ask!.only).toBe('wide')
    expect(stackOf(step(3).scene, 'big')!.pick).toBe(40)
    expect(stackOf(step(2).scene, 'big')!.build).toBe(true)
    for (const [n, id] of [[5, 'big'], [7, 'small']] as const) {
      const groups = stackOf(step(n).scene, id)!.groups!
      expect(groups.map((g) => [g.from, g.to]), `step ${n}`).toEqual(groupsOf(id).map((g) => [g.from, g.to]))
      expect(groups.filter((g) => g.active).map((g) => g.from), `step ${n}`).toEqual([groupsOf(id)[1].from])
    }
    // 묶음은 맨 아래부터 맨 위까지 빈틈없이 이어진다
    for (const id of ['small', 'big'] as const) {
      const g = groupsOf(id)
      expect(g[0].from).toBe(1)
      expect(g[2].to).toBe(MODELS[id].layers)
      expect([g[1].from, g[2].from]).toEqual([g[0].to + 1, g[1].to + 1])
    }
  })

  it('표 "?" 토큰이 모은 것: 5단계 큰 모델, 7단계 작은 모델. 7단계 후보 막대의 1등(틀린 답)만 빨강', () => {
    const rows = (n: number) => (step(n).scene.entities.panel as PanelEntity).lines.map((l) => l.value.ko)
    expect(rows(5)).toEqual(['낱말 묶기', '이어 붙이기', '답 준비'])
    expect(rows(7)).toEqual(['낱말 묶기', '일부만 잇기', '흔한 답'])
    expect(rows(5)).toEqual(Object.values(GATHER.big).map((g) => g.word.ko))
    const bars = step(7).scene.entities.bars as BarsEntity
    expect(bars.items.map((x) => [x.label.ko, x.tone ?? ''])).toEqual([['아니요', 'bad'], ['네', ''], ['음', '']])
    expect((step(6).scene.entities.bars as BarsEntity).items.some((x) => x.tone === 'bad')).toBe(false)
  })

  it('8단계: 큰 모델이 고객의 휴대폰으로 답을 다시 쓴다(말풍선은 흐름을 따라 자란다)', () => {
    const s = step(8).scene
    expect(s.links.write).toMatchObject({ from: 'big', to: 'phone' })
    expect(s.links.read).toMatchObject({ from: 'window', to: 'big' })
    expect((s.entities.answerBig as BubbleEntity).live).toEqual({ flow: 'write', from: 0 })
    expect(s.flows.map((f) => f.id)).toContain('write')
    // 휴대폰은 8단계에만 나온다(1단계에는 하는 일이 없다)
    expect(lesson().steps.map((x) => !!x.scene.entities.phone)).toEqual([false, false, false, false, false, false, false, true, false, false, false])
  })

  it('9단계 만져 보기: 층 수 12 · 32 · 80(기본 80). 칩·모델 카드·후보 막대·알리는 글이 같은 모델의 값을 쓴다', () => {
    expect(step(9).control).toMatchObject({ type: 'slider', id: 'layers', min: 1, max: 3, step: 1, initial: 3 })
    expect(JSON.stringify(step(9).scene)).toBe(JSON.stringify(view(3).scene))
    MODEL_IDS.forEach((id, i) => {
      const v = view(i + 1)
      const m = MODELS[id]
      expect(chips(v.metrics), id).toEqual([String(m.layers), `${m.correct}%`, `초당 ${m.speed}토큰`])
      expect(stackOf(v.scene, 'big')!.layers, id).toBe(m.layers)
      const card = v.scene.entities.card as PanelEntity
      expect(card.lines[0].value.ko).toBe(fmt(m.width))
      expect(card.lines[1].value.ko).toBe(`${numbersText(id).ko} 개`)
      expect(card.lines[2].value.ko).toBe(`${computeText(id).ko} 번`)
      const bars = v.scene.entities.bars as BarsEntity
      expect(bars.items.map((x) => x.label.ko)).toEqual(firstOf(id).map((c) => c.label.ko))
      for (const lang of LANGS) {
        expect(v.announce![lang]).toContain(`${m.correct}%`)
        expect(v.announce![lang]).toContain(String(m.layers))
        expect(v.announce![lang]).toContain(`"${firstOf(id)[0].label[lang]}" ${firstOf(id)[0].pct}%`)
      }
    })
    expect(view(1).announce!.ko).toBe(`작은 모델: 층 수 12 · 맞힌 비율 24% · 쓰는 속도 초당 150토큰 · 숫자 수 ${numbersText('small').ko} 개 · 첫 후보 "아니요" 52%(틀린 답)`)
    expect((step(9).control as { format: (v: number) => { ko: string; en: string } }).format(1)).toEqual({ ko: '12층 · 작은 모델', en: '12 layers · small model' })
    // 작은 모델만 맞힌 비율이 나빠진 값
    expect(view(1).metrics.correct?.tone).toBe('bad')
    expect(view(2).metrics.correct?.tone).toBeUndefined()
    expect(view(3).metrics.correct?.tone).toBeUndefined()
  })

  it('10단계: 두 기둥의 점은 쓰는 속도에 맞춰 오른다(작은 모델이 세 배 빠르다), 쉬운 질문의 답은 두 모델이 같다', () => {
    const s = step(10).scene
    const small = stackOf(s, 'small')!.climb!
    const big = stackOf(s, 'big')!.climb!
    expect(big.seconds / small.seconds).toBeCloseTo(MODELS.small.speed / MODELS.big.speed)
    expect(MODELS.small.speed / MODELS.big.speed).toBe(3)
    expect((s.entities.easyAsk as BubbleEntity).text).toEqual(EASY_ASK_7)
    expect((s.entities.answerSmall as BubbleEntity).text).toEqual(EASY_ANSWER_7)
    expect((s.entities.answerBig as BubbleEntity).text).toEqual(EASY_ANSWER_7)
  })

  it('본문의 수는 계산과 같다: 1단계 820, 5·7단계 묶음 범위, 6·7단계 후보, 9단계 숫자 수, 10단계 계산·속도, 11단계', () => {
    expect(bodyOf(1)).toContain('820토큰')
    expect(bodyOf(1, 'en')).toContain('820 tokens')
    for (const g of groupsOf('big')) expect(bodyOf(5)).toContain(`(${g.from}–${g.to}층)`)
    for (const g of groupsOf('small')) expect(bodyOf(7)).toContain(`(${g.from}–${g.to}층)`)
    expect(bodyOf(6)).toContain('"네" 토큰에 88%')
    expect(bodyOf(6, 'en')).toContain('the "Yes" token 88%')
    expect(bodyOf(7)).toContain('"아니요" 토큰에 52%')
    expect(bodyOf(9)).toContain(`작은 모델은 ${numbersText('small').ko} 개, 큰 모델은 ${numbersText('big').ko} 개`)
    expect(bodyOf(9)).toContain('24%, 71%, 93%')
    expect(bodyOf(10)).toContain(`큰 모델은 ${computeText('big').ko} 번`)
    expect(bodyOf(10)).toContain('초당 150토큰')
    expect(bodyOf(10)).toContain('97%')
    expect(bodyOf(11)).toContain('24%')
    expect(step(11).callout!.text.ko).toContain(`${numbersText('big').ko} 개`)
  })

  it('계산에서 온 수 바로 뒤에 받침 따라 바뀌는 조사가 없다', () => {
    const texts = [
      ...lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => plain(t.ko))),
      ...[1, 2, 3].map((v) => view(v).announce!.ko),
    ]
    const bad = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(bad).toEqual([])
  })

  it('대조는 둘까지, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    const ko = prose('ko').flatMap((t) => t.match(/뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|, not |지 않고|만 하지 않|지는 않|만이 아니|지 않거든/g) ?? [])
    // 7단계 "층 수만이 아니에요" 하나(설계 6절: 두 번까지)
    expect(ko).toEqual(['만이 아니'])
    const en = prose('en').flatMap((t) => t.match(/, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|never at|doesn't make/g) ?? [])
    expect(en).toEqual(["isn't the only"])
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b/i)
  })

  it('"누구나" 본문에 개발자 낱말이 없고, 한국어 본문에 로마자가 없다', () => {
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/트랜스포머|블록|어텐션|피드포워드|임베딩|벡터|파라미터|잔차|정규화|로짓|소프트맥스|캐시|GPU/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of prose('en')) expect(t, t).not.toMatch(/transformer|\bblock|attention|feed-forward|embedding|vector|parameter|residual|logit|softmax|cache|GPU|MLP|d_model/i)
  })

  it('"모델이 받는 글"은 줄이지 않고 쓴다(영어는 "model input")', () => {
    for (const t of prose('ko')) expect(t.replace(/모델이 받는 글/g, ''), t).not.toMatch(/받는 글/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bthe input\b|\bprompt\b/i)
    expect(bodyOf(1)).toContain('모델이 받는 글')
    expect(bodyOf(1, 'en')).toContain('model input')
  })

  it('8·11단계: 맞힌 까닭 "가운데 하나". 모델은 매기고 챗봇이 뽑는다', () => {
    expect(bodyOf(8)).toContain('까닭 가운데 하나')
    expect(bodyOf(8, 'en')).toContain('one of the reasons')
    expect(bodyOf(11)).toContain('까닭 가운데 하나')
    expect(bodyOf(11, 'en')).toContain('One reason')
    for (const t of prose('ko'))
      for (const sentence of t.split(/(?<=요\.)\s/)) expect(/모델(이|은|는)/.test(sentence) && /뽑(아요|았|고|는다|을)/.test(sentence), sentence).toBe(false)
    expect(bodyOf(8)).toContain('챗봇이 하나씩 뽑아')
    expect(bodyOf(6)).toContain('챗봇이 후보 하나를 뽑아')
  })

  it('6강 마지막 콜아웃이 7강을, 7강 마지막 콜아웃이 "어디서 배웠나"를 가리킨다', () => {
    const l6 = lessons.find((l) => l.id === 'looking-around')!
    expect(l6.steps[10].callout!.text.ko).toContain(lesson().title.ko)
    expect(step(11).callout).toMatchObject({ kind: 'next' })
    expect(step(11).callout!.text.ko).toContain('어디서 배웠나')
    expect(step(11).callout!.text.en).toContain('Where it learned')
  })

  it('8단계: 답은 맨 위 층을 지나 나온다 — 두 배치 모두 답 선이 지붕에서 다리 선으로 건너간다', () => {
    const write = step(8).scene.links.write!
    expect(write.fromAnchor).toEqual({ roof: 0.5 })
    expect(write.over).toBe(0)
    for (const [w, h] of [[822, 522], [356, 600]] as const) {
      const fit = fitAt(w, h)
      const l = layoutScene({ scene: step(8).scene, lang: 'ko', width: w, height: h, fit })
      const big = l.things.big.outlines.flat()
      const top = Math.min(...big.map((p) => p.y))
      // 선의 첫 점이 기둥의 윗부분(위 판)에 있다 — 바닥 쪽이 아니다
      expect(l.links.write.pts[0].y, `${w}`).toBeLessThan(top + 60)
    }
  })

  it('1·10단계 좁은 배치: 답 말풍선은 제 모델과 짝지어 선다(1단계 큰 모델의 답이 위, 10단계 작은 모델의 답이 작은 더미 쪽)', () => {
    for (const [w, h] of [[356, 600], [584, 600], [294, 640]] as const) {
      const fit = fitAt(w, h)
      for (const lang of LANGS) {
        const one = layoutScene({ scene: step(1).scene, lang, width: w, height: h, fit })
        const box = (l: SceneLayout, id: string) => l.cards[id].box
        expect(box(one, 'answerBig').y, `${w} ${lang}`).toBeLessThan(box(one, 'answerSmall').y)
        const ten = layoutScene({ scene: step(10).scene, lang, width: w, height: h, fit })
        const cx = (b: Box) => b.x + b.w / 2
        const stackX = (id: string) => {
          const xs = ten.things[id].outlines.flat().map((p) => p.x)
          return (Math.min(...xs) + Math.max(...xs)) / 2
        }
        expect(stackX('small') > stackX('big'), `${w} ${lang}`).toBe(cx(box(ten, 'answerSmall')) > cx(box(ten, 'answerBig')))
      }
    }
  })

  it('10단계 답 말풍선 이름은 수와 단위 사이에서 줄이 바뀌지 않는다', () => {
    for (const id of ['answerSmall', 'answerBig']) {
      const name = (step(10).scene.entities[id] as BubbleEntity).name!
      for (const lang of LANGS) {
        expect(name[lang]).toMatch(/\u00a0/)
        const m = measureBubble({ entity: step(10).scene.entities[id] as BubbleEntity, lang, mode: 'tall', maxWidth: 400 })
        for (const line of m.nameLines) expect(line, `${id} ${lang}`).not.toMatch(/^(tokens|토큰)|(초당|\d)$/)
      }
    }
  })

  it('6단계: 후보 막대는 점이 맨 위에 닿을 때 들어오므로 넓은 배치에서 기둥 꼭대기 높이에 선다', () => {
    const fit = fitAt(822, 522)
    const l = layoutScene({ scene: step(6).scene, lang: 'ko', width: 822, height: 522, fit })
    const ys = l.things.big.outlines.flat().map((p) => p.y)
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)]
    const bars = l.cards.bars.box
    expect(bars.y).toBeLessThan(top + (bottom - top) / 3)
  })

  it('글: 바뀐 것에 겹친 따옴표가 없고, 영어 본문은 "tokens/s"를 쓰지 않으며, 맞힌 비율에 개수를 섞지 않는다', () => {
    for (const s of lesson().steps) for (const c of s.changes ?? []) for (const lang of LANGS) expect(c[lang], c[lang]).not.toMatch(/""|"'|'"\?"'/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/tokens\/s/)
    for (const t of prose('ko')) expect(t, t).not.toMatch(/100개 가운데/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/of 100|out of 100/)
    // 여는 말 "이번에는"과 "-지만"은 한 번씩까지(글쓰기 안내 2절 — 같은 꼴이 되풀이되지 않게)
    expect(prose('ko').join(' ').match(/이번에는/g) ?? []).toHaveLength(1)
    expect(prose('ko').join(' ').match(/지만/g) ?? []).toHaveLength(1)
  })

  it('10단계는 점이 맨 위에 닿는 시간으로 견주고, 한 층의 계산은 한꺼번에 한다고 말한다', () => {
    expect(bodyOf(10)).toContain('맨 위에 닿는 시간')
    expect(bodyOf(10)).toContain('한꺼번에')
    expect(bodyOf(10)).toContain('말풍선의 이름')
    expect(bodyOf(10, 'en')).toContain('reach the top')
    expect(bodyOf(10, 'en')).toContain('all at once')
    expect(bodyOf(10)).not.toMatch(/빠르기/)
  })

  it('11단계 끝에서 1단계 운영자의 물음을 닫는다', () => {
    expect(bodyOf(11)).toContain('운영자는')
    expect(bodyOf(11)).toContain('영업시간')
    expect(bodyOf(11, 'en')).toContain('shop owner')
    expect(bodyOf(11, 'en')).toContain('store hours')
  })

  it('층 더미가 그림의 가장 큰 물건이다(큰 더미가 있는 단계, 넓은 배치 822 · 좁은 배치 356)', () => {
    for (const [w, h] of [[822, 522], [356, 600]] as const) {
      const fit = fitAt(w, h)
      lesson().steps.forEach((s, i) => {
        if (!stackOf(s.scene, 'big')) return
        const l = layoutScene({ scene: s.scene, lang: 'ko', width: w, height: h, fit })
        const area = (id: string) => {
          const pts = l.things[id].outlines.flat()
          const xs = pts.map((p) => p.x)
          const ys = pts.map((p) => p.y)
          return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))
        }
        for (const id of Object.keys(l.things)) if (id !== 'big') expect(area('big'), `${w} step ${i + 1} big vs ${id}`).toBeGreaterThan(area(id))
      })
    }
  })

  it('맞춤: 넓은 배치 822·662에서 0.74 이상, 좁은 배치 584·356에서 0.62, 326에서 0.60, 294에서 0.54 이상(레슨 전체에서 크기마다 하나)', () => {
    const want: [number, number, number][] = [[822, 522, 0.74], [662, 520, 0.74], [584, 600, 0.62], [356, 600, 0.62], [326, 640, 0.6], [294, 640, 0.54]]
    for (const [w, h, k] of want) {
      const fit = fitAt(w, h)
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k)
    }
  })

  it('이름이 있는 선("한꺼번에 읽기")은 모든 배치·언어에서 이름이 그려진다', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          for (const [id, link] of Object.entries(scene.links)) if (link.label && !l.links[id]?.label) missing.push(`${width} ${lang} scene ${i} ${id}`)
        }
      })
    }
    expect(missing).toEqual([])
  }, SLOW)
})

// ── 글쓰기 점검(docs/writing.md 2·5절) ─────────────────────

describe('8강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'where-it-learned')!
  const step = (n: number) => lesson().steps[n - 1]
  const view = (v: number) => step(7).view!(v)
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const chips = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    ['read', 'error', 'until'].map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } } | null>)[id]
      return v ? v.value[lang] : null
    })
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const fitAt = (width: number, height: number) => fitScenes({ scenes: lessonScenes(lesson()), width, height })
  const pileOf = (scene: Scene) => scene.entities.pile as StackEntity | undefined
  const modelOf = (scene: Scene) => scene.entities.model as StackEntity
  const barsOf = (scene: Scene) => scene.entities.bars as BarsEntity
  const curveOf = (scene: Scene) => scene.entities.curve as CurveEntity

  it('단계 꼬리표: 1 문제 · 2 준비 · 3~8 원리 · 9 문제 · 10 해결 · 11 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'insight', 'insight', 'insight', 'insight', 'insight', 'problem', 'solution', 'recap'])
  })

  it('설계 3절의 수: 읽은 글 15조, 띠 812 · 842, 연습 문제, 후보 네 줄과 틀린 정도, 곡선', () => {
    expect(TEXT_READ).toBe(15e12)
    expect(readChip(TEXT_READ)).toEqual({ ko: '15조 토큰', en: '15T tokens' })
    expect(LEARNED.map((l) => readChip(readAt(l)))).toEqual([
      { ko: '0토큰', en: '0 tokens' },
      { ko: '1,500억 토큰', en: '150B tokens' },
      { ko: '1.5조 토큰', en: '1.5T tokens' },
      { ko: '15조 토큰', en: '15T tokens' },
    ])
    expect([STRIP_BEFORE, STRIP_AFTER]).toEqual([812, 842])
    expect(PRACTICE.words.ko).toEqual(['환불은', '받은 날부터', '7일'])
    expect(PRACTICE.answer).toEqual({ ko: '안에', en: 'days' })
    const rowOf = (at: Parameters<typeof candidatesAt>[0], lang: Lang) => candidatesAt(at).map((c) => `${c.label[lang]} ${c.pct[lang]}`).join(' · ')
    expect(LEARNED.map((l) => rowOf(l, 'ko'))).toEqual(['하늘 2 · 의자 2 · 달리 1 · 안에 1', '의 9 · 이 7 · 안에 5', '안에 31 · 이내 22 · 동안 12', '안에 62 · 이내 21 · 까지 9'])
    expect(LEARNED.map((l) => rowOf(l, 'en'))).toEqual(['banana 2 · chair 2 · ran 1 · days 1', 'the 9 · and 7 · days 5', 'days 34 · of 18 · weeks 9', 'days 71 · business 14 · of 5'])
    expect(rowOf('once', 'ko')).toBe('하늘 2 · 의자 2 · 안에 2 · 달리 1')
    expect(rowOf('once', 'en')).toBe('banana 2 · chair 2 · days 2 · ran 1')
    expect(LEARNED.map(errorAt)).toEqual([100, 45, 27, 18])
    expect(CURVE.map((p) => p.error)).toEqual([100, 45, 38, 32, 27, 23, 20, 18])
    expect(CURVE.map((p) => p.read)).toEqual([0, 1, 2, 5, 10, 20, 50, 100])
    // 7강의 큰 모델: 80층 · 약 644억 개
    expect(MODELS.big.layers).toBe(80)
    expect(numbersText('big').ko).toBe('약 644억')
  })

  it('지표 칩: 1·11단계 —, 2·3단계 읽은 글만, 4~8단계 읽은 글과 틀린 정도, 9·10단계 셋 다', () => {
    for (const n of [1, 11]) expect(chips(step(n).metrics), `step ${n}`).toEqual([null, null, null])
    for (const n of [2, 3]) expect(chips(step(n).metrics), `step ${n}`).toEqual(['15조 토큰', null, null])
    expect(chips(step(4).metrics)).toEqual(['0토큰', '100', null])
    expect(chips(step(5).metrics)).toEqual(['0토큰', '100', null])
    for (const n of [6, 7, 8]) expect(chips(step(n).metrics), `step ${n}`).toEqual(['15조 토큰', '18', null])
    for (const n of [9, 10]) expect(chips(step(n).metrics), `step ${n}`).toEqual(['15조 토큰', '18', '3월'])
    expect(chips(step(9).metrics, 'en')).toEqual(['15T tokens', '18', 'March'])
    // 틀린 정도 칩에는 나쁨 표시가 없다(높고 낮음은 본문과 곡선이 말한다 — 검토 2026-12-08)
    for (const n of [4, 5, 6, 7, 8, 9, 10]) expect(step(n).metrics.error?.tone, `step ${n}`).toBeUndefined()
  })

  it('물건: 글 더미는 2~9·11단계, 떨어진 낱장은 9단계만, 휴대폰은 10단계만, 띠는 1·10단계', () => {
    const has = (id: string) => lesson().steps.map((s) => !!s.scene.entities[id])
    expect(has('pile')).toEqual([false, true, true, true, true, true, true, true, true, false, true])
    expect(has('sheet')).toEqual([false, false, false, false, false, false, false, false, true, false, false])
    expect(has('phone')).toEqual([false, false, false, false, false, false, false, false, false, true, false])
    expect(has('window')).toEqual([true, false, false, false, false, false, false, false, false, true, false])
    expect(lesson().steps.every((s) => modelOf(s.scene).layers === 80)).toBe(true)
    expect((step(9).scene.entities.sheet as SheetEntity).label).toEqual({ ko: '12월 5일 공지', en: 'Dec 5 notice' })
    expect(pileOf(step(9).scene)!.label).toEqual({ ko: '3월까지의 글', en: 'Text until March' })
    expect(pileOf(step(2).scene)!.label).toEqual({ ko: '모은 글 · 15조 토큰', en: 'Text collected · 15T tokens' })
    expect(pileOf(step(2).scene)!.paper).toBe(true)
  })

  it('띠: 1단계 812토큰(표시 없음), 10단계 842토큰에 새 공지 30과 표시 "12월 19일 주문까지"', () => {
    const one = step(1).scene.entities.window as StripEntity
    const ten = step(10).scene.entities.window as StripEntity
    expect(one.segments.map((s) => [s.id, s.size])).toEqual([['notes', 800], ['question', 12]])
    expect(ten.segments.map((s) => [s.id, s.size])).toEqual([['notes', 800], ['notice', 30], ['question', 12]])
    expect(one.segments.some((s) => s.mark)).toBe(false)
    expect(ten.segments.find((s) => s.mark)!.mark).toEqual({ ko: '12월 19일 주문까지', en: 'Order by Dec 19' })
  })

  it('낱장의 강조(읽은 부분): 4·5단계 0장, 6·8·9·11단계 20장, 7단계는 배운 정도만큼(0 · 1 · 2 · 20장)', () => {
    expect(pileOf(step(4).scene)!.lit).toBe(0)
    expect(pileOf(step(5).scene)!.lit).toBe(0)
    for (const n of [6, 8, 9, 11]) expect(pileOf(step(n).scene)!.lit, `step ${n}`).toBe(SHEETS)
    expect([1, 2, 3, 4].map((v) => pileOf(view(v).scene)!.lit)).toEqual([0, 1, 2, 20])
    expect(SHEETS).toBe(20)
  })

  it('올라가기·고침: 3·4·6단계에 올라가기, 5·6단계에 고침(맨 위에서 맨 아래로)', () => {
    const climbs = lesson().steps.map((s) => !!modelOf(s.scene).climb)
    const fixes = lesson().steps.map((s) => !!modelOf(s.scene).fix)
    expect(climbs).toEqual([false, false, true, true, false, true, false, false, false, false, false])
    expect(fixes).toEqual([false, false, false, false, true, true, false, false, false, false, false])
    expect(lesson().legend).toEqual(['prompt', 'fix', 'token'])
    expect(lesson().legendNames!.fix).toEqual({ ko: '숫자를 고치는 신호', en: 'Fixing the numbers' })
  })

  it('후보 막대: 정답 줄은 강조, 정답보다 높은 1등(처음·1%)만 빨강. 한 번 고친 뒤는 정답이 1등과 같아 빨강이 없다', () => {
    const tones = (b: BarsEntity) => b.items.map((x) => [x.label.ko, x.tone ?? ''])
    expect(tones(barsOf(step(4).scene))).toEqual([['하늘', 'bad'], ['의자', 'bad'], ['달리', ''], ['안에', 'answer']])
    expect(tones(barsOf(step(5).scene))).toEqual([['하늘', ''], ['의자', ''], ['안에', 'answer'], ['달리', '']])
    expect(tones(barsOf(view(2).scene))).toEqual([['의', 'bad'], ['이', ''], ['안에', 'answer']])
    expect(tones(barsOf(view(3).scene))).toEqual([['안에', 'answer'], ['이내', ''], ['동안', '']])
    expect(tones(barsOf(step(6).scene))).toEqual([['안에', 'answer'], ['이내', ''], ['까지', '']])
    // 영어 막대 길이는 영어 값
    expect(barsOf(step(6).scene).items[0].pByLang).toEqual({ ko: 0.62, en: 0.71 })
  })

  it('7단계 만져 보기: 네 자리 0 · 1% · 10% · 100%(기본 100%). 칩·더미·곡선 점·막대·알리는 글이 같은 값을 쓴다', () => {
    expect(step(7).control).toMatchObject({ type: 'slider', id: 'learned', min: 1, max: 4, step: 1, initial: 4 })
    expect(JSON.stringify(step(7).scene)).toBe(JSON.stringify(view(4).scene))
    const format = (step(7).control as { format: (v: number) => { ko: string; en: string } }).format
    expect([1, 2, 3, 4].map((v) => format(v).ko)).toEqual(['처음 · 0토큰', '1% · 1,500억 토큰', '10% · 1.5조 토큰', '100% · 15조 토큰'])
    LEARNED.forEach((at, i) => {
      const v = view(i + 1)
      expect(chips(v.metrics), `${at}`).toEqual([readChip(readAt(at)).ko, String(errorAt(at)), null])
      expect(curveOf(v.scene).current, `${at}`).toBe(curveIndex(at))
      expect(curveOf(v.scene).value.ko).toBe(String(errorAt(at)))
      expect(barsOf(v.scene).items.map((x) => x.label.ko)).toEqual(candidatesAt(at).map((c) => c.label.ko))
      for (const lang of LANGS) expect(v.announce![lang]).toContain(String(errorAt(at)))
    })
    expect(view(1).announce!.ko).toBe('배운 정도 처음 · 0토큰: 틀린 정도 100 · 1등 후보 "하늘" 2% · 정답 "안에" 1%')
    expect(view(4).announce!.ko).toBe('배운 정도 100% · 15조 토큰: 틀린 정도 18 · 1등 후보 "안에" 62%(정답)')
    expect(view(4).announce!.en).toBe('100% · 15 trillion tokens learned: error 18 · top candidate "days" 71% (right answer)')
    expect(view(1).announce!.en).toBe('Start · 0 tokens learned: error 100 · top candidate "banana" 2% · right answer "days" 1%')
    for (const v of [1, 2, 3, 4]) expect(view(v).metrics.error?.tone, `view ${v}`).toBeUndefined()
  })

  it('곡선 카드: 6·7단계, 눈금은 만져 보기의 네 자리', () => {
    expect(lesson().steps.map((s) => !!s.scene.entities.curve)).toEqual([false, false, false, false, false, true, true, false, false, false, false])
    const c = curveOf(step(6).scene)
    expect(c.points).toEqual(CURVE.map((p) => p.error))
    expect(c.ticks!.map((t) => [t.at, t.text])).toEqual([[0, '0'], [1, '1%'], [4, '10%'], [7, '100%']])
    expect(c.current).toBe(7)
  })

  it('10단계: 띠 → 큰 모델 → 휴대폰, 맞는 답이 써진다', () => {
    const s = step(10).scene
    expect(s.links.input).toMatchObject({ from: 'window', to: 'model' })
    expect(s.links.write).toMatchObject({ from: 'model', to: 'phone' })
    expect((s.entities.answer2 as BubbleEntity).text).toEqual(SHIP_RIGHT)
    expect((s.entities.answer2 as BubbleEntity).live).toEqual({ flow: 'write', from: 0 })
    expect((step(9).scene.entities.answer2 as BubbleEntity).text).toEqual(SHIP_WRONG)
    expect((step(1).scene.entities.answer2 as BubbleEntity).text).toEqual(SHIP_WRONG)
  })

  it('본문의 수는 계산과 같다: 1단계 812, 2단계 약 15조, 7단계 틀린 정도, 10단계 842, 만드는 사람에게의 계산', () => {
    expect(bodyOf(1)).toContain('812토큰')
    expect(bodyOf(1, 'en')).toContain('812 tokens')
    expect(bodyOf(2)).toContain('약 15조 토큰')
    expect(bodyOf(2, 'en')).toContain('about 15 trillion tokens')
    expect(bodyOf(2)).toContain(`약 ${tokenAmount({ n: SHEET_TOKENS, lang: 'ko' })} 토큰`)
    expect(bodyOf(7)).toContain('100 · 45 · 27 · 18')
    expect(bodyOf(10)).toContain('842토큰')
    expect(bodyOf(10, 'en')).toContain('842 tokens')
    expect(bodyOf(11)).toContain('약 15조 토큰')
    expect(TOKENS_PER_NUMBER).toBe(Math.round(TEXT_READ / numbersOf('big')))
    expect(step(7).forBuilders!.ko).toContain(`약 ${TOKENS_PER_NUMBER} 토큰`)
    expect(sciText(TRAIN_COMPUTE)).toBe('5.8 × 10²⁴')
  })

  it('계산에서 온 수 바로 뒤에 받침 따라 바뀌는 조사가 없다', () => {
    const texts = [
      ...lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => plain(t.ko))),
      ...[1, 2, 3, 4].map((v) => view(v).announce!.ko),
    ]
    const bad = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(bad).toEqual([])
  })

  it('따옴표로 든 낱말 바로 뒤에 조사를 붙이지 않는다(낱말에 받침이 있는지에 따라 조사가 갈린다)', () => {
    const words = [...new Set([...LEARNED, 'once' as const].flatMap((at) => candidatesAt(at).map((c) => c.label.ko)).concat(PRACTICE.words.ko, [PRACTICE.answer.ko]))]
    const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const quoted = new RegExp(`"(${words.map(escape).join('|')})"[이가을를은는의와과로도만]`, 'g')
    const texts = lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])].map((t) => plain(t.ko)))
    const bad = texts.flatMap((t) => [...t.matchAll(quoted)].map((m) => t.slice(Math.max(0, m.index! - 8), m.index! + m[0].length + 4)))
    expect(bad).toEqual([])
    expect(bodyOf(6)).toContain('"안에" 토큰도, "이내" 토큰도')
  })

  it('9단계의 지난 레슨 날짜는 7강의 오늘 날짜와 같다', () => {
    const l7 = JSON.stringify(lessons.find((l) => l.id === 'stacking-layers')!.steps.map((s) => s.scene))
    expect(l7).toContain(DATES.lastLesson.ko)
    expect(bodyOf(9)).toContain(`(${DATES.lastLesson.ko})`)
  })

  it('대조는 둘까지, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    const ko = prose('ko').flatMap((t) => t.match(/뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|, not |지 않고|만 하지 않|지는 않|만이 아니|지 않거든/g) ?? [])
    expect(ko.length, ko.join()).toBeLessThanOrEqual(2)
    const en = prose('en').flatMap((t) => t.match(/, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|never at|doesn't make/g) ?? [])
    expect(en.length, en.join()).toBeLessThanOrEqual(2)
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b/i)
  })

  it('"누구나" 본문에 개발자 낱말이 없고, 한국어 본문에 로마자가 없다', () => {
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/트랜스포머|블록|어텐션|임베딩|벡터|파라미터|손실|학습률|경사|역전파|사전 학습|미세 조정|데이터셋|코퍼스|GPU/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of prose('en')) expect(t, t).not.toMatch(/transformer|\bblock|attention|embedding|vector|parameter|\bloss\b|learning rate|gradient|backprop|pretrain|fine-tun|dataset|corpus|GPU|\bRAG\b/i)
  })

  it('"모델이 받는 글"은 줄이지 않고 쓴다(영어는 "model input")', () => {
    for (const t of prose('ko')) expect(t.replace(/모델이 받는 글/g, ''), t).not.toMatch(/받는 글/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bthe input\b|\bprompt\b/i)
    expect(bodyOf(1)).toContain('모델이 받는 글')
    expect(bodyOf(1, 'en')).toContain('model input')
    expect(bodyOf(10)).toContain('모델이 받는 글')
  })

  it('까닭은 "가운데 하나"로 쓴다(8·9·11단계)', () => {
    for (const n of [8, 9, 11]) expect(bodyOf(n), `step ${n}`).toMatch(/가운데 하나/)
    for (const n of [8, 9, 11]) expect(bodyOf(n, 'en'), `step ${n}`).toMatch(/\b(one of the reasons|One reason|one reason)\b/)
  })

  it('만드는 사람에게 상자는 2~11단계에 하나씩(1단계는 물음만 연다 — 7강과 같다)', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true, true])
  })

  it('7강 마지막 콜아웃이 8강을, 8강 마지막 콜아웃이 "모델이 받는 글의 구조"를 가리킨다', () => {
    const l7 = lessons.find((l) => l.id === 'stacking-layers')!
    expect(l7.steps[10].callout!.text.ko).toContain(lesson().title.ko)
    expect(step(11).callout).toMatchObject({ kind: 'next' })
    expect(step(11).callout!.text.ko).toContain('모델이 받는 글의 구조')
    const next = ALL_LESSONS[ALL_LESSONS.findIndex((l) => l.id === 'where-it-learned') + 1]
    expect(step(11).callout!.text.ko).toContain(next.title.ko)
    expect(step(11).callout!.text.en).toContain(next.title.en)
  })

  it('이름이 있는 선(읽기 · 한꺼번에 읽기)은 모든 배치·언어에서 이름이 그려진다(10단계 한꺼번에 읽기는 326·294 무대에서 짧은 이름 "읽기")', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          for (const [id, link] of Object.entries(scene.links)) {
            if (!link.label) continue
            // 320·360 화면(326·294 무대)의 10단계는 띠와 기둥 사이 꺾은선이 짧아 "한꺼번에 읽기" 알약이 기둥·말풍선·띠 사이에 들지 않는다 — 짧은 이름 "읽기"
            const short = id === 'input' && (width === 326 || width === 294)
            const want = (short ? link.shortLabel! : link.label)[lang]
            if (l.links[id]?.label?.text !== want) missing.push(`${width} ${lang} scene ${i} ${id}: ${l.links[id]?.label?.text ?? '없음'} ≠ ${want}`)
          }
        }
      })
    }
    expect(missing).toEqual([])
    expect((step(10).scene.links.input as { shortLabel?: unknown }).shortLabel).toEqual({ ko: '읽기', en: 'read' })
  }, SLOW)

  it('맞춤: 넓은 배치 950 0.80 · 822 0.78 · 662 0.66 · 654 0.64, 좁은 배치 584 0.58 · 398 0.54 · 356 0.54 · 326 0.60 · 294 0.56 이상', () => {
    const want: [number, number, number][] = [
      [950, 560, 0.8],
      [822, 522, 0.78],
      [662, 520, 0.66],
      [654, 520, 0.64],
      [600, 520, 0.5],
      [584, 600, 0.58],
      [398, 600, 0.54],
      [356, 600, 0.54],
      [326, 640, 0.6],
      [294, 640, 0.56],
    ]
    for (const [w, h, k] of want) {
      const fit = fitAt(w, h)
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k - 1e-9)
    }
  })
})

describe('9강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'what-the-model-receives')!
  const step = (n: number) => lesson().steps[n - 1]
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const chips = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    ['setup', 'chat', 'kept'].map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } } | null>)[id]
      return v ? v.value[lang] : null
    })
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const fitAt = (width: number, height: number) => fitScenes({ scenes: lessonScenes(lesson()), width, height })
  const win = (n: number) => step(n).scene.entities.window as StripEntity
  const segOf = (n: number, id: string) => win(n).segments.find((s) => s.id === id)
  const bubbleOf = (n: number, id: string) => step(n).scene.entities[id] as BubbleEntity | undefined

  it('단계 꼬리표: 1 문제 · 2 준비 · 3~5 원리 · 6 문제 · 7 해결 · 8~9 원리 · 10 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'insight', 'insight', 'problem', 'solution', 'insight', 'insight', 'recap'])
  })

  it('설계 3절의 수: 칸마다의 토큰, 합 935 → 905, 설정 803 → 833, 대화 132 → 72, 지시 따름 12 → 19 / 20', () => {
    expect(ROLE_TOKENS).toEqual({ tag: 3, notes: 800, rule: 30, customer1: 10, chatbot1: 24, customer2: 26 })
    expect(ROLE_INPUT.before.map((part) => partTokens({ part }))).toEqual([803, 43, 27, 59, 3])
    expect(ROLE_INPUT.after.map((part) => partTokens({ part }))).toEqual([833, 13, 27, 29, 3])
    expect(TOTAL_9).toEqual({ plain: 920, before: 935, after: 905 })
    expect(SETUP_9).toEqual({ before: 803, after: 833 })
    expect(CHAT_9).toEqual({ before: 132, after: 72 })
    expect([ruleCount('before'), ruleCount('after'), TAG_COUNT]).toEqual([2, 1, 5])
    expect(RULES_KEPT).toEqual({ before: 12, after: 19, of: 20 })
    expect(SENTENCES).toEqual({ limit: 3, long: 14 })
    expect(LONG_ANSWER_TOKENS).toBe(190)
  })

  it('띠 제목의 합: 1·2단계 920(이름표를 아직 그리지 않는다), 3~6단계 935, 7~10단계 905 — 두 언어가 같다', () => {
    const totals = lesson().steps.map((_, i) => stripTotals({ entity: win(i + 1), lang: 'ko' }).used)
    expect(totals).toEqual([920, 920, 935, 935, 935, 935, 905, 905, 905, 905])
    lesson().steps.forEach((_, i) => expect(stripTotals({ entity: win(i + 1), lang: 'en' }).used).toBe(totals[i]))
  })

  it('띠의 칸: 1·2단계는 이름표 없이, 3단계부터 이름표 5개와 끝의 빈 챗봇 칸, 7단계부터 규칙은 설정 칸 끝에 하나', () => {
    const ids = (n: number) => win(n).segments.map((s) => s.id)
    expect(ids(1)).toEqual(['notes', 'rule', 'customer1', 'chatbot1', 'rule2', 'customer2'])
    expect(ids(3)).toEqual(['tag-setup', 'notes', 'tag-customer1', 'rule', 'customer1', 'tag-chatbot1', 'chatbot1', 'tag-customer2', 'rule2', 'customer2', 'tag-next', 'next'])
    expect(ids(7)).toEqual(['tag-setup', 'notes', 'rule', 'tag-customer1', 'customer1', 'tag-chatbot1', 'chatbot1', 'tag-customer2', 'customer2', 'tag-next', 'next'])
    for (const n of [3, 7]) {
      expect(win(n).segments.filter((s) => s.tag).map((s) => s.size), `step ${n}`).toEqual([3, 3, 3, 3, 3])
      expect(segOf(n, 'next')).toMatchObject({ empty: true, size: 0, role: 'model', legend: false })
    }
    expect(lesson().steps.every((s) => (s.scene.entities.window as StripEntity).tagged)).toBe(true)
    // 규칙 구간은 4강처럼 설정과 같은 역할의 옅은 면이다(고객 칸 안에서는 파랑 칸 안의 호박 조각)
    expect(segOf(3, 'rule')).toMatchObject({ role: 'system', tone: 'light' })
  })

  it('범례: 같은 이름의 구간을 묶는다(규칙 30×2 · 고객 36), 이름표는 맨 뒤 "3×5", 쇼핑몰 안내는 3단계부터 설정', () => {
    const rows = (n: number, lang: Lang = 'ko') => legendEntries({ entity: win(n), lang }).map((e) => `${e.label} ${e.value}`)
    expect(rows(1)).toEqual(['쇼핑몰 안내 800', '규칙 30×2', '고객 36', '챗봇 24'])
    expect(rows(3)).toEqual(['설정 800', '규칙 30×2', '고객 36', '챗봇 24', '이름표 3×5'])
    expect(rows(7)).toEqual(['설정 800', '규칙 30', '고객 36', '챗봇 24', '이름표 3×5'])
    expect(rows(7, 'en')).toEqual(['Setup 800', 'Rule 30', 'Customer 36', 'Chatbot 24', 'Tags 3×5'])
    expect(legendEntries({ entity: win(3), lang: 'ko' }).at(-1)!.swatch).toBe('tag')
  })

  it('지표 칩: 1·2·10단계 —, 3~5단계 설정·대화, 6단계 셋, 7~9단계 833·72·19. 좋아짐 표시는 앞 값이 있는 7단계의 지시 따름에만', () => {
    for (const n of [1, 2, 10]) expect(chips(step(n).metrics), `step ${n}`).toEqual([null, null, null])
    for (const n of [3, 4, 5]) expect(chips(step(n).metrics), `step ${n}`).toEqual(['803토큰', '132토큰', null])
    expect(chips(step(6).metrics)).toEqual(['803토큰', '132토큰', '12 / 20'])
    for (const n of [7, 8, 9]) expect(chips(step(n).metrics), `step ${n}`).toEqual(['833토큰', '72토큰', '19 / 20'])
    expect(chips(step(7).metrics, 'en')).toEqual(['833 tokens', '72 tokens', '19 / 20'])
    const tones = lesson().steps.map((s) => ['setup', 'chat', 'kept'].map((id) => s.metrics[id]?.tone ?? '').join(','))
    expect(tones).toEqual([',,', ',,', ',,', ',,', ',,', ',,', ',,good', ',,', ',,', ',,'])
  })

  it('쇼핑몰 안내 구간의 바닥 길이는 모든 단계·배치·언어에서 같다(이름표·빈 칸이 붙거나 규칙이 빠져도)', () => {
    for (const mode of ['wide', 'tall'] as const)
      for (const lang of LANGS)
        lesson().steps.forEach((_, i) => {
          const e = win(i + 1)
          // 띠 길이는 엔진이 anchor로 센다 — 레슨은 width를 주지 않는다
          expect(e.width, `step ${i + 1}`).toBeUndefined()
          const notes = thingGeom({ entity: e, mode, lang }).parts!.find((p) => p.id === 'notes')!
          expect(Math.abs(notes.x1 - notes.x0 - NOTES_LENGTH_9[mode]), `${mode} ${lang} step ${i + 1}`).toBeLessThan(0.05)
        })
  })

  it('표시: 4단계 챗봇 칸, 6단계 두 규칙 조각과 두 번째 고객 칸, 8단계 두 번째 고객 칸, 9단계 설정 칸. 나머지 단계에는 없다', () => {
    const marks = (n: number) => win(n).segments.filter((s) => s.mark).map((s) => `${s.id}:${s.mark!.ko}`)
    expect(marks(4)).toEqual([`chatbot1:${MARK_9.past.ko}`])
    expect(marks(6)).toEqual(['rule:규칙', 'rule2:규칙', `customer2:${FORGET.ko}`])
    expect(marks(8)).toEqual([`customer2:${MARK_9.fake.ko}`])
    expect(marks(9)).toEqual([`notes:${MARK_9.secret.ko}`])
    for (const n of [1, 2, 3, 5, 7, 10]) expect(marks(n), `step ${n}`).toEqual([])
    expect(MARK_9.fake.ko).toBe('[설정]은 글자')
    expect(MARK_9.secret).toEqual({ ko: '비밀은 넣지 않기', en: 'No secrets here' })
    // 영어는 이름표(tag)와 헷갈리지 않게 표시를 label이라고 부른다 — 본문의 낱말
    // 본문이 따옴표로 인용한 표시 글자는 그 언어의 실제 표시 글자와 같다
    expect(bodyOf(4, 'en')).toContain(`labeled "${MARK_9.past.en}."`)
    expect(bodyOf(8, 'en')).toContain(`labeled "${MARK_9.fake.en}."`)
    expect(bodyOf(9, 'en')).toContain(`label "${MARK_9.secret.en}."`)
    expect(bodyOf(4, 'ko')).toContain(`"${MARK_9.past.ko}" 표시`)
    expect(bodyOf(8, 'ko')).toContain(`"${MARK_9.fake.ko}" 표시`)
    expect(bodyOf(9, 'ko')).toContain(`"${MARK_9.secret.ko}" 표시`)
  })

  it('4단계: 읽기 묶음이 다 닿은 뒤 모델이 빈 챗봇 칸을 이어 쓴다(조각 6개로 차고 멈춘다)', () => {
    const s = step(4).scene
    expect(s.links.fill).toMatchObject({ from: 'model', to: 'window', toAnchor: { segment: 'next' } })
    expect(s.flows.find((f) => f.id === 'fill')).toMatchObject({ route: ['fill'], mode: 'burst', count: 6, after: 'read' })
    expect(segOf(4, 'next')!.fill).toEqual({ flow: 'fill', pieces: 6 })
    expect(lesson().steps.filter((st) => (st.scene.entities.window as StripEntity).segments.some((x) => x.fill))).toHaveLength(1)
  })

  it('7단계: 규칙이 앞 단계의 두 규칙 자리에서 설정 칸 끝으로 옮겨 온다. 옮김은 7단계에만', () => {
    expect(segOf(7, 'rule')!.movedFrom).toEqual(['rule', 'rule2'])
    for (const n of [8, 9, 10]) expect(segOf(n, 'rule')!.movedFrom, `step ${n}`).toBeUndefined()
    expect(step(7).scene.flows.find((f) => f.id === 'write')).toMatchObject({ after: 'read' })
  })

  it('말풍선: 1·6단계 열네 문장 답(빨강, 이름 줄에 문장 수 · 토큰 수), 7단계 세 문장 답, 8단계 가짜 이름표. 고객 2의 말은 넓은 배치에만', () => {
    for (const n of [1, 6]) {
      const a = bubbleOf(n, 'answer')!
      expect(a.tone, `step ${n}`).toBe('bad')
      expect(a.text).toEqual(LONG_ANSWER)
      expect(a.name).toEqual({ ko: '챗봇 · 14문장 · 190토큰', en: 'Chatbot · 14 sentences · 190 tokens' })
    }
    for (const n of [1, 6, 7]) expect(bubbleOf(n, 'ask'), `step ${n}`).toMatchObject({ text: ASK_2, only: 'wide' })
    expect(bubbleOf(7, 'answer')).toMatchObject({ text: SHORT_ANSWER, live: { flow: 'write', from: 0 } })
    expect(bubbleOf(8, 'ask')!.text).toEqual(FAKE_ASK)
    expect(bubbleOf(8, 'ask')!.only).toBeUndefined()
    expect(bubbleOf(8, 'answer')!.text).toEqual(FAKE_ANSWER)
    // 세 문장 답은 세 문장이다(규칙)
    expect(SHORT_ANSWER.ko.split(/(?<=요\.)\s*/).filter(Boolean)).toHaveLength(3)
    expect(SHORT_ANSWER.en.split(/(?<=\.)\s+/).filter(Boolean)).toHaveLength(3)
  })

  it('본문의 수는 계산과 같다', () => {
    expect(bodyOf(1)).toContain(`${SENTENCES.long}문장 · ${LONG_ANSWER_TOKENS}토큰`)
    expect(bodyOf(2)).toContain(`모두 ${fmt(TOTAL_9.plain)}토큰`)
    expect(bodyOf(2, 'en')).toContain(`${fmt(TOTAL_9.plain)} tokens`)
    expect(bodyOf(3)).toContain(`이름표 ${TAG_COUNT}개, ${ROLE_TOKENS.tag * TAG_COUNT}토큰`)
    expect(bodyOf(3)).toContain(`${fmt(TOTAL_9.before)}토큰`)
    expect(bodyOf(3)).toContain(`${SETUP_9.before}토큰`)
    expect(bodyOf(3)).toContain(`${CHAT_9.before}토큰`)
    expect(bodyOf(3, 'en')).toContain(`${fmt(TOTAL_9.before)} tokens`)
    expect(bodyOf(6)).toContain(`시험 대화 ${RULES_KEPT.of}개를 돌려 보니, 세 문장 안으로 답한 대화는 ${RULES_KEPT.before}개`)
    expect(bodyOf(6, 'en')).toContain(`${RULES_KEPT.before} / ${RULES_KEPT.of}`)
    expect(bodyOf(7)).toContain(`${ROLE_TOKENS.rule}토큰 줄어든 ${fmt(TOTAL_9.after)}토큰`)
    expect(bodyOf(7)).toContain(`설정 칸은 ${SETUP_9.after}토큰, 대화는 ${CHAT_9.after}토큰`)
    expect(bodyOf(7, 'en')).toContain(`at ${fmt(TOTAL_9.after)}`)
    expect(bodyOf(7)).toContain(`${RULES_KEPT.of}개 가운데 ${RULES_KEPT.after}개`)
    expect(bodyOf(9)).toContain(`${RULES_KEPT.of}개 가운데 ${RULES_KEPT.of - RULES_KEPT.after}개`)
    expect(bodyOf(10)).toContain(`${RULES_KEPT.of}개 가운데 ${RULES_KEPT.before}개에서 ${RULES_KEPT.after}개로`)
    expect(bodyOf(10, 'en')).toContain(`from ${RULES_KEPT.before} to ${RULES_KEPT.after} / ${RULES_KEPT.of}`)
    expect(TOTAL_9.before - TOTAL_9.after).toBe(ROLE_TOKENS.rule)
  })

  it('따옴표로 든 말과 수 바로 뒤에 받침 따라 바뀌는 조사가 없다', () => {
    const texts = lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])].map((t) => plain(t.ko)))
    const quoted = texts.flatMap((t) => [...t.matchAll(/"[^"]+"[이가을를은는의와과로도만]/g)].map((m) => t.slice(Math.max(0, m.index! - 8), m.index! + m[0].length + 4)))
    expect(quoted).toEqual([])
    const numbers = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(numbers).toEqual([])
  })

  it('대조는 둘까지, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    const ko = prose('ko').flatMap((t) => t.match(/뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|, not |지 않고|만 하지 않|만이 아니|지 않거든/g) ?? [])
    expect(ko.length, ko.join()).toBeLessThanOrEqual(2)
    const en = prose('en').flatMap((t) => t.match(/, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|never at|doesn't make/g) ?? [])
    expect(en.length, en.join()).toBeLessThanOrEqual(2)
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of prose('ko')) expect(t, t).not.toMatch(/셈이|사실상|결국|핵심은|마법/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic/i)
  })

  it('"누구나" 본문에 개발자 낱말이 없고, 한국어 본문에 로마자가 없다', () => {
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/시스템 프롬프트|프롬프트|메시지 배열|역할|특별 토큰|템플릿|캐싱|주입|API/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bsystem\b|\buser\b|\bassistant\b|\bAPI\b|\bprompt|chat template|caching|injection|\brole\b/i)
  })

  it('"모델이 받는 글"은 줄이지 않고 쓴다(영어는 "model input")', () => {
    for (const t of prose('ko')) expect(t.replace(/모델이 받는 글/g, ''), t).not.toMatch(/받는 글/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bthe input\b/i)
    for (const n of [1, 3, 4, 7, 10]) expect(bodyOf(n), `step ${n}`).toContain('모델이 받는 글')
    expect(bodyOf(3, 'en')).toContain('model input')
  })

  it('까닭은 "가운데 하나"로 쓴다(6·10단계)', () => {
    for (const n of [6, 10]) expect(bodyOf(n), `step ${n}`).toMatch(/까닭 가운데 하나/)
    for (const n of [6, 10]) expect(bodyOf(n, 'en'), `step ${n}`).toMatch(/\b(one of the reasons|One of the reasons)\b/)
  })

  it('만드는 사람에게 상자는 2~10단계에 하나씩(1단계는 물음만 연다)', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true])
  })

  it('8강 마지막 콜아웃이 9강을, 9강 마지막 콜아웃이 다음 레슨을 가리킨다', () => {
    const l8 = lessons.find((l) => l.id === 'where-it-learned')!
    expect(l8.steps.at(-1)!.callout!.text.ko).toContain(lesson().title.ko)
    expect(step(10).callout).toMatchObject({ kind: 'next' })
    const next = ALL_LESSONS[ALL_LESSONS.findIndex((l) => l.id === 'what-the-model-receives') + 1]
    expect(step(10).callout!.text.ko).toContain(next.title.ko)
    expect(step(10).callout!.text.en).toContain(next.title.en)
  })

  it('이름이 있는 선(한꺼번에 읽기 · 이어 쓰기)은 모든 배치·언어에서 이름이 그려진다', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          for (const [id, link] of Object.entries(scene.links)) {
            if (!link.label) continue
            const got = l.links[id]?.label?.text
            // 좁은 배치의 6단계는 띠의 표시 셋과 휴대폰 사이에 "한꺼번에 읽기"가 들지 않는다 — 짧은 이름 "읽기"(8강 10단계와 같은 속성)
            const short = i === 5 && modeFor(width) === 'tall' && got === link.shortLabel?.[lang]
            if (got !== link.label[lang] && !short) missing.push(`${width} ${lang} scene ${i} ${id}: ${got ?? '없음'} ≠ ${link.label[lang]}`)
          }
        }
      })
    }
    expect(missing).toEqual([])
    expect(step(6).scene.links.read.shortLabel).toEqual({ ko: '읽기', en: 'read' })
  }, SLOW)

  it('맞춤: 넓은 배치 950 · 822 0.80, 662 0.64, 654 0.62, 600 0.58, 좁은 배치 584 0.80 · 398 · 356 0.50 · 326 0.58 · 294 0.50 이상', () => {
    const want: [number, number, number][] = [
      [950, 560, 0.8],
      [822, 522, 0.8],
      [662, 520, 0.64],
      [654, 520, 0.62],
      [600, 520, 0.58],
      [584, 600, 0.8],
      [398, 600, 0.5],
      [356, 600, 0.5],
      [326, 640, 0.58],
      [294, 640, 0.5],
    ]
    for (const [w, h, k] of want) {
      const fit = fitAt(w, h)
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k - 1e-9)
    }
  })
})

describe('10강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'being-specific')!
  const step = (n: number) => lesson().steps[n - 1]
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    ['request', 'info', 'reasks'].map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } } | null>)[id]
      return v ? v.value[lang] : null
    })
  const tonesOf = (m: unknown) => ['request', 'info', 'reasks'].map((id) => (m as Record<string, { tone?: string } | null>)[id]?.tone ?? '').join(',')
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const fitAt = (width: number, height: number) => fitScenes({ scenes: lessonScenes(lesson()), width, height })
  const winOf = (scene: Scene) => scene.entities.window as StripEntity
  const win = (n: number) => winOf(step(n).scene)
  const gapsOf = (e: StripEntity) => e.segments.filter((s) => s.empty).map((s) => s.id)
  const bubbleOf = (n: number, id: string) => step(n).scene.entities[id] as BubbleEntity | undefined
  const view = (v: string) => step(7).view!(v)
  const [START, FACTS, GOAL_READER, ALL, STORY] = STAGES
  /** 말풍선의 보이는 줄(세 줄까지)에서 표시가 붙은 글 */
  const markedText = ({ entity, lang, mode, tone }: { entity: BubbleEntity; lang: Lang; mode: 'wide' | 'tall'; tone: 'bad' | 'extra' }) =>
    // 294 무대의 카드 폭(270)과 넓은 무대 — 어느 쪽에서도 표시가 세 줄 안에 든다
    [270, 1000].map((maxWidth) => (measureBubble({ entity: { ...entity, live: undefined }, lang, mode, maxWidth }).spans ?? []).flat().filter((x) => x.mark === tone).map((x) => x.text).join(' '))

  it('단계 꼬리표: 1 문제 · 2 준비 · 3 원리 · 4~5 기법 · 6 해결 · 7 원리 · 8 맞바꿈 · 9 기법 · 10 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'technique', 'technique', 'solution', 'insight', 'tradeoff', 'technique', 'recap'])
  })

  it('설계 3절의 수: 조각 9 · 24 · 14 · 13 · 15 · 300, 부탁 9 → 33 → 60 → 75 → 375, 준 정보 0 → 1 → 3 → 4 → 4, 다시 물음 4 → 3 → 1 → 0 → 1', () => {
    expect(PIECE_TOKENS).toEqual({ ask: 9, facts: 24, goal: 14, reader: 13, format: 15, story: 300 })
    expect(STAGES.map(requestLength)).toEqual([9, 33, 60, 75, 375])
    expect(LENGTH_10).toEqual({ start: 9, facts: 33, goalReader: 60, all: 75, story: 375 })
    expect(STAGES.map(infoGiven)).toEqual([0, 1, 3, 4, 4])
    expect(STAGES.map(reAsks)).toEqual([4, 3, 1, 0, 1])
    expect(ASK_FIRST.tokens).toBe(20)
    expect(Object.values(ANSWERS).map((a) => [a.sentences, a.tokens])).toEqual([
      [7, 180],
      [7, 170],
      [4, 70],
      [2, 30],
      [3, 42],
    ])
    expect(OMIT.map((o) => OMIT_ANSWERS[o].tokens)).toEqual([30, 28, 34, 40, 70])
    expect(OMIT_ANSWERS.none).toBe(ANSWERS.D)
    expect(OMIT_ANSWERS.format).toBe(ANSWERS.C)
    // 그림에 없는 나머지 후보가 남는다(두 언어 모두)
    for (const lang of LANGS) expect(FIRST_WORDS.reduce((a, w) => a + w.pct[lang], 0), lang).toBeLessThan(100)
    expect(ASKED_ON).toEqual({ ko: '12월 9일', en: 'December 9' })
    expect(RESTART.ko).toBe('1월 2일')
  })

  it('답의 문장 수는 글과 같다(두 언어)', () => {
    const count = (t: string, lang: Lang) => (lang === 'ko' ? t.split(/(?<=[요다]\.)\s*/) : t.split(/(?<=[.?])\s+(?=[A-Z0-9])/)).filter(Boolean).length
    for (const a of [...Object.values(ANSWERS), ...Object.values(OMIT_ANSWERS)])
      for (const lang of LANGS) expect(count(a.text[lang], lang), `${lang} ${a.text[lang]}`).toBe(a.sentences)
    // 8단계의 끼어든 문장은 E의 셋째 문장이다
    for (const lang of LANGS) expect(ANSWERS.E.text[lang].endsWith(STORY_SENTENCE[lang]), lang).toBe(true)
  })

  it('띠 제목의 합은 부탁 길이다(빈자리는 세지 않는다). 9단계는 물어보게 하는 부탁 20, 두 언어가 같다', () => {
    const totals = lesson().steps.map((_, i) => stripTotals({ entity: win(i + 1), lang: 'ko' }).used)
    expect(totals).toEqual([9, 9, 9, 33, 60, 75, 75, 375, 20, 75])
    lesson().steps.forEach((_, i) => expect(stripTotals({ entity: win(i + 1), lang: 'en' }).used).toBe(totals[i]))
  })

  it('빈자리: 1단계는 아직 없고, 2·3단계 넷, 4단계 셋, 5단계 하나, 6·8·10단계 없음, 9단계 넷', () => {
    const want: Record<number, string[]> = { 1: [], 2: [...PIECES], 3: [...PIECES], 4: ['goal', 'reader', 'format'], 5: ['format'], 6: [], 7: [], 8: [], 9: [...PIECES], 10: [] }
    for (const [n, gaps] of Object.entries(want)) expect(gapsOf(win(Number(n))), `step ${n}`).toEqual(gaps)
    // 빈자리는 길이가 고정이고 범례에 "빈자리 · 받지 못함" 한 줄로 묶인다
    const rows = (n: number, lang: Lang = 'ko') => legendEntries({ entity: win(n), lang }).map((e) => `${e.label} ${e.value}`)
    expect(rows(2)).toEqual(['부탁 9', '빈자리 받지 못함'])
    expect(rows(2, 'en')).toEqual(['Request 9', 'Gaps not received'])
    expect(rows(4)).toEqual(['부탁 9', '사실 24', '빈자리 받지 못함'])
    expect(rows(6)).toEqual(['부탁 9', '사실 24', '목적 14', '읽는 사람 13', '형식 15'])
    expect(rows(8, 'en')).toEqual(['Request 9', 'Facts 24', 'Goal 14', 'Reader 13', 'Format 15', 'Shop story 300'])
    expect(legendEntries({ entity: win(2), lang: 'ko' }).at(-1)).toMatchObject({ swatch: 'gap', word: true })
    // 가게 이야기만 데이터(민트), 나머지는 사람이 쓴 칸
    expect(win(8).segments.map((s) => s.role)).toEqual(['user', 'user', 'user', 'user', 'user', 'data'])
  })

  it('부탁 구간의 바닥 길이는 1~7단계·모든 고르기·배치·언어에서 같고, 넓은 배치의 조각은 토큰 수에 비례한다(토큰마다 4)', () => {
    const scenes = [...lesson().steps.slice(0, 7).map((s) => s.scene), ...OMIT.map((o) => view(o).scene)]
    for (const mode of ['wide', 'tall'] as const)
      for (const lang of LANGS)
        scenes.forEach((scene, i) => {
          const part = thingGeom({ entity: winOf(scene), mode, lang }).parts!.find((p) => p.id === 'ask')!
          expect(Math.abs(part.x1 - part.x0 - ASK_LENGTH_10[mode]), `${mode} ${lang} scene ${i}`).toBeLessThan(0.05)
        })
    const parts = thingGeom({ entity: win(6), mode: 'wide', lang: 'ko' }).parts!
    for (const id of ['ask', ...PIECES] as const) {
      const p = parts.find((x) => x.id === id)!
      expect(p.x1 - p.x0, id).toBeCloseTo(PIECE_TOKENS[id] * PER_TOKEN_10, 1)
    }
  })

  it('표시: 3단계 사실 빈자리 "날짜를 짐작", 9단계 사실 · 읽는 사람 · 형식 "물어봄"(목적은 없다). 본문이 인용한 표시 글자는 실제 표시와 같다', () => {
    const marks = (e: StripEntity) => e.segments.filter((s) => s.mark).map((s) => `${s.id}:${s.mark!.ko}`)
    expect(marks(win(3))).toEqual([`facts:${MARK_10.guess.ko}`])
    expect(marks(win(9))).toEqual(QUESTIONS.map((x) => `${x.gap}:${MARK_10.asked.ko}`))
    expect(QUESTIONS.map((x) => x.gap)).toEqual(['facts', 'reader', 'format'])
    for (const n of [1, 2, 4, 5, 6, 8, 10]) expect(marks(win(n)), `step ${n}`).toEqual([])
    for (const o of OMIT) expect(marks(winOf(view(o).scene)), o).toEqual([])
    expect(bodyOf(3)).toContain(`"${MARK_10.guess.ko}" 표시`)
    expect(bodyOf(9)).toContain(`"${MARK_10.asked.ko}" 표시`)
    expect(bodyOf(3, 'en')).toContain(`label "${MARK_10.guess.en}."`)
    expect(bodyOf(9, 'en')).toContain(`label "${MARK_10.asked.en}."`)
  })

  it('지표 칩: 1~3단계 9 · 0 / 4 · 4번, 4단계 33 · 1 · 3번, 5단계 60 · 3 · 1번, 6단계 75 · 4 · 0번, 8단계 375 · 4 · 1번, 9·10단계 —', () => {
    for (const n of [1, 2, 3]) expect(chipsOf(step(n).metrics), `step ${n}`).toEqual(['9토큰', '0 / 4', '4번'])
    expect(chipsOf(step(4).metrics)).toEqual(['33토큰', '1 / 4', '3번'])
    expect(chipsOf(step(5).metrics)).toEqual(['60토큰', '3 / 4', '1번'])
    expect(chipsOf(step(6).metrics)).toEqual(['75토큰', '4 / 4', '0번'])
    expect(chipsOf(step(7).metrics)).toEqual(['75토큰', '4 / 4', '0번'])
    expect(chipsOf(step(8).metrics)).toEqual(['375토큰', '4 / 4', '1번'])
    expect(chipsOf(step(8).metrics, 'en')).toEqual(['375 tokens', '4 / 4', '1 time'])
    expect(chipsOf(step(1).metrics, 'en')).toEqual(['9 tokens', '0 / 4', '4 times'])
    for (const n of [9, 10]) expect(chipsOf(step(n).metrics), `step ${n}`).toEqual([null, null, null])
  })

  it('좋아짐 · 나빠짐은 앞 단계에 값이 있는 칩에만: 4~6단계 준 정보 · 다시 물음 좋아짐, 8단계 다시 물음 나빠짐. 부탁 길이와 7단계에는 없다', () => {
    expect(lesson().steps.map((s) => tonesOf(s.metrics))).toEqual([',,', ',,', ',,', ',good,good', ',good,good', ',good,good', ',,', ',,bad', ',,', ',,'])
    for (const o of OMIT) expect(tonesOf(view(o).metrics), o).toBe(',,')
  })

  it('말풍선: 1단계 A(빨강, 틀린 날짜에 표시), 4 · 5단계 B · C, 6단계 D가 늘어나며, 8단계 E의 셋째 문장에 표시, 9단계 질문 셋. 운영자의 말은 넓은 배치에만', () => {
    const a = bubbleOf(1, 'answer')!
    expect(a).toMatchObject({ tone: 'bad', text: ANSWERS.A.text, name: { ko: '모델 · 7문장 · 180토큰', en: 'Model · 7 sentences · 180 tokens' } })
    expect(a.marks).toEqual([{ text: { ko: DATES.wrong.ko, en: DATES.wrong.en }, tone: 'bad' }])
    expect(bubbleOf(4, 'answer')).toMatchObject({ text: ANSWERS.B.text, name: { ko: '모델 · 7문장 · 170토큰' } })
    expect(bubbleOf(4, 'answer')!.tone).toBeUndefined()
    expect(bubbleOf(5, 'answer')).toMatchObject({ text: ANSWERS.C.text, name: { ko: '모델 · 4문장 · 70토큰' } })
    expect(bubbleOf(6, 'answer')).toMatchObject({ text: ANSWERS.D.text, live: { flow: 'write', from: 0 } })
    expect(bubbleOf(8, 'answer')).toMatchObject({ text: ANSWERS.E.text, marks: [{ text: STORY_SENTENCE, tone: 'extra' }] })
    expect(bubbleOf(9, 'answer')!.name).toEqual({ ko: '모델 · 질문 3개', en: 'Model · 3 questions' })
    for (const n of [1, 9]) expect(bubbleOf(n, 'ask'), `step ${n}`).toMatchObject({ from: 'user', name: { ko: '운영자', en: 'Shop owner' }, only: 'wide' })
    expect(step(1).scene.entities.phone).toMatchObject({ label: { ko: '운영자', en: 'Shop owner' } })
  })

  it('표시한 글은 말풍선의 보이는 세 줄 안에 든다: 1단계 틀린 날짜, 7단계 사실을 뺀 답의 날짜, 8단계 끼어든 문장(두 언어 · 두 배치)', () => {
    for (const lang of LANGS)
      for (const mode of ['wide', 'tall'] as const) {
        const where = `${lang} ${mode}`
        for (const got of markedText({ entity: bubbleOf(1, 'answer')!, lang, mode, tone: 'bad' })) expect(got, where).toBe(DATES.wrong[lang])
        const omitted = view('facts').scene.entities.answer as BubbleEntity
        for (const got of markedText({ entity: omitted, lang, mode, tone: 'bad' })) expect(got, where).toBe(lang === 'ko' ? DATES.wrong.ko : DATES.wrong.short)
        for (const got of markedText({ entity: bubbleOf(8, 'answer')!, lang, mode, tone: 'extra' })) expect(got.replace(/\s+/g, ' '), where).toBe(STORY_SENTENCE[lang])
      }
  })

  it('4단계 답(B)의 맞은 날짜는 말풍선의 보이는 세 줄 안에 든다(두 언어 · 두 배치 · 좁은 카드와 넓은 무대)', () => {
    const b = bubbleOf(4, 'answer')!
    expect(b.maxLines).toBe(3)
    for (const lang of LANGS)
      for (const mode of ['wide', 'tall'] as const)
        for (const maxWidth of [270, 1000]) {
          const shown = measureBubble({ entity: { ...b, live: undefined }, lang, mode, maxWidth }).lines.join(' ').replace(/\s*…$/, '')
          expect(shown, `${lang} ${mode} ${maxWidth}`).toContain(DATES.deadline[lang])
        }
  })

  it('7단계 고르기: 값마다 그 조각 하나만 빈자리가 되고, 답 · 칩 · 읽어 줄 글이 따라 바뀐다. 흐름 id는 값마다 다르다', () => {
    const c = step(7).control!
    expect(c).toMatchObject({ type: 'choice', id: 'omit', initial: 'none' })
    expect(c.type === 'choice' && c.options.map((o) => o.label.ko)).toEqual(['없음', '사실', '목적', '읽는 사람', '형식'])
    expect(c.type === 'choice' && c.options.map((o) => o.label.en)).toEqual(['None', 'Facts', 'Goal', 'Reader', 'Format'])
    const announces = new Set<string>()
    const flowIds = new Set<string>()
    for (const o of OMIT) {
      const v = view(o)
      const plan = { pieces: PIECES.filter((p) => p !== o) }
      expect(gapsOf(winOf(v.scene)), o).toEqual(o === 'none' ? [] : [o])
      expect(stripTotals({ entity: winOf(v.scene), lang: 'ko' }).used, o).toBe(requestLength(plan))
      const answer = v.scene.entities.answer as BubbleEntity
      expect(answer.text, o).toEqual(OMIT_ANSWERS[o].text)
      expect(answer.tone, o).toBe(o === 'facts' ? 'bad' : undefined)
      expect(chipsOf(v.metrics), o).toEqual([`${requestLength(plan)}토큰`, `${infoGiven(plan)} / 4`, `${reAsks(plan)}번`])
      expect(v.announce!.ko, o).toContain(`부탁 ${requestLength(plan)}토큰, 준 정보 ${infoGiven(plan)} / 4, 다시 물음 ${reAsks(plan)}번`)
      expect(v.announce!.en, o).toContain(`Request ${requestLength(plan)} tokens, info given ${infoGiven(plan)} / 4, re-asks ${reAsks(plan)}`)
      expect(v.announce!.en, o).not.toMatch(HANGUL)
      announces.add(v.announce!.ko)
      for (const f of v.scene.flows) flowIds.add(f.id)
      // 흐름의 선은 장면에 있다
      for (const f of v.scene.flows) for (const r of f.route) expect(v.scene.links[r], `${o} ${f.id}`).toBeDefined()
    }
    expect(announces.size).toBe(OMIT.length)
    expect(flowIds.size).toBe(OMIT.length * 2)
    // 기본 장면은 "없음"의 장면이다
    expect(step(7).scene).toEqual(view('none').scene)
    expect(step(7).metrics).toEqual(view('none').metrics)
  })

  it('본문의 수는 계산과 같다', () => {
    expect(bodyOf(1)).toContain(`${LENGTH_10.start}토큰짜리 부탁`)
    expect(bodyOf(1)).toContain(`${ANSWERS.A.sentences}문장 · ${ANSWERS.A.tokens}토큰`)
    expect(bodyOf(1)).toContain(DATES.wrong.ko)
    expect(bodyOf(1, 'en')).toContain(`${ANSWERS.A.sentences} sentences · ${ANSWERS.A.tokens} tokens`)
    expect(bodyOf(2)).toContain(`부탁은 ${LENGTH_10.start}토큰`)
    for (const lang of LANGS) for (const w of FIRST_WORDS.slice(0, 2)) expect(bodyOf(3, lang)).toContain(`${w.pct[lang]}%`)
    expect(bodyOf(3)).toContain(`${100 - FIRST_WORDS.reduce((a, w) => a + w.pct.ko, 0)}%`)
    expect(bodyOf(3, 'en')).toContain(`${100 - FIRST_WORDS.reduce((a, w) => a + w.pct.en, 0)}%`)
    expect(bodyOf(4)).toContain(`사실 ${PIECE_TOKENS.facts}토큰이 들어가 부탁은 ${LENGTH_10.facts}토큰`)
    expect(bodyOf(4)).toContain(`다시 물음은 ${reAsks(FACTS)}번`)
    // 영어는 복수형 — 남은 다시 물음이 둘 이상이어야 맞다
    expect(reAsks(FACTS)).toBeGreaterThan(1)
    expect(bodyOf(4, 'en')).toContain(`still take ${reAsks(FACTS)} more re-asks`)
    // 1단계: 다시 물음 네 번 = 다섯 번째 답. "네 번째 답"이 아니라 "네 번째로 다시 물은 뒤"
    expect(bodyOf(1)).toContain('네 번째로 다시 물은 뒤에야')
    expect(bodyOf(1)).not.toContain('네 번째 답')
    expect(bodyOf(1, 'en')).toContain('Only after the fourth re-ask')
    expect(bodyOf(4, 'en')).toContain(`${ANSWERS.B.sentences} sentences and ${ANSWERS.B.tokens} tokens`)
    expect(bodyOf(5)).toContain(`${PIECE_TOKENS.goal}토큰과 ${PIECE_TOKENS.reader}토큰이 늘어 ${LENGTH_10.goalReader}토큰`)
    expect(bodyOf(5)).toContain(`${ANSWERS.C.sentences}문장 · ${ANSWERS.C.tokens}토큰`)
    expect(reAsks(GOAL_READER)).toBe(1)
    expect(bodyOf(6)).toContain(`${PIECE_TOKENS.format}토큰 늘어 ${LENGTH_10.all}토큰`)
    // 본문의 "4 / 4"는 줄바꿈 없는 공백으로 묶는다(넓은 화면에서 두 줄로 갈라지지 않게)
    const of = '\u00a0/\u00a0'
    expect(bodyOf(6)).toContain(`준 정보는 ${infoGiven(ALL)}${of}${PIECES.length}, 다시 물음은 ${reAsks(ALL)}번`)
    expect(bodyOf(6, 'en')).toContain(`Info given is ${infoGiven(ALL)}${of}${PIECES.length}`)
    for (const lang of LANGS) for (let n = 1; n <= 10; n++) expect(bodyOf(n, lang), `${lang} ${n}`).not.toMatch(/\d \/ \d/)
    expect(bodyOf(6)).toContain(`${LENGTH_10.start}토큰에서 ${LENGTH_10.all}토큰으로`)
    expect(bodyOf(7)).toContain(`준 정보는 ${PIECES.length - 1}${of}${PIECES.length}`)
    expect(bodyOf(7, 'en')).toContain(`drops to ${PIECES.length - 1}${of}${PIECES.length}`)
    expect(bodyOf(8)).toContain(`${LENGTH_10.all}토큰에서 ${LENGTH_10.story}토큰으로 다섯 배`)
    expect(LENGTH_10.story / LENGTH_10.all).toBe(5)
    expect(bodyOf(8)).toContain(`다시 물음이 ${reAsks(ALL)}번에서 ${reAsks(STORY)}번으로`)
    expect(bodyOf(8, 'en')).toContain(`from ${LENGTH_10.all} tokens to ${LENGTH_10.story}`)
    expect(bodyOf(9)).toContain(`${ASK_FIRST.tokens}토큰짜리 부탁`)
    for (const lang of LANGS) for (const x of QUESTIONS) expect(bodyOf(9, lang)).toContain(x.text[lang])
    expect(bodyOf(10)).toContain(`${reAsks(START)}번에서 ${reAsks(ALL)}번`)
    expect(bodyOf(10, 'en')).toContain(`from ${reAsks(START)} to ${reAsks(ALL)}`)
  })

  it('조각 이름은 범례 · 만져 보기 · 9단계 본문이 같은 말을 쓴다', () => {
    const c = step(7).control!
    for (const p of PIECES) expect(c.type === 'choice' && c.options.find((o) => o.value === p)!.label).toEqual(PIECE_LABEL[p])
    expect(bodyOf(9)).toContain(`${PIECE_LABEL.facts.ko} · ${PIECE_LABEL.reader.ko} · ${PIECE_LABEL.format.ko} 빈자리`)
  })

  it('따옴표로 든 말과 수 바로 뒤에 받침 따라 바뀌는 조사가 없다', () => {
    const texts = lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])].map((t) => plain(t.ko)))
    const quoted = texts.flatMap((t) => [...t.matchAll(/"[^"]+"[이가을를은는의와과로도만]/g)].map((m) => t.slice(Math.max(0, m.index! - 8), m.index! + m[0].length + 4)))
    expect(quoted).toEqual([])
    const numbers = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(numbers).toEqual([])
  })

  it('대조는 둘까지, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    const ko = prose('ko').flatMap((t) => t.match(/뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|, not |지 않고|만 하지 않|만이 아니|지 않거든/g) ?? [])
    expect(ko.length, ko.join()).toBeLessThanOrEqual(2)
    const en = prose('en').flatMap((t) => t.match(/, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|never at|doesn't make/g) ?? [])
    expect(en.length, en.join()).toBeLessThanOrEqual(2)
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of prose('ko')) expect(t, t).not.toMatch(/셈이|사실상|결국|핵심은|마법/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b|\bjust\b/i)
    // "-는데"는 세 번까지(이어 붙인 문장이 길어지지 않게)
    expect(prose('ko').join(' ').match(/는데/g)?.length ?? 0).toBeLessThanOrEqual(3)
  })

  it('"누구나" 본문에 개발자 낱말 · 돈 이야기가 없고, 한국어 본문에 로마자가 없다', () => {
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/시스템 프롬프트|프롬프트|메시지 배열|역할|특별 토큰|템플릿|캐싱|주입|API|비용|요금|가격|원\b/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bsystem\b|\buser\b|\bassistant\b|\bAPI\b|\bprompt|chat template|caching|injection|\brole\b|\bcost|\bprice|\$/i)
    // 만드는 사람에게 상자에도 모델 이름 · 가격이 없다
    for (const s of lesson().steps)
      if (s.forBuilders) for (const lang of LANGS) expect(s.forBuilders[lang], s.forBuilders[lang]).not.toMatch(/GPT|Claude|Gemini|Llama|\$|달러|원당|per million/i)
  })

  it('"모델이 받는 글"은 줄이지 않고 쓴다(영어는 "model input")', () => {
    for (const t of prose('ko')) expect(t.replace(/모델이 받는 글/g, ''), t).not.toMatch(/받는 글/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bthe input\b/i)
    for (const n of [2, 10]) expect(bodyOf(n), `step ${n}`).toContain('모델이 받는 글')
    expect(bodyOf(2, 'en')).toContain('model input')
  })

  it('만드는 사람에게 상자는 2~10단계에 하나씩(1단계는 물음만 연다)', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true])
  })

  it('9강 마지막 콜아웃이 10강을, 10강 마지막 콜아웃이 다음 레슨("예시로 가르치기")을 가리킨다', () => {
    const l9 = lessons.find((l) => l.id === 'what-the-model-receives')!
    expect(l9.steps.at(-1)!.callout!.text.ko).toContain(lesson().title.ko)
    expect(step(10).callout).toMatchObject({ kind: 'next' })
    const next = ALL_LESSONS[ALL_LESSONS.findIndex((l) => l.id === 'being-specific') + 1]
    expect(next.title.ko).toBe('예시로 가르치기')
    expect(step(10).callout!.text.ko).toContain(next.title.ko)
    expect(step(10).callout!.text.en).toContain(next.title.en)
  })

  it('맞춤: 넓은 배치 950 · 822 0.80, 662 0.64, 654 0.62, 600 0.58, 좁은 배치 584 0.80 · 398 · 356 0.56 · 326 0.64 · 294 0.62 이상', () => {
    const want: [number, number, number][] = [
      [950, 560, 0.8],
      [822, 522, 0.8],
      [662, 520, 0.64],
      [654, 520, 0.62],
      [600, 520, 0.58],
      [584, 600, 0.8],
      [398, 600, 0.56],
      [356, 600, 0.56],
      [326, 640, 0.64],
      [294, 640, 0.62],
    ]
    for (const [w, h, k] of want) {
      const fit = fitAt(w, h)
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k - 1e-9)
    }
  })

  it('읽기 선은 표시의 세로 선 · 알약을 가로지르지 않고, 보내기 선과 엇갈리지 않는다(모든 배치·언어 · 7단계 다섯 값)', () => {
    type Pt = { x: number; y: number }
    const side = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
    const cross = (a: Pt, b: Pt, c: Pt, d: Pt) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
    const hits = (segs: [Pt, Pt][], line: Pt[]) => segs.some(([a, b]) => line.some((p, j) => j > 0 && cross(a, b, line[j - 1], p)))
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          const read = l.links.read?.pts ?? []
          for (const m of l.things.window?.marks ?? []) {
            const b = m.box
            const stem: [Pt, Pt] = [m.tip, { x: m.tip.x, y: b.y + b.h }]
            const edges: [Pt, Pt][] = [[{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }], [{ x: b.x, y: b.y + b.h }, { x: b.x + b.w, y: b.y + b.h }], [{ x: b.x, y: b.y }, { x: b.x, y: b.y + b.h }], [{ x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }]]
            if (hits([stem, ...edges], read)) bad.push(`${width} ${lang} scene ${i} ${m.seg}`)
          }
          const send = l.links.send?.pts ?? []
          if (hits(send.slice(1).map((p, j): [Pt, Pt] => [send[j], p]), read)) bad.push(`${width} ${lang} scene ${i} send×read`)
        }
      })
    }
    expect(bad).toEqual([])
  }, SLOW)

  it('읽기 선의 이름은 모든 배치·언어에서 그려지고, 보내기 선의 이름은 넓은 배치에만 있다', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          if (scene.links.read && !l.links.read?.label) missing.push(`${width} ${lang} scene ${i} read`)
          if (scene.links.send && modeFor(width) === 'wide' && !l.links.send?.label) missing.push(`${width} ${lang} scene ${i} send`)
        }
      })
    }
    expect(missing).toEqual([])
  }, SLOW)
})

describe('11강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'teaching-by-example')!
  const step = (n: number) => lesson().steps[n - 1]
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    ['examples', 'right', 'request'].map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } | string } | null>)[id]
      return v ? (typeof v.value === 'string' ? v.value : v.value[lang]) : null
    })
  const tonesOf = (m: unknown) => ['examples', 'right', 'request'].map((id) => (m as Record<string, { tone?: string } | null>)[id]?.tone ?? '').join(',')
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const fitAt = (width: number, height: number) => fitScenes({ scenes: lessonScenes(lesson()), width, height })
  const winOf = (scene: Scene) => scene.entities.window as StripEntity
  const win = (n: number) => winOf(step(n).scene)
  const exIds = (e: StripEntity) => e.segments.filter((s) => s.id?.startsWith('ex-')).map((s) => s.id!.slice(3))
  const bubbleOf = (scene: Scene) => scene.entities.answer as BubbleEntity | undefined
  const boardOf = (scene: Scene) => scene.entities.board as BoardEntity | undefined
  const view = (v: string) => step(7).view!(v)
  const RESULT_OF = { right: 'grounded', format: 'off', content: 'made-up' } as const
  const of = ' / '

  it('단계 꼬리표: 1 문제 · 2 준비 · 3 기법 · 4~5 원리 · 6 해결 · 7 원리 · 8 기법 · 9 맞바꿈 · 10 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'technique', 'insight', 'insight', 'solution', 'insight', 'technique', 'tradeoff', 'recap'])
  })

  it('설계 3절의 수: 조각 30 · 50 · 30, 부탁 60 · 110 · 210 · 310, 맞은 카드 4 · 6 · 8 · 9 · 9 · 10 · 2', () => {
    expect(EXAMPLE_TOKENS_11).toEqual({ format: 30, example: 50, info: 30 })
    expect(LENGTH_11).toEqual({ none: 60, one: 110, three: 210, five: 310 })
    expect(EXAMPLE_COUNTS_11.map(cardRequest)).toEqual([60, 110, 160, 210, 310])
    const counts = (s: Parameters<typeof countsOf>[0]) => Object.values(countsOf(s))
    expect(counts('none')).toEqual([4, 6, 0])
    expect(counts('one')).toEqual([6, 1, 3])
    expect(counts('two')).toEqual([8, 0, 2])
    expect(counts('three')).toEqual([9, 0, 1])
    expect(counts('five')).toEqual([9, 0, 1])
    expect(counts('tricky')).toEqual([10, 0, 0])
    expect(counts('twoLine')).toEqual([2, 8, 0])
    // 판의 수는 칸에서 센다 — 칸은 열 개
    for (const s of Object.keys(CARD_RESULTS_11) as (keyof typeof CARD_RESULTS_11)[]) expect(CARD_RESULTS_11[s].length, s).toBe(NEW_PRODUCTS_11.length)
    // 그림에 없는 나머지 후보가 남는다(두 언어)
    for (const lang of LANGS) expect(EXAMPLE_FIRST_WORDS_11.reduce((a, w) => a + w.pct[lang], 0), lang).toBeLessThan(100)
    // 예시가 여럿인 묶음은 앞에서부터 쌓인다, 8 · 9단계는 셋째 예시만 덧신으로
    expect(EXAMPLE_SETS_11[5].slice(0, 3)).toEqual(EXAMPLE_SETS_11[3])
    expect(TRICKY_SET_11).toEqual([...EXAMPLE_SETS_11[3].slice(0, 2), 'liner'])
  })

  it('띠 제목의 합은 부탁 길이다(두 언어 같다). 구간 순서는 말로 쓴 형식 → 예시들 → 상품 정보', () => {
    const totals = lesson().steps.map((_, i) => stripTotals({ entity: win(i + 1), lang: 'ko' }).used)
    expect(totals).toEqual([60, 60, 110, 110, 110, 210, 210, 210, 210, 210])
    lesson().steps.forEach((_, i) => expect(stripTotals({ entity: win(i + 1), lang: 'en' }).used).toBe(totals[i]))
    expect(win(1).segments.map((s) => s.id)).toEqual(['format', 'info'])
    expect(exIds(win(3))).toEqual(['chelsea'])
    expect(exIds(win(6))).toEqual(['chelsea', 'rain', 'slipper'])
    for (const n of [8, 9, 10]) expect(exIds(win(n)), `step ${n}`).toEqual(TRICKY_SET_11)
    expect(win(6).segments.map((s) => s.role)).toEqual(['user', 'data', 'data', 'data', 'user'])
    expect(win(1).title).toEqual({ ko: '운영자 칸 · 60토큰', en: "The owner's part · 60 tokens" })
    expect(win(9).title).toEqual({ ko: '운영자 칸 · 210토큰', en: "The owner's part · 210 tokens" })
  })

  it('범례: 예시는 면이 번갈아도 "예시 50×n" 한 줄로 묶인다', () => {
    const rows = (e: StripEntity, lang: Lang = 'ko') => legendEntries({ entity: e, lang }).map((x) => `${x.label} ${x.value}`)
    expect(rows(win(1))).toEqual(['말로 쓴 형식 30', '상품 정보 30'])
    expect(rows(win(3))).toEqual(['말로 쓴 형식 30', '예시 50', '상품 정보 30'])
    expect(rows(win(6))).toEqual(['말로 쓴 형식 30', '예시 50×3', '상품 정보 30'])
    expect(rows(win(6), 'en')).toEqual(['Format in words 30', 'Example 50×3', 'Product info 30'])
    expect(rows(winOf(view('5').scene))).toEqual(['말로 쓴 형식 30', '예시 50×5', '상품 정보 30'])
    expect(rows(winOf(view('0').scene))).toEqual(['말로 쓴 형식 30', '상품 정보 30'])
    // 9단계: 말로 쓴 형식만 두 줄로 고쳤다 — 범례 이름이 그것을 말하고, 10단계는 다시 말로 쓴 형식
    expect(rows(win(9))).toEqual([`${SEG_LABEL_11.formatTwoLines.ko} 30`, '예시 50×3', '상품 정보 30'])
    expect(rows(win(9), 'en')).toEqual(['Two-line format 30', 'Example 50×3', 'Product info 30'])
    expect(rows(win(10))[0]).toBe('말로 쓴 형식 30')
    // 이웃한 예시는 면을 번갈아 옅게
    expect(win(6).segments.filter((s) => s.id?.startsWith('ex-')).map((s) => s.tone ?? '')).toEqual(['', 'light', ''])
  })

  it('말로 쓴 형식 구간의 바닥 길이는 모든 단계·고르기·배치·언어에서 같고, 조각은 토큰 수에 비례한다(토큰마다 1.2)', () => {
    for (const mode of ['wide', 'tall'] as const)
      for (const lang of LANGS)
        lessonScenes(lesson()).forEach((scene, i) => {
          const parts = thingGeom({ entity: winOf(scene), mode, lang }).parts!
          const len = (id: string) => {
            const p = parts.find((x) => x.id === id)!
            return p.x1 - p.x0
          }
          expect(Math.abs(len('format') - FORMAT_LENGTH_11[mode]), `${mode} ${lang} scene ${i}`).toBeLessThan(0.05)
          expect(len('info'), `${mode} ${lang} scene ${i}`).toBeCloseTo(EXAMPLE_TOKENS_11.info * PER_TOKEN_11, 1)
          for (const p of parts.filter((x) => x.id?.startsWith('ex-'))) expect(p.x1 - p.x0, `${mode} ${lang} scene ${i} ${p.id}`).toBeCloseTo(EXAMPLE_TOKENS_11.example * PER_TOKEN_11, 1)
        })
  })

  it('표시는 덧신 예시 하나에만: 8단계 "까다로운 경우", 9단계 "세 줄 그대로". 본문이 인용한 표시 글자와 범례 이름은 그림과 같다', () => {
    const marks = (e: StripEntity) => e.segments.filter((s) => s.mark).map((s) => `${s.id}:${s.mark!.ko}`)
    expect(marks(win(8))).toEqual([`ex-liner:${MARK_11.tricky.ko}`])
    expect(marks(win(9))).toEqual([`ex-liner:${MARK_11.threeLines.ko}`])
    for (const n of [1, 2, 3, 4, 5, 6, 7, 10]) expect(marks(win(n)), `step ${n}`).toEqual([])
    for (const n of EXAMPLE_COUNTS_11) expect(marks(winOf(view(String(n)).scene)), `${n}`).toEqual([])
    // 같은 자리(덧신)의 알약이 8 → 9단계에서 글만 바꾼다. 넓은 배치는 두 줄 위에서 왼쪽으로(판 · 읽기 선을 피해)
    for (const n of [8, 9]) expect(win(n).segments.find((s) => s.id === 'ex-liner'), `step ${n}`).toMatchObject({ markSide: { wide: 'left', tall: 'right' }, markRow: { wide: 2, tall: 0 } })
    expect(bodyOf(8)).toContain(`"${MARK_11.tricky.ko}" 표시`)
    expect(bodyOf(9)).toContain(`"${MARK_11.threeLines.ko}" 표시`)
    expect(bodyOf(9)).toContain(`"${SEG_LABEL_11.formatTwoLines.ko}" 이름`)
    expect(bodyOf(8, 'en')).toContain(`label "${MARK_11.tricky.en}."`)
    expect(bodyOf(9, 'en')).toContain(`label "${MARK_11.threeLines.en}."`)
    expect(bodyOf(9, 'en')).toContain(`"${SEG_LABEL_11.formatTwoLines.en},"`)
  })

  it('지표 칩: 1~2단계 0개 · 4 / 10 · 60, 3~5단계 1개 · 6 / 10 · 110, 6 · 7단계 3개 · 9 / 10 · 210, 8단계 10 / 10, 9단계 2 / 10, 10단계 —', () => {
    for (const n of [1, 2]) expect(chipsOf(step(n).metrics), `step ${n}`).toEqual(['0개', '4 / 10', '60토큰'])
    for (const n of [3, 4, 5]) expect(chipsOf(step(n).metrics), `step ${n}`).toEqual(['1개', '6 / 10', '110토큰'])
    for (const n of [6, 7]) expect(chipsOf(step(n).metrics), `step ${n}`).toEqual(['3개', '9 / 10', '210토큰'])
    expect(chipsOf(step(8).metrics)).toEqual(['3개', '10 / 10', '210토큰'])
    expect(chipsOf(step(9).metrics)).toEqual(['3개', '2 / 10', '210토큰'])
    expect(chipsOf(step(9).metrics, 'en')).toEqual(['3', '2 / 10', '210 tokens'])
    expect(chipsOf(step(10).metrics)).toEqual([null, null, null])
  })

  it('좋아짐 · 나빠짐은 맞은 카드에만: 3 · 6 · 8단계 좋아짐, 9단계 나빠짐. 7단계의 값마다 없다', () => {
    expect(lesson().steps.map((s) => tonesOf(s.metrics))).toEqual([',,', ',,', ',good,', ',,', ',,', ',good,', ',,', ',good,', ',bad,', ',,'])
    for (const n of EXAMPLE_COUNTS_11) expect(tonesOf(view(String(n)).metrics), `${n}`).toBe(',,')
  })

  it('판: 칸은 그 단계의 결과를 따르고, 세 수의 이름은 맞음 · 형식이 다름 · 내용이 틀림, 제목은 모든 단계에서 같다', () => {
    const want: Record<number, keyof typeof CARD_RESULTS_11> = { 1: 'none', 2: 'none', 3: 'one', 5: 'one', 6: 'three', 8: 'tricky', 9: 'twoLine' }
    for (const [n, state] of Object.entries(want)) {
      const b = boardOf(step(Number(n)).scene)!
      expect(b.cells.map((c) => c.result), `step ${n}`).toEqual(CARD_RESULTS_11[state].map((r) => RESULT_OF[r]))
      expect(b.cells.map((c) => c.label), `step ${n}`).toEqual(NEW_PRODUCTS_11.map((p) => p.name))
      expect(b.title, `step ${n}`).toEqual(BOARD_TITLE_11)
      expect(b).toMatchObject({ results: ['grounded', 'off', 'made-up'], slim: true })
      expect(b.names).toEqual({ grounded: RESULT_NAME_11.right, off: RESULT_NAME_11.format, 'made-up': RESULT_NAME_11.content })
    }
    for (const n of [4, 10]) expect(boardOf(step(n).scene), `step ${n}`).toBeUndefined()
    expect(BOARD_TITLE_11).toEqual({ ko: '새 상품 10개', en: '10 products' })
  })

  it('말풍선: 카드 번호와 결과가 이름 줄에, 틀린 카드는 빨간 테두리, 3~5단계의 옮겨 쓴 말에 빨간 밑줄', () => {
    const want: Record<number, { card: keyof typeof CARD_BUBBLES_11; no: number; result?: 'format' | 'content' }> = {
      1: { card: 'formatOff', no: 1, result: 'format' },
      2: { card: 'bullets', no: 5, result: 'format' },
      3: { card: 'copied', no: 1, result: 'content' },
      5: { card: 'copied', no: 1, result: 'content' },
      6: { card: 'right', no: 1 },
      8: { card: 'socks', no: 10 },
      9: { card: 'right', no: 1, result: 'format' },
    }
    for (const [n, w] of Object.entries(want)) {
      const b = bubbleOf(step(Number(n)).scene)!
      const where = `step ${n}`
      expect(b.text, where).toEqual(CARD_BUBBLES_11[w.card].text)
      expect(b.from, where).toBe('ai')
      expect(b.name, where).toEqual(
        w.result
          ? { ko: `모델 · ${w.no}번 카드 · ${RESULT_NAME_11[w.result].ko}`, en: `Model · Card ${w.no} · ${RESULT_NAME_11[w.result].en}` }
          : { ko: `모델 · ${w.no}번 카드`, en: `Model · Card ${w.no}` },
      )
      expect(b.tone, where).toBe(w.result ? 'bad' : undefined)
      // 카드의 상품은 이름 줄의 번호와 같고, 카드 첫 줄이 그 상품 이름이다
      expect(CARD_BUBBLES_11[w.card].product, where).toBe(w.no - 1)
      if (w.card !== 'bullets') for (const lang of LANGS) expect(b.text[lang].split('\n')[0], `${where} ${lang}`).toBe(NEW_PRODUCTS_11[w.no - 1].name[lang])
    }
    expect(bubbleOf(step(3).scene)!.marks).toEqual([{ text: CARD_BUBBLES_11.copied.mark, tone: 'bad' }])
    // 맞은 카드의 셋째 줄은 그 상품의 맞는 줄이다
    for (const lang of LANGS) {
      expect(CARD_BUBBLES_11.right.text[lang].split('\n')[2], lang).toBe(NEW_PRODUCTS_11[0].fit[lang])
      expect(CARD_BUBBLES_11.socks.text[lang].split('\n')[2], lang).toBe(NEW_PRODUCTS_11[9].fit[lang])
    }
    for (const n of [4, 10]) expect(bubbleOf(step(n).scene), `step ${n}`).toBeUndefined()
  })

  it('카드 세 줄은 말풍선에 줄임 없이 모두 보이고, 3~5단계의 밑줄 친 말도 보이는 줄 안에 든다(모든 무대 크기 · 두 언어, 7단계 다섯 값)', () => {
    const scenes = [...[1, 2, 3, 6, 8, 9].map((n) => ({ n: String(n), scene: step(n).scene })), ...['0', '1', '2', '3', '5'].map((v) => ({ n: `7:${v}`, scene: step(7).view!(v).scene }))]
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      for (const { n, scene } of scenes)
        for (const lang of LANGS) {
          // 무대 크기마다 카드 폭이 다르다(넓은 배치 270, 좁은 넓은 배치 85%, 좁은 배치는 무대 폭에 비례) — 배치를 거친 치수로 본다
          const card = layoutScene({ scene, lang, width, height, fit }).cards.answer
          const m = card.body as ReturnType<typeof measureBubble>
          const where = `${width} ${lang} step ${n}`
          // 1단계 카드도 셋째 줄(문장)까지 보여야 본문의 "둘째 줄과 셋째 줄을 문장으로"가 그림과 맞는다
          const words = bubbleOf(scene)!.text[lang].split(/\s+/).join(' ')
          if (m.lines.join(' ').split(/\s+/).join(' ') !== words) bad.push(`${where}: ${m.lines.join(' / ')}`)
          if (n === '3' && (m.spans ?? []).flat().filter((x) => x.mark === 'bad').map((x) => x.text).join(' ') !== CARD_BUBBLES_11.copied.mark![lang]) bad.push(`${where}: mark`)
        }
    }
    expect(bad).toEqual([])
  })

  it('7단계 고르기 "예시 수": 값마다 띠 · 판 · 말풍선 · 칩 · 읽어 줄 글이 따라 바뀐다. 흐름 id는 값마다 다르다', () => {
    const c = step(7).control!
    expect(c).toMatchObject({ type: 'choice', id: 'examples', initial: '3' })
    expect(c.type === 'choice' && c.options.map((o) => o.value)).toEqual(['0', '1', '2', '3', '5'])
    expect(c.type === 'choice' && c.options.map((o) => o.label.ko)).toEqual(['0개', '1개', '2개', '3개', '5개'])
    expect(c.type === 'choice' && c.options.map((o) => o.label.en)).toEqual(['0', '1', '2', '3', '5'])
    const announces = new Set<string>()
    const flowIds = new Set<string>()
    const firstCard = { 0: 'formatOff', 1: 'copied', 2: 'right', 3: 'right', 5: 'right' } as const
    for (const n of EXAMPLE_COUNTS_11) {
      const v = view(String(n))
      const state = (['none', 'one', 'two', 'three', 'five'] as const)[EXAMPLE_COUNTS_11.indexOf(n)]
      const k = countsOf(state)
      expect(exIds(winOf(v.scene)), `${n}`).toEqual(EXAMPLE_SETS_11[n])
      expect(stripTotals({ entity: winOf(v.scene), lang: 'ko' }).used, `${n}`).toBe(cardRequest(n))
      expect(boardOf(v.scene)!.cells.map((x) => x.result), `${n}`).toEqual(CARD_RESULTS_11[state].map((r) => RESULT_OF[r]))
      expect(bubbleOf(v.scene)!.text, `${n}`).toEqual(CARD_BUBBLES_11[firstCard[n]].text)
      expect(chipsOf(v.metrics), `${n}`).toEqual([`${n}개`, `${k.right} / 10`, `${cardRequest(n)}토큰`])
      expect(v.announce!.ko, `${n}`).toBe(`예시 ${n}개. 맞은 카드 ${k.right} / 10, 형식이 다른 카드 ${k.format}, 내용이 틀린 카드 ${k.content}. 부탁 ${cardRequest(n)}토큰.`)
      expect(v.announce!.en, `${n}`).toBe(`${n} example${n === 1 ? '' : 's'}. Cards right ${k.right} / 10, wrong format ${k.format}, wrong content ${k.content}. Request ${cardRequest(n)} tokens.`)
      announces.add(v.announce!.ko)
      for (const f of v.scene.flows) flowIds.add(f.id)
      for (const f of v.scene.flows) for (const r of f.route) expect(v.scene.links[r], `${n} ${f.id}`).toBeDefined()
      // 휴대폰 → 띠 선은 7단계에 없다
      expect(v.scene.links.send, `${n}`).toBeUndefined()
    }
    // 3개와 5개는 같은 판 · 같은 칩 수지만, 예시 수와 부탁이 다르다
    expect(announces.size).toBe(EXAMPLE_COUNTS_11.length)
    expect(flowIds.size).toBe(EXAMPLE_COUNTS_11.length * 2)
    expect(step(7).scene).toEqual(view('3').scene)
    expect(step(7).metrics).toEqual(view('3').metrics)
    // 예시 구간은 들고 나며 나타나고(불투명도), 이웃한 예시와 범례에서 한 줄로 묶인다
    for (const s of winOf(view('5').scene).segments.filter((x) => x.id?.startsWith('ex-'))) expect(s, s.id).toMatchObject({ alternate: true, fadeIn: true })
  })

  it('본문의 수는 계산과 같다', () => {
    const c = (s: Parameters<typeof countsOf>[0]) => countsOf(s)
    expect(bodyOf(1)).toContain(`형식이 ${EXAMPLE_TOKENS_11.format}토큰, 상품 정보가 ${EXAMPLE_TOKENS_11.info}토큰이라 상품 하나에 ${LENGTH_11.none}토큰짜리 부탁`)
    expect(bodyOf(1)).toContain(`형식 그대로인 것은 ${c('none').right}개뿐`)
    expect(bodyOf(1)).toContain(`형식이 다른 ${c('none').format}개를 손으로`)
    expect(bodyOf(1, 'en')).toContain(`only ${c('none').right} were in the shop's format`)
    expect(bodyOf(1)).toContain(FORMAT_IN_WORDS_11.ko)
    expect(bodyOf(1, 'en')).toContain(FORMAT_IN_WORDS_11.en)
    expect(bodyOf(3)).toContain(`예시는 ${EXAMPLE_TOKENS_11.example}토큰이고, 형식과 상품 정보 사이에 들어가 부탁이 ${LENGTH_11.one}토큰`)
    expect(bodyOf(3)).toContain(`형식이 맞는 카드가 열 개 가운데 ${10 - c('one').format}개`)
    expect(bodyOf(3)).toContain(`그 가운데 ${c('one').content}개는 내용이 틀렸어요`)
    expect(bodyOf(3)).toContain(`${c('none').right}개에서 ${c('one').right}개로`)
    for (const lang of LANGS) {
      expect(bodyOf(4, lang)).toContain(`${EXAMPLE_FIRST_WORDS_11[0].pct[lang]}%`)
      for (const w of NO_EXAMPLE_FIRST_WORDS_11) expect(bodyOf(4, lang)).toContain(`${w.pct[lang]}%`)
    }
    expect(bodyOf(6)).toContain(`부탁은 ${LENGTH_11.three}토큰`)
    expect(bodyOf(6)).toContain(`맞은 카드가 ${c('three').right}${of}10까지`)
    expect(bodyOf(6, 'en')).toContain(`up to ${c('three').right}${of}10`)
    expect(bodyOf(6)).toContain(`${LENGTH_11.none}토큰에서 ${LENGTH_11.three}토큰으로`)
    expect(bodyOf(7)).toContain(`${c('none').right}개였던 맞은 카드는 예시 1개에 ${c('one').right}개, 2개에 ${c('two').right}개, 3개에 ${c('three').right}개로 늘다가, 5개에서도 ${c('five').right}개에 멈춰요`)
    expect(bodyOf(7)).toContain(`${EXAMPLE_TOKENS_11.example}토큰씩 늘어 ${LENGTH_11.none}토큰에서 ${LENGTH_11.five}토큰까지`)
    expect(bodyOf(7, 'en')).toContain(`from ${LENGTH_11.none} tokens up to ${LENGTH_11.five}`)
    expect(bodyOf(8)).toContain(`(${c('tricky').right}${of}10)`)
    expect(bodyOf(8)).toContain(`부탁도 ${LENGTH_11.three}토큰 그대로`)
    expect(bodyOf(9)).toContain(`두 줄로 온 것은 ${c('twoLine').right}개뿐`)
    expect(bodyOf(9)).toContain(`나머지 ${c('twoLine').format}개는 예시처럼 세 줄로`)
    expect(bodyOf(9)).toContain(TWO_LINE_FORMAT_11.ko)
    expect(bodyOf(10)).toContain(`${c('none').right}개에서 ${c('tricky').right}개가`)
    expect(bodyOf(10, 'en')).toContain(`from ${c('none').right} to ${c('tricky').right}`)
    // 본문의 "9 / 10"은 줄바꿈 없는 공백으로 묶는다
    for (const lang of LANGS) for (let n = 1; n <= 10; n++) expect(bodyOf(n, lang), `${lang} ${n}`).not.toMatch(/\d \/ \d/)
    // 두 언어의 형식 글은 같은 토큰 수라 칩 · 띠가 언어마다 같다(설계 3절)
    expect(LENGTH_11.five - LENGTH_11.three).toBe(2 * EXAMPLE_TOKENS_11.example)
  })

  it('따옴표로 든 말과 수 바로 뒤에 받침 따라 바뀌는 조사가 없다', () => {
    const texts = lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])].map((t) => plain(t.ko)))
    const quoted = texts.flatMap((t) => [...t.matchAll(/"[^"]+"[이가을를은는의와과로도만]/g)].map((m) => t.slice(Math.max(0, m.index! - 8), m.index! + m[0].length + 4)))
    expect(quoted).toEqual([])
    const numbers = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(numbers).toEqual([])
  })

  it('대조는 둘까지, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    const ko = prose('ko').flatMap((t) => t.match(/뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|, not |지 않고|만 하지 않|만이 아니|지 않거든/g) ?? [])
    expect(ko.length, ko.join()).toBeLessThanOrEqual(2)
    const en = prose('en').flatMap((t) => t.match(/, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|never at|doesn't make/g) ?? [])
    expect(en.length, en.join()).toBeLessThanOrEqual(2)
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of prose('ko')) expect(t, t).not.toMatch(/셈이|사실상|결국|핵심은|마법/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b|\bjust\b/i)
    expect(prose('ko').join(' ').match(/는데/g)?.length ?? 0).toBeLessThanOrEqual(3)
  })

  it('"누구나" 본문에 개발자 낱말 · 돈 이야기가 없고, 한국어 본문에 로마자가 없다', () => {
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/시스템 프롬프트|프롬프트|퓨샷|제로샷|파인튜닝|인컨텍스트|스키마|템플릿|캐싱|API|비용|요금|가격|원\b/)
      // 덧신 · 털 양말 카드의 사이즈 이름(S, M, L)은 카드에 적힌 글 그대로라 뺀다
      expect(t.replace(/S, M, L/g, ''), t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bsystem\b|\bprompt|few-shot|zero-shot|fine-tun|in-context|schema|JSON|\bAPI\b|caching|\bcost|\bprice|\$/i)
    for (const s of lesson().steps)
      if (s.forBuilders) for (const lang of LANGS) expect(s.forBuilders[lang], s.forBuilders[lang]).not.toMatch(/GPT|Claude|Gemini|Llama|\$|달러|원당|per million/i)
  })

  it('이 레슨의 이름: "모델이 받는 글"은 줄이지 않고, 카드 · 예시는 처음 나올 때 용어로 묶는다', () => {
    for (const t of prose('ko')) expect(t.replace(/모델이 받는 글/g, ''), t).not.toMatch(/받는 글/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bthe input\b/i)
    expect(step(1).body.map((b) => b.ko).join(' ')).toContain('<span class="term">카드</span>')
    expect(step(3).body.map((b) => b.ko).join(' ')).toContain('<span class="term">예시</span>')
    expect(step(1).body.map((b) => b.en).join(' ')).toContain('<span class="term">cards</span>')
    expect(step(3).body.map((b) => b.en).join(' ')).toContain('<span class="term">example</span>')
    // 띠 구간 이름은 본문의 낱말과 같다
    expect(SEG_LABEL_11.format.ko).toBe('말로 쓴 형식')
    expect(step(2).title.ko).toContain(SEG_LABEL_11.format.ko)
    expect(bodyOf(9)).toContain(`${SEG_LABEL_11.format.ko}만 고쳐`)
  })

  it('만드는 사람에게 상자는 2~10단계에 하나씩(1단계는 물음만 연다)', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true])
  })

  it('10강 마지막 콜아웃이 11강을, 11강 마지막 콜아웃이 다음 레슨을 가리킨다', () => {
    const l10 = lessons.find((l) => l.id === 'being-specific')!
    expect(l10.steps.at(-1)!.callout!.text.ko).toContain(lesson().title.ko)
    expect(step(10).callout).toMatchObject({ kind: 'next' })
    const next = ALL_LESSONS[ALL_LESSONS.findIndex((l) => l.id === 'teaching-by-example') + 1]
    expect(step(10).callout!.text.ko).toContain(next.title.ko)
    expect(step(10).callout!.text.en).toContain(next.title.en)
    expect(lesson().goals!.map((g) => g.step)).toEqual([2, 4, 6, 8, 9])
  })

  it('맞춤: 넓은 배치 950 · 822 0.80, 662 0.64, 654 0.62, 600 0.52, 좁은 배치 584 0.70 · 326 0.66, 398 · 356 · 294 0.54 이상', () => {
    const want: [number, number, number][] = [
      [950, 560, 0.8],
      [822, 522, 0.8],
      [662, 520, 0.64],
      [654, 520, 0.62],
      [600, 520, 0.52],
      [584, 600, 0.7],
      [398, 600, 0.54],
      [356, 600, 0.54],
      [326, 640, 0.66],
      [294, 640, 0.54],
    ]
    for (const [w, h, k] of want) {
      const fit = fitAt(w, h)
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k - 1e-9)
    }
  })

  it('읽기 선은 표시의 세로 선 · 알약을 가로지르지 않고, 보내기 선과 엇갈리지 않는다(모든 배치·언어 · 7단계 다섯 값)', () => {
    type Pt = { x: number; y: number }
    const side = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
    const cross = (a: Pt, b: Pt, c: Pt, d: Pt) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
    const hits = (segs: [Pt, Pt][], line: Pt[]) => segs.some(([a, b]) => line.some((p, j) => j > 0 && cross(a, b, line[j - 1], p)))
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          const read = l.links.read?.pts ?? []
          for (const m of l.things.window?.marks ?? []) {
            const b = m.box
            const stem: [Pt, Pt] = [m.tip, { x: m.tip.x, y: b.y + b.h }]
            const edges: [Pt, Pt][] = [[{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }], [{ x: b.x, y: b.y + b.h }, { x: b.x + b.w, y: b.y + b.h }], [{ x: b.x, y: b.y }, { x: b.x, y: b.y + b.h }], [{ x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }]]
            if (hits([stem, ...edges], read)) bad.push(`${width} ${lang} scene ${i} ${m.seg}`)
          }
          const send = l.links.send?.pts ?? []
          if (hits(send.slice(1).map((p, j): [Pt, Pt] => [send[j], p]), read)) bad.push(`${width} ${lang} scene ${i} send×read`)
        }
      })
    }
    expect(bad).toEqual([])
  }, SLOW)

  it('좁은 배치에서는 말풍선이 위, 판 · 막대 · 정리표가 아래다(모든 폭 · 언어 · 7단계 다섯 값)', () => {
    const scenes = [...lesson().steps.map((s, i) => ({ n: String(i + 1), scene: s.scene })), ...['0', '1', '2', '3', '5'].map((v) => ({ n: `7:${v}`, scene: step(7).view!(v).scene }))]
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      if (modeFor(width) !== 'tall') continue
      const fit = fitAt(width, height)
      for (const { n, scene } of scenes)
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          const a = l.cards.answer?.box
          if (!a) continue
          for (const id of ['board', 'bars', 'panel']) {
            const b = l.cards[id]?.box
            if (b && a.y + a.h > b.y) bad.push(`${width} ${lang} step ${n} ${id}`)
          }
        }
    }
    expect(bad).toEqual([])
  })

  it('읽기 선의 이름은 모든 배치·언어에서 그려지고, 보내기 선의 이름은 넓은 배치에만 있다', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          if (scene.links.read && !l.links.read?.label) missing.push(`${width} ${lang} scene ${i} read`)
          if (scene.links.send && modeFor(width) === 'wide' && !l.links.send?.label) missing.push(`${width} ${lang} scene ${i} send`)
        }
      })
    }
    expect(missing).toEqual([])
  }, SLOW)
})

describe('12강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'room-to-think')!
  const step = (n: number) => lesson().steps[n - 1]
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const IDS = ['reasoning', 'right', 'wait']
  const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    IDS.map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } | string } | null>)[id]
      return v ? (typeof v.value === 'string' ? v.value : v.value[lang]) : null
    })
  const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, { tone?: string } | null>)[id]?.tone ?? '').join(',')
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const fitAt = (width: number, height: number) => fitScenes({ scenes: lessonScenes(lesson()), width, height })
  const winOf = (scene: Scene) => scene.entities.window as StripEntity
  const win = (n: number) => winOf(step(n).scene)
  const bubbleOf = (scene: Scene) => scene.entities.answer as BubbleEntity | undefined
  const askOf = (scene: Scene) => scene.entities.ask as BubbleEntity | undefined
  const boardOf = (scene: Scene) => scene.entities.board as BoardEntity | undefined
  const view = (v: boolean) => step(7).view!(v)
  const R = REASONING_TOKENS_12
  const W = WAITS_12
  const N = TEST_SET_12.length
  const RIGHT = { direct: rightOn_12('direct'), reasoned: rightOn_12('reasoned'), answerFirst: rightOn_12('answerFirst') }
  const of = ' / '
  /** 7단계 두 값까지 넣은 장면들 */
  const allScenes = () => [...lesson().steps.map((s, i) => ({ n: String(i + 1), scene: s.scene })), ...[true, false].map((v) => ({ n: `7:${v ? 'on' : 'off'}`, scene: view(v).scene }))]

  it('단계 꼬리표: 1 문제 · 2 준비 · 3 원리 · 4 기법 · 5 원리 · 6 맞바꿈 · 7~8 원리 · 9 기법 · 10 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'technique', 'insight', 'tradeoff', 'insight', 'insight', 'technique', 'recap'])
  })

  it('설계 3절의 수: 규칙 60 · 지시 15/15/20 · 질문 20 · 풀이 80(30) · 답 20(15), 맞힌 질문 5 · 9 · 5, 기다림 0.8 · 2.4 · 0.7 · 1.3초', () => {
    expect(R).toEqual({ rules: 60, question: 20, reasoning: 80, answer: 20, shortReasoning: 30, shortAnswer: 15 })
    expect([CUES_12.steps.tokens, CUES_12.answerFirst.tokens, CUES_12.split.tokens]).toEqual([15, 15, 20])
    expect(N).toBe(10)
    expect(RIGHT).toEqual({ direct: 5, reasoned: 9, answerFirst: 5 })
    expect([W.direct, W.reasoned, W.shortDirect, W.shortReasoned]).toEqual([0.8, 2.4, 0.7, 1.3])
    // 기다림은 1강의 값(첫 글자까지 · 쓰는 속도)으로 센다
    expect(W.reasoned).toBeCloseTo(FIRST_WAIT_12 + (R.reasoning + R.answer) / WRITE_SPEED_12, 9)
    // 답 먼저는 바로 답함과 같은 칸이 맞는다
    expect(resultsOf_12('answerFirst')).toEqual(resultsOf_12('direct'))
    // 후보 막대: 합이 100을 넘지 않고, 뽑힌 것(첫째)이 가장 높다. 3단계는 14일, 5단계는 16일
    for (const k of ['direct', 'reasoned'] as const) {
      const c = DATE_CANDIDATES_12[k]
      expect(c.reduce((a, x) => a + x.pct, 0), k).toBeLessThanOrEqual(100)
      expect(Math.max(...c.map((x) => x.pct)), k).toBe(c[0].pct)
    }
    expect(DATE_CANDIDATES_12.direct[0].label).toEqual({ ko: '14일', en: '14' })
    expect(DATE_CANDIDATES_12.reasoned[0].label).toEqual({ ko: '16일', en: '16' })
  })

  it('달력: 2026년 12월 11일은 금요일, 이야기의 답은 배송 규칙대로 센 16일 수요일이고 틀린 답 14일은 월요일이다', () => {
    expect(STORY_DATE_12).toMatchObject({ year: 2026, month: 12, day: 11, hour: 15 })
    expect(dayLong_12(11)).toEqual({ ko: '금요일', en: 'Friday' })
    const story = { day: 11, hour: 15, jeju: true }
    expect(arrivalDay_12(story)).toBe(16)
    expect(arrivalDay_12({ ...story, jeju: false })).toBe(15)
    for (const lang of LANGS) {
      expect(STORY_12.right[lang], lang).toContain(dayLong_12(16)[lang])
      expect(STORY_12.wrong[lang], lang).toContain(dayLong_12(14)[lang])
      expect(WRONG_DATE_12[lang], lang).toContain(dayLong_12(14)[lang])
    }
    expect(STORY_12.right.ko).toContain('12월 16일')
    expect(STORY_12.wrong.ko).toContain('12월 14일')
    expect(STORY_12.right.en).toContain('December 16')
    expect(STORY_12.wrong.en).toContain('December 14')
    // 시험 질문의 주문은 이번 주(7일 월요일 ~ 13일 일요일), 칸 이름은 그날의 요일로 시작하고 맞는 답은 규칙대로 센 날의 요일이다
    expect(dayLong_12(7).ko).toBe('월요일')
    expect(dayLong_12(13).ko).toBe('일요일')
    for (const t of TEST_SET_12.filter((x) => x.order)) {
      const o = t.order!
      expect(o.day, t.label.ko).toBeGreaterThanOrEqual(7)
      expect(o.day, t.label.ko).toBeLessThanOrEqual(13)
      expect(arrivalDay_12(o), t.label.ko).toBe(t.right)
      for (const lang of LANGS) {
        expect(t.label[lang].startsWith(dayName_12(o.day)[lang]), `${t.label.ko} ${lang}`).toBe(true)
        expect(t.answer[lang], `${t.label.ko} ${lang}`).toContain(dayLong_12(t.right!)[lang])
      }
    }
  })

  it('본문의 날짜는 달력과 같다(1 · 2 · 3 · 7 · 10단계)', () => {
    const d = (n: number) => dayLong_12(n).ko
    expect(bodyOf(1)).toContain(`12월 ${STORY_DATE_12.day}일 ${d(11)} 오후 3시`)
    expect(bodyOf(1)).toContain(`맞는 답은 12월 16일 ${d(16)}이에요`)
    expect(bodyOf(1, 'en')).toContain(`${dayLong_12(11).en}, December 11`)
    expect(bodyOf(1, 'en')).toContain(`December 16, a ${dayLong_12(16).en}`)
    expect(bodyOf(2)).toContain(`${d(11)} 오후 3시는 2시가 지났으니 다음 영업일인 ${d(14)} 14일에 보내요`)
    expect(bodyOf(2)).toContain(`${d(15)} 15일에 도착하고, 제주라 하루를 더하면 ${d(16)} 16일`)
    expect(bodyOf(2, 'en')).toContain(`next business day, ${dayLong_12(14).en} the 14th`)
    expect(bodyOf(2, 'en')).toContain(`${dayLong_12(15).en} the 15th`)
    expect(bodyOf(2, 'en')).toContain(`${dayLong_12(16).en} the 16th`)
    expect(bodyOf(3)).toContain(`다음 영업일이 ${d(14)} 14일`)
    // 7단계의 10번: 목요일 오후 4시 → 금요일에 보냄 → 토요일 도착 → 제주 하루 더 = 일요일 → 맞는 답은 월요일
    const q10 = TEST_SET_12[9]
    const o = q10.order!
    expect(o).toEqual({ day: 10, hour: 16, jeju: true })
    expect(arrivalDay_12({ ...o, skipSunday: true })).toBe(q10.reasoned)
    expect(bodyOf(7)).toContain(`${d(10)} 오후 4시 주문이라 ${d(11)}에 보내 ${d(12)}에 도착하고, 제주라 하루를 더하면 ${d(13)}이에요`)
    expect(bodyOf(7)).toContain(`맞는 답은 ${d(q10.right!)}`)
    expect(bodyOf(7, 'en')).toContain(`4\u00a0p.m. on ${dayLong_12(10).en} ships ${dayLong_12(11).en} and arrives ${dayLong_12(12).en}`)
    expect(bodyOf(7, 'en')).toContain(`lands on ${dayLong_12(13).en}`)
    expect(bodyOf(7, 'en')).toContain(`the right answer is ${dayLong_12(q10.right!).en}`)
    expect(bodyOf(10)).toContain(`12월 16일 ${d(16)}`)
    expect(bodyOf(10, 'en')).toContain(`December 16, a ${dayLong_12(16).en}`)
  })

  it('띠 제목의 합: 1~3단계 109 · 4 · 5 · 7 · 8 · 10단계 204 · 6단계 149 · 9단계 209(두 언어 같다). 칸 순서는 설정 → 고객 → 챗봇', () => {
    const totals = lesson().steps.map((_, i) => stripTotals({ entity: win(i + 1), lang: 'ko' }).used)
    expect(totals).toEqual([109, 109, 109, 204, 204, 149, 204, 204, 209, 204])
    lesson().steps.forEach((_, i) => expect(stripTotals({ entity: win(i + 1), lang: 'en' }).used).toBe(totals[i]))
    expect(totalOf_12({ reasoning: 0, answer: R.answer })).toBe(109)
    expect(totalOf_12({ cue: 'split', reasoning: R.reasoning, answer: R.answer })).toBe(209)
    const ids = (e: StripEntity) => e.segments.map((s) => s.id)
    expect(ids(win(1))).toEqual(['tag-setup', 'rules', 'tag-customer', 'question', 'tag-chatbot', 'answer'])
    expect(ids(win(4))).toEqual(['tag-setup', 'rules', 'cue-steps', 'tag-customer', 'question', 'tag-chatbot', 'reasoning', 'answer'])
    expect(ids(win(8))).toEqual(['tag-setup', 'rules', 'cue-answerFirst', 'tag-customer', 'question', 'tag-chatbot', 'answer', 'reasoning'])
    expect(ids(win(9))).toEqual(['tag-setup', 'rules', 'cue-split', 'tag-customer', 'question', 'tag-chatbot', 'reasoning', 'answer'])
    expect(win(4).segments.map((s) => s.role)).toEqual(['system', 'system', 'system', 'user', 'user', 'model', 'model', 'model'])
    expect(win(1).title).toEqual({ ko: '모델이 받는 글 · 109토큰', en: 'Model input · 109 tokens' })
    expect(win(9).title).toEqual({ ko: '모델이 받는 글 · 209토큰', en: 'Model input · 209 tokens' })
  })

  it('범례: 구간 이름과 토큰 수, 이름표 3×3. 지시 이름은 단계마다 다르다', () => {
    const rows = (e: StripEntity, lang: Lang = 'ko') => legendEntries({ entity: e, lang }).map((x) => `${x.label} ${x.value}`)
    expect(rows(win(1))).toEqual(['배송 규칙 60', '질문 20', '답 20', '이름표 3×3'])
    expect(rows(win(4))).toEqual(['배송 규칙 60', '풀이 지시 15', '질문 20', '풀이 80', '답 20', '이름표 3×3'])
    expect(rows(win(4), 'en')).toEqual(['Shipping rules 60', 'Steps first 15', 'Question 20', 'Reasoning 80', 'Answer 20', 'Tags 3×3'])
    expect(rows(win(6))).toEqual(['배송 규칙 60', '풀이 지시 15', '질문 20', '풀이 30', '답 15', '이름표 3×3'])
    expect(rows(win(8))).toEqual(['배송 규칙 60', '답 먼저 지시 15', '질문 20', '답 20', '풀이 80', '이름표 3×3'])
    expect(rows(win(9))).toEqual(['배송 규칙 60', '나눠 쓰기 지시 20', '질문 20', '풀이 80', '답 20', '이름표 3×3'])
    expect(rows(win(9), 'en')).toEqual(['Shipping rules 60', 'Hide steps 20', 'Question 20', 'Reasoning 80', 'Answer 20', 'Tags 3×3'])
    expect(rows(winOf(view(false).scene))).toEqual(rows(win(1)))
    expect(rows(winOf(view(true).scene))).toEqual(rows(win(4)))
    // 지시 · 풀이는 옅게(설정과 같은 역할의 지시, 고객에게 가는 답과 가른 풀이)
    for (const s of win(4).segments.filter((x) => x.id === 'cue-steps' || x.id === 'reasoning')) expect(s.tone, s.id).toBe('light')
    expect(CUE_LABEL_12.steps.ko).toBe('풀이 지시')
  })

  it('배송 규칙 구간의 바닥 길이는 모든 단계·값·배치·언어에서 같고(토큰마다 1.3 · 0.65), 풀이 80은 토큰 수에 비례한다', () => {
    expect(RULES_LENGTH_12).toEqual({ wide: 60 * PER_TOKEN_12.wide, tall: 60 * PER_TOKEN_12.tall })
    for (const mode of ['wide', 'tall'] as const)
      for (const lang of LANGS)
        lessonScenes(lesson()).forEach((scene, i) => {
          const parts = thingGeom({ entity: winOf(scene), mode, lang }).parts!
          const len = (id: string) => {
            const p = parts.find((x) => x.id === id)
            return p ? p.x1 - p.x0 : undefined
          }
          expect(Math.abs(len('rules')! - RULES_LENGTH_12[mode]), `${mode} ${lang} scene ${i}`).toBeLessThan(0.05)
          const think = winOf(scene).segments.find((s) => s.id === 'reasoning')
          if (think?.size === R.reasoning) expect(len('reasoning'), `${mode} ${lang} scene ${i}`).toBeCloseTo(R.reasoning * PER_TOKEN_12[mode], 1)
        })
  })

  it('표시는 둘뿐: 3단계 답 "한 번에", 9단계 풀이 "숨김". 본문 · 바뀐 것이 인용한 표시 글자는 그림과 같다', () => {
    const marks = (e: StripEntity) => e.segments.filter((s) => s.mark).map((s) => `${s.id}:${s.mark!.ko}`)
    expect(marks(win(3))).toEqual([`answer:${MARK_12.oneGo.ko}`])
    expect(marks(win(9))).toEqual([`reasoning:${MARK_12.hidden.ko}`])
    for (const n of [1, 2, 4, 5, 6, 7, 8, 10]) expect(marks(win(n)), `step ${n}`).toEqual([])
    for (const v of [true, false]) expect(marks(winOf(view(v).scene)), `${v}`).toEqual([])
    // 넓은 배치에서는 왼쪽으로 뻗는다(오른쪽 열의 범례 · 판과 읽기 선을 피해). 띠 끝 구간은 두 줄 위
    expect(win(3).segments.find((s) => s.id === 'answer')).toMatchObject({ markSide: { wide: 'left', tall: 'right' }, markRow: { wide: 2, tall: 0 } })
    expect(win(9).segments.find((s) => s.id === 'reasoning')).toMatchObject({ markSide: { wide: 'left', tall: 'right' }, markRow: { wide: 1, tall: 0 } })
    expect(bodyOf(3)).toContain(`답 위의 "${MARK_12.oneGo.ko}" 표시`)
    expect(bodyOf(9)).toContain(`풀이 위의 "${MARK_12.hidden.ko}" 표시`)
    expect(bodyOf(3, 'en')).toContain(`label "${MARK_12.oneGo.en}" on the answer`)
    expect(bodyOf(9, 'en')).toContain(`label "${MARK_12.hidden.en}" on the reasoning`)
    expect(step(3).changes!.map((c) => c.ko).join(' ')).toContain(`"${MARK_12.oneGo.ko}"`)
    expect(step(9).changes!.map((c) => c.ko).join(' ')).toContain(`"${MARK_12.hidden.ko}"`)
  })

  it('지표 칩: 1~3단계 0토큰 · 5 / 10 · 0.8초, 4 · 5 · 7 · 9단계 80 · 9 / 10 · 2.4, 6단계 30 · 9 / 10 · 1.3, 8단계 80 · 5 / 10 · 2.4, 10단계 —', () => {
    for (const n of [1, 2, 3]) expect(chipsOf(step(n).metrics), `step ${n}`).toEqual(['0토큰', '5 / 10', '0.8초'])
    for (const n of [4, 5, 7, 9]) expect(chipsOf(step(n).metrics), `step ${n}`).toEqual(['80토큰', '9 / 10', '2.4초'])
    expect(chipsOf(step(6).metrics)).toEqual(['30토큰', '9 / 10', '1.3초'])
    expect(chipsOf(step(8).metrics)).toEqual(['80토큰', '5 / 10', '2.4초'])
    expect(chipsOf(step(4).metrics, 'en')).toEqual(['80 tokens', '9 / 10', '2.4 s'])
    expect(chipsOf(step(10).metrics)).toEqual([null, null, null])
    expect(chipsOf(view(false).metrics)).toEqual(['0토큰', '5 / 10', '0.8초'])
    expect(chipsOf(view(true).metrics)).toEqual(['80토큰', '9 / 10', '2.4초'])
    // 맞힌 질문 칩은 판의 칸에서 센다
    for (let n = 1; n <= 9; n++) {
      const b = boardOf(step(n).scene)
      if (b) expect(chipsOf(step(n).metrics)[1], `step ${n}`).toBe(`${b.cells.filter((c) => c.result === 'grounded').length}${of}${N}`)
    }
  })

  it('좋아짐 · 나빠짐: 맞힌 질문은 4 · 9단계 좋아짐, 8단계 나빠짐, 기다림은 4단계 나빠짐. 6단계의 기다림 · 풀이 칩 · 7단계의 값에는 없다', () => {
    // 6단계의 기다림(1.3초)은 바로 답할 때(0.7초)보다 길다 — 좋아짐 색을 달면 "기다림만 늘어요"와 거꾸로 읽힌다
    expect(lesson().steps.map((s) => tonesOf(s.metrics))).toEqual([',,', ',,', ',,', ',good,bad', ',,', ',,', ',,', ',bad,', ',good,', ',,'])
    for (const lang of LANGS) expect(step(6).changes!.map((c) => c[lang]).join(' '), lang).not.toMatch(/좋아짐|나빠짐|better|worse/)
    for (const v of [true, false]) expect(tonesOf(view(v).metrics), `${v}`).toBe(',,')
  })

  it('판: 칸은 그 단계의 방식을 따르고(맞음 · 틀림 둘), 칸 이름은 시험 질문, 제목은 모든 단계에서 같다', () => {
    const want: Record<number, 'direct' | 'reasoned' | 'answerFirst'> = { 1: 'direct', 4: 'reasoned', 6: 'reasoned', 7: 'reasoned', 8: 'answerFirst', 9: 'reasoned' }
    for (const [n, mode] of Object.entries(want)) {
      const b = boardOf(step(Number(n)).scene)!
      expect(b.cells.map((c) => c.result), `step ${n}`).toEqual(resultsOf_12(mode).map((r) => (r === 'right' ? 'grounded' : 'made-up')))
      expect(b.cells.map((c) => c.label), `step ${n}`).toEqual(TEST_SET_12.map((t) => t.label))
      expect(b.title, `step ${n}`).toEqual(BOARD_TITLE_12)
      expect(b).toMatchObject({ results: ['grounded', 'made-up'], slim: 'always' })
      expect(b.names).toEqual({ grounded: RESULT_NAME_12.right, 'made-up': RESULT_NAME_12.wrong })
    }
    for (const n of [2, 3, 5, 10]) expect(boardOf(step(n).scene), `step ${n}`).toBeUndefined()
    expect(BOARD_TITLE_12).toEqual({ ko: '시험 질문 10개', en: '10 test questions' })
    expect(boardOf(view(false).scene)!.cells.map((c) => c.result)).toEqual(board_12('direct').cells.map((c) => c.result))
  })

  it('말풍선: 바로 쓴 답 · 답 먼저는 빨간 테두리와 "틀림", 틀린 날짜에 빨간 밑줄. 고객의 질문은 넓은 배치에만', () => {
    const want: Record<number, { text: Text; bad: boolean; marks?: Text[]; ask: Text }> = {
      1: { text: STORY_12.wrong, bad: true, marks: [WRONG_DATE_12], ask: STORY_12.ask },
      4: { text: BUBBLE_12.reasoned, bad: false, ask: STORY_12.ask },
      6: { text: BUBBLE_12.short, bad: false, ask: SHORT_12.ask },
      8: { text: STORY_12.answerFirst, bad: true, marks: [...STORY_12.answerFirstMarks], ask: STORY_12.ask },
      9: { text: STORY_12.right, bad: false, ask: STORY_12.ask },
    }
    for (const [n, w] of Object.entries(want)) {
      const b = bubbleOf(step(Number(n)).scene)!
      const where = `step ${n}`
      expect(b.text, where).toEqual(w.text)
      expect(b.from, where).toBe('ai')
      expect(b.name, where).toEqual(w.bad ? { ko: '챗봇 · 틀림', en: 'Chatbot · Wrong' } : { ko: '챗봇', en: 'Chatbot' })
      expect(b.tone, where).toBe(w.bad ? 'bad' : undefined)
      expect(b.marks, where).toEqual(w.marks?.map((m) => ({ text: m, tone: 'bad' })))
      // 밑줄 친 말은 말풍선 글 안에 있다
      for (const m of w.marks ?? []) for (const lang of LANGS) expect(b.text[lang], `${where} ${lang}`).toContain(m[lang])
      const a = askOf(step(Number(n)).scene)!
      expect(a.text, where).toEqual(w.ask)
      expect(a.only, where).toBe('wide')
    }
    for (const n of [2, 3, 5, 10]) expect(bubbleOf(step(n).scene), `step ${n}`).toBeUndefined()
    // 풀이 뒤의 답은 풀이 줄 → 답 줄, 마지막 줄이 맞는 답이다
    for (const lang of LANGS) {
      expect(BUBBLE_12.reasoned[lang].split('\n'), lang).toEqual([STORY_12.reasoning[lang], STORY_12.right[lang]])
      expect(BUBBLE_12.short[lang].split('\n'), lang).toEqual([SHORT_12.reasoning[lang], SHORT_12.answer[lang]])
      // 답 먼저: 첫 줄은 바로 쓴 답과 같다
      expect(STORY_12.answerFirst[lang].split('\n')[0], lang).toBe(STORY_12.wrong[lang])
    }
  })

  it('말풍선 글은 줄임 없이 모두 보이고, 밑줄 친 말도 보이는 줄 안에 든다(모든 무대 크기 · 두 언어, 7단계 두 값)', () => {
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      for (const { n, scene } of allScenes())
        for (const lang of LANGS) {
          const cards = layoutScene({ scene, lang, width, height, fit }).cards
          for (const id of ['answer', 'ask']) {
            const card = cards[id]
            const e = scene.entities[id] as BubbleEntity | undefined
            if (!e) continue
            const where = `${width} ${lang} step ${n} ${id}`
            if (!card) {
              if (id === 'answer' || modeFor(width) === 'wide') bad.push(`${where}: missing`)
              continue
            }
            const m = card.body as ReturnType<typeof measureBubble>
            const words = e.text[lang].split(/\s+/).join(' ')
            if (m.lines.join(' ').split(/\s+/).join(' ') !== words) bad.push(`${where}: ${m.lines.join(' / ')}`)
            if (e.marks) {
              const got = (m.spans ?? []).flat().filter((x) => x.mark === 'bad').map((x) => x.text).join(' ').split(/\s+/).join(' ')
              if (got !== e.marks.map((x) => x.text[lang]).join(' ')) bad.push(`${where}: mark ${got}`)
            }
          }
        }
    }
    expect(bad).toEqual([])
  })

  it('7단계 "풀이 쓰기"(처음은 켬): 값마다 띠 · 판 · 말풍선 · 칩 · 읽어 줄 글이 따라 바뀐다. 흐름 id는 값마다 다르다', () => {
    const c = step(7).control!
    expect(c).toMatchObject({ type: 'toggle', id: 'reasoning', initial: true })
    expect(c.label).toEqual(TOGGLE_LABEL_12)
    expect(TOGGLE_LABEL_12).toEqual({ ko: '풀이 쓰기', en: 'Write the steps' })
    expect(view(true).announce).toEqual({
      ko: `풀이 쓰기 켬. 맞힌 질문 ${RIGHT.reasoned}${of}${N}, 풀이 ${R.reasoning}토큰, 기다림 ${s1(W.reasoned)}초.`,
      en: `Write the steps on. Questions right ${RIGHT.reasoned}${of}${N}, reasoning ${R.reasoning} tokens, wait ${s1(W.reasoned)} s.`,
    })
    expect(view(false).announce).toEqual({
      ko: `풀이 쓰기 끔. 맞힌 질문 ${RIGHT.direct}${of}${N}, 풀이 0토큰, 기다림 ${s1(W.direct)}초.`,
      en: `Write the steps off. Questions right ${RIGHT.direct}${of}${N}, reasoning 0 tokens, wait ${s1(W.direct)} s.`,
    })
    // 'true' · 'false' 글로 와도 같다(주소 · 저장된 값)
    expect(step(7).view!('true').announce).toEqual(view(true).announce)
    expect(step(7).view!('false').announce).toEqual(view(false).announce)
    const flowIds = new Set<string>()
    for (const v of [true, false]) {
      const s = view(v).scene
      expect(stripTotals({ entity: winOf(s), lang: 'ko' }).used, `${v}`).toBe(v ? 204 : 109)
      expect(bubbleOf(s)!.text, `${v}`).toEqual(v ? BUBBLE_12.reasoned : STORY_12.wrong)
      expect(bubbleOf(s)!.tone, `${v}`).toBe(v ? undefined : 'bad')
      expect(boardOf(s)!.cells.map((x) => x.result), `${v}`).toEqual(board_12(v ? 'reasoned' : 'direct').cells.map((x) => x.result))
      for (const f of s.flows) flowIds.add(f.id)
      for (const f of s.flows) for (const r of f.route) expect(s.links[r], `${v} ${f.id}`).toBeDefined()
      // 휴대폰 → 띠 선은 7단계에 없다(고객의 질문 말풍선은 그대로)
      expect(s.links.ask, `${v}`).toBeUndefined()
      expect(s.flows.some((f) => f.id === 'ask'), `${v}`).toBe(false)
    }
    expect(flowIds.size).toBe(7)
    expect(step(7).scene).toEqual(view(true).scene)
    expect(step(7).metrics).toEqual(view(true).metrics)
    // 켜고 끄면 바뀌는 칸은 6 ~ 9번이고 모두 날짜를 셈해야 하는 질문이다. 날짜 질문이 그뿐은 아니다(4 · 5 · 10번도 날짜)
    const changed = resultsOf_12('direct').flatMap((r, i) => (r !== resultsOf_12('reasoned')[i] ? [i + 1] : []))
    expect(changed).toEqual([6, 7, 8, 9])
    for (const i of changed) expect(TEST_SET_12[i - 1].order, `${i}`).toBeDefined()
    expect(TEST_SET_12.flatMap((t, i) => (t.order ? [i + 1] : []))).toEqual([4, 5, 6, 7, 8, 9, 10])
  })

  it('본문의 수는 계산과 같다', () => {
    const c = DATE_CANDIDATES_12
    expect(bodyOf(1)).toContain(`배송 규칙 ${R.rules}토큰만, 고객 칸에는 질문 ${R.question}토큰`)
    expect(bodyOf(1)).toContain(`모델이 쓴 답 ${R.answer}토큰이 차올라요`)
    expect(bodyOf(1)).toContain(`시험 질문 ${N}개를 정해 두고`)
    expect(bodyOf(1)).toContain(`${N}개 가운데 ${RIGHT.direct}개만 맞았어요`)
    expect(bodyOf(1, 'en')).toContain(`only ${RIGHT.direct} of the ${N} came back right`)
    for (const lang of LANGS) for (const r of SHIPPING_RULES_12) expect(bodyOf(2, lang), lang).toContain(r[lang])
    for (const lang of LANGS) for (const x of c.direct) expect(bodyOf(3, lang), lang).toContain(`"${x.label[lang]}`)
    expect(bodyOf(3)).toContain(`"${c.direct[0].label.ko}" 토큰이 ${c.direct[0].pct}%`)
    expect(bodyOf(3)).toContain(`맞는 "${c.direct[3].label.ko}" 토큰은 ${c.direct[3].pct}%로 넷째`)
    expect(bodyOf(4)).toContain(CUES_12.steps.text.ko)
    expect(bodyOf(4, 'en')).toContain(CUES_12.steps.text.en)
    expect(bodyOf(4)).toContain(`이 지시 ${CUES_12.steps.tokens}토큰`)
    expect(bodyOf(4)).toContain(`풀이 ${R.reasoning}토큰으로 먼저 차고, 답 ${R.answer}토큰이`)
    expect(bodyOf(4)).toContain(`${N}개 가운데 ${RIGHT.reasoned}개를 맞혔어요`)
    expect(bodyOf(4)).toContain(`틀린 ${N - RIGHT.direct}개 가운데 ${RIGHT.reasoned - RIGHT.direct}개가 이번에는 맞았어요`)
    expect(bodyOf(5)).toContain(`"${c.reasoned[0].label.ko}" 토큰이 ${c.reasoned[0].pct}%`)
    expect(bodyOf(6)).toContain(`1초에 ${WRITE_SPEED_12}토큰쯤`)
    expect(bodyOf(6)).toContain(`${s1(W.direct)}초이던 기다림이 ${s1(W.reasoned)}초가`)
    expect(bodyOf(6)).toContain(`풀이 ${R.shortReasoning}토큰을 먼저 써요`)
    expect(bodyOf(6)).toContain(`${s1(W.shortDirect)}초에서 ${s1(W.shortReasoned)}초로`)
    expect(bodyOf(6, 'en')).toContain(`from ${s1(W.shortDirect)} seconds to ${s1(W.shortReasoned)}`)
    // 6단계의 짧은 질문은 시험 질문 1번이고, 거칠 단계가 하나다
    expect(TEST_SET_12[0]).toMatchObject({ ask: SHORT_12.ask, steps: 'one' })
    expect(bodyOf(7)).toContain(`${RIGHT.direct}개와 ${RIGHT.reasoned}개를 오가요`)
    expect(bodyOf(7)).toContain('바뀌는 칸은 6 ~ 9번이고, 모두 날짜를 셈해야 하는 질문이에요')
    expect(bodyOf(7)).not.toContain('질문뿐')
    expect(bodyOf(7, 'en')).toContain('The cells that change are 6 to 9, all questions where a date has to be worked out')
    expect(bodyOf(7)).toContain('1 ~ 3번처럼 거칠 단계가 하나인 질문')
    expect(TEST_SET_12.slice(0, 3).every((t) => t.steps === 'one')).toBe(true)
    expect(bodyOf(8)).toContain(CUES_12.answerFirst.text.ko)
    expect(bodyOf(8)).toContain(`답 ${R.answer}토큰이 먼저 차고 풀이 ${R.reasoning}토큰이 뒤에`)
    expect(bodyOf(8)).toContain(`${N}개 가운데 ${RIGHT.answerFirst}개만 맞았어요`)
    expect(bodyOf(9)).toContain(CUES_12.split.text.ko)
    expect(bodyOf(9)).toContain(`그대로 ${s1(W.reasoned)}초예요`)
    expect(bodyOf(9)).toContain(`${N}개 가운데 ${RIGHT.reasoned}개를 맞혔어요`)
    expect(bodyOf(10)).toContain(`${RIGHT.direct}개에서 ${RIGHT.reasoned}개로`)
    expect(bodyOf(10)).toContain(`${s1(W.direct)}초에서 ${s1(W.reasoned)}초가`)
    expect(bodyOf(10, 'en')).toContain(`from ${RIGHT.direct} to ${RIGHT.reasoned}`)
    // 정산표의 기다림도 같은 값
    const recap = step(10).scene.entities.panel as PanelEntity
    expect(recap.lines.at(-1)!.value).toEqual({ ko: `기다림 ${s1(W.direct)}초 → ${s1(W.reasoned)}초`, en: `Wait ${s1(W.direct)} s → ${s1(W.reasoned)} s` })
    for (const lang of LANGS) for (let n = 1; n <= 10; n++) expect(bodyOf(n, lang), `${lang} ${n}`).not.toMatch(/\d \/ \d/)
  })

  it('따옴표로 든 말과 수 바로 뒤에 받침 따라 바뀌는 조사가 없다', () => {
    const texts = lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])].map((t) => plain(t.ko)))
    const quoted = texts.flatMap((t) => [...t.matchAll(/"[^"]+"[이가을를은는의와과로도만]/g)].map((m) => t.slice(Math.max(0, m.index! - 8), m.index! + m[0].length + 4)))
    expect(quoted).toEqual([])
    const numbers = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(numbers).toEqual([])
  })

  it('대조는 둘까지, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    const ko = prose('ko').flatMap((t) => t.match(/뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|, not |지 않고|만 하지 않|만이 아니|지 않거든/g) ?? [])
    expect(ko.length, ko.join()).toBeLessThanOrEqual(2)
    const en = prose('en').flatMap((t) => t.match(/, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|never at|doesn't make/g) ?? [])
    expect(en.length, en.join()).toBeLessThanOrEqual(2)
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of prose('ko')) expect(t, t).not.toMatch(/셈이에요|셈이죠|사실상|결국|핵심은|마법/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b|\bjust\b/i)
    expect(prose('ko').join(' ').match(/는데/g)?.length ?? 0).toBeLessThanOrEqual(3)
  })

  it('모델을 사람처럼 쓰지 않는다: 따옴표 밖 본문에 "생각"·"고민"·"이해"가 없고, 영어에 think · understand · know가 없다', () => {
    for (const t of prose('ko')) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/생각|고민|이해하|알아차|깨달/)
    for (const t of prose('en')) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\bthink|\bthought|\bunderstand|\bknows?\b|\brealiz|\bfigures? out/i)
  })

  it('"누구나" 본문에 개발자 낱말 · 돈 이야기 · 모델 이름이 없고, 한국어 본문에 로마자가 없다', () => {
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/시스템 프롬프트|프롬프트|사고 사슬|생각의 사슬|제로샷|퓨샷|추론 모델|토큰 예산|API|비용|요금|가격|원\b/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bsystem\b|\bprompt|chain[- ]of[- ]thought|\bCoT\b|zero-shot|few-shot|reasoning model|JSON|\bAPI\b|\bcost|\bprice|\$/i)
    for (const s of lesson().steps)
      if (s.forBuilders) for (const lang of LANGS) expect(s.forBuilders[lang], s.forBuilders[lang]).not.toMatch(/GPT|Claude|Gemini|Llama|o1\b|DeepSeek|\$|달러|원당|per million/i)
  })

  it('이 레슨의 이름: "모델이 받는 글"은 줄이지 않고, 풀이 · 거칠 단계는 처음 나올 때 정한다. 띠 · 범례 이름은 본문의 낱말과 같다', () => {
    for (const t of prose('ko')) expect(t.replace(/모델이 받는 글/g, ''), t).not.toMatch(/받는 글/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bthe input\b/i)
    expect(step(4).body.map((b) => b.ko).join(' ')).toContain('<span class="term">풀이</span>')
    expect(step(4).body.map((b) => b.en).join(' ')).toContain('<span class="term">reasoning</span>')
    expect(bodyOf(2)).toContain('거칠 단계라고 불러요')
    expect(bodyOf(2, 'en')).toContain('calls each of these moves a step')
    // 4단계에서 처음 정하기 전에는 "풀이"를 쓰지 않는다
    for (const n of [1, 2, 3]) expect(bodyOf(n), `step ${n}`).not.toMatch(/풀이/)
    expect(SEG_LABEL_12.reasoning).toEqual({ ko: '풀이', en: 'Reasoning' })
    expect(bodyOf(7)).toContain(`설정 칸의 ${CUE_LABEL_12.steps.ko}`)
    expect(bodyOf(6)).toContain(`${CUE_LABEL_12.steps.ko}가 있으면`)
    expect(bodyOf(7)).toContain(`"${TOGGLE_LABEL_12.ko}" 칸`)
    expect(bodyOf(7, 'en')).toContain(`"${TOGGLE_LABEL_12.en}"`)
  })

  it('만드는 사람에게 상자는 2~10단계에 하나씩(1단계는 물음만 연다)', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true])
  })

  it('11강 마지막 콜아웃이 12강을, 12강 마지막 콜아웃이 다음 레슨을 가리킨다', () => {
    const l11 = lessons.find((l) => l.id === 'teaching-by-example')!
    expect(l11.steps.at(-1)!.callout!.text.ko).toContain(lesson().title.ko)
    expect(l11.steps.at(-1)!.callout!.text.en).toContain(lesson().title.en)
    expect(step(10).callout).toMatchObject({ kind: 'next' })
    const next = ALL_LESSONS[ALL_LESSONS.findIndex((l) => l.id === 'room-to-think') + 1]
    expect(step(10).callout!.text.ko).toContain(next.title.ko)
    expect(step(10).callout!.text.en).toContain(next.title.en)
    expect(lesson().goals!.map((g) => g.step)).toEqual([3, 5, 6, 8, 9])
  })

  it('맞춤: 넓은 배치 950 0.80 · 822 0.78, 662 · 654 0.62, 600 0.54, 좁은 배치 584 0.80 · 326 0.66 · 294 0.60, 398 · 356 0.54 이상', () => {
    const want: [number, number, number][] = [
      [950, 560, 0.8],
      [822, 522, 0.78],
      [662, 520, 0.62],
      [654, 520, 0.62],
      [600, 520, 0.54],
      [584, 600, 0.8],
      [398, 600, 0.54],
      [356, 600, 0.54],
      [326, 640, 0.66],
      [294, 640, 0.6],
    ]
    for (const [w, h, k] of want) {
      const fit = fitAt(w, h)
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k - 1e-9)
    }
  })

  it('읽기 선은 표시의 세로 선 · 알약을 가로지르지 않는다(모든 배치·언어 · 7단계 두 값)', () => {
    type Pt = { x: number; y: number }
    const side = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
    const cross = (a: Pt, b: Pt, c: Pt, d: Pt) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
    const hits = (segs: [Pt, Pt][], line: Pt[]) => segs.some(([a, b]) => line.some((p, j) => j > 0 && cross(a, b, line[j - 1], p)))
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      lessonScenes(lesson()).forEach((scene, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          for (const id of ['read', 'fill']) {
            const line = l.links[id]?.pts ?? []
            for (const m of l.things.window?.marks ?? []) {
              const b = m.box
              const stem: [Pt, Pt] = [m.tip, { x: m.tip.x, y: b.y + b.h }]
              const edges: [Pt, Pt][] = [[{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }], [{ x: b.x, y: b.y + b.h }, { x: b.x + b.w, y: b.y + b.h }], [{ x: b.x, y: b.y }, { x: b.x, y: b.y + b.h }], [{ x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }]]
              if (hits([stem, ...edges], line)) bad.push(`${width} ${lang} scene ${i} ${m.seg} × ${id}`)
            }
          }
        }
      })
    }
    expect(bad.join('\n')).toBe('')
  }, SLOW)

  it('좁은 배치에서는 말풍선이 위, 판 · 막대 · 정리표가 아래다(모든 폭 · 언어 · 7단계 두 값)', () => {
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      if (modeFor(width) !== 'tall') continue
      const fit = fitAt(width, height)
      for (const { n, scene } of allScenes())
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          const a = l.cards.answer?.box
          if (!a) continue
          for (const id of ['board', 'bars', 'panel']) {
            const b = l.cards[id]?.box
            if (b && a.y + a.h > b.y) bad.push(`${width} ${lang} step ${n} ${id}`)
          }
        }
    }
    expect(bad).toEqual([])
  })

  it('읽기 선의 이름은 넓은 배치에서 늘 그려진다. 좁은 배치에서는 6 · 8 · 9단계 말고 늘(이어 쓰기 · 질문 선과 "숨김" 표시가 자리를 차지한다). 질문 선의 이름은 넓은 배치에만', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      const wide = modeFor(width) === 'wide'
      for (const { n, scene } of allScenes())
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          if (scene.links.read && !l.links.read?.label && (wide || !['6', '8', '9'].includes(n))) missing.push(`${width} ${lang} step ${n} read`)
          // 한국어 넓은 배치에는 질문 선의 이름도 늘 있다(영어 "question"은 662 이하에서 읽기 선 이름에 자리를 내준다)
          if (scene.links.ask && wide && lang === 'ko' && !l.links.ask?.label) missing.push(`${width} ${lang} step ${n} ask`)
          if (scene.links.ask && !wide && l.links.ask?.label) missing.push(`${width} ${lang} step ${n} ask label in tall`)
        }
    }
    expect(missing.join('\n')).toBe('')
  }, SLOW)
})

describe('13강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'long-material')!
  const step = (n: number) => lesson().steps[n - 1]
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const IDS = ['material', 'relevant', 'right']
  const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    IDS.map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } | string } | null>)[id]
      return v ? (typeof v.value === 'string' ? v.value : v.value[lang]) : null
    })
  const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, { tone?: string } | null>)[id]?.tone ?? '').join(',')
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  /** 화면에 보이는 모든 글(제목 · 본문 · 콜아웃 · 바뀐 것 · 만드는 사람에게 · 짧은 이름) */
  const screenText = (lang: 'ko' | 'en') =>
    lesson().steps.flatMap((s) => [s.short, s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])].map((t) => plain(t[lang])))
  const fitAt = (width: number, height: number) => fitScenes({ scenes: lessonScenes(lesson()), width, height })
  const winOf = (scene: Scene) => scene.entities.window as StripEntity
  const win = (n: number) => winOf(step(n).scene)
  const boardOf = (scene: Scene) => scene.entities.board as BoardEntity | undefined
  const bubbleOf = (scene: Scene) => scene.entities.answer as BubbleEntity | undefined
  const view = (v: string) => step(7).view!(v)
  const R = LESSON_13.RIGHT
  const N = QUESTIONS_13.length
  const M = MATERIALS_13
  const rows = (e: StripEntity, lang: Lang = 'ko') => legendEntries({ entity: e, lang }).map((x) => `${x.label} ${x.value}`)
  /** 7단계 네 값까지 넣은 장면들 */
  const allScenes = () => [...lesson().steps.map((s, i) => ({ n: String(i + 1), scene: s.scene })), ...AMOUNTS_13.map((a) => ({ n: `7:${a}`, scene: view(a).scene }))]

  it('단계 꼬리표: 1 문제 · 2 준비 · 3 · 4 원리 · 5 기법 · 6 맞바꿈 · 7 원리 · 8 · 9 기법 · 10 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'insight', 'technique', 'tradeoff', 'insight', 'technique', 'technique', 'recap'])
  })

  it('설계 3절의 수: 자료 다섯 · 창 100,000 · 자료 양 넷 · 맞힌 질문 · 후보 · 자리 막대 · 머리글 · 지시 · 옮겨 쓴 문장', () => {
    expect(MATERIAL_IDS_13.map((id) => M[id].tokens)).toEqual([1000, 2000, 30000, 15000, 12000])
    expect(MATERIAL_IDS_13.map((id) => M[id].relevant)).toEqual([1000, 2000, 1000, 0, 0])
    expect(WINDOW_13).toBe(100000)
    expect(AMOUNTS_13.map((a) => materialOf_13(a))).toEqual([1000, 3800, 33000, 60000])
    expect(AMOUNTS_13.map((a) => relevantPct_13(a))).toEqual([100, 100, 12, 7])
    expect(N).toBe(10)
    expect(R).toEqual({ notes: 3, picked: 9, products: 8, all: 5, headers: 8, quote: 10 })
    // 판에서 센 수와 lib의 표가 같다
    for (const c of COLUMNS_13) expect(R[c], c).toBe(rightCount_13(c))
    expect(LESSON_13).toMatchObject({ ALL: 60000, PICKED: 3800, NOTES: 1000, USED_ALL: 4000 })
    expect(CANDIDATES_13.map((c) => c.pct)).toEqual([46, 38, 7, 4])
    expect(CANDIDATES_13[0].label.ko).toBe(WRONG_DAYS_13.ko)
    expect(POSITIONS_13.map((p) => p.pct)).toEqual([91, 58, 86])
    expect(POSITION_TRIES_13).toBe(100)
    expect(LONG_TOKENS_13).toEqual({ answer: 20, quote: 25, header: 20 })
    expect([MATERIAL_CUES_13.headers.tokens, MATERIAL_CUES_13.quote.tokens]).toEqual([20, 25])
    // 질문은 1강의 것, 환불 기간 7일은 쇼핑몰 안내의 문장
    expect(STORY_13.ask).toEqual(ASK_1)
    expect(QUOTE_13.text.ko).toContain('7일')
  })

  it('지표 칩: 단계마다 자료 · 쓰이는 비율 · 맞힌 질문, 좋아짐/나빠짐은 5 · 6 · 9단계의 맞힌 질문에만', () => {
    const want: (string | null)[][] = [
      ['60,000토큰', '7%', '5 / 10'],
      ['60,000토큰', '7%', '5 / 10'],
      ['60,000토큰', '7%', '5 / 10'],
      ['60,000토큰', '7%', '5 / 10'],
      ['3,800토큰', '100%', '9 / 10'],
      ['1,000토큰', '100%', '3 / 10'],
      ['60,000토큰', '7%', '5 / 10'],
      ['60,000토큰', '7%', '8 / 10'],
      ['60,000토큰', '7%', '10 / 10'],
      [null, null, null],
    ]
    expect(lesson().steps.map((s) => chipsOf(s.metrics))).toEqual(want)
    expect(chipsOf(step(1).metrics, 'en')).toEqual(['60,000 tokens', '7%', '5 / 10'])
    expect(lesson().steps.map((s) => tonesOf(s.metrics))).toEqual([',,', ',,', ',,', ',,', ',,good', ',,bad', ',,', ',,', ',,good', ',,'])
  })

  it('판: 칸 열 개, 맞음 수가 칩과 같다. 4단계 판은 다 넣음, 2 · 3 · 10단계에는 판이 없다', () => {
    const want: (number | null)[] = [5, null, null, 5, 9, 3, 5, 8, 10, null]
    lesson().steps.forEach((s, i) => {
      const b = boardOf(s.scene)
      if (want[i] === null) return expect(b, `step ${i + 1}`).toBeUndefined()
      expect(b!.cells, `step ${i + 1}`).toHaveLength(N)
      expect(b!.cells.filter((c) => c.result === 'grounded').length, `step ${i + 1}`).toBe(want[i])
      expect(b!.title).toEqual({ ko: '시험 질문 10개', en: '10 test questions' })
    })
    // 틀리는 칸: 다 넣음 1 ~ 3 · 7 · 8번, 골라 넣음 10번, 안내만 4 ~ 10번, 머리글 7 · 8번
    const wrong = (n: number) => boardOf(step(n).scene)!.cells.flatMap((c, i) => (c.result === 'made-up' ? [i + 1] : []))
    expect(wrong(1)).toEqual([1, 2, 3, 7, 8])
    expect(wrong(5)).toEqual([10])
    expect(wrong(6)).toEqual([4, 5, 6, 7, 8, 9, 10])
    expect(wrong(8)).toEqual([7, 8])
    expect(wrong(9)).toEqual([])
  })

  it('7단계 고르기: 값 넷, 처음은 다 넣음. 띠 · 판 · 칩 · 말풍선 · 읽어 줄 글이 같은 값을 쓴다', () => {
    const c = step(7).control!
    expect(c).toMatchObject({ type: 'choice', id: 'amount', initial: 'all' })
    expect((c as { options: { value: string }[] }).options.map((o) => o.value)).toEqual(['notes', 'picked', 'products', 'all'])
    expect(chipsOf(step(7).metrics)).toEqual(chipsOf(view('all').metrics))
    for (const a of AMOUNTS_13) {
      const v = view(a)
      const right = boardOf(v.scene)!.cells.filter((x) => x.result === 'grounded').length
      expect(right, a).toBe(R[a])
      expect(chipsOf(v.metrics), a).toEqual([`${fmt(materialOf_13(a))}토큰`, `${relevantPct_13(a)}%`, `${right} / 10`])
      expect(tonesOf(v.metrics), a).toBe(',,')
      expect(v.announce!.ko, a).toBe(`자료 양 ${AMOUNT_LABEL_13[a].ko}. 자료 ${fmt(materialOf_13(a))}토큰, 쓰이는 비율 ${relevantPct_13(a)}%, 맞힌 질문 ${right} / 10.`)
      expect(v.announce!.en, a).toContain(`questions right ${right} / 10`)
      // 띠의 자료 구간은 고른 값의 자료
      const parts = winOf(v.scene).segments.filter((s) => s.role === 'system' && !s.tag).map((s) => s.id)
      expect(parts, a).toEqual(amountParts_13(a).map((p) => p.id))
      // 말풍선: 1번 질문이 맞으면 7일, 틀리면 14일(빨강)
      const bubble = bubbleOf(v.scene)!
      expect(bubble.tone === 'bad', a).toBe(QUESTIONS_13[0].results[a] !== 'right')
    }
  })

  it('띠: 창 100,000(제목은 창 크기만), 띠 길이는 단계마다 같고, 칸 순서는 설정 → 고객 → 챗봇', () => {
    for (let n = 1; n <= 10; n++) {
      expect(win(n).capacity, `${n}`).toBe(WINDOW_13)
      expect(win(n).tagged, `${n}`).toBe(true)
      expect(win(n).title, `${n}`).toEqual({ ko: '창 · 100,000토큰', en: 'Window · 100,000 tokens' })
      expect(win(n).width, `${n}`).toEqual(win(1).width)
    }
    const ids = (e: StripEntity) => e.segments.map((s) => s.id)
    expect(ids(win(1))).toEqual(['tag-setup', 'notes', 'faq', 'products', 'notices', 'reviews', 'tag-customer', 'question', 'tag-chatbot', 'answer'])
    expect(ids(win(5))).toEqual(['tag-setup', 'notes', 'faq', 'products', 'tag-customer', 'question', 'tag-chatbot', 'answer'])
    expect(ids(win(6))).toEqual(['tag-setup', 'notes', 'tag-customer', 'question', 'tag-chatbot', 'answer'])
    expect(ids(win(9))).toEqual([
      'tag-setup', 'header-notes', 'notes', 'header-faq', 'faq', 'header-products', 'products', 'header-notices', 'notices', 'header-reviews', 'reviews', 'cue-headers', 'cue-quote',
      'tag-customer', 'question', 'tag-chatbot', 'quote', 'answer',
    ])
    expect(ids(win(10))).toEqual(ids(win(5)))
    // 5단계의 고른 상품 넷은 구간 하나 800
    expect(win(5).segments.find((s) => s.id === 'products')!.size).toBe(800)
    // 띠의 합: 자료 + 머리글 · 지시 + 이름표 · 질문 · 답(두 언어의 질문 토큰이 다르다)
    const used = (n: number, lang: Lang) => stripTotals({ entity: win(n), lang }).used
    expect([1, 5, 6, 8, 9].map((n) => used(n, 'ko'))).toEqual([60038, 3838, 1038, 60158, 60208])
    expect(used(1, 'en')).toBe(60040)
  })

  it('범례: 자료는 한 줄 "자료"(칩과 같은 수), 머리글 20×5 · 이름표 3×3 · 남은 자리. 지시 이름은 단계마다 다르다', () => {
    expect(rows(win(1))).toEqual(['자료 60,000', '질문 9', '답 20', '이름표 3×3', '남은 자리 39,962'])
    expect(rows(win(5))).toEqual(['자료 3,800', '질문 9', '답 20', '이름표 3×3', '남은 자리 96,162'])
    expect(rows(win(6))).toEqual(['자료 1,000', '질문 9', '답 20', '이름표 3×3', '남은 자리 98,962'])
    expect(rows(win(8))).toEqual(['자료 60,000', '따를 쪽 지시 20', '질문 9', '답 20', '머리글 20×5', '이름표 3×3', '남은 자리 39,842'])
    expect(rows(win(9))).toEqual(['자료 60,000', '따를 쪽 지시 20', '옮겨 쓰기 지시 25', '질문 9', '옮겨 쓴 문장 25', '답 20', '머리글 20×5', '이름표 3×3', '남은 자리 39,792'])
    expect(rows(win(9), 'en')).toEqual(['Material 60,000', 'Notes first 20', 'Quote first 25', 'Question 11', 'Quote 25', 'Answer 20', 'Headers 20×5', 'Tags 3×3', 'Room left 39,790'])
    expect(MATERIAL_LABEL_13).toEqual({ ko: '자료', en: 'Material' })
    expect(lesson().metrics.find((m) => m.id === 'material')!.label).toEqual(MATERIAL_LABEL_13)
    // 이웃한 자료는 면을 번갈아 옅게(둘째 · 넷째)
    expect(win(1).segments.filter((s) => s.role === 'system' && !s.tag).map((s) => s.tone ?? '')).toEqual(['', 'light', '', 'light', ''])
  })

  it('표시는 2단계에만, 안내 "7일" · 공지 "14일"', () => {
    lesson().steps.forEach((s, i) => {
      const marks = winOf(s.scene).segments.filter((x) => x.mark).map((x) => `${x.id} ${x.mark!.ko}`)
      expect(marks, `step ${i + 1}`).toEqual(i === 1 ? ['notes 7일', 'notices 14일'] : [])
    })
    expect(MARK_13).toEqual({ notes: { ko: '7일', en: '7 days' }, notices: { ko: '14일', en: '14 days' } })
  })

  it('말풍선은 챗봇 칸을 채우는 흐름과 함께 끝나고(live.over = 채움 패킷의 합), 1번 질문의 결과를 따른다', () => {
    for (const { n, scene } of allScenes()) {
      const b = bubbleOf(scene)
      if (!b) continue
      const live = b.live!
      const flowIds = typeof live.flow === 'string' ? [live.flow] : [...live.flow]
      const fills = scene.flows.filter((f) => flowIds.includes(f.id))
      expect(fills.length, n).toBe(flowIds.length)
      // 9단계는 흐름마다 줄 하나(옮겨 쓴 줄 · 답 줄) — over가 흐름마다의 배열이고, 말풍선 글의 줄 수와 같다
      if (Array.isArray(live.over)) {
        expect(live.over, n).toEqual(fills.map((f) => f.count ?? 0))
        for (const lang of ['ko', 'en'] as const) expect(b.text[lang].split('\n').length, `${n} ${lang}`).toBe(fills.length)
      } else expect(live.over, n).toBe(fills.reduce((a, f) => a + (f.count ?? 0), 0))
      const segFills = winOf(scene).segments.filter((s) => s.fill).map((s) => s.fill!.flow)
      expect(segFills.sort(), n).toEqual(flowIds.sort())
    }
    expect(bubbleOf(step(1).scene)!.tone).toBe('bad')
    for (const n of [5, 6, 8, 9]) expect(bubbleOf(step(n).scene)!.tone, `${n}`).toBeUndefined()
    expect(bubbleOf(step(9).scene)!.live!.over).toEqual([5, 4])
    // 9단계: 옮겨 쓴 문장 → 답, 옮겨 쓴 문장은 쇼핑몰 안내에 있다
    expect(win(9).segments.slice(-2).map((s) => s.id)).toEqual(['quote', 'answer'])
    expect(SHOP_NOTES_TEXT_13.ko).toContain(QUOTE_13.text.ko)
    expect(SHOP_NOTES_TEXT_13.en).toContain(QUOTE_13.text.en)
  })

  it('본문의 수는 표와 같다', () => {
    expect(bodyOf(1)).toContain(`모두 ${fmt(60000)}토큰이에요`)
    expect(bodyOf(1)).toContain(`${N}개 가운데 ${R.all}개만 맞았어요`)
    expect(bodyOf(1, 'en')).toContain(`Only ${R.all} came back right`)
    expect(bodyOf(2)).toContain(`창은 ${fmt(WINDOW_13)}토큰이라 자료 ${fmt(60000)}토큰이 다 들어가요`)
    expect(bodyOf(2)).toContain(`${fmt(4000)}토큰이라 ${relevantPct_13('all')}%예요`)
    expect(bodyOf(2)).toContain(QUOTE_13.text.ko)
    expect(bodyOf(2)).toContain(NOTICES_13[0].ko)
    for (const c of CANDIDATES_13) expect(bodyOf(3)).toContain(`"${c.label.ko}" 토큰`)
    for (const c of CANDIDATES_13) expect(bodyOf(3)).toContain(`${c.pct}%`)
    expect(bodyOf(4)).toContain(`${POSITION_TRIES_13}번씩`)
    for (const p of POSITIONS_13) expect(bodyOf(4)).toContain(`${p.pct}%`)
    expect(bodyOf(4)).toContain(PRODUCT_FACTS_13.boots.size.ko)
    expect(bodyOf(4)).toContain(PRODUCT_FACTS_13.slippers.size.ko)
    expect(bodyOf(5)).toContain(`${fmt(800)}토큰이고, 자료는 모두 ${fmt(3800)}토큰`)
    expect(bodyOf(5)).toContain(`${N}개 가운데 ${R.picked}개를 맞혔어요`)
    expect(bodyOf(5)).toContain(PRODUCT_FACTS_13.liners.listed.ko)
    expect(bodyOf(6)).toContain(`쇼핑몰 안내 ${fmt(1000)}토큰만`)
    expect(bodyOf(6)).toContain(`${N}개 가운데 ${R.notes}개로 줄었어요`)
    expect(bodyOf(7)).toContain(`${R.notes}개, ${R.picked}개, ${R.products}개, ${R.all}개로 늘다가 줄어요`)
    expect(bodyOf(7)).toContain('100%, 100%, 12%, 7%')
    expect(bodyOf(7)).toContain(`${fmt(30000)}토큰 가운데 시험 질문에 쓰이는 몫이 ${fmt(1000)}토큰`)
    expect(bodyOf(8)).toContain(MATERIAL_CUES_13.headers.text.ko)
    expect(bodyOf(8)).toContain(`맞힌 질문이 ${N}개 가운데 ${R.headers}개가 됐어요`)
    expect(bodyOf(9)).toContain(MATERIAL_CUES_13.quote.text.ko)
    expect(bodyOf(9)).toContain(`옮겨 쓴 문장 ${LONG_TOKENS_13.quote}토큰이 먼저 차고, 답 ${LONG_TOKENS_13.answer}토큰이`)
    expect(bodyOf(9)).toContain(`${N}개를 모두 맞혔어요`)
    expect(bodyOf(10)).toContain(`${fmt(60000)}토큰에서 ${fmt(3800)}토큰으로`)
    expect(bodyOf(10)).toContain(`${R.all}개에서 ${R.picked}개로`)
    expect(bodyOf(10, 'en')).toContain(`from ${R.all} to ${R.picked}`)
    // 본문에는 "5 / 10" 꼴을 쓰지 않는다(칩의 꼴)
    for (const lang of LANGS) for (let n = 1; n <= 10; n++) expect(bodyOf(n, lang), `${lang} ${n}`).not.toMatch(/\d \/ \d/)
  })

  it('11강의 상품과 같다: 털 안감 부츠는 정사이즈, 털 슬리퍼는 한 치수 작게', () => {
    expect(PRODUCT_FACTS_13.boots.name.ko).toBe('털 안감 부츠')
    expect(PRODUCT_FACTS_13.boots.size.ko).toBe('정사이즈')
    expect(PRODUCT_FACTS_13.slippers.name.ko).toBe('털 슬리퍼')
    expect(PRODUCT_FACTS_13.slippers.size.ko).toBe('한 치수 작게')
  })

  it('따옴표로 든 말과 수 바로 뒤에 받침 따라 바뀌는 조사가 없다', () => {
    const texts = lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])].map((t) => plain(t.ko)))
    const quoted = texts.flatMap((t) => [...t.matchAll(/"[^"]+"[이가을를은는의와과로도만]/g)].map((m) => t.slice(Math.max(0, m.index! - 8), m.index! + m[0].length + 4)))
    expect(quoted).toEqual([])
    const numbers = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(numbers).toEqual([])
  })

  it('대조는 둘까지, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    const ko = prose('ko').flatMap((t) => t.match(/뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|, not |지 않고|만 하지 않|만이 아니|지 않거든/g) ?? [])
    expect(ko.length, ko.join()).toBeLessThanOrEqual(2)
    const en = prose('en').flatMap((t) => t.match(/, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|never at|doesn't make/g) ?? [])
    expect(en.length, en.join()).toBeLessThanOrEqual(2)
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of prose('ko')) expect(t, t).not.toMatch(/셈이에요|셈이죠|사실상|결국|핵심은|마법|무게|덜어 ?내/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b|\bjust\b|\bweigh/i)
    expect(prose('ko').join(' ').match(/는데/g)?.length ?? 0).toBeLessThanOrEqual(3)
  })

  it('모델을 사람처럼 쓰지 않는다: 따옴표 밖 본문에 "생각"·"고민"·"이해"가 없고, 영어에 think · understand · know가 없다', () => {
    for (const t of prose('ko')) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/생각|고민|이해하|알아차|깨달/)
    for (const t of prose('en')) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\bthink|\bthought|\bunderstand|\bknows?\b|\brealiz|\bfigures? out/i)
  })

  it('"누구나" 본문에 개발자 낱말 · 돈 이야기 · 모델 이름이 없고, 한국어 본문에 로마자가 없다', () => {
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/프롬프트|컨텍스트|검색|RAG|캐시|메타데이터|API|비용|요금|단가|비싸|돈|가격|원\b/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bprompt|\bcontext\b|\bsearch|\bretriev|\bRAG\b|\bcach(e|ing)|metadata|\bAPI\b|\bcost|\bprice|\bcheap|\bexpensive|\bmoney|\$/i)
    for (const s of lesson().steps)
      if (s.forBuilders) for (const lang of LANGS) expect(s.forBuilders[lang], s.forBuilders[lang]).not.toMatch(/GPT|Claude|Gemini|Llama|o1\b|DeepSeek|Mistral|\$|달러|원당|per million/i)
  })

  it('레슨 이름: 화면 글에 "N강"이 없고, 앞 레슨은 서수(첫 · 두 번째 · 네 번째 · 여섯 번째 · 여덟 번째 · 아홉 번째)와 "지난 레슨"으로 부른다', () => {
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/\d+\s*강/)
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\blesson \d+\b|\bL\d+\b/i)
    const ko = prose('ko').join(' ')
    for (const name of ['첫 레슨', '두 번째 레슨', '네 번째 레슨', '여섯 번째 레슨', '여덟 번째 레슨', '아홉 번째 레슨', '지난 레슨', '다음 레슨']) expect(ko, name).toContain(name)
    const en = prose('en').join(' ')
    for (const name of ['the first lesson', 'the second lesson', 'the fourth lesson', 'the sixth lesson', 'the eighth lesson', 'the ninth lesson', 'the last lesson', 'the next lesson']) expect(en.toLowerCase(), name).toContain(name)
    // 이 레슨이 정하는 이름: 골라 넣기(5단계) · 머리글(8단계)
    expect(bodyOf(5)).toContain('골라 넣기라고 불러요')
    expect(bodyOf(5, 'en')).toContain('calls that hand-picking')
    expect(bodyOf(8)).toContain('머리글이라고 불러요')
    expect(bodyOf(8, 'en')).toContain('calls that line a header')
    for (const n of [1, 2, 3, 4, 5, 6, 7]) expect(bodyOf(n), `step ${n}`).not.toMatch(/머리글/)
    // 영어 본문에서 자주 묻는 질문은 처음에 풀어 쓰고, 뒤로는 FAQ
    expect(bodyOf(1, 'en')).toContain('frequently asked questions (FAQ)')
  })

  it('만드는 사람에게 상자는 2~10단계에 하나씩(1단계는 물음만 연다)', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true])
  })

  it('12강 마지막 콜아웃이 13강을, 13강 마지막 콜아웃이 다음 레슨을 가리킨다', () => {
    const l12 = lessons.find((l) => l.id === 'room-to-think')!
    expect(l12.steps.at(-1)!.callout!.text.ko).toContain(lesson().title.ko)
    expect(l12.steps.at(-1)!.callout!.text.en).toContain(lesson().title.en)
    expect(step(10).callout).toMatchObject({ kind: 'next' })
    const next = ALL_LESSONS[ALL_LESSONS.findIndex((l) => l.id === 'long-material') + 1]
    expect(step(10).callout!.text.ko).toContain(next.title.ko)
    expect(step(10).callout!.text.en).toContain(next.title.en)
    expect(lesson().goals!.map((g) => g.step)).toEqual([3, 4, 6, 8, 9])
  })

  it('2강의 콜아웃은 이 레슨 4단계와 같은 말을 한다: 긴 글의 가운데 부분', () => {
    const l2 = lessons.find((l) => l.id === 'tokens-and-memory')!
    const callouts = l2.steps.flatMap((s) => (s.callout ? [s.callout.text] : []))
    const long = callouts.find((t) => t.ko.includes('글이 아주 길면'))!
    expect(long.ko).toContain('가운데 부분이 덜 쓰이기도 해요')
    expect(long.en).toContain('the part in the middle can get used less')
    expect(long.ko).not.toContain('앞부분')
  })

  it('맞춤: 넓은 배치 950 0.80 · 822 0.78 · 662 · 654 0.60 · 600 0.54, 좁은 배치 584 0.80 · 398 · 356 0.54 · 326 · 294 0.60 이상', () => {
    const want: [number, number, number][] = [
      [950, 560, 0.8],
      [822, 522, 0.78],
      [662, 520, 0.6],
      [654, 520, 0.6],
      [600, 520, 0.54],
      [584, 600, 0.8],
      [398, 600, 0.54],
      [356, 600, 0.54],
      [326, 640, 0.6],
      [294, 640, 0.6],
    ]
    for (const [w, h, k] of want) {
      const fit = fitAt(w, h)
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k - 1e-9)
    }
  })

  it('좁은 배치에서는 말풍선이 위, 판 · 막대 · 정리표가 아래다. 고객의 질문 말풍선은 넓은 배치에만(모든 폭 · 언어 · 7단계 네 값)', () => {
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      const tall = modeFor(width) === 'tall'
      for (const { n, scene } of allScenes())
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          if (tall && l.cards.ask) bad.push(`${width} ${lang} step ${n} ask in tall`)
          const a = l.cards.answer?.box
          if (!tall || !a) continue
          for (const id of ['board', 'bars', 'panel']) {
            const b = l.cards[id]?.box
            if (b && a.y + a.h > b.y) bad.push(`${width} ${lang} step ${n} ${id}`)
          }
        }
    }
    expect(bad).toEqual([])
  }, SLOW)
})

describe('14강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'checking-answers')!
  const step = (n: number) => lesson().steps[n - 1]
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const IDS = ['checked', 'missed']
  const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    IDS.map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } | string } | null>)[id]
      return v ? (typeof v.value === 'string' ? v.value : v.value[lang]) : null
    })
  const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, { tone?: string } | null>)[id]?.tone ?? '').join(',')
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  /** 화면에 보이는 모든 글(제목 · 본문 · 콜아웃 · 바뀐 것 · 만드는 사람에게 · 짧은 이름) */
  const screenText = (lang: 'ko' | 'en') =>
    lesson().steps.flatMap((s) => [s.short, s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])].map((t) => plain(t[lang])))
  const fitAt = (width: number, height: number) => fitScenes({ scenes: lessonScenes(lesson()), width, height })
  const boardOf = (scene: Scene) => scene.entities.board as BoardEntity | undefined
  const cellsWhere = (b: BoardEntity, f: (c: BoardEntity['cells'][number]) => boolean) => b.cells.flatMap((c, i) => (f(c) ? [i + 1] : []))
  const { POL, FLG, ALL, BOTH, NO_CITE, FLAGGED_RIGHT } = LESSON_14

  it('단계 꼬리표: 1 문제 · 2 준비 · 3 원리 · 4 방법 · 5 원리 · 6 방법 · 7 맞바꿈 · 8 원리 · 9 방법 · 10 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'technique', 'insight', 'technique', 'tradeoff', 'insight', 'technique', 'recap'])
  })

  it('설계 3절의 수: 답 20 · 틀린 다섯 · 방법 넷 · 시간 · 꼬리표 지시 15 · 꼬리표 10', () => {
    expect(CK.DAY).toBe(20)
    expect(CK.ANSWERS).toHaveLength(CK.DAY)
    expect(CK.WRONG).toEqual([3, 5, 10, 12, 16])
    expect(CK.POLICY).toEqual([1, 6, 10, 14, 16])
    expect(CK.FLAGGED).toEqual([3, 5, 8, 10, 15, 20])
    expect([POL, FLG, ALL, BOTH]).toEqual([
      { checked: 5, missed: 3, minutes: 5 },
      { checked: 6, missed: 2, minutes: 6 },
      { checked: 20, missed: 0, minutes: 20 },
      { checked: 10, missed: 1, minutes: 10 },
    ])
    expect(NO_CITE).toEqual([3, 8, 15])
    expect(FLAGGED_RIGHT).toEqual([8, 15, 20])
    expect([CK.minutesFor('all', CK.BIG_DAY), CK.minutesFor('flagged', CK.BIG_DAY)]).toEqual([2000, 600])
    expect([CK.CITE.cue.tokens, CK.CITE.tag]).toEqual([15, 10])
    expect(CUE_LABEL_14.cite).toEqual({ ko: '꼬리표 지시', en: 'Cite' })
  })

  it('지표 칩: 확인한 답 · 놓친 틀린 답, 좋아짐은 6단계의 놓친 틀린 답에만', () => {
    expect(lesson().steps.map((s) => chipsOf(s.metrics))).toEqual([
      ['5 / 20', '3'],
      ['5 / 20', '3'],
      ['5 / 20', '3'],
      ['5 / 20', '3'],
      ['5 / 20', '3'],
      ['6 / 20', '2'],
      ['20 / 20', '0'],
      ['10 / 20', '1'],
      [null, null],
      [null, null],
    ])
    expect(lesson().steps.map((s) => tonesOf(s.metrics))).toEqual([',', ',', ',', ',', ',', ',good', ',', ',', ',', ','])
  })

  it('판: 칸 스무 개 · 열 칸씩 두 줄 · 수 줄 없음. 확인한 칸만 결과, 걸린 칸 점은 6 · 8단계, 놓친 칸은 8단계의 12번', () => {
    const want: Record<number, { shown: number[]; flags: number[]; missed: number[] }> = {
      1: { shown: CK.POLICY, flags: [], missed: [] },
      6: { shown: CK.FLAGGED, flags: CK.FLAGGED, missed: [] },
      7: { shown: Array.from({ length: 20 }, (_, i) => i + 1), flags: [], missed: [] },
      8: { shown: [...CK.checkedBy('both'), 12].sort((a, b) => a - b), flags: CK.FLAGGED, missed: [12] },
    }
    lesson().steps.forEach((s, i) => {
      const b = boardOf(s.scene)
      const w = want[i + 1]
      if (!w) return expect(b, `step ${i + 1}`).toBeUndefined()
      expect(b!.cells, `step ${i + 1}`).toHaveLength(CK.DAY)
      expect(b!).toMatchObject({ slim: 'always', cols: 10, counts: false, title: { ko: '하루의 답 20개', en: "A day's 20 answers" } })
      expect(cellsWhere(b!, (c) => c.result !== 'pending'), `step ${i + 1}`).toEqual(w.shown)
      expect(cellsWhere(b!, (c) => c.result === 'made-up'), `step ${i + 1}`).toEqual(w.shown.filter((n) => CK.WRONG.includes(n)))
      expect(cellsWhere(b!, (c) => !!c.flag), `step ${i + 1}`).toEqual(w.flags)
      expect(cellsWhere(b!, (c) => !!c.missed), `step ${i + 1}`).toEqual(w.missed)
      // 드러난 칸 가운데 놓친 칸을 뺀 수가 칩의 확인한 답
      expect(w.shown.length - w.missed.length, `step ${i + 1}`).toBe(Number(chipsOf(s.metrics)[0]!.split(' / ')[0]))
    })
    // 7단계 판은 넓은 배치에만(좁은 배치는 표만)
    expect(boardOf(step(7).scene)!.only).toBe('wide')
  })

  it('띠: 4 · 5단계에만 꼬리표 지시(설정 칸 끝)와 꼬리표(챗봇 칸 끝)가 있고, 나머지는 지난 레슨 9단계와 같다', () => {
    const ids = (n: number) => (step(n).scene.entities.window as StripEntity | undefined)?.segments.filter((x) => !x.tag).map((x) => x.id) ?? []
    const base = ['header-notes', 'notes', 'header-faq', 'faq', 'header-products', 'products', 'header-notices', 'notices', 'header-reviews', 'reviews', 'cue-headers', 'cue-quote', 'question', 'quote', 'answer']
    expect(ids(1)).toEqual(base)
    for (const n of [4, 5]) expect(ids(n), `step ${n}`).toEqual([...base.slice(0, 12), 'cue-cite', 'question', 'quote', 'answer', 'cite'])
    for (const n of [2, 3, 6, 7, 8, 9, 10]) expect(ids(n), `step ${n}`).toEqual([])
    const sizeOf = (id: string) => (step(4).scene.entities.window as StripEntity).segments.find((x) => x.id === id)!.size
    expect([sizeOf('cue-cite'), sizeOf('cite')]).toEqual([CK.CITE.cue.tokens, CK.CITE.tag])
  })

  it('말풍선: 꼬리표는 4단계부터(3단계는 꼬리표 없이), 대괄호 글이 꼬리표다', () => {
    const textOf = (n: number, id = 'answer') => (step(n).scene.entities[id] as BubbleEntity).text
    expect(textOf(3)).toEqual(CK.replyText(CK.ANSWERS[9], false))
    expect(textOf(3, 'right')).toEqual(CK.replyText(CK.ANSWERS[0], false))
    expect(textOf(4)).toEqual(CK.replyText(CK.ANSWERS[9]))
    // 대괄호 안은 줄바꿈하지 않는 빈칸이다(꼬리표가 두 줄로 갈리지 않게)
    expect(textOf(4).ko).toBe('받은 날부터 14일 안에 하면 돼요. [공지\u00a0·\u00a02024년\u00a012월]')
    expect(textOf(5)).toEqual(CK.replyText(CK.ANSWERS[2]))
    expect(textOf(8)).toEqual(CK.replyText(CK.ANSWERS[11]))
    for (const n of [3, 4, 5, 6, 8]) expect((step(n).scene.entities.answer as BubbleEntity).tone, `step ${n}`).toBe('bad')
    // 좁은 배치에서 6 · 8단계 말풍선은 숨는다(판이 그 일을 한다)
    for (const n of [6, 8]) expect(step(n).scene.entities.answer.only, `step ${n}`).toBe('wide')
  })

  it('본문의 수는 표와 같다', () => {
    expect(bodyOf(1)).toContain(`고객 질문 ${CK.DAY}개에 답했어요`)
    expect(bodyOf(1)).toContain(`규정이 걸린 답 ${POL.checked}개만 확인했고, 그 가운데 틀린 답 2개(10 · 16번)`)
    expect(bodyOf(1)).toContain(`틀린 답은 모두 ${CK.WRONG.length}개였어요. 나머지 ${POL.missed}개는`)
    expect(bodyOf(1, 'en')).toContain(`answered ${CK.DAY} customer questions`)
    for (const n of CK.WRONG) expect(bodyOf(2), `${n}`).toContain(`${n}번`)
    expect(bodyOf(3)).toContain(`"14일" 토큰은 46%로 맞는 "7일" 토큰(38%)`)
    expect(bodyOf(4)).toContain(CK.CITE.cue.text.ko)
    expect(bodyOf(4)).toContain(`꼬리표 ${CK.CITE.tag}토큰`)
    expect(bodyOf(4)).toContain('[공지 · 2024년 12월]')
    expect(bodyOf(5)).toContain(`3 · 8 · 15번, ${NO_CITE.length}개예요`)
    expect(bodyOf(6)).toContain(`3 · 5 · 8 · 10 · 15 · 20번, ${FLG.checked}개가 걸렸어요`)
    expect(bodyOf(6)).toContain(`틀린 답 3개(3 · 5 · 10번)`)
    expect(bodyOf(6)).toContain(`놓친 틀린 답은 ${POL.missed}개에서 ${FLG.missed}개로`)
    expect(bodyOf(6)).toContain('"젖은 천으로 닦아요"')
    expect(bodyOf(7)).toContain(`다 확인하는 데 ${ALL.minutes}분, 걸린 답만 확인하면 ${FLG.minutes}분`)
    expect(bodyOf(7)).toContain(`${fmt(2000)}개인 쇼핑몰이면 다 확인하는 데 ${fmt(2000)}분, 33시간이 넘게`)
    expect(bodyOf(7)).toContain(`${fmt(600)}분이에요`)
    expect(bodyOf(8)).toContain(`${BOTH.checked}개를 확인하고`)
    expect(bodyOf(8)).toContain('틀린 답 4개')
    expect(bodyOf(9)).toContain(CK.ASK_SOURCE.ask.ko)
    expect(bodyOf(10)).toContain(`확인할 답을 ${FLG.checked}개로 줄였어요`)
    expect(bodyOf(10)).toContain(`${POL.missed}개였고, 두 방법을 겹쳐 확인하자 ${BOTH.missed}개로`)
    // 본문에는 "5 / 20" 꼴을 쓰지 않는다(칩의 꼴)
    for (const lang of LANGS) for (let n = 1; n <= 10; n++) expect(bodyOf(n, lang), `${lang} ${n}`).not.toMatch(/\d \/ \d/)
  })

  it('따옴표로 든 말과 수 바로 뒤에 받침 따라 바뀌는 조사가 없다', () => {
    const texts = lesson().steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])].map((t) => plain(t.ko)))
    const quoted = texts.flatMap((t) => [...t.matchAll(/"[^"]+"[이가을를은는의와과로도만]/g)].map((m) => t.slice(Math.max(0, m.index! - 8), m.index! + m[0].length + 4)))
    expect(quoted).toEqual([])
    const numbers = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(numbers).toEqual([])
  })

  it('대조는 3 · 8단계에 하나씩, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    // 대조(설계 2절)는 3단계(말투)와 8단계(맞춰 보기가 못 보는 것)에만 하나씩. "~만 보고, ~지 못해요/않아요"도 대조다
    const KO_CONTRAST = /뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|, not |지 않고|만 하지 않|만이 아니|지 않거든|만 보고[^.]*(못해요|않아요)/g
    const EN_CONTRAST = /, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|never at|doesn't make|\bonly\b[^.]*\.\s+(It|They) (can't|doesn't)/g
    const contrastSteps = (lang: 'ko' | 'en', re: RegExp) =>
      lesson().steps.flatMap((s, i) => [...s.body, ...(s.callout ? [s.callout.text] : [])].flatMap((t) => (plain(t[lang]).match(re) ?? []).map(() => i + 1)))
    expect(contrastSteps('ko', KO_CONTRAST)).toEqual([3, 8])
    expect(contrastSteps('en', EN_CONTRAST)).toEqual([3, 8])
    // 넓힌 식이 고치기 전 6단계 문장을 잡는다
    expect('맞춰 보기는 글자가 같은지만 보고, 문장의 뜻이 맞는지는 보지 못해요.').toMatch(KO_CONTRAST)
    expect("The matcher compares letters only. It can't tell whether a sentence means the right thing.").toMatch(EN_CONTRAST)
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of prose('ko')) expect(t, t).not.toMatch(/셈이에요|셈이죠|사실상|결국|핵심은|마법|무게|덜어 ?내/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b|\bjust\b|\bweigh/i)
    expect(prose('ko').join(' ').match(/는데/g)?.length ?? 0).toBeLessThanOrEqual(3)
  })

  it('모델을 사람처럼 쓰지 않는다: 따옴표 밖 본문에 "생각"·"고민"·"이해"가 없고, 영어에 think · understand · know가 없다', () => {
    for (const t of prose('ko')) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/생각|고민|이해하|알아차|깨달/)
    for (const t of prose('en')) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\bthink|\bthought|\bunderstand|\bknows?\b|\brealiz|\bfigures? out/i)
    // 운영자 · 맞춰 보기가 하는 일에 "읽는다"를 쓰지 않는다(읽기는 모델이 띠를 읽는 선의 이름)
    for (const t of prose('ko')) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/읽어|읽었|읽고|읽는/)
  })

  it('"누구나" 본문에 개발자 낱말 · 돈 이야기 · 모델 이름이 없고, 한국어 본문에 로마자가 없다', () => {
    for (const t of prose('ko')) {
      expect(t, t).not.toMatch(/프롬프트|컨텍스트|검색|RAG|캐시|메타데이터|API|비용|요금|단가|비싸|돈|가격|원\b|인용|검증기|정규식/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bprompt|\bcontext\b|\bsearch|\bretriev|\bRAG\b|\bcach(e|ing)|metadata|\bAPI\b|\bcost|\bprice|\bcheap|\bexpensive|\bmoney|\bverifier|\bregex|\$/i)
    for (const s of lesson().steps)
      if (s.forBuilders) for (const lang of LANGS) expect(s.forBuilders[lang], s.forBuilders[lang]).not.toMatch(/GPT|Claude|Gemini|Llama|o1\b|DeepSeek|Mistral|\$|달러|원당|per million/i)
  })

  it('08 안전의 몫(내보내기 전 사람의 확인 · 위험 판단)은 10단계 콜아웃에만 적는다', () => {
    const steps = lesson().steps
    const outside = (lang: 'ko' | 'en') => steps.flatMap((s) => [s.short, s.title, ...s.body, ...(s.changes ?? [])].map((t) => plain(t[lang])))
    for (const t of outside('ko')) expect(t, t).not.toMatch(/맡기|맡길|안전|위험|결과가 큰|내보내기 전/)
    for (const t of outside('en')) expect(t, t).not.toMatch(/hand (it )?over|\bsafety\b|\brisk|before (it|they) go(es)? out/i)
    expect(step(10).callout).toMatchObject({ kind: 'tip' })
    expect(step(10).callout!.text.ko).toContain('08 안전의 "어디까지 맡길까"')
    expect(step(10).callout!.text.en).toContain('"How much to hand over" in 08, Safety')
    expect(step(10).callout!.text.ko).toContain('05 도구와 에이전트의 "도구 쓰기"')
  })

  it('레슨 이름: 화면 글에 "N강"이 없고, 앞 레슨은 서수(세 번째 · 네 번째 · 열두 번째)와 "지난 레슨"으로 부른다. 이 레슨이 정하는 이름은 꼬리표 · 맞춰 보기', () => {
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/\d+\s*강/)
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\blesson \d+\b|\bL\d+\b/i)
    const ko = prose('ko').join(' ')
    for (const name of ['세 번째 레슨', '네 번째 레슨', '열두 번째 레슨', '지난 레슨']) expect(ko, name).toContain(name)
    const en = prose('en').join(' ').toLowerCase()
    for (const name of ['the third lesson', 'the fourth lesson', 'the twelfth lesson', 'the last lesson']) expect(en, name).toContain(name)
    expect(bodyOf(4)).toContain('출처 꼬리표, 줄여서 꼬리표라고 불러요')
    expect(bodyOf(4, 'en')).toContain('calls the header at the end of a sentence a citation')
    expect(bodyOf(6)).toContain(`이 프로그램을 ${MATCHER_14.ko}라고 불러요`)
    expect(bodyOf(6, 'en')).toContain(`calls this program the ${MATCHER_14.en.toLowerCase()}`)
    for (const n of [1, 2, 3]) expect(bodyOf(n), `step ${n}`).not.toMatch(/꼬리표|맞춰 보기/)
    for (const n of [1, 2, 3, 4, 5]) expect(bodyOf(n), `step ${n}`).not.toMatch(/맞춰 보기/)
  })

  it('만드는 사람에게 상자는 2~10단계에 하나씩(1단계는 물음만 연다)', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true])
  })

  it('13강 마지막 콜아웃이 이 레슨을 가리키고, 목표는 3 · 5 · 6 · 8 · 9단계', () => {
    const l13 = lessons.find((l) => l.id === 'long-material')!
    expect(l13.steps.at(-1)!.callout!.text.ko).toContain(lesson().title.ko)
    expect(l13.steps.at(-1)!.callout!.text.en).toContain(lesson().title.en)
    expect(lesson().goals!.map((g) => g.step)).toEqual([3, 5, 6, 8, 9])
  })

  it('맞춤: 넓은 배치 950 0.80 · 822 0.78 · 662 0.60 · 654 0.58 · 600 0.52, 좁은 배치 584 0.80 · 398 · 356 0.52 · 326 0.60 · 294 0.52 이상', () => {
    const want: [number, number, number][] = [
      [950, 560, 0.8],
      [822, 522, 0.78],
      [662, 520, 0.6],
      [654, 520, 0.58],
      [600, 520, 0.52],
      [584, 600, 0.8],
      [398, 600, 0.52],
      [356, 600, 0.52],
      [326, 640, 0.6],
      [294, 640, 0.52],
    ]
    for (const [w, h, k] of want) {
      const fit = fitAt(w, h)
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k - 1e-9)
    }
  })

  it('좁은 배치에서는 말풍선 · 표가 위, 판 · 정리표가 아래다. 고객의 질문 말풍선은 넓은 배치에만', () => {
    const bad: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitAt(width, height)
      const tall = modeFor(width) === 'tall'
      lesson().steps.forEach((s, i) => {
        for (const lang of LANGS) {
          const l = layoutScene({ scene: s.scene, lang, width, height, fit })
          if (tall && l.cards.ask) bad.push(`${width} ${lang} step ${i + 1} ask in tall`)
          if (!tall) continue
          for (const top of ['answer', 'table']) {
            const a = l.cards[top]?.box
            if (!a) continue
            for (const id of ['board', 'panel']) {
              const b = l.cards[id]?.box
              if (b && a.y + a.h > b.y) bad.push(`${width} ${lang} step ${i + 1} ${top} ${id}`)
            }
          }
        }
      })
    }
    expect(bad).toEqual([])
  }, SLOW)
})

describe('15강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'tool-use')!
  const step = (n: number) => lesson().steps[n - 1]
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const IDS = ['calls', 'trips', 'wait']
  const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    IDS.map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } | string } | null>)[id]
      return v ? (typeof v.value === 'string' ? v.value : v.value[lang]) : null
    })
  const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, { tone?: string } | null>)[id]?.tone ?? '').join(',')
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const screenText = (lang: 'ko' | 'en') =>
    lesson().steps.flatMap((s) => [s.short, s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => plain(t[lang])))
  const segsOf = (scene: Scene) => (scene.entities.window as StripEntity | undefined)?.segments.filter((x) => !x.tag).map((x) => `${x.id}:${x.size}`) ?? []
  const { WAIT, TOTAL: TOTAL_15 } = LESSON_15

  it('단계 꼬리표: 1 문제 · 2 준비 · 3 방법 · 4 원리 · 5 원리 · 6 해결 · 7 맞바꿈 · 8 원리 · 9 문제 · 10 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'technique', 'insight', 'insight', 'solution', 'tradeoff', 'insight', 'problem', 'recap'])
  })

  it('설계 3절의 수: 한 주 문의 200 · 주문 80, 도구 설명 120(60×2), 요청서 20, 도구 결과 40, 기다림 1.0 → 2.3초(환불 0.8 · 둘 3.0 · 짐작 2.0), 짐작한 날 3월 30일', () => {
    expect(WEEK).toEqual({ asked: 200, orders: 80 })
    expect([TOOL_TOKENS.descriptions, TOOLS_15.order.tokens, TOOLS_15.stock.tokens, TOOL_TOKENS.call, TOOL_TOKENS.result]).toEqual([120, 60, 60, 20, 40])
    expect([WAIT.none, WAIT.order, WAIT.refund, WAIT.both, WAIT.guess]).toEqual([1, 2.3, 0.8, 3, 2])
    expect([readsOf(CASES.none), readsOf(CASES.order), readsOf(CASES.both)]).toEqual([[239], [359, 425], [374, 490]])
    expect([tripsOf(CASES.none), tripsOf(CASES.refund), tripsOf(CASES.order), tripsOf(CASES.both)]).toEqual([1, 1, 2, 2])
    expect([TOTAL_15.none, TOTAL_15.asked, TOTAL_15.called, TOTAL_15.resulted, TOTAL_15.order]).toEqual([269, 359, 379, 425, 455])
    expect(GUESS.ko).toBe('3월 30일')
  })

  it('지표 칩: 요청서 · 왕복 · 기다림. 4 · 5단계는 기다림이 비고, 나빠짐은 7단계의 왕복 · 기다림에만', () => {
    expect(lesson().steps.map((s) => chipsOf(s.metrics))).toEqual([
      ['0개', '1번', '1.0초'],
      ['0개', '1번', '1.0초'],
      ['0개', '1번', '1.0초'],
      ['1개', '1번', null],
      ['1개', '1번', null],
      ['1개', '2번', '2.3초'],
      ['1개', '2번', '2.3초'],
      ['1개', '2번', '2.3초'],
      ['1개', '2번', '2.0초'],
      [null, null, null],
    ])
    expect(lesson().steps.map((s) => tonesOf(s.metrics))).toEqual([',,', ',,', ',,', ',,', ',,', ',,', ',bad,bad', ',,', ',,', ',,'])
  })

  it('띠: 3단계에 도구 설명, 4단계에 요청서, 5단계에 도구 결과 칸, 9단계는 오늘 날짜가 빠지고 도구 결과 · 답이 15', () => {
    const head = ['notes:200', 'today:10']
    expect(segsOf(step(1).scene)).toEqual([...head, 'question:20', 'answer:30'])
    expect(segsOf(step(3).scene)).toEqual([...head, 'descriptions:120', 'question:20', 'next:0'])
    expect(segsOf(step(4).scene)).toEqual([...head, 'descriptions:120', 'question:20', 'call-order:20'])
    expect(segsOf(step(5).scene)).toEqual([...head, 'descriptions:120', 'question:20', 'call-order:20', 'result-order:40', 'next2:0'])
    const full = [...head, 'descriptions:120', 'question:20', 'call-order:20', 'result-order:40', 'answer:30']
    for (const n of [6, 7, 8, 10]) expect(segsOf(step(n).scene), `step ${n}`).toEqual(full)
    expect(segsOf(step(9).scene)).toEqual(['notes:200', 'descriptions:120', 'question:20', 'call-order:20', 'result-order:15', 'answer:15'])
    // 도구 결과 칸의 이름표는 도구 색
    const tag = (step(5).scene.entities.window as StripEntity).segments.find((x) => x.id === 'tag-result')!
    expect(tag.role).toBe('tool')
  })

  it('범례: 요청서 20 · 도구 결과 40 · 이름표 3×5, 이름표 색 칸에 도구 색이 더해진다', () => {
    const rows = legendEntries({ entity: step(6).scene.entities.window as StripEntity, lang: 'ko' })
    expect(rows.map((r) => `${r.label} ${r.value}`)).toEqual(['쇼핑몰 안내 200', '오늘 날짜 10', '도구 설명 120', '질문 20', '요청서 20', '도구 결과 40', '답 30', '이름표 3×5'])
    expect(rows.at(-1)!.roles).toEqual(['system', 'user', 'model', 'tool'])
    expect(SEG_LABEL_15.descriptions.en).toBe('Tool notes')
    const both = questionView('both').scene.entities.window as StripEntity
    expect(legendEntries({ entity: both, lang: 'ko' }).map((r) => `${r.label} ${r.value}`)).toEqual(expect.arrayContaining(['요청서 20×2', '도구 결과 70', '이름표 3×5']))
  })

  it('물건: 도구 상자는 하나(주황), 휴대폰은 넓은 배치에만, 챗봇은 물건으로 그리지 않는다', () => {
    for (const s of lesson().steps) {
      expect(Object.keys(s.scene.entities).filter((id) => id.startsWith('tool')).length).toBeLessThanOrEqual(1)
      expect(s.scene.entities.chatbot).toBeUndefined()
      if (s.scene.entities.phone) expect(s.scene.entities.phone.only).toBe('wide')
    }
    expect(step(4).scene.entities.tools).toMatchObject({ kind: 'card', icon: 'tool', role: 'tool' })
    for (const n of [1, 2]) expect(step(n).scene.entities.tools, `step ${n}`).toBeUndefined()
  })

  it('흐름: 4 · 5단계는 요청서에서 멈추고 이어지며, 8단계는 질문마다 요청서 수만큼 실행 선이 함께 간다', () => {
    const ids = (s: Scene) => s.flows.map((f) => f.id)
    expect(ids(step(4).scene)).toEqual(['ask', 'read-s4', 'call-s4'])
    expect(ids(step(5).scene)).toEqual(['run-s5-order', 'result-s5'])
    expect(ids(step(6).scene)).toEqual(['ask', 'read-s6', 'call-s6', 'run-s6-order', 'result-s6', 'read2-s6', 'answer-s6', 'write-s6'])
    const refund = questionView('refund').scene.flows.map((f) => f.id)
    expect(refund.some((id) => id.startsWith('run-'))).toBe(false)
    const both = questionView('both').scene.flows
    expect(both.filter((f) => f.id.startsWith('run-')).map((f) => f.id)).toEqual(['run-q-both-order', 'run-q-both-stock'])
    // 다시 읽기는 도구 결과 둘이 다 붙은 뒤(after 배열)
    const results = both.filter((f) => f.id.startsWith('result-')).map((f) => f.id)
    expect(results).toHaveLength(2)
    expect(both.find((f) => f.id.startsWith('read2-'))!.after).toEqual(results)
    for (const n of [2, 3, 7, 10]) expect(step(n).scene.flows, `step ${n}`).toEqual([])
  })

  it('만져 보기는 8단계에만: 처음은 주문 도착, 세 질문의 칩은 요청서 0 · 1 · 2, 왕복 1 · 2 · 2', () => {
    expect(lesson().steps.map((s) => s.control?.type ?? '')).toEqual(['', '', '', '', '', '', '', 'choice', '', ''])
    expect(step(8).control).toMatchObject({ initial: 'order' })
    expect(CHOICES_15.map((v) => chipsOf(questionView(v).metrics))).toEqual([
      ['0개', '1번', '0.8초'],
      ['1개', '2번', '2.3초'],
      ['2개', '2번', '3.0초'],
    ])
  })

  it('본문의 수는 표와 같다', () => {
    expect(bodyOf(1)).toContain(`문의 ${WEEK.asked}개 가운데 ${WEEK.orders}개`)
    expect(bodyOf(1, 'en')).toContain(`${WEEK.orders} of ${WEEK.asked}`)
    expect(bodyOf(3)).toContain(`모두 ${TOOL_TOKENS.descriptions}토큰`)
    expect(bodyOf(4)).toContain(`짧은 글 ${TOOL_TOKENS.call}토큰`)
    expect(bodyOf(5)).toContain(`${TOOL_TOKENS.result}토큰의 글`)
    expect(bodyOf(6)).toContain(`${readsOf(CASES.order)[1]}토큰을 처음부터 다시`)
    expect(bodyOf(6)).toContain(`기다림 ${WAIT.order.toFixed(1)}초`)
    // 7단계: 늘어난 1.3초 가운데 도구 실행 0.5초, 요청서 쓰기 0.4초 · 다시 읽기 0.4초
    expect(bodyOf(7)).toContain('늘어난 1.3초 가운데 도구 실행에 든 것은 0.5초')
    expect(bodyOf(7)).toContain('요청서를 쓰는 0.4초와, 왕복이 하나 늘어 다시 읽는 0.4초')
    expect(bodyOf(7)).toContain('다섯을 더한 값이에요')
    expect(bodyOf(8)).toContain(`기다림은 ${WAIT.both.toFixed(1)}초`)
    expect(bodyOf(8)).toContain(`기다림 ${WAIT.refund.toFixed(1)}초`)
    expect(bodyOf(9)).toContain(GUESS.ko)
    expect(bodyOf(10)).toContain(`${WAIT.none.toFixed(1)}초에서 ${WAIT.order.toFixed(1)}초`)
  })

  it('대조("…이 아닌" · ", not" 꼴 포함)는 5 · 9단계에만, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    // "실행하지 않고 … 보냈어요"처럼 일의 순서를 잇는 "지 않고"는 대조가 아니라서 세지 않는다
    const KO_CONTRAST = /뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|아닌|, not |만 하지 않|만이 아니|지 않거든|만 보고[^.]*(못해요|않아요)|뿐, /g
    const EN_CONTRAST = /, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|\bonly\b[^.]*\.\s+[A-Z][^.]*\bis the\b/g
    const contrastSteps = (lang: 'ko' | 'en', re: RegExp) =>
      lesson().steps.flatMap((s, i) => [...s.body, ...(s.callout ? [s.callout.text] : [])].flatMap((t) => (plain(t[lang]).match(re) ?? []).map(() => i + 1)))
    // 5단계(요청서를 쓰는 것과 실행하는 것)는 두 언어 모두 대조가 있고, 그 밖에는 9단계에만 있을 수 있다(영어 9단계는 대조 없이 두 문장으로 쓴다)
    expect([...new Set(contrastSteps('ko', KO_CONTRAST))]).toEqual([5, 9])
    expect([...new Set(contrastSteps('en', EN_CONTRAST))]).toEqual([5])
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of prose('ko')) expect(t, t).not.toMatch(/셈이에요|셈이죠|사실상|결국|핵심은|마법|덜어 ?내/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b|\bjust\b/i)
  })

  it('"누구나" 본문 · 제목 · 바뀐 것에 개발자 낱말 · 돈 이야기가 없고, 한국어에 로마자가 없다. 영어는 Cost가 아닌 Trade-off', () => {
    for (const t of screenText('ko')) {
      expect(t, t).not.toMatch(/앱|호출|함수|API|JSON|MCP|플러그인|프롬프트|검색|비용|요금|단가|비싸|가격|돈\b/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\bapp\b|\bAPI\b|\bJSON\b|\bMCP\b|\bplugin|\bprompt|\bfunction|\bsearch|\bcost|\bprice|\bmoney|\$/i)
    const ko = screenText('ko').join(' ')
    expect(ko.match(/에이전트/g) ?? []).toEqual(lesson().steps.at(-1)!.callout!.text.ko.match(/에이전트/g) ?? [])
    expect(JSON.stringify(step(10).scene.entities.panel)).toContain('"en":"Trade-off"')
    for (const s of lesson().steps)
      if (s.forBuilders) for (const lang of LANGS) expect(s.forBuilders[lang], s.forBuilders[lang]).not.toMatch(/GPT|Claude|Gemini|Llama|DeepSeek|Mistral|\$|달러|per million/i)
  })

  it('이름: "결과"는 늘 "도구 결과", "도구를 쓰다"는 4단계의 풀이에만, 앞 레슨은 서수로 부른다', () => {
    for (const t of screenText('ko')) expect(t.replace(/도구 결과/g, ''), t).not.toMatch(/결과/)
    for (const t of screenText('en')) expect(t.replace(/tool results?/gi, ''), t).not.toMatch(/\bresults?\b/i)
    const uses = lesson().steps.flatMap((s, i) => [...s.body, ...(s.callout ? [s.callout.text] : [])].flatMap((t) => (plain(t.ko).match(/도구 쓰기|도구를 쓰/g) ?? []).map(() => i + 1)))
    expect([...new Set(uses)]).toEqual([4])
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/\d+\s*강/)
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\blesson \d+\b/i)
    const ko = prose('ko').join(' ')
    for (const name of ['첫 레슨', '네 번째 레슨', '여섯 번째 레슨', '여덟 번째 레슨', '열두 번째 레슨', '열세 번째 레슨']) expect(ko, name).toContain(name)
    expect(bodyOf(9).startsWith('설정 칸에 오늘 날짜가 없었다면')).toBe(true)
    expect(bodyOf(9)).toContain('여덟 번째 레슨에서 본 대로')
  })

  it('9단계: 틀린 값의 표시 · 틀린 답 말풍선(답 흐름의 도착으로 글이 늘어난다), 고객의 질문은 그대로, 취소 도구가 없는 일은 경고 콜아웃', () => {
    const w = step(9).scene.entities.window as StripEntity
    expect(w.segments.find((x) => x.id === 'call-order')!.mark).toBeDefined()
    const answer = step(9).scene.entities.answer as BubbleEntity
    expect(answer.tone).toBe('bad')
    expect(answer.live).toBeDefined()
    expect(step(9).scene.flows.map((f) => f.id)).toContain(answer.live!.flow)
    expect(step(9).scene.entities.ask).toBeDefined()
    expect(step(9).callout!.kind).toBe('warn')
    expect(step(9).callout!.text.ko).toContain('취소 도구가 없으니')
  })

  it('만드는 사람에게 상자는 2~10단계에, 목표는 2 · 4 · 6 · 8 · 9단계, 14강 마지막 콜아웃이 이 레슨을 가리킨다', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true])
    expect(lesson().goals!.map((g) => g.step)).toEqual([2, 4, 6, 8, 9])
    const l14 = lessons.find((l) => l.id === 'checking-answers')!
    expect(l14.steps.at(-1)!.callout!.text.ko).toContain(lesson().title.ko)
  })

  it('맞춤: 넓은 배치 950 0.80 · 822 0.72 · 662 0.58 · 654 0.56 · 600 0.52, 좁은 배치 584 0.76 · 398 · 356 0.50 · 326 0.62 · 294 0.56 이상', () => {
    const want: [number, number, number][] = [
      [950, 560, 0.8],
      [822, 522, 0.72],
      [662, 520, 0.58],
      [654, 520, 0.56],
      [600, 520, 0.52],
      [584, 600, 0.76],
      [398, 600, 0.5],
      [356, 600, 0.5],
      [326, 640, 0.62],
      [294, 640, 0.56],
    ]
    for (const [w, h, k] of want) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width: w, height: h })
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k - 1e-9)
    }
  })

  it('5단계의 "실행" · "도구 결과"는 무대 크기 10개 × 두 언어에서 이름이 그려진다(자리가 모자라면 짧은 이름 "결과"), 읽기 선의 이름은 늘 "읽기"', () => {
    const missing: string[] = []
    const scene = step(5).scene
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      for (const lang of LANGS) {
        const l = layoutScene({ scene, lang, width, height, fit })
        for (const id of ['run-order', 'result-order']) {
          const link = scene.links[id]
          const got = l.links[id]?.label?.text
          if (!got || (got !== link.label?.[lang] && got !== link.shortLabel?.[lang])) missing.push(`${width} ${lang} ${id}: ${got ?? '없음'}`)
        }
      }
    }
    expect(missing).toEqual([])
    expect(scene.links['run-order'].shortLabel).toBeUndefined()
    for (const s of lesson().steps) if (s.scene.links.read) expect(s.scene.links.read.label).toEqual({ ko: '읽기', en: 'read' })
    for (const s of lesson().steps) expect(s.scene.links.read?.shortLabel).toBeUndefined()
  }, SLOW)
})

describe('16강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'what-is-an-agent')!
  const step = (n: number) => lesson().steps[n - 1]
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const IDS = ['trips', 'read', 'wait', 'end']
  const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    IDS.map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } | string } | null>)[id]
      return v ? (typeof v.value === 'string' ? v.value : v.value[lang]) : null
    })
  const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, { tone?: string } | null>)[id]?.tone ?? '').join(',')
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const screenText = (lang: 'ko' | 'en') =>
    lesson().steps.flatMap((s) => [s.short, s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => plain(t[lang])))
  const strip = (n: number) => step(n).scene.entities.window as StripEntity
  const segIds = (w: StripEntity) => w.segments.filter((x) => !x.tag).map((x) => x.id ?? '')
  const sum = (w: StripEntity) => w.segments.reduce((a, x) => a + (typeof x.size === 'number' ? x.size : 0), 0)
  const { N, BEFORE, THIRD, BOTH, STUCK, ONCE } = LESSON_16

  it('단계 꼬리표: 1 문제 · 2 준비 · 3 방법 · 4 해결 · 5 원리 · 6 맞바꿈 · 7 원리 · 8 문제 · 9 맞바꿈 · 10 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'technique', 'solution', 'insight', 'tradeoff', 'insight', 'problem', 'tradeoff', 'recap'])
  })

  it('15강의 장면 · 칩 · 8단계 값은 부품을 lib/toolScene.ts로 옮기기 전과 같다(직렬화의 해시)', () => {
    // 옮기기 전 main(7fbc37c)의 tool-use.ts에서 잰 값. 15강의 그림이 바뀌면 이 수가 바뀐다 — 일부러 바꿨다면 새 값을 적는다
    const cyrb53 = (str: string) => {
      let h1 = 0xdeadbeef
      let h2 = 0x41c6ce57
      for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i)
        h1 = Math.imul(h1 ^ ch, 2654435761)
        h2 = Math.imul(h2 ^ ch, 1597334677)
      }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
      return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
    }
    const data = JSON.stringify({ scenes: toolUse.steps.map((s) => [s.scene, s.metrics]), views: CHOICES_15.map((v) => questionView(v)) })
    expect(data.length).toBe(48259)
    expect(cyrb53(data)).toBe('1f56223a1ad406')
  })

  it('지표 칩: 왕복 · 읽은 양 · 기다림 · 끝남. 3단계는 기다림 · 끝남이 비고, 나빠짐은 6단계의 왕복 · 읽은 양 · 기다림에만', () => {
    expect(lesson().metrics.map((m) => m.id)).toEqual(IDS)
    expect(lesson().metrics.map((m) => m.icon)).toEqual(['trip', 'file', 'timer', 'flag'])
    expect(chipsOf(step(1).metrics)).toEqual(['2번', '924토큰', '2.1초', '한도'])
    expect(chipsOf(step(3).metrics)).toEqual(['3번', '1,475토큰', null, null])
    expect(chipsOf(step(4).metrics)).toEqual(['4번', '2,082토큰', '4.9초', '답'])
    expect(chipsOf(step(4).metrics, 'en')).toEqual(['4', '2,082 tokens', '4.9 s', 'Answer'])
    expect(chipsOf(step(7).metrics)).toEqual(['3번', '1,525토큰', '4.2초', '답'])
    expect(chipsOf(step(8).metrics)).toEqual(['5번', '2,700토큰', '8.8초', '한도'])
    expect(chipsOf(step(10).metrics)).toEqual([null, null, null, null])
    lesson().steps.forEach((s, i) => expect(tonesOf(s.metrics), `${i + 1}`).toBe(i === 5 ? 'bad,bad,bad,' : ',,,'))
  })

  it('띠: 구간은 왕복 번호로, 합은 칩과 같은 수에서 나온다. 7단계만 줄이지 않은 띠, 쇼핑몰 안내 바닥 길이는 모두 같다', () => {
    expect(segIds(strip(1))).toEqual(['notes', 'today', 'descriptions', 'question', 'call-1', 'result-1', 'call-2'])
    expect(sum(strip(1))).toBe(BEFORE.stripTotal)
    expect(segIds(strip(3))).toEqual(['notes', 'today', 'descriptions', 'question', 'call-1', 'result-1', 'call-2', 'result-2', 'call-3'])
    expect(sum(strip(3))).toBe(THIRD.stripTotal)
    for (const n of [4, 5, 6, 10]) {
      expect(segIds(strip(n)), `${n}`).toEqual(['notes', 'today', 'descriptions', 'question', 'call-1', 'result-1', 'call-2', 'result-2', 'call-3', 'result-3', 'answer'])
      expect(sum(strip(n))).toBe(N.stripTotal)
    }
    expect(segIds(strip(7))).toEqual(['notes', 'today', 'descriptions', 'question', 'call-1', 'result-1', 'call-2a', 'call-2b', 'result-2a', 'result-2b', 'answer'])
    expect(sum(strip(7))).toBe(BOTH.stripTotal)
    expect(segIds(strip(8)).filter((id) => id.startsWith('call-'))).toEqual(['call-1', 'call-2', 'call-3', 'call-4', 'call-5'])
    expect(segIds(strip(8)).filter((id) => id.startsWith('result-'))).toEqual(['result-1', 'result-2', 'result-3', 'result-4'])
    expect(sum(strip(8))).toBe(STUCK.stripTotal)
    lesson().steps.forEach((s, i) => {
      const w = s.scene.entities.window as StripEntity
      expect(w.dense, `${i + 1}`).toBe(i === 6 ? undefined : true)
      expect(w.anchor, `${i + 1}`).toEqual({ id: 'notes', length: { wide: 60, tall: 50 } })
    })
  })

  it('범례: 같은 이름의 구간을 묶는다(요청서 20×n · 도구 결과는 합), 이름표는 맨 뒤 3×n', () => {
    const names = (n: number) => legendEntries({ entity: strip(n), lang: 'ko' }).map((e) => `${e.label} ${e.value}`)
    expect(names(4)).toEqual(['쇼핑몰 안내 200', '오늘 날짜 10', '도구 설명 180', '질문 30', '요청서 20×3', '도구 결과 100', '답 50', '이름표 3×9'])
    expect(names(8)).toEqual(['쇼핑몰 안내 200', '오늘 날짜 10', '도구 설명 180', '질문 30', '요청서 20×5', '도구 결과 100', '이름표 3×11'])
  })

  it('"실행 안 함" 표시는 한도에서 실행하지 않은 마지막 요청서에만(1 · 2 · 8단계, 9단계 2 · 3번)', () => {
    const marked = (w: StripEntity) => w.segments.filter((x) => x.mark).map((x) => `${x.id}:${x.mark!.ko}`)
    expect(marked(strip(1))).toEqual(['call-2:실행 안 함'])
    expect(marked(strip(2))).toEqual(['call-2:실행 안 함'])
    expect(marked(strip(8))).toEqual(['call-5:실행 안 함'])
    for (const n of [3, 4, 5, 6, 7, 10]) expect(marked(strip(n)), `${n}`).toEqual([])
    expect(NOT_RUN).toEqual({ ko: '실행 안 함', en: 'Not run' })
    const at = (v: string) => marked(limitView(v).scene.entities.window as StripEntity)
    expect([at('2'), at('3'), at('4'), at('5'), at('10')]).toEqual([['call-2:실행 안 함'], ['call-3:실행 안 함'], [], [], []])
    // 요청서 쓰기 흐름이 있는 장면(1 · 8단계, 9단계 2 · 3번)은 그 흐름이 다 닿은 뒤에 표시가 나타난다. 흐름이 없는 2단계는 처음부터
    const after = (w: StripEntity) => w.segments.filter((x) => x.mark).map((x) => !!x.markAfterFill && !!x.fill && x.fill.flow.length > 0)
    expect([after(strip(1)), after(strip(8)), after(limitView('2').scene.entities.window as StripEntity), after(limitView('3').scene.entities.window as StripEntity)]).toEqual([[true], [true], [true], [true]])
    expect(strip(2).segments.find((x) => x.mark)?.fill).toBeUndefined()
  })

  it('말풍선: 4단계 답은 "신지 않은 새 상품이면"으로 시작하고 답 흐름의 도착으로 늘어난다. 정해 둔 글은 요청서를 다 쓴 뒤 한꺼번에(live.whole)', () => {
    expect(ANSWER_16.ko.startsWith('신지 않은 새 상품이면')).toBe(true)
    const answer = step(4).scene.entities.answer as BubbleEntity
    expect(answer.text).toEqual(ANSWER_16)
    expect(answer.live!.whole).toBeUndefined()
    expect(step(4).scene.flows.map((f) => f.id)).toContain(answer.live!.flow)
    for (const n of [1, 8]) {
      const preset = step(n).scene.entities.answer as BubbleEntity
      expect(preset.text).toEqual(PRESET_16)
      expect(preset.name).toEqual(PRESET_NAME)
      expect(preset.live!.whole).toBe(true)
      const flow = step(n).scene.flows.find((f) => f.id === preset.live!.flow)!
      // 정해 둔 글은 마지막 요청서를 채우는 흐름을 기다린다 — 모델에서 휴대폰으로 가는 선은 없다
      expect(flow.route).toEqual([n === 1 ? 'fillCall-2' : 'fillCall-5'])
      expect(step(n).scene.links.write).toBeUndefined()
    }
    expect(PRESET_16.en).toContain('support team')
    expect(PRESET_16.en).not.toMatch(/\bagent\b/i)
  })

  it('흐름: 3 · 4단계는 앞 왕복의 실행부터, 7단계는 요청서 둘이 함께 실행되고, 8단계는 다섯 번째 왕복만', () => {
    const routes = (n: number) => step(n).scene.flows.map((f) => f.route[0])
    expect(routes(3)).toEqual(['run-2', 'result-2', 'read', 'fillCall-3'])
    expect(routes(4)).toEqual(['run-3', 'result-3', 'read', 'fillAnswer', 'write'])
    expect(routes(7)).toEqual(['read', 'fillCall-2a', 'fillCall-2a', 'run-2a', 'result-2a', 'run-2b', 'result-2b', 'read', 'fillAnswer'])
    // 요청서 둘은 쓰기 선 하나로(좁은 배치에서 선 일곱이 띠 위에 엉키지 않게) — 두 흐름이 차례로 두 구간을 채운다
    expect(Object.keys(step(7).scene.links).filter((id) => id.startsWith('fillCall'))).toEqual(['fillCall-2a'])
    const fills7 = (step(7).scene.entities.window as StripEntity).segments.filter((x) => x.id?.startsWith('call-2')).map((x) => x.fill?.flow)
    expect(fills7).toEqual(['call2a-s7', 'call2b-s7'])
    const read3 = step(7).scene.flows.filter((f) => f.route[0] === 'read')[1]
    expect(read3.after).toEqual(['result2a-s7', 'result2b-s7'])
    expect(routes(8)).toEqual(['read', 'fillCall-5'])
  })

  it('만져 보기는 9단계에만: 최대 왕복 2 · 3 · 4 · 5 · 10번, 처음 5번. 4번부터 보통 경우는 같고, 표가 한 번 막힌 실행의 이득을 보인다', () => {
    expect(lesson().steps.map((s) => s.control?.id ?? null)).toEqual([null, null, null, null, null, null, null, null, 'limit', null])
    const c = step(9).control!
    expect(c.type === 'choice' && c.options.map((o) => o.value)).toEqual(LIMITS_16.map(String))
    expect(c.type === 'choice' && c.initial).toBe(String(LIMIT_16.set))
    expect(chipsOf(limitView('2').metrics)).toEqual(['2번', '924토큰', '2.1초', '한도'])
    expect(chipsOf(limitView('3').metrics)).toEqual(['3번', '1,475토큰', '3.2초', '한도'])
    for (const v of ['4', '5', '10']) expect(chipsOf(limitView(v).metrics)).toEqual(['4번', '2,082토큰', '4.9초', '답'])
    const rows = (v: string) => (limitView(v).scene.entities.panel as PanelEntity).lines.map((l) => `${l.label.ko} ${l.value.ko}`)
    expect(rows('4')).toEqual(['한 번 막히면 한도 · 6.0초', '계속 막히면 한도 · 6.0초'])
    expect(rows('5')).toEqual(['한 번 막히면 답 · 7.7초', '계속 막히면 한도 · 8.8초'])
    expect(rows('10')).toEqual(['한 번 막히면 답 · 7.7초', '계속 막히면 한도 · 22.8초'])
    // 좁은 배치에는 말풍선을 두지 않는다(끝남 칩이 말한다)
    expect((limitView('5').scene.entities.answer as BubbleEntity).only).toBe('wide')
    expect(limitView('2').announce.ko).toBe('최대 왕복 2번. 왕복 2번, 기다림 2.1초, 끝남 한도. 한 번 막히면 한도 2.1초, 계속 막히면 한도 2.1초.')
  })

  it('본문의 수는 계산과 같다: 막힘 대기 = 2.0 × (한도 − 3), 한 번 막힌 실행은 왕복 5번', () => {
    for (const L of LIMITS_16.filter((l) => l >= 4)) expect(runOf16({ plan: 'stuck', limit: L }).stuckWait).toBeCloseTo(STUCK_WAIT * (L - 3), 9)
    expect(bodyOf(8)).toContain(`그중 ${STUCK_WAIT * (LIMIT_16.set - 3)}초는`)
    expect(bodyOf(8)).toContain(`왕복 ${STUCK.trips}번, 읽은 양 2,700토큰, 기다림 8.8초`)
    expect(ONCE.trips).toBe(5)
    expect(bodyOf(9)).toContain('왕복이 5번 필요해요')
    expect(bodyOf(9)).toContain('7.7초에 답이 나와요')
    expect(bodyOf(2)).toContain('왕복은 적어도 세 번이에요')
    expect(bodyOf(3)).toContain('운영자는 최대 왕복을 5번으로 올렸어요')
    // 3단계는 규칙이 지난 레슨과 같고 바뀐 것은 한도뿐이라고 먼저 말하고, 5단계는 바뀐 것이 최대 왕복 하나라고 맺는다
    expect(bodyOf(3)).toContain('챗봇의 규칙은 지난 레슨과 같아요')
    expect(bodyOf(3)).toContain('운영자가 바꾼 것은 한도예요')
    expect(bodyOf(5)).toContain('바뀐 것은 최대 왕복 하나예요')
    expect(bodyOf(3)).not.toContain('필요한')
    expect(bodyOf(4)).toContain('왕복 4번, 기다림 4.9초')
    expect(bodyOf(6)).toContain('2,082토큰')
    expect(bodyOf(6)).toContain("도구 설명이 셋인 지금 띠로 세면 904토큰")
    expect(bodyOf(7)).toContain('왕복이 몇 번일지는')
    expect(bodyOf(7)).toContain('다른 고객이 같은 질문을')
    expect(bodyOf(3)).toContain('같은 질문을 다시 보내 보면')
    expect(bodyOf(10)).toContain('2,082토큰')
  })

  it('에이전트의 정의는 5단계에 한 문장 그대로, 모델은 "정해요" · "판단"의 주어가 아니다. 에이전트라는 말은 5단계부터', () => {
    const DEF = '이 강의는 모델 · 도구와 함께, 답이 나올 때까지 왕복을 이어 가는 이 챗봇 전체를 에이전트라고 불러요.'
    expect(bodyOf(5)).toContain(DEF)
    expect(bodyOf(5)).toContain('왕복을 이어 가는 것은 챗봇이에요')
    lesson().steps.forEach((s, i) => {
      const t = [s.short, s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((x) => plain(x.ko)).join(' ')
      if (i < 4) expect(t, `${i + 1}`).not.toContain('에이전트')
    })
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/모델[이은가는][^.]*(정해요|판단)|되풀이/)
  })

  it('대조는 5 · 8단계에만, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    // "실행하지 않고 … 보냈어요"처럼 일의 순서를 잇는 "지 않고"는 대조가 아니라서 세지 않는다 "적혀 있지 않고, …"처럼 상태를 맞대는 "있지 않고"는 센다. 짧은 이름이 없는 선의 이름이 비면 빠진 것이다(아래 선 이름 테스트의 !got)
    const KO_CONTRAST = /뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|아닌|, not |만 하지 않|만이 아니|지 않거든|만 보고[^.]*(못해요|않아요)|뿐, |있지 않고|없고, /g
    const EN_CONTRAST = /, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|\bonly\b[^.]*\.\s+[A-Z][^.]*\bis the\b/g
    const contrastSteps = (lang: 'ko' | 'en', re: RegExp) =>
      lesson().steps.flatMap((s, i) => [...s.body, ...(s.callout ? [s.callout.text] : [])].flatMap((t) => (plain(t[lang]).match(re) ?? []).map(() => i + 1)))
    for (const n of contrastSteps('ko', KO_CONTRAST)) expect([5, 8]).toContain(n)
    for (const n of contrastSteps('en', EN_CONTRAST)) expect([5, 8]).toContain(n)
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    // "그것" · "~는 것이에요"는 가리키는 것이 흐려지는 꼴이라 쓰지 않는다(리드 검토)
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/셈이에요|셈이죠|사실상|결국|핵심은|마법|덜어 ?내|생각해요|알아서|스스로|결정해요|그것|는 것이에요/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b|\bjust\b|\bthinks?\b|\bdecides?\b/i)
  })

  it('"누구나" 본문 · 제목 · 바뀐 것에 개발자 낱말 · 돈 이야기가 없고, 한국어에 로마자가 없다. 루프 · 턴 · 바퀴도 쓰지 않는다', () => {
    for (const t of screenText('ko')) {
      expect(t, t).not.toMatch(/앱|호출|함수|API|JSON|MCP|플러그인|프롬프트|검색|비용|요금|단가|비싸|가격|돈\b|루프|턴|바퀴/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\bapp\b|\bAPI\b|\bJSON\b|\bMCP\b|\bplugin|\bprompt|\bfunction|\bsearch|\bcost|\bprice|\bmoney|\bloop|\bturns?\b|\$/i)
    expect(JSON.stringify(step(10).scene.entities.panel)).toContain('"en":"Trade-off"')
    expect(JSON.stringify(step(10).scene.entities.panel)).toContain('"en":"Max round trips"')
    for (const s of lesson().steps)
      if (s.forBuilders) for (const lang of LANGS) expect(s.forBuilders[lang], s.forBuilders[lang]).not.toMatch(/GPT|Claude|Gemini|Llama|DeepSeek|Mistral|\$|달러|per million/i)
  })

  it('이름: "결과"는 늘 "도구 결과", "받은 날"(15강의 도착일이 아니다), 앞 레슨은 서수로, 영어 최대 왕복은 "Max round trips" 하나', () => {
    for (const t of screenText('ko')) expect(t.replace(/도구 결과/g, ''), t).not.toMatch(/결과/)
    for (const t of screenText('en')) expect(t.replace(/tool results?/gi, ''), t).not.toMatch(/\bresults?\b/i)
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/도착일|\d+\s*강/)
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\blesson \d+\b|max trips|trip limit/i)
    const ko = prose('ko').join(' ')
    for (const name of ['첫 레슨', '두 번째 레슨', '세 번째 레슨', '열두 번째 레슨']) expect(ko, name).toContain(name)
    expect(step(9).control!.label).toEqual({ ko: '최대 왕복', en: 'Max round trips' })
  })

  it('만드는 사람에게 상자는 2~10단계에, 목표는 2 · 5 · 6 · 7 · 9단계, 15강 마지막 콜아웃이 이 레슨을 가리키고 "준비 중"이 없다', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true])
    expect(lesson().goals!.map((g) => g.step)).toEqual([2, 5, 6, 7, 9])
    const c15 = toolUse.steps.at(-1)!.callout!.text
    expect(c15.ko).toContain(lesson().title.ko)
    expect(c15.ko).toContain('그때 챗봇이 어떻게 하는지 다음 레슨에서 봐요.')
    expect(c15.ko).not.toContain('준비 중')
    expect(c15.en).not.toContain('coming soon')
    expect(step(10).callout!.kind).toBe('next')
  })

  it('맞춤: 넓은 배치 950 0.80 · 822 0.72 · 662 0.58 · 654 0.56 · 600 0.52, 좁은 배치 584 0.70 · 398 · 356 0.52 · 326 0.58 · 294 0.52 이상', () => {
    const want: [number, number, number][] = [
      [950, 560, 0.8],
      [822, 522, 0.72],
      [662, 520, 0.58],
      [654, 520, 0.56],
      [600, 520, 0.52],
      [584, 600, 0.7],
      [398, 600, 0.52],
      [356, 600, 0.52],
      [326, 640, 0.58],
      [294, 640, 0.52],
    ]
    for (const [w, h, k] of want) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width: w, height: h })
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(k - 1e-9)
    }
  }, SLOW)

  it('3 · 4단계의 선 이름: 실행 선은 두 언어 · 무대 크기마다 이름이 있다(3단계는 326 이하 좁은 배치 제외), 4단계 넓은 배치는 읽기 · 도구 결과 · 이어 쓰기도. 짧은 이름은 실행 · 읽기 · 이어 쓰기에 없고, 도구 결과의 짧은 이름은 16강에서 뺐다 — 이름이 빈 칸이면 실패다(설계 §8)', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      const want: [number, string[]][] = [
        [3, width >= 356 ? ['run-2'] : []],
        [4, width >= 600 ? ['read', 'run-3', 'result-3', 'fillAnswer'] : ['run-3']],
      ]
      for (const [n, ids] of want) {
        const scene = step(n).scene
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          for (const id of ids) {
            const link = scene.links[id]
            const got = l.links[id]?.label?.text
            if (!got || (got !== link.label?.[lang] && got !== link.shortLabel?.[lang])) missing.push(`${n}단계 ${width} ${lang} ${id}: ${got ?? '없음'}`)
          }
        }
      }
    }
    expect(missing).toEqual([])
  }, SLOW)

  it('넓은 배치의 도구 결과 선은 짧은 이름("결과")으로 그리지 않고, 좁은 배치의 요청서 쓰기 · 이어 쓰기는 같은 짧은 이름("쓰기")이 되지 않는다', () => {
    const bad: string[] = []
    const shorts = (id: string) => id.startsWith('result') || id === 'fillAnswer'
    for (const s of lesson().steps) {
      for (const [id, link] of Object.entries(s.scene.links)) if (shorts(id) && link.shortLabel) bad.push(`${s.short.ko} ${id}`)
    }
    expect(bad).toEqual([])
  })
})

describe('17강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'what-not-to-share')!
  const step = (n: number) => lesson().steps[n - 1]
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const IDS = ['masked', 'retention']
  const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    IDS.map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } } | null>)[id]
      return v ? v.value[lang] : null
    })
  const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, { tone?: string } | null>)[id]?.tone ?? '').join(',')
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const screenText = (lang: 'ko' | 'en') =>
    lesson().steps.flatMap((s) => [s.short, s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => plain(t[lang])))
  const strip = (n: number) => step(n).scene.entities.window as StripEntity
  const viewStrip = (v: boolean) => maskView(v).scene.entities.window as StripEntity
  const segIds = (w: StripEntity) => w.segments.filter((x) => !x.tag).map((x) => x.id ?? '')
  const sum = (w: StripEntity) => w.segments.reduce((a, x) => a + (typeof x.size === 'number' ? x.size : 0), 0)
  const { OFF, ON, B_TOTAL } = LESSON_17

  it('단계 꼬리표: 1 문제 · 2 준비 · 3 원리 · 4 문제 · 5 원리 · 6 방법 · 7 해결 · 8 맞바꿈 · 9 맞바꿈 · 10 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'problem', 'insight', 'technique', 'solution', 'tradeoff', 'tradeoff', 'recap'])
  })

  it('지표 칩: 가린 항목 · 보관 기간. 1 · 2단계는 보관 기간이 비고, 좋아짐은 6단계의 가린 항목에만, 9단계는 고른 값을 따른다', () => {
    expect(lesson().metrics.map((m) => m.id)).toEqual(IDS)
    expect(lesson().metrics.map((m) => m.icon)).toEqual(['hide', 'calendar'])
    expect(lesson().metrics.map((m) => m.label)).toEqual([
      { ko: '가린 항목', en: 'Masked items' },
      { ko: '보관 기간', en: 'Kept for' },
    ])
    const want: [number, (string | null)[]][] = [
      [1, ['0개', null]],
      [2, ['0개', null]],
      [3, ['0개', '30일']],
      [4, ['0개', '30일']],
      [5, ['0개', '30일']],
      [6, ['2개', '30일']],
      [7, ['2개', '30일']],
      [8, ['1개', '30일']],
      [9, ['2개', '30일']],
      [10, [null, null]],
    ]
    for (const [n, chips] of want) expect(chipsOf(step(n).metrics), `${n}`).toEqual(chips)
    expect(chipsOf(step(6).metrics, 'en')).toEqual(['2', '30 days'])
    lesson().steps.forEach((s, i) => expect(tonesOf(s.metrics), `${i + 1}`).toBe(i === 5 ? 'good,' : ','))
    expect(chipsOf(maskView(true).metrics)).toEqual(['2개', '30일'])
    expect(chipsOf(maskView(false).metrics)).toEqual(['0개', '30일'])
    expect(tonesOf(maskView(true).metrics)).toBe(',')
  })

  it('띠: 번호 구간은 질문 바로 뒤, 가리면 같은 id가 3토큰의 가린 꼴. 합은 lib/privacy.ts의 수, 쇼핑몰 안내 바닥 길이는 모두 같다', () => {
    const full = ['notes', 'today', 'descriptions', 'question', 'phone', 'card', 'answer']
    for (const n of [1, 2, 3, 4, 5]) {
      expect(segIds(strip(n)), `${n}`).toEqual(full)
      expect(sum(strip(n)), `${n}`).toBe(OFF.total)
    }
    expect(segIds(strip(6))).toEqual(['notes', 'today', 'descriptions', 'question', 'phone', 'card', 'next'])
    expect(sum(strip(6))).toBe(ON.asked)
    for (const n of [7, 10]) expect(sum(strip(n)), `${n}`).toBe(ON.total)
    expect(segIds(strip(8))).toEqual(['notes', 'today', 'descriptions', 'question', 'phone', 'answer'])
    expect(sum(strip(8))).toBe(B_TOTAL)
    expect([OFF.total, ON.asked, ON.total, B_TOTAL]).toEqual([489, 435, 475, 453])
    expect(sum(viewStrip(true))).toBe(ON.total)
    expect(sum(viewStrip(false))).toBe(OFF.total)
    const masked = (w: StripEntity) => w.segments.filter((x) => x.masked).map((x) => `${x.id}:${x.size}:${x.label.ko}`)
    for (const n of [1, 2, 3, 4, 5]) expect(masked(strip(n)), `${n}`).toEqual([])
    for (const n of [6, 7, 10]) expect(masked(strip(n)), `${n}`).toEqual(['phone:3:가린 번호', 'card:3:가린 번호'])
    expect(masked(strip(8))).toEqual(['phone:3:가린 번호'])
    expect(MASKED_LABEL.ko).toBe('가린 번호')
    // 가리지 않은 번호 구간은 옅은 면으로 질문과 갈린다
    expect(strip(1).segments.filter((x) => x.id === 'phone' || x.id === 'card').map((x) => x.tone)).toEqual(['light', 'light'])
    lesson().steps.forEach((s, i) => expect((s.scene.entities.window as StripEntity).anchor, `${i + 1}`).toEqual({ id: 'notes', length: { wide: 60, tall: 50 } }))
  })

  it('범례: 가린 번호는 따로 한 줄(빗금), 번호 구간은 저마다', () => {
    const names = (w: StripEntity) => legendEntries({ entity: w, lang: 'ko' }).map((e) => `${e.label} ${e.value}`)
    expect(names(strip(1))).toEqual(['쇼핑몰 안내 200', '오늘 날짜 10', '도구 설명 180', '질문 30', '전화번호 8', '카드 번호 12', '답 40', '이름표 3×3'])
    expect(names(strip(7))).toEqual(['쇼핑몰 안내 200', '오늘 날짜 10', '도구 설명 180', '질문 30', '가린 번호 3×2', '답 40', '이름표 3×3'])
    expect(names(strip(8))).toEqual(['쇼핑몰 안내 200', '오늘 날짜 10', '도구 설명 180', '질문 26', '가린 번호 3', '답 25', '이름표 3×3'])
  })

  it('표시는 전화번호 구간에만: 2~5단계 실제 번호, 6~9단계 [전화번호], 9단계 끔은 실제 번호, 1 · 10단계는 없음', () => {
    const marked = (w: StripEntity) => w.segments.filter((x) => x.mark).map((x) => `${x.id}:${x.mark!.ko}`)
    expect(marked(strip(1))).toEqual([])
    for (const n of [2, 3, 4, 5]) expect(marked(strip(n)), `${n}`).toEqual(['phone:010-0000-1234'])
    for (const n of [6, 7, 8, 9]) expect(marked(strip(n)), `${n}`).toEqual(['phone:[전화번호]'])
    expect(marked(viewStrip(false))).toEqual(['phone:010-0000-1234'])
    expect(marked(strip(10))).toEqual([])
  })

  it('가린 구간의 빗금은 질문 묶음을 기다린다(6 · 8 · 9단계 켬). 7 · 10단계는 처음부터, 가린 구간에만 maskAfter가 있다', () => {
    const after = (s: Scene) => (s.entities.window as StripEntity).segments.filter((x) => x.maskAfter).map((x) => `${x.id}:${x.maskAfter}`)
    expect(after(step(6).scene)).toEqual(['phone:ask-s6', 'card:ask-s6'])
    expect(after(step(8).scene)).toEqual(['phone:ask-s8'])
    expect(after(maskView(true).scene)).toEqual(['phone:ask-on', 'card:ask-on'])
    for (const n of [7, 10]) expect(after(step(n).scene), `${n}`).toEqual([])
    for (const s of [step(6).scene, step(8).scene, maskView(true).scene]) {
      const ids = after(s).map((x) => x.split(':')[1])
      for (const id of ids) {
        const f = s.flows.find((x) => x.id === id)!
        expect(f.route).toEqual(['ask'])
        expect(s.links.ask).toBeDefined()
      }
      // 읽기는 질문 묶음이 닿은 뒤 틈을 두고 — 빗금이 먼저 보인다
      const read = s.flows.find((f) => f.route[0] === 'read')!
      expect(read.after).toBe(ids[0])
      expect(read.delay).toBe(LESSON_17.MASK_PAUSE)
    }
    for (const s of lesson().steps) for (const x of (s.scene.entities.window as StripEntity).segments) if (x.maskAfter) expect(x.masked).toBe(true)
  })

  it('흐름: 1단계 질문 → 읽기 → 답, 3단계 기록만(9), 6단계 질문 → 읽기 · 고객 칸 기록(4), 7단계 답 → 기록(답만 4), 8단계 기록 없음, 9단계 두 값 모두 질문부터 기록까지', () => {
    const routes = (s: Scene) => s.flows.map((f) => `${f.route[0]}${f.route[0] === 'record' ? `×${f.count}` : ''}`)
    expect(routes(step(1).scene)).toEqual(['ask', 'read', 'fillAnswer', 'write'])
    expect(routes(step(3).scene)).toEqual(['record×9'])
    expect(routes(step(6).scene)).toEqual(['ask', 'read', 'record×4'])
    expect(routes(step(7).scene)).toEqual(['read', 'fillAnswer', 'write', 'record×4'])
    expect(routes(step(8).scene)).toEqual(['ask', 'read', 'fillAnswer', 'write'])
    expect(routes(maskView(true).scene)).toEqual(['ask', 'read', 'fillAnswer', 'write', 'record×8'])
    expect(routes(maskView(false).scene)).toEqual(['ask', 'read', 'fillAnswer', 'write', 'record×9'])
    for (const n of [2, 4, 5, 10]) expect(step(n).scene.flows, `${n}`).toEqual([])
    // 7단계의 기록은 답이 다 찬 뒤
    expect(step(7).scene.flows.find((f) => f.route[0] === 'record')!.after).toBe('answer-s7')
    // 질문 선은 질문 구간 끝(0.9)에 닿고, 기록 선은 어느 단계에서나 카드 번호 구간에서 떠난다
    for (const s of lesson().steps.map((x) => x.scene).concat([maskView(true).scene, maskView(false).scene])) {
      if (s.links.ask) expect(s.links.ask.toAnchor).toEqual({ segment: 'question', at: 0.9 })
      if (s.links.record) expect(s.links.record.fromAnchor).toEqual({ segment: 'card', at: 0.5, across: 1 })
    }
    // 기록 선은 3 · 4 · 6 · 7 · 9단계에 그리고(4단계는 흐름 없이), 5 · 8 · 10단계에는 없다
    expect(lesson().steps.map((s) => !!s.scene.links.record)).toEqual([false, false, true, true, false, true, true, false, true, false])
    // 대화 기록은 3단계부터 끝까지(복습의 그림에도 남는다), 휴대폰은 1 · 2 · 6~9단계
    expect(lesson().steps.map((s) => !!s.scene.entities.record)).toEqual([false, false, true, true, true, true, true, true, true, true])
    expect(lesson().steps.map((s) => !!s.scene.entities.phone)).toEqual([true, true, false, false, false, true, true, true, true, false])
    // 원기둥 이름은 좁은 배치에서도 "대화 기록" 그대로 — 기록 선의 이름("기록")과 같은 글자가 되지 않게
    const fit = fitScenes({ scenes: lessonScenes(lesson()), width: 356, height: 600 })
    for (const lang of LANGS) {
      const l = layoutScene({ scene: step(3).scene, lang, width: 356, height: 600, fit })
      expect(l.things.record.pill?.text).toBe((step(3).scene.entities.record as StoreEntity).label[lang])
      expect(l.things.record.pill?.text).not.toBe(l.links.record.label?.text)
    }
  })

  it('말풍선: 1 · 7단계 답은 첫 레슨의 환불 답, 8단계 답은 메모(가리기 켬 — [전화번호]), 끈 답은 실제 번호', () => {
    for (const n of [1, 7]) expect((step(n).scene.entities.answer as BubbleEntity).text, `${n}`).toEqual(REFUND_ANSWER)
    const b = step(8).scene.entities.answer as BubbleEntity
    expect(b.text.ko).toContain('[전화번호]로 연락 주세요')
    expect(b.text.ko).not.toContain('010-0000-5678')
    expect(LESSON_17.ANSWER_B_OFF.ko).toContain('010-0000-5678로 연락 주세요')
    expect(bodyOf(8)).toContain('010-0000-5678')
    expect(step(8).scene.flows.map((f) => f.id)).toContain(b.live!.flow)
    // 8단계에는 도구도 되묻기도 없다
    expect(Object.keys(step(8).scene.links)).toEqual(['ask', 'read', 'fillAnswer', 'write'])
  })

  it('만져 보기는 9단계에만: 가리기 켬 · 끔, 처음 켬. 알림은 가린 항목 수와 지우는 날', () => {
    expect(lesson().steps.map((s) => s.control?.id ?? null)).toEqual([null, null, null, null, null, null, null, null, 'masking', null])
    const c = step(9).control!
    expect(c.type).toBe('toggle')
    expect(c.type === 'toggle' && c.initial).toBe(true)
    expect(c.label).toEqual({ ko: '가리기', en: 'Masking' })
    expect(maskView(true).announce.ko).toBe('가리기 켬. 가린 항목 2개. 대화 기록에는 [전화번호]와 [카드 번호]가 1월 10일까지 남아요.')
    expect(maskView(false).announce.ko).toBe('가리기 끔. 가린 항목 0개. 대화 기록에 전화번호와 카드 번호가 그대로 1월 10일까지 남아요.')
    const rows = (v: boolean) => (maskView(v).scene.entities.panel as PanelEntity).lines.map((l) => `${l.label.ko} ${l.value.ko}`)
    expect(rows(true)).toEqual(['받은 때 12월 11일 오후 4시', '전화번호 [전화번호]', '카드 번호 [카드 번호]', '지우는 날 1월 10일'])
    expect(rows(false)).toEqual(['받은 때 12월 11일 오후 4시', '전화번호 010-0000-1234', '카드 번호 1234-5678-9012-3456', '지우는 날 1월 10일'])
    expect(step(9).scene).toEqual(maskView(true).scene)
  })

  it('표: 3단계 남는 곳은 "모델 안의 숫자 · 바뀌지 않음", 4단계는 읽는 사람 줄, 5단계 넣지 않을 것은 번호를 다 적는다', () => {
    const rows = (n: number) => (step(n).scene.entities.panel as PanelEntity).lines.map((l) => `${l.label.ko} ${l.value.ko}`)
    expect(rows(3)).toEqual(['모델 안의 숫자 바뀌지 않음', '대화 기록 30일', '모델을 돌리는 회사 서비스마다 다름'])
    expect(rows(4).at(-1)).toBe('읽는 사람 운영자 · 상담원(넘긴 대화)')
    expect(rows(5)).toEqual(['답에 필요할 때만 전화번호 · 집 주소', '넣지 않음 비밀번호 · 인증 번호', '넣지 않음 카드 번호 · 계좌 번호'])
    expect(rows(10).map((r) => r.split(' ')[0])).toEqual(['남는', '넣지', '가리기', '대가'])
  })

  it('본문의 수와 이름은 lib/privacy.ts와 같다: 30일 · 1월 10일 · 오후 4시, 모델을 돌리는 회사', () => {
    expect(PROVIDER).toEqual({ ko: '모델을 돌리는 회사', en: 'model provider' })
    expect(bodyOf(2)).toContain('모델을 돌리는 다른 회사')
    expect(bodyOf(3)).toContain('30일 동안')
    expect(bodyOf(3)).toContain('1월 10일에 지워져요')
    expect(bodyOf(3)).toContain('답을 쓴 이 모델의 숫자는 바뀌지 않아요')
    expect(bodyOf(3)).toContain('누가 읽을 수 있는지는 서비스마다 달라요')
    expect(bodyOf(3)).toContain('모델 자체는 읽은 글을 남기지 않아도, 모델을 돌리는 회사는 받은 글을 모델과 따로')
    expect(bodyOf(9)).toContain('"010-0000-1234"가 그대로')
    expect(bodyOf(10)).toContain('모델을 돌리는 회사까지 갔고, 답은 같은 길로 돌아왔어요')
    expect(bodyOf(10, 'en')).toContain('to the model provider, and the answer came back the same way')
    // 고객의 번호는 영어에서 늘 "the phone and card numbers"("numbers inside the model"과 헷갈리지 않게)
    expect(bodyOf(3, 'en')).toContain('where the phone and card numbers stay')
    expect(bodyOf(4, 'en')).toContain('typed the phone and card numbers to get an answer')
    expect(bodyOf(10, 'en')).toContain('mask the phone and card numbers before sending')
    // 10단계의 이음말은 한 번만
    expect(bodyOf(10).match(/그래서/g)).toHaveLength(1)
    expect(bodyOf(10, 'en').match(/\bSo\b/g)).toHaveLength(1)
    expect(bodyOf(10)).toContain('답을 쓴 이 모델의 숫자는 바뀌지 않았어요')
    expect(bodyOf(1)).toContain('오후 4시')
    expect(bodyOf(2)).toContain('"오늘: 12월 11일 금요일 오후 4시"')
    expect(bodyOf(4)).toContain('운영자가 기록을 열면')
    expect(bodyOf(4)).toContain('번호는 모델 밖의 두 곳에도 닿았어요')
    expect(bodyOf(6)).toContain('운영자는 챗봇의 가리기를 켰어요')
    expect(bodyOf(6)).toContain('아홉 번째 레슨의 [설정]처럼 보통 글자예요')
    expect(bodyOf(6)).toContain('가린 항목은 2개예요')
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/모델을 운영하는 곳|다행히|토큰화|설정을/)
    const all = screenText('ko').join(' ')
    expect(all.match(/가장 확실/g)?.length ?? 0).toBeLessThanOrEqual(1)
    expect(step(3).callout!.text.ko).toContain('같은 서비스에서도 내가 고른 항목에 따라 달라요')
    expect(step(3).callout!.text.ko).toContain('그 서비스의 안내에서 확인해요')
    expect(step(3).callout!.text.en).toContain('options')
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\bsettings?\b/i)
    expect(step(8).short.en).toBe('What masking takes')
    expect(step(8).forBuilders!.ko).toContain('가명화(되바꿀 수 있는 자리 표시자)')
    expect(step(6).forBuilders!.ko).toContain('꼴만 같은 번호는 놓쳐요')
  })

  it('대조는 3 · 8단계에만, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    const KO_CONTRAST = /뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|아닌|, not |만 하지 않|만이 아니|지 않거든|만 보고[^.]*(못해요|않아요)|뿐, |있지 않고|없고, /g
    const EN_CONTRAST = /, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|\bonly\b[^.]*\.\s+[A-Z][^.]*\bis the\b/g
    const contrastSteps = (lang: 'ko' | 'en', re: RegExp) =>
      lesson().steps.flatMap((s, i) => [...s.body, ...(s.callout ? [s.callout.text] : [])].flatMap((t) => (plain(t[lang]).match(re) ?? []).map(() => i + 1)))
    for (const n of contrastSteps('ko', KO_CONTRAST)) expect([3, 8]).toContain(n)
    for (const n of contrastSteps('en', EN_CONTRAST)) expect([3, 8]).toContain(n)
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/셈이에요|셈이죠|사실상|결국|핵심은|마법|덜어 ?내|생각해요|알아서|스스로|결정해요|그것|는 것이에요/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b|\bjust\b|\bthinks?\b|\bdecides?\b/i)
    // 모델은 사람처럼 말하지 않는다
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/모델[이은가는][^.]*(알아요|기억해요|판단|정해요|마음)/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bhands\b|\bmodel (knows|remembers|wants|understands|feels)\b/i)
    // 따옴표는 곧은 꼴 하나(다른 레슨과 같다)
    for (const t of [...prose('en'), ...screenText('en')]) expect(t, t).not.toMatch(/[‘’“”]/)
  })

  it('"누구나" 본문 · 제목 · 바뀐 것에 개발자 낱말 · 돈 이야기 · 회사 이름이 없고, 한국어에 로마자가 없다', () => {
    for (const t of screenText('ko')) {
      expect(t, t).not.toMatch(/앱|호출|함수|API|JSON|MCP|플러그인|프롬프트|검색|비용|요금|단가|비싸|가격|돈|토큰화|마스킹/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of screenText('en'))
      expect(t, t).not.toMatch(/\bapp\b|\bAPI\b|\bJSON\b|\bMCP\b|\bplugin|\bprompt|\bfunction|\bsearch|\bcosts?\b|\bprices?\b|\bpricing\b|\bbill(ed|ing)?\b|\bcheap(er)?\b|\bexpensive\b|\bmoney\b|\bfees?\b|\bpa(y|id)\b|\btokeniz|\$/i)
    for (const s of lesson().steps)
      if (s.forBuilders) for (const lang of LANGS) expect(s.forBuilders[lang], s.forBuilders[lang]).not.toMatch(/GPT|Claude|Gemini|Llama|DeepSeek|Mistral|OpenAI|Anthropic|Google|\$|달러|per million|토큰화|tokeniz/i)
    expect(JSON.stringify(step(10).scene.entities.panel)).toContain('"en":"Trade-off"')
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/\d+\s*강/)
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\blesson \d+\b/i)
  })

  it('견본 번호는 쓰지 않는 꼴(010-0000-…)이고 카드 번호는 꼴만 같다', () => {
    expect(NUM_LABEL.phone.ko).toBe('전화번호')
    const ko = screenText('ko').join(' ')
    for (const m of ko.match(/010-\d{4}-\d{4}/g) ?? []) expect(m).toMatch(/^010-0000-/)
    expect(ko).toContain('1234-5678-9012-3456')
  })

  it('만드는 사람에게 상자는 2~10단계에, 목표는 2 · 4 · 5 · 6 · 8단계, 16강 마지막 콜아웃은 누구나 길에서 "준비 중"이 빠지고, 이 레슨의 다음(18강)도 준비되어 "준비 중"이 빠진다', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true])
    expect(lesson().goals!.map((g) => g.step)).toEqual([2, 4, 5, 6, 8])
    const c16 = whatIsAnAgent.steps.at(-1)!.callout!.text
    expect(c16.ko).toContain(`"${lesson().title.ko}" 레슨이에요.`)
    expect(c16.ko.match(/준비 중/g)).toHaveLength(1)
    expect(c16.en).toContain(`"${lesson().title.en}" in 08, Safety.`)
    expect(c16.en.match(/coming soon/g)).toHaveLength(1)
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toContain(`"${howMuchToTrust.title.ko}"`)
    expect(step(10).callout!.text.ko).not.toContain('준비 중')
    expect(step(10).callout!.text.en).toContain(`"${howMuchToTrust.title.en}`)
    expect(step(10).callout!.text.en).not.toContain('coming soon')
  })

  it('기록 선의 이름: 3 · 4 · 6단계는 두 언어 · 무대 크기마다, 9단계(이어 쓰기 · 답 토큰이 함께 선다)는 넓은 배치에서, 7단계는 662 이상에서 — 이름이 빈 칸이면 실패다(설계 §8)', () => {
    const missing: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      const want: [string, Scene][] = [
        ['3', step(3).scene],
        ['4', step(4).scene],
        ['6', step(6).scene],
        // 7단계 654 영어는 이어 쓰기 · 답 말풍선 · 표가 함께 서서 자리가 없다(설명 칸의 "바뀐 것"이 같은 말을 한다)
        ...(width >= 662 ? ([['7', step(7).scene]] as [string, Scene][]) : []),
        ...(width >= 600 ? ([['9 켬', maskView(true).scene], ['9 끔', maskView(false).scene]] as [string, Scene][]) : []),
      ]
      for (const [name, scene] of want)
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          const got = l.links.record?.label?.text
          if (!got || got !== scene.links.record.label?.[lang]) missing.push(`${name}단계 ${width} ${lang}: ${got ?? '없음'}`)
        }
    }
    expect(missing).toEqual([])
  }, SLOW)

  it('바뀐 것의 표: "+ 표: 이름(줄 · 줄)"은 그 단계 표의 제목 · 줄 이름과 같고, "- 표 "이름""은 앞 단계의 표다(두 언어)', () => {
    const bad: string[] = []
    const panelOf = (n: number) => step(n).scene.entities.panel as PanelEntity | undefined
    const norm = (t: string) => t.trim().toLowerCase()
    lesson().steps.forEach((s, i) => {
      const n = i + 1
      const now = panelOf(n)
      const before = n > 1 ? panelOf(n - 1) : undefined
      for (const lang of LANGS) {
        const text = (s.changes ?? []).map((c) => c[lang]).join('\n')
        const added = [...text.matchAll(lang === 'ko' ? /표: ([^(,\n]+)\(([^)]*)\)/g : /[Tt]able: ([^(,\n]+?) ?\(([^)]*)\)/g)]
        for (const [, title, rows] of added) {
          if (!now || norm(title) !== norm(now.title[lang])) bad.push(`${n}단계 ${lang} 표 이름 ${title} ≠ ${now?.title[lang] ?? '없음'}`)
          const names = new Set(now?.lines.map((l) => norm(l.label[lang])) ?? [])
          for (const r of rows.split(' · ')) if (!names.has(norm(r))) bad.push(`${n}단계 ${lang} 줄 ${r}이 표에 없다`)
          if (names.size !== rows.split(' · ').length) bad.push(`${n}단계 ${lang} 줄 수 ${rows.split(' · ').length} ≠ ${names.size}`)
        }
        for (const [, title] of text.matchAll(lang === 'ko' ? /표 "([^"]+)"/g : /table "([^"]+)"/g))
          if (!before || norm(title) !== norm(before.title[lang]) || (now && norm(now.title[lang]) === norm(title))) bad.push(`${n}단계 ${lang} 뺀 표 ${title}`)
      }
    })
    expect(bad).toEqual([])
  })

  it('넓은 배치(600 이상)의 질문 · 읽기 · 이어 쓰기 선 이름: 1 · 2 · 6 · 7 · 8 · 9단계(켬 · 끔), 두 언어(654 미만 무대의 7 · 9단계 이어 쓰기만 빼고) — 6단계 본문이 "읽기 선"을 가리키고, 15 · 16강은 이 자리에서 이름을 잃지 않는다', () => {
    const missing: string[] = []
    // 620은 화면 폭 654의 무대(검토에서 이름이 빠졌던 폭)
    for (const [width, height] of [...SIZES.filter(([w]) => w >= 600), [620, 520] as [number, number]]) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      const want: [string, Scene][] = [
        ['1', step(1).scene],
        ['2', step(2).scene],
        ['6', step(6).scene],
        ['7', step(7).scene],
        ['8', step(8).scene],
        ['9 켬', maskView(true).scene],
        ['9 끔', maskView(false).scene],
      ]
      for (const [name, scene] of want)
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          for (const id of ['ask', 'read', 'fillAnswer']) {
            const link = scene.links[id]
            if (!link) continue
            // 654 미만 무대(화면 폭 약 634~687)의 7 · 9단계는 답 말풍선 · 표 · 기록 선 사이에 이어 쓰기 이름이 들 자리가 없다(설계 §8-5 — 설명 칸의 "바뀐 것"이 같은 말을 한다)
            if ((name === '7' || name.startsWith('9')) && width < 654 && id === 'fillAnswer') continue
            const got = l.links[id]?.label?.text
            if (!got || (got !== link.label?.[lang] && got !== link.shortLabel?.[lang])) missing.push(`${name}단계 ${width} ${lang} ${id}: ${got ?? '없음'}`)
          }
        }
    }
    expect(missing).toEqual([])
  }, SLOW)

  it('맞춤: 넓은 배치 950 · 822 · 662 · 654 · 600, 좁은 배치 584 · 398 · 356 · 326 · 294에서 0.5 이상', () => {
    for (const [w, h] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width: w, height: h })
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(0.5)
    }
  }, SLOW)
})

describe('18강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'how-much-to-trust')!
  const step = (n: number) => lesson().steps[n - 1]
  const plain = (t: string) => t.replace(/<[^>]+>/g, '')
  const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
  const IDS = ['checked', 'staffTime', 'wrong']
  const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
    IDS.map((id) => {
      const v = (m as Record<string, { value: { ko: string; en: string } } | null>)[id]
      return v ? v.value[lang] : null
    })
  const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, { tone?: string } | null>)[id]?.tone ?? '').join(',')
  const prose = (lang: 'ko' | 'en') => lesson().steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
  const screenText = (lang: 'ko' | 'en') =>
    lesson().steps.flatMap((s) => [s.short, s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => plain(t[lang])))
  const strip = (n: number) => step(n).scene.entities.window as StripEntity
  const viewOf = (v: string) => gateView(v).scene
  const segIds = (w: StripEntity) => w.segments.filter((x) => !x.tag).map((x) => x.id ?? '')
  const sum = (w: StripEntity) => w.segments.reduce((a, x) => a + (typeof x.size === 'number' ? x.size : 0), 0)
  const { TOTAL, READ, WAIT } = LESSON_18

  it('단계 꼬리표: 1 문제 · 2 준비 · 3 원리 · 4 원리 · 5 원리 · 6 방법 · 7 해결 · 8 맞바꿈 · 9 맞바꿈 · 10 복습', () => {
    expect(lesson().steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'insight', 'insight', 'technique', 'solution', 'tradeoff', 'tradeoff', 'recap'])
  })

  it('지표 칩: 사람 확인 · 상담원 시간 · 잘못된 환불(한 주). 1~3 · 10단계는 비고, 4 · 5단계는 확인 문 없음(앞 값이 없어 색 없음), 6단계 좋아짐, 9단계는 고른 값(모든 도구 앞의 잘못된 환불은 —)', () => {
    expect(lesson().metrics.map((m) => m.id)).toEqual(IDS)
    expect(lesson().metrics.map((m) => m.icon)).toEqual(['user', 'timer', 'alert'])
    expect(lesson().metrics.map((m) => m.label.ko)).toEqual(['사람 확인', '상담원 시간', '잘못된 환불'])
    expect(lesson().metrics.map((m) => m.label.en)).toEqual(['Checked', 'Staff time', 'Wrong refunds'])
    const none = [null, null, null]
    const want: [number, (string | null)[]][] = [
      [1, none],
      [2, none],
      [3, none],
      [4, ['0개', '0시간', '1번']],
      [5, ['0개', '0시간', '1번']],
      [6, ['20개', '4시간', '0번']],
      [7, ['20개', '4시간', '0번']],
      [8, ['20개', '4시간', '0번']],
      [9, ['20개', '4시간', '0번']],
      [10, none],
    ]
    for (const [n, chips] of want) expect(chipsOf(step(n).metrics), `${n}`).toEqual(chips)
    expect(chipsOf(step(6).metrics, 'en')).toEqual(['20', '4 h', '0'])
    lesson().steps.forEach((s, i) => expect(tonesOf(s.metrics), `${i + 1}`).toBe(i === 5 ? ',,good' : ',,'))
    expect(chipsOf(gateView('none').metrics)).toEqual(['0개', '0시간', '1번'])
    expect(chipsOf(gateView('refund').metrics)).toEqual(['20개', '4시간', '0번'])
    expect(chipsOf(gateView('all').metrics)).toEqual(['220개', '44시간', null])
    for (const v of ['none', 'refund', 'all']) expect(tonesOf(gateView(v).metrics), v).toBe(',,')
    // 상담원 한 사람이 요청서 하나를 보는 12분 × 요청서 수
    expect(gateCounts('refund').hours).toBe((WEEK_CALLS.refund * CHECK_MINUTES) / 60)
    expect(gateCounts('all').hours).toBe((WEEK_CALLS.total * CHECK_MINUTES) / 60)
  })

  it('띠: 설정 칸 · 질문 · 요청서 · 도구 결과 · 답. 합은 lib/trust.ts의 수, 쇼핑몰 안내 바닥 길이는 모두 같고 촘촘한 띠', () => {
    const full = ['notes', 'today', 'descriptions', 'question', 'call', 'result', 'answer']
    for (const n of [1, 5]) {
      expect(segIds(strip(n)), `${n}`).toEqual(full)
      expect(sum(strip(n)), `${n}`).toBe(TOTAL.a)
    }
    expect(segIds(strip(2))).toEqual(['notes', 'today', 'descriptions', 'question', 'next'])
    expect(sum(strip(2))).toBe(READ[0])
    expect(segIds(strip(3))).toEqual(['notes', 'today', 'descriptions', 'question', 'call', 'result', 'next'])
    expect(sum(strip(3))).toBe(READ[1])
    for (const n of [4, 6, 7, 10]) {
      expect(segIds(strip(n)), `${n}`).toEqual(['notes', 'today', 'descriptions', 'question', 'call'])
      expect(sum(strip(n)), `${n}`).toBe(TOTAL.aCall)
    }
    expect(sum(strip(8))).toBe(TOTAL.b)
    expect([READ[0], READ[1], TOTAL.aCall, TOTAL.a, TOTAL.b]).toEqual([549, 605, 569, 635, 636])
    expect(sum(viewOf('none').entities.window as StripEntity)).toBe(TOTAL.a)
    for (const v of ['refund', 'all']) expect(sum(viewOf(v).entities.window as StripEntity), v).toBe(TOTAL.aCall)
    lesson().steps.forEach((s, i) => {
      const w = s.scene.entities.window as StripEntity
      expect(w.anchor, `${i + 1}`).toEqual({ id: 'notes', length: { wide: 60, tall: 50 } })
      expect(w.dense, `${i + 1}`).toBe(true)
    })
  })

  it('표시는 요청서 구간에만: 6단계 · 9단계(환불 처리 앞 · 모든 도구 앞)는 "확인 기다림"(요청서를 다 쓴 뒤), 7단계는 "보류"(처음부터), 나머지는 없음', () => {
    const marked = (w: StripEntity) => w.segments.filter((x) => x.mark).map((x) => `${x.id}:${x.mark!.ko}:${x.markAfterFill ? 'after' : 'now'}`)
    // "확인 기다림"은 확인 묶음이 상담원에게 닿은 뒤에(markAfter — 확인 선이 없는 좁은 배치에서는 요청서를 다 쓴 뒤에)
    for (const s of [step(6).scene, viewOf('refund'), viewOf('all')]) {
      const call = (s.entities.window as StripEntity).segments.find((x) => x.id === 'call')!
      const check = s.flows.find((f) => f.route[0] === 'check')!
      expect(call.markAfter).toBe(check.id)
    }
    for (const s of lesson().steps) for (const x of (s.scene.entities.window as StripEntity).segments) if (x.markAfter) expect(x.mark!.ko).toBe('확인 기다림')
    expect(marked(strip(6))).toEqual(['call:확인 기다림:after'])
    expect(marked(strip(7))).toEqual(['call:보류:now'])
    for (const v of ['refund', 'all']) expect(marked(viewOf(v).entities.window as StripEntity), v).toEqual(['call:확인 기다림:after'])
    expect(marked(viewOf('none').entities.window as StripEntity)).toEqual([])
    for (const n of [1, 2, 3, 4, 5, 8, 10]) expect(marked(strip(n)), `${n}`).toEqual([])
    // 표시가 기다리는 요청서 구간은 흐름으로 채워진다(markAfterFill은 fill이 있어야 뜻이 있다)
    for (const s of [step(6).scene, viewOf('refund'), viewOf('all')]) {
      const call = (s.entities.window as StripEntity).segments.find((x) => x.id === 'call')!
      expect(call.fill).toBeDefined()
      expect(s.flows.map((f) => f.id)).toContain(call.fill!.flow)
    }
  })

  it('흐름: 1단계는 확인 문 없이 끝까지, 2단계 읽기, 3단계 요청서 → 실행 → 도구 결과, 4단계 요청서 20개, 6단계는 확인에서 멈춤, 8단계는 확인 → (틈) → 실행 → 답', () => {
    const routes = (s: Scene) => s.flows.map((f) => `${f.route[0]}${(f.count ?? 1) > 1 && f.route[0] === 'fillCall' && f.kind === 'call' ? `×${f.count}` : ''}`)
    expect(routes(step(1).scene)).toEqual(['ask', 'read', 'fillCall', 'run', 'result', 'read', 'fillAnswer', 'write'])
    expect(routes(step(2).scene)).toEqual(['read'])
    expect(routes(step(3).scene)).toEqual(['fillCall', 'run', 'result'])
    expect(routes(step(4).scene)).toEqual(['fillCall×20'])
    for (const n of [5, 7, 10]) expect(step(n).scene.flows, `${n}`).toEqual([])
    expect(routes(step(6).scene)).toEqual(['ask', 'read', 'fillCall', 'check'])
    expect(routes(step(8).scene)).toEqual(['ask', 'read', 'fillCall', 'check', 'approve', 'result', 'read', 'fillAnswer', 'write'])
    expect(routes(viewOf('none'))).toEqual(routes(step(1).scene))
    for (const v of ['refund', 'all']) expect(routes(viewOf(v)), v).toEqual(routes(step(6).scene))
    // 상담원의 확인은 그림에서 줄인 틈 뒤에
    const ok = step(8).scene.flows.find((f) => f.route[0] === 'approve')!
    expect(ok.delay).toBe(CHECK_PAUSE)
    expect(ok.after).toBe(step(8).scene.flows.find((f) => f.route[0] === 'check')!.id)
    // 확인 · 실행 선은 같은 장면에서 요청서를 함께 떠나지 않는다(같은 일의 두 길)
    for (const s of [...lesson().steps.map((x) => x.scene), viewOf('none'), viewOf('refund'), viewOf('all')]) expect(!!s.links.run && !!s.links.check).toBe(false)
    // 9단계에서 확인 문이 있으면 실행 선이 없다(확인 선만)
    for (const v of ['refund', 'all']) {
      expect(viewOf(v).links.approve, v).toBeUndefined()
      expect(viewOf(v).links.run, v).toBeUndefined()
      expect(viewOf(v).links.check, v).toBeDefined()
    }
    // 상담원은 6단계부터(넓은 배치에만), 휴대폰은 1 · 6 · 8 · 9단계
    expect(lesson().steps.map((s) => !!s.scene.entities.staff)).toEqual([false, false, false, false, false, true, true, true, true, true])
    for (const s of lesson().steps) if (s.scene.entities.staff) expect((s.scene.entities.staff as CardEntity).only).toBe('wide')
    expect(lesson().steps.map((s) => !!s.scene.entities.phone)).toEqual([true, false, false, false, false, true, false, true, true, false])
  })

  it('말풍선: 1단계 답은 틀림(넓은 배치에만), 6단계는 정해 둔 글이 확인 묶음이 닿은 뒤 한꺼번에(live.whole), 8단계는 질문 B, 9단계 없음은 틀린 답 없이', () => {
    const a1 = step(1).scene.entities.answer as BubbleEntity
    expect(a1.text).toEqual(ANSWER_A)
    expect(a1.tone).toBe('bad')
    expect(a1.name!.ko).toBe('챗봇 · 틀림')
    expect(a1.only).toBe('wide')
    const p = step(6).scene.entities.answer as BubbleEntity
    expect(p.text).toEqual(PRESET_18)
    expect(p.name!.ko).toBe('챗봇 · 정해 둔 글')
    expect(p.live!.whole).toBe(true)
    expect(p.live!.flow).toBe(step(6).scene.flows.find((f) => f.route[0] === 'check')!.id)
    expect((step(8).scene.entities.ask as BubbleEntity).text).toEqual(QUESTION_B)
    expect(bodyOf(8)).toContain(plain(ANSWER_B.ko))
    for (const s of [step(8).scene, ...['none', 'refund', 'all'].map(viewOf)]) expect(s.entities.answer).toBeUndefined()
  })

  it('만져 보기는 9단계에만: 확인 문 위치(없음 · 환불 처리 앞 · 모든 도구 앞), 처음 환불 처리 앞. 알림은 한 주의 세 수', () => {
    expect(lesson().steps.map((s) => s.control?.id ?? null)).toEqual([null, null, null, null, null, null, null, null, 'gate', null])
    const c = step(9).control!
    expect(c.type).toBe('choice')
    expect(c.type === 'choice' && c.initial).toBe('refund')
    expect(c.label).toEqual({ ko: '확인 문 위치', en: 'Checkpoint' })
    expect(gateView('none').announce.ko).toBe('확인 문: 없음. 한 주에 사람이 본 요청서 0개, 상담원이 쓰는 시간 0시간, 잘못 나간 환불 1번.')
    expect(gateView('all').announce.ko).toBe('확인 문: 모든 도구 앞. 한 주에 사람이 본 요청서 220개, 상담원이 쓰는 시간 44시간, 잘못 나간 환불은 상담원이 살피는지에 달려요.')
    expect(gateView('refund').announce.en).toBe('Checkpoint: in front of Issue refund. Each week, 20 calls checked by a person, 4 hours of support time, 0 wrong refunds.')
    expect(gateView('all').announce.en).toBe(
      'Checkpoint: in front of all tools. Each week, 220 calls checked by a person, 44 hours of support time, and wrong refunds depend on whether the support team really looks.',
    )
    expect(c.type === 'choice' && c.options.map((o) => o.label.en)).toEqual(['None', 'Issue refund', 'All tools'])
    const rows = (v: string) => (viewOf(v).entities.panel as PanelEntity).lines.map((l) => `${l.label.ko} ${l.value.ko}`)
    expect(rows('none')).toEqual(['도구 없음', '배송 질문의 기다림 2.3초', '첫 고객의 환불 나감'])
    expect(rows('refund')).toEqual(['도구 환불 처리', '배송 질문의 기다림 2.3초', '첫 고객의 환불 멈춤'])
    expect(rows('all')).toEqual(['도구 다섯 모두', '배송 질문의 기다림 12분쯤', '첫 고객의 환불 멈춤(살핀다면)'])
    expect((viewOf('all').entities.panel as PanelEntity).lines[2].value.en).toBe('Stopped (if checked)')
    expect(step(9).scene).toEqual(viewOf('refund'))
  })

  it('표: 3단계 "신었는지 · 도구가 받는 값에 없음", 5단계 되돌릴 수 있는지, 7단계 상담원 화면, 8단계 기다림, 10단계 정산', () => {
    const rows = (n: number) => (step(n).scene.entities.panel as PanelEntity).lines.map((l) => `${l.label.ko} ${l.value.ko}`)
    expect(rows(2)).toEqual(['찾아보기 주문 조회 · 재고 조회', '찾아보기 교환 확인', '바꾸기 반품 접수 · 환불 처리'])
    expect(rows(3)).toEqual(['주문한 날 12월 9일', '상품 운동화', '도구가 센 기한 12월 17일까지', '신었는지 도구가 받는 값에 없음'])
    expect(rows(4)).toEqual(['맞음 19개', '조건을 빠뜨림 1개', '생김새 맞는 요청서와 같음'])
    expect(rows(5)).toEqual(['찾아보는 도구 바뀌는 것 없음', '반품 접수 기사님 오기 전 취소', '환불 처리 되돌릴 수 없음'])
    expect(rows(7)).toEqual(['요청서 환불 처리, 12월 9일', '고객의 말 두 번 신고 나감', '규정 신지 않은 새 상품', '상담원 보류'])
    expect(rows(8)).toEqual(['확인 문이 없으면 2.4초', '정해 둔 글 0.8초', '답이 다 나가기까지 12분쯤'])
    expect(rows(10)).toEqual(['찾아보기 바로 실행', '되돌릴 수 있음 바로 실행, 취소 가능', '되돌릴 수 없음 확인 문 뒤', '대가 기다림 12분쯤'])
    expect((step(10).scene.entities.panel as PanelEntity).lines[1].value.en).toBe('Run, can cancel')
    expect(step(1).scene.entities.panel).toBeUndefined()
    // 6단계 표는 좁은 배치에만(넓은 배치는 상담원 · 확인 선 · 정해 둔 글이 같은 것을 보인다)
    expect(rows(6)).toEqual(['요청서 환불 처리', '실행 상담원 확인 뒤', '고객 정해 둔 글 0.8초'])
    expect((step(6).scene.entities.panel as PanelEntity).only).toBe('tall')
  })

  it('본문의 수와 이름은 lib/trust.ts와 같다: 오후 5시 · 한 주의 문의 200개 → 요청서 220개 · 환불을 요청한 문의 20개 · 12분 · 2.4초', () => {
    expect(bodyOf(1)).toContain('오후 5시')
    expect(bodyOf(1)).toContain(`${s1(WAIT.a.straight)}초 뒤`)
    expect(bodyOf(2)).toContain(`"${TODAY_LINE_18.ko}"`)
    expect(bodyOf(2)).toContain('상품이 돌아오기 전에 환불을 먼저 보내요')
    expect(bodyOf(3)).toContain('받은 날로부터 7일이면 12월 17일까지')
    expect(bodyOf(3)).toContain('도구가 받는 값에는 그 조건이 들어갈 자리가 없었어요')
    expect(bodyOf(4)).toContain('지난 한 주의 문의 200개를 지금의 챗봇에 다시 넣어 봤어요')
    expect(bodyOf(4)).toContain('요청서 220개')
    expect(bodyOf(4)).toContain('환불을 요청한 문의 20개')
    expect(bodyOf(5)).toContain('이 쇼핑몰에서는 보낸 환불을 챗봇이 되돌릴 수 없어요')
    expect(bodyOf(6)).toContain('같은 질문을 다시 보내 보면')
    expect(bodyOf(7)).toContain('확인 문이 있었다면')
    expect(bodyOf(8)).toContain('다른 고객이 같은 시각에 물었다면')
    expect(bodyOf(8)).toContain('상담원이 확인하기까지 평균 12분')
    expect(bodyOf(8)).toContain(`${s1(WAIT.b.straight)}초에 끝났을 일`)
    expect([WAIT.b.straight, WAIT.b.preset, WAIT.b.afterOk]).toEqual([2.4, 0.8, 1.6])
    expect(bodyOf(9)).toContain('살피지 못한 채 확인을 누르기 쉬워요')
    expect(bodyOf(9)).toContain('확인 문이 있어도 규정 밖의 환불이 나갈 수 있어요')
    expect(bodyOf(9)).toContain('그림은 다시 첫 고객의 질문이에요')
    expect(bodyOf(10)).toContain('확인 문이 있어도 규정 밖의 환불이 나갈 수 있어요')
    // 첫 고객이라는 이름은 2단계에서 처음 붙는다(1단계는 "한 고객")
    expect(bodyOf(1)).not.toContain('첫 고객')
    expect(bodyOf(2)).toContain('첫 고객이라고 부를게요')
    // 7단계 제목은 일어나지 않은 일을 지난 일처럼 말하지 않는다(확인 문이 있으면 …)
    expect(step(7).title.ko.startsWith('확인 문이 있으면')).toBe(true)
    expect(step(7).title.en).toContain("the refund the policy doesn't cover")
    expect(step(1).callout!.kind).toBe('insight')
    expect(bodyOf(9)).toContain('44시간')
    // 지난 레슨을 부르는 이름은 늘 서수(열여섯 번째 레슨) — 숫자 강 · lesson n 없음
    expect(bodyOf(1)).toContain('열여섯 번째 레슨')
    expect(bodyOf(1, 'en')).toContain('the sixteenth lesson')
    // 한 개념에 한 이름: 고객은 첫 고객 · 다른 고객, 구성품, 받았고, courier
    const ko = screenText('ko').join(' ')
    const en = screenText('en').join(' ')
    expect(ko).not.toMatch(/고객 [AB]|두 번째 고객|부속/)
    expect(en).not.toMatch(/customer [AB]\b|\bdriver\b|accessor/i)
    expect(ANSWER_B.ko).toContain('구성품')
    expect(ANSWER_B.en).toContain('the original box with all the parts')
    // "확인"은 상담원의 확인 · 확인 문 · 확인 기다림에만, "교환 확인"은 도구 이름으로만
    for (const t of screenText('ko')) for (const m of t.match(/교환 확인/g) ?? []) expect(m).toBe(TRUST_TOOLS.exchange.name.ko)
    expect(step(10).callout!.text.ko.startsWith('챗봇이 무엇을 대신 해 주겠다고 하면, 되돌릴 수 있는 일인지 먼저 살펴보세요.')).toBe(true)
  })

  it('대조는 4 · 6단계에만, 수사 의문문이 없다(따옴표 안 질문은 인용), 쓰지 않는 말이 없다', () => {
    // 이 레슨의 대조 둘: 4단계 "맞아 보이는 것과 맞는 비율은 따로" · 6단계 "대화 전체가 아니라 요청서 하나" — 두 언어 모두 그 두 단계에 있어야 한다
    const KO_CONTRAST = /뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|아닌|, not |만 하지 않|만이 아니|지 않거든|만 보고[^.]*(못해요|않아요)|뿐, |있지 않고|없고, |은 따로/g
    const EN_CONTRAST = /, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|\bonly\b[^.]*\.\s+[A-Z][^.]*\bis the\b|is one thing/g
    const contrastSteps = (lang: 'ko' | 'en', re: RegExp) =>
      lesson().steps.flatMap((s, i) => [...s.body, ...(s.callout ? [s.callout.text] : [])].flatMap((t) => (plain(t[lang]).match(re) ?? []).map(() => i + 1)))
    for (const lang of LANGS) expect([...new Set(contrastSteps(lang, lang === 'ko' ? KO_CONTRAST : EN_CONTRAST))], lang).toEqual([4, 6])
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/셈이에요|셈이죠|사실상|결국|핵심은|마법|덜어 ?내|생각해요|알아서|스스로|결정해요|그것|는 것이에요/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b|\bjust\b|\bthinks?\b|\bdecides?\b/i)
    // 모델 · 챗봇은 사람처럼 말하지 않는다
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/(모델|챗봇)[이은가는][^.]*(알아요|기억해요|판단|정해요|마음|믿어요)/)
    for (const t of prose('en')) expect(t, t).not.toMatch(/\bhands\b|\b(model|chatbot) (knows|remembers|wants|understands|feels|believes|trusts)\b/i)
    // 따옴표는 곧은 꼴 하나
    for (const t of [...prose('en'), ...screenText('en')]) expect(t, t).not.toMatch(/[‘’“”]/)
  })

  it('"누구나" 본문 · 제목 · 바뀐 것에 개발자 낱말 · 돈 이야기 · 회사 이름이 없고, 한국어에 로마자가 없다', () => {
    for (const t of screenText('ko')) {
      expect(t, t).not.toMatch(/앱|호출|함수|API|JSON|MCP|플러그인|프롬프트|검색|비용|요금|단가|비싸|가격|돈|금액|승인/)
      expect(t, t).not.toMatch(/[A-Za-z]/)
    }
    for (const t of screenText('en'))
      expect(t, t).not.toMatch(/\bapp\b|\bAPI\b|\bJSON\b|\bMCP\b|\bplugin|\bprompt|\bfunction|\bsearch|\bcosts?\b|\bprices?\b|\bpricing\b|\bbill(ed|ing)?\b|\bcheap(er)?\b|\bexpensive\b|\bmoney\b|\bfees?\b|\bpa(y|id)\b|\bamount|\$/i)
    for (const s of lesson().steps)
      if (s.forBuilders) for (const lang of LANGS) expect(s.forBuilders[lang], s.forBuilders[lang]).not.toMatch(/GPT|Claude|Gemini|Llama|DeepSeek|Mistral|OpenAI|Anthropic|Google|\$|달러|per million/i)
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/\d+\s*강/)
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\blesson \d+\b/i)
  })

  it('만드는 사람에게 상자는 2~10단계에, 목표는 3 · 4 · 5 · 6 · 9단계, 만드는 사람 길의 레슨 이름은 목록에서 나온다, 마지막 콜아웃은 누구나 길의 끝', () => {
    expect(lesson().steps.map((s) => !!s.forBuilders)).toEqual([false, true, true, true, true, true, true, true, true, true])
    expect(lesson().goals!.map((g) => g.step)).toEqual([3, 4, 5, 6, 9])
    const fb10 = step(10).forBuilders!
    for (const id of ['prompt-injection', 'guardrails-permissions', 'limits-retries-observability', 'building-evals']) {
      expect(fb10.ko).toContain(`"${lessonMeta(id)!.title.ko}"`)
      expect(fb10.en).toContain(`"${lessonMeta(id)!.title.en}`)
    }
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toContain('누구나 길은 이 레슨에서 끝나요')
    expect(step(10).callout!.text.ko).toContain('만드는 사람 길의 08 안전에서 이어서 다뤄요(준비 중)')
    expect(step(10).callout!.text.en).toContain('The Builders path picks this up in 08, Safety (coming soon).')
    // 만드는 사람 길의 이름은 두 언어 모두 한 꼴
    for (const st of lesson().steps) {
      for (const t of [st.forBuilders?.en, st.callout?.text.en]) if (t) expect(t, t).not.toMatch(/builder path|builders' path|Builder path/i)
    }
  })

  it('바뀐 것의 표: "+ 표: 이름(줄 · 줄)"은 그 단계 표의 제목 · 줄 이름과 같고, "- 표 "이름""은 앞 단계의 표다(두 언어)', () => {
    const bad: string[] = []
    const panelOf = (n: number) => step(n).scene.entities.panel as PanelEntity | undefined
    const norm = (t: string) => t.trim().toLowerCase()
    lesson().steps.forEach((s, i) => {
      const n = i + 1
      const now = panelOf(n)
      const before = n > 1 ? panelOf(n - 1) : undefined
      for (const lang of LANGS) {
        const text = (s.changes ?? []).map((c) => c[lang]).join('\n')
        const added = [...text.matchAll(lang === 'ko' ? /표: ([^(,\n]+)\(([^)]*)\)/g : /[Tt]able: ([^(,\n]+?) ?\(([^)]*)\)/g)]
        for (const [, title, rows] of added) {
          if (!now || norm(title) !== norm(now.title[lang])) bad.push(`${n}단계 ${lang} 표 이름 ${title} ≠ ${now?.title[lang] ?? '없음'}`)
          const names = new Set(now?.lines.map((l) => norm(l.label[lang])) ?? [])
          for (const r of rows.split(' · ')) if (!names.has(norm(r))) bad.push(`${n}단계 ${lang} 줄 ${r}이 표에 없다`)
          if (names.size !== new Set(rows.split(' · ').map(norm)).size) bad.push(`${n}단계 ${lang} 줄 수 ${rows.split(' · ').length} ≠ ${names.size}`)
        }
        for (const [, title] of text.matchAll(lang === 'ko' ? /표 "([^"]+)"/g : /table "([^"]+)"/g))
          if (!before || norm(title) !== norm(before.title[lang]) || (now && norm(now.title[lang]) === norm(title))) bad.push(`${n}단계 ${lang} 뺀 표 ${title}`)
      }
    })
    expect(bad).toEqual([])
  })

  it('넓은 배치(600 이상)의 주된 선은 이름이 그려진다(두 언어) — 빠지는 자리는 아래 목록만, 목록의 자리는 실제로 빠진다', () => {
    const missing: string[] = []
    const excused = new Set<string>()
    // 이름이 빠져도 되는 자리: "단계 폭 언어 선"(설계 §8-6 — 설명 칸의 "바뀐 것"이 같은 말을 한다).
    // 8단계는 확인 · 실행(상담원 → 도구) · 도구 결과 · 이어 쓰기가 한 장면에 서서, 662 이하의 영어에서 도구 결과 이름("result")이 실행 선과 같은 자리를 다툰다.
    // 8단계는 넓은 배치에서 읽기 이름을 빼 이 자리를 줄였다
    const OK = new Set<string>([662, 654, 620, 600].map((w) => `8 ${w} en result`))
    for (const [width, height] of [...SIZES.filter(([w]) => w >= 600), [620, 520] as [number, number]]) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      const want: [string, Scene][] = [
        ...lesson().steps.map((s, i) => [`${i + 1}`, s.scene] as [string, Scene]),
        ['9 없음', viewOf('none')],
        ['9 모든 도구', viewOf('all')],
      ]
      for (const [name, scene] of want)
        for (const lang of LANGS) {
          const l = layoutScene({ scene, lang, width, height, fit })
          // 주된 선: 이 레슨의 이야기를 나르는 실행 · 도구 결과 · 확인 선, 그리고 그 단계 본문이 말하는 선(2단계 읽기 · 3 · 4단계 요청서 쓰기).
          // 질문 · 이어 쓰기 · 다른 단계의 요청서 쓰기는 15 · 16강처럼 이름 없이 설 수 있다(짧은 선이 띠 끝에 모인다)
          const ids = ['run', 'result', 'check', 'approve', ...(name === '2' ? ['read'] : []), ...(name === '3' || name === '4' ? ['fillCall'] : [])]
          for (const id of ids) {
            const link = scene.links[id]
            if (!link || !link.label) continue
            const got = l.links[id]?.label?.text
            if (got && (got === link.label[lang] || got === link.shortLabel?.[lang])) continue
            const key = `${name} ${width} ${lang} ${id}`
            if (OK.has(key)) excused.add(key)
            else missing.push(key)
          }
        }
    }
    expect(missing).toEqual([])
    // 목록은 두 방향: 목록에 적은 자리는 모두 실제로 빠진다(고쳐서 이름이 돌아오면 목록에서 지운다)
    expect([...OK].filter((k) => !excused.has(k))).toEqual([])
    // 8단계의 읽기 이름은 좁은 배치에만(넓은 배치에서는 실행 · 도구 결과 이름에 자리를 준다), 도구 결과 선은 짧은 이름 "결과"를 갖는다
    expect(step(8).scene.links.read.labelOnly).toBe('tall')
    expect(step(8).scene.links.result.shortLabel).toEqual({ ko: '결과', en: 'result' })
    // 8단계 "실행" 이름은 상담원 이름표 바로 옆에 서지 않는다(10px 이상 떨어진다 — 붙으면 상담원의 이름처럼 읽힌다. 고치기 전 822 · 662에서 7 ~ 8px)
    for (const [width, height] of [...SIZES.filter(([w]) => w >= 600), [620, 520] as [number, number]]) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width, height })
      for (const lang of LANGS) {
        const l = layoutScene({ scene: step(8).scene, lang, width, height, fit })
        const a = l.links.approve?.label?.box
        const p = l.things.staff?.pill?.box
        if (!a || !p) continue
        const gap = Math.max(p.x - (a.x + a.w), a.x - (p.x + p.w), p.y - (a.y + a.h), a.y - (p.y + p.h))
        expect(gap, `${width} ${lang}`).toBeGreaterThanOrEqual(10)
      }
    }
}, SLOW)

  it('맞춤: 넓은 배치 950 · 822 · 662 · 654 · 600, 좁은 배치 584 · 398 · 356 · 326 · 294에서 0.5 이상', () => {
    for (const [w, h] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson()), width: w, height: h })
      expect(fit.ok, `${w}`).toBe(true)
      expect(fit.k, `${w}`).toBeGreaterThanOrEqual(0.5)
    }
  }, SLOW)
})

describe('패킷 흐름', () => {
  // 그림의 움직임은 동작 줄이기 경로(픽셀 비교)로는 보이지 않는다. 모든 레슨 · 장면(조작 값 포함) · 배치에서 패킷을 끝까지 흘려,
  // 그려진 선 위의 묶음(burst)이 count개를 다 내는지 본다(15강: 늦춤이 있는 묶음이 한 번도 나가지 않았다)
  it('그려진 선 위의 burst는 count개를 다 낸다', () => {
    const missing: string[] = []
    for (const lesson of lessons) {
      const scenes = lessonScenes(lesson)
      for (const [width, height] of SIZES) {
        const fit = fitScenes({ scenes, width, height })
        scenes.forEach((scene, i) => {
          const l = layoutScene({ scene, lang: 'ko', width, height, fit })
          const lengths: Record<string, number> = {}
          for (const [id, g] of Object.entries(l.links)) lengths[id] = g.length
          const bursts = scene.flows.filter((f) => f.mode === 'burst' && lengths[f.route[0]] !== undefined)
          if (!bursts.length) return
          const seen: Record<string, Set<number>> = Object.fromEntries(bursts.map((f) => [f.id, new Set<number>()]))
          let s = prefillFlows({ state: emptyPacketState(), flows: scene.flows, lengths, paused: false })
          for (let t = 0; t < 1200; t += 1) {
            for (const p of s.packets) seen[p.flow]?.add(p.id)
            if (bursts.every((f) => s.flows[f.id]?.done)) break
            s = stepPackets({ state: s, dt: DT_MAX, flows: scene.flows, lengths, random: () => 1 }).state
          }
          for (const f of bursts) {
            const want = Math.min(f.count ?? 1, MAX_PACKETS)
            if (seen[f.id].size !== want) missing.push(`${lesson.id} ${width} scene ${i} ${f.id}: ${seen[f.id].size} / ${want}`)
          }
        })
      }
    }
    expect([...new Set(missing)]).toEqual([])
  }, SLOW)
  it('18강 좁은 배치: 상담원 → 도구 선이 없어도 8단계의 도구 결과 · 답 묶음은 그려진 선 위에서 다 나간다(위 검사가 이 묶음들을 센다)', () => {
    const l18 = lessons.find((l) => l.id === 'how-much-to-trust')!
    const scene = l18.steps[7].scene
    for (const [width, height] of SIZES.filter(([w]) => w < 600)) {
      const l = layoutScene({ scene, lang: 'ko', width, height, fit: fitScenes({ scenes: lessonScenes(l18), width, height }) })
      expect(l.links.approve, `${width}`).toBeUndefined()
      expect(l.links.check, `${width}`).toBeUndefined()
      for (const id of ['result', 'fillAnswer']) expect(l.links[id], `${width} ${id}`).toBeDefined()
    }
  }, SLOW)
})

describe('가린 구간의 기다림(maskAfter)', () => {
  // 빗금은 maskAfter 흐름이 다 닿을 때까지 숨는다(Stage). 그 흐름이 장면에 없거나 선이 없으면 기다림이 끝나지 않으므로,
  // 모든 레슨 · 장면(조작 값 포함)에서 maskAfter가 같은 장면의 묶음(burst)을 가리키고 그 선이 장면에 있는지 본다.
  // 그려진 선 위의 묶음이 count개를 다 내는 것은 위 "패킷 흐름" 시험이 본다
  it('maskAfter는 같은 장면의 burst를 가리키고, 그 burst의 선이 장면에 있으며, 가린 구간에만 있다', () => {
    const bad: string[] = []
    let seen = 0
    for (const lesson of lessons)
      lessonScenes(lesson).forEach((scene, i) => {
        for (const e of Object.values(scene.entities)) {
          if (e.kind !== 'strip') continue
          for (const seg of (e as StripEntity).segments) {
            if (!seg.maskAfter) continue
            seen += 1
            const f = scene.flows.find((x) => x.id === seg.maskAfter)
            if (!seg.masked) bad.push(`${lesson.id} scene ${i} ${seg.id}: 가리지 않은 구간`)
            if (!f || f.mode !== 'burst') bad.push(`${lesson.id} scene ${i} ${seg.id}: 흐름 ${seg.maskAfter} 없음`)
            else if (!scene.links[f.route[0]]) bad.push(`${lesson.id} scene ${i} ${seg.id}: 선 ${f.route[0]} 없음`)
          }
        }
      })
    expect(bad).toEqual([])
    expect(seen).toBeGreaterThan(0)
  })
})

describe('글쓰기 점검', () => {
  it.each(READY_LESSON_IDS)('%s: "-는데/-인데"는 세 번까지, 돈 낱말은 만드는 사람에게 상자에만', (id) => {
    const lesson = lessons.find((l) => l.id === id)!
    const prose = lesson.steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => t.ko))
    const neunde = prose.join(' ').match(/(는데|인데|은데)[ ,.]/g) ?? []
    expect(neunde.length).toBeLessThanOrEqual(3)
    for (const p of prose) expect(/요금|비용|단가|비싸|돈/.test(p), p).toBe(false)
  })

  it.each(READY_LESSON_IDS)('%s: 영어판도 돈 낱말은 만드는 사람에게 상자에만, simply·빈 just를 쓰지 않는다', (id) => {
    const lesson = lessons.find((l) => l.id === id)!
    const prose = lesson.steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? [])].map((t) => t.en))
    for (const p of prose) {
      // 따옴표 안의 낱말은 인용한 낱말이다(5강 지도의 "paid") — 돈 이야기가 아니라서 빼고 본다
      expect(/\b(cost|costs|price|prices|pricing|bill|billed|billing|cheap|cheaper|expensive|money|fee|fees|pay|paid)\b/i.test(p.replace(/"[^"]*"/g, '""')), p).toBe(false)
      expect(/\bsimply\b/i.test(p), p).toBe(false)
      // "just as in lesson 1", "just off the start", "had just started"(막 시작한)처럼 뜻이 있는 just는 괜찮다
      expect(/\bjust\b(?! (as|off|like|before|after|started)\b)/i.test(p), p).toBe(false)
    }
  })
})

// ── 배치: 모든 단계·언어·조작 값·무대 크기에서 ─────────────
// 무대 크기는 실제 화면의 그림 칸이다: 1920·1440(넓음), 1280·1024(좁은 넓음), 1200 언저리(세로 배치의 가장 넓은 것),
// 768·390·360·320(세로 배치)

const SIZES: [number, number][] = [
  [950, 560],
  [822, 522],
  [662, 520],
  [654, 520],
  [600, 520],
  [584, 600],
  [398, 600],
  [356, 600],
  [326, 640],
  [294, 640],
]
const LANGS: Lang[] = ['ko', 'en']

const ARROW = 12

/** 꺾은선의 한 점에서 가장 가까운 거리 */
const distToPolyline = (p: Point, pts: Point[]) => {
  let best = Infinity
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]
    const b = pts[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t))
  }
  return best
}

const problemsOf = ({ l, scene, where, lessonId }: { l: SceneLayout; scene: Scene; where: string; lessonId: string }) => {
  const problems: string[] = []
  const { width, height } = l
  const things = Object.values(l.things)
  const flats: [string, Box][] = [
    ...Object.values(l.cards).map((c) => [c.id, c.box] as [string, Box]),
    ...things.filter((t) => t.pill).map((t) => [`pill:${t.id}`, t.pill!.box] as [string, Box]),
    // 띠 구간의 표시 알약(2강)
    ...things.flatMap((t) => (t.marks ?? []).map((m) => [`mark:${t.id}:${m.seg}`, m.box] as [string, Box])),
    // 밀려난 더미의 양 알약(2강 9단계)
    ...things.filter((t) => t.dropTag).map((t) => [`droptag:${t.id}`, t.dropTag!.box] as [string, Box]),
    // 낱말 지도(5강)의 이름(거리를 단 이름 포함) — 다른 카드·알약과 겹치지 않는다
    ...things.filter((t) => t.map).flatMap((t) => mapFlats(t.map!).map((f) => [f.id, f.box] as [string, Box])),
    // 낱말 줄(6강)의 이름(세기 글자 포함)
    ...things.filter((t) => t.row).flatMap((t) => rowFlats(t.row!).map((f) => [`${t.id}:${f.id}`, f.box] as [string, Box])),
    // 층 더미(7강)의 판 번호·괄호 이름
    ...things.filter((t) => t.stack).flatMap((t) => stackFlats(t.stack!).map((f) => [`${t.id}:${f.id}`, f.box] as [string, Box])),
    ...Object.values(l.links)
      .filter((g) => g.label)
      .map((g) => [`label:${g.id}`, g.label!.box] as [string, Box]),
  ]
  for (const [id, b] of flats) {
    if (b.x < 0 || b.y < 0 || b.x + b.w > width + 0.5 || b.y + b.h > height + 0.5) problems.push(`${where}: ${id} 무대 밖`)
  }
  for (const t of things) {
    for (const o of t.outlines) for (const p of o) if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) problems.push(`${where}: ${t.id} 무대 밖`)
    // 지도의 이름은 지도 판 윗면 위에 놓이는 것이라 그 판과의 겹침은 세지 않는다(다른 물건과는 센다)
    // 낱말 줄의 이름은 제 칸 바로 왼쪽에 붙는다(제 줄의 칸 윤곽과 닿는 것은 세지 않는다)
    const own = (id: string) => (t.entity.kind === 'map' && /^maplabel:/.test(id)) || (t.entity.kind === 'row' && id.startsWith(`${t.id}:rowlabel:`))
    for (const [id, b] of flats) if (!own(id) && t.outlines.some((o) => polygonHitsBox(o, b))) problems.push(`${where}: ${id} × 물건 ${t.id}`)
    if (t.row) {
      // 연결 곡선을 카드·알약·이름이 덮지 않는다(제 줄의 이름은 곡선과 반대쪽이라 함께 보아도 닿지 않는다)
      for (const a of t.row.arcs)
        for (const [id, box] of flats)
          for (let i = 1; i < a.pts.length; i += 1)
            if (segmentHitsBox({ a: a.pts[i - 1], b: a.pts[i], box, inset: 1 })) {
              problems.push(`${where}: ${id}가 ${t.id} 연결 ${a.from}-${a.to}를 덮는다`)
              break
            }
      // 다른 물건이 연결 곡선에 닿지 않는다
      for (const o of things)
        if (o !== t)
          for (const a of t.row.arcs)
            if (a.pts.some((p) => o.outlines.some((poly) => polygonHitsBox(poly, { x: p.x - 1, y: p.y - 1, w: 2, h: 2 })))) {
              problems.push(`${where}: 물건 ${o.id}가 ${t.id} 연결 ${a.from}-${a.to}에 닿는다`)
              break
            }
      // 이름은 늘 제 칸에 가장 가깝다(다른 칸은 2px 넘게 더 멀다)
      for (const c of t.row.cells) {
        const ink = labelInk(c.label)
        const near = boxToPoint(ink, c.c)
        for (const o of t.row.cells) if (o !== c && boxToPoint(ink, o.c) <= near + 2) problems.push(`${where}: ${t.id} 이름 ${c.i}가 칸 ${o.i}에 가깝다`)
      }
    }
  }
  // 물건끼리 화면에서 겹치지 않는다(둥근 모서리로 양쪽이 6px씩 부푸므로 12px 띄운다)
  for (let i = 0; i < things.length; i += 1)
    for (let j = i + 1; j < things.length; j += 1) {
      const a = things[i]
      const b = things[j]
      if (a.outlines.some((pa) => b.outlines.some((pb) => polygonsOverlap(pa, pb, 12)))) problems.push(`${where}: 물건 ${a.id} × ${b.id}`)
    }
  for (let i = 0; i < flats.length; i += 1)
    for (let j = i + 1; j < flats.length; j += 1) if (boxesOverlap(flats[i][1], flats[j][1])) problems.push(`${where}: ${flats[i][0]} × ${flats[j][0]}`)

  const links = Object.values(l.links)
  for (const g of links) {
    const link = scene.links[g.id]
    // 선은 자기 양 끝이 아닌 물건의 바닥을 지나지 않는다(바닥 좌표에서)
    for (const t of things) {
      if (t.id === link.from || t.id === link.to || t.entity.ghost) continue
      const f = t.geom.foot
      const box = { x: f.x0, y: f.y0, w: f.x1 - f.x0, h: f.y1 - f.y0 }
      for (let i = 1; i < g.floor.length; i += 1) if (segmentHitsBox({ a: g.floor[i - 1], b: g.floor[i], box, inset: 0.5 })) problems.push(`${where}: 선 ${g.id}가 ${t.id}의 바닥을 지난다`)
    }
    if (g.visible < 0.6) problems.push(`${where}: 선 ${g.id}가 ${Math.round(g.visible * 100)}%만 보인다`)
    if (!g.over && !['bottom', 'right'].includes(g.toSide)) problems.push(`${where}: 선 ${g.id}의 화살촉이 보이지 않는 변(${g.toSide})에 닿는다`)
    // 화살촉(끝 12px)은 물건에도, 카드·알약에도 가리지 않는다
    for (let d = g.length - ARROW; d <= g.length; d += 2) {
      if (isHiddenAt(g, d)) {
        problems.push(`${where}: 선 ${g.id}의 화살촉이 물건에 가린다`)
        break
      }
    }
    const a = pointAlong({ link: g, dist: g.length - ARROW })
    const b = g.pts[g.pts.length - 1]
    for (const [id, box] of flats) if (segmentHitsBox({ a, b, box, inset: -2 })) problems.push(`${where}: 선 ${g.id}의 화살촉을 ${id}가 가린다`)
    // 선은 양 끝이 아닌 물건 위로 그어지거나 그 물건을 스치지 않는다 — 물건은 둥근 모서리로 외곽선을 부풀려 그리므로(outlineBulge), 숨지 않은
    // 선의 점이 윤곽에서 (부푼 너비 + 2)px 안에 들면 화면에서 선이 그 물건의 지붕 · 앞면 위나 모서리에 붙어 보인다(14강 좁은 배치 8단계: 자료 →
    // 맞춰 보기 바닥 선이 모델 윤곽에서 6.8px 밖을 지나, 화면에서는 모델 지붕 모서리를 가로질렀다). 바닥 검사는 바닥 좌표만 보고, 옆면 검사는
    // 양 끝 물건만 보므로 셋째 물건은 여기서 본다
    for (const t of things) {
      if (t.id === link.from || t.id === link.to || t.entity.ghost || NEAR_OK.has(`${lessonId}:${g.id}:${t.id}`)) continue
      for (let d = 0; d <= g.length; d += 2) {
        // 물건 뒤로 숨는 구간의 어귀는 윤곽에 닿는 것이 맞다(선이 물건 뒤로 들어간다) — 어귀 앞뒤 BEHIND_EDGE px는 보지 않는다
        if (g.hidden.some(([a, b]) => d > a - BEHIND_EDGE && d < b + BEHIND_EDGE)) continue
        const p = pointAlong({ link: g, dist: d })
        if (t.outlines.some((o) => gapToOutline(o, p) < outlineBulge({ entity: t.entity, k: l.fit.k }) + 2)) {
          problems.push(`${where}: 선 ${g.id}가 물건 ${t.id} 위를 지나거나 스친다`)
          break
        }
      }
    }
    // 선은 제 양 끝 물건의 옆면을 가로지르지 않는다 — 지붕에서 나온 선이 앞쪽 아래의 물건으로 내려가면 제 물건의 지붕 그림과 앞면 위로
    // 그어진다(14강 6 · 8단계 자료 → 맞춰 보기). 바닥 검사는 양 끝 물건을 빼므로 화면에서 따로 본다. 끝에서 8px 안, 변에서 2px 안,
    // 물건 뒤로 숨는 구간은 세지 않는다. 띠는 지붕이 길게 이어져 제 구간에서 오르는 선이 다른 구간 위를 지나는 것이 정상이라 뺀다
    for (const end of ['from', 'to'] as const) {
      const t = l.things[link[end]]
      if (!t || t.entity.kind === 'strip' || SIDE_CROSS_OK.has(`${lessonId}:${g.id}:${end}`)) continue
      for (let d = 8; d <= g.length - 8; d += 2) {
        const p = pointAlong({ link: g, dist: end === 'from' ? d : g.length - d })
        if (isHiddenAt(g, end === 'from' ? d : g.length - d)) continue
        if (t.outlines.some((o) => o.length === 6 && deepInside(o, p, 2) && !deepInside(roofOf(o), p, -2))) {
          problems.push(`${where}: 선 ${g.id}가 제 ${end === 'from' ? '시작' : '끝'} 물건 ${t.id}의 옆면을 가로지른다`)
          break
        }
      }
    }
    // 카드·알약이 선을 덮지 않는다(자기 라벨은 선 옆에 붙는다)
    for (const [id, box] of flats) {
      if (id === `label:${g.id}`) continue
      for (let i = 1; i < g.pts.length; i += 1) if (segmentHitsBox({ a: g.pts[i - 1], b: g.pts[i], box, inset: 1 })) problems.push(`${where}: ${id}가 선 ${g.id}를 덮는다`)
    }
    // 라벨은 자기 선에 가장 가깝다(어느 선의 이름인지 헷갈리지 않게)
    if (g.label) {
      const c = { x: g.label.box.x + g.label.box.w / 2, y: g.label.box.y + g.label.box.h / 2 }
      const own = distToPolyline(c, g.pts)
      for (const o of links) if (o.id !== g.id && distToPolyline(c, o.pts) < own - 0.5) problems.push(`${where}: 라벨 ${g.id}가 선 ${o.id}에 더 가깝다`)
    }
  }
  // 두 선이 끝점을 함께 쓰지 않는다(화면에서 14px 이상 떨어진다)
  const ends = links.flatMap((g) => [
    { id: `${g.id}:from`, p: g.pts[0] },
    { id: `${g.id}:to`, p: g.pts[g.pts.length - 1] },
  ])
  for (let i = 0; i < ends.length; i += 1)
    for (let j = i + 1; j < ends.length; j += 1) {
      if (ends[i].id.split(':')[0] === ends[j].id.split(':')[0]) continue
      if (Math.hypot(ends[i].p.x - ends[j].p.x, ends[i].p.y - ends[j].p.y) < 14) problems.push(`${where}: ${ends[i].id}와 ${ends[j].id}가 붙어 있다`)
    }
  return problems
}

/**
 * 옆면 가로지르기 검사에서 빼는 선(레슨:선:끝). 5강 좁은 배치의 번호로 꺼내기는 모델 지붕 끝(0.95)에서 앞쪽 판으로 건너가며 모델의 앞 모서리를
 * 30px 남짓 지난다 — 이 검사가 생기기 전에 확정한 그림이라 그대로 두고 리드에게 알린다
 */
const SIDE_CROSS_OK = new Set(['words-as-numbers:lookup:from'])

/** 셋째 물건 가까이 지나도 되는 선(레슨:선:물건) — 1강 좁은 배치 6단계의 질문 선은 모델의 왼쪽 아래 변을 따라 나란히 지난다
 * (선이 변과 나란해 가로지르지 않고, 승인된 그림이라 그대로 둔다) */
const NEAR_OK = new Set(['question-journey:ask:model'])

/** 선이 물건 뒤로 숨는 구간의 어귀에서 윤곽 검사를 쉬는 길이(px) — 어귀에서는 선이 윤곽에 닿아야 숨는다 */
const BEHIND_EDGE = 16

/** 점에서 볼록 다각형까지의 화면 거리(안이면 0) — 변을 밀어낸 다각형은 꼭짓점에서 거리를 부풀리므로 모서리 가까이는 실제 거리로 잰다 */
const gapToOutline = (poly: Point[], p: Point) => {
  if (deepInside(poly, p, 0)) return 0
  return Math.min(
    ...poly.map((a, i) => {
      const b = poly[(i + 1) % poly.length]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const len2 = dx * dx + dy * dy
      const u = len2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
      return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy)
    }),
  )
}

/** 볼록 다각형의 변들에서 안쪽으로 d 넘게 들어간 점인가(d가 음수면 바깥 |d|까지 넉넉하게 본다) */
const deepInside = (poly: Point[], p: Point, d: number) => {
  const area = poly.reduce((a, q, i) => {
    const r = poly[(i + 1) % poly.length]
    return a + q.x * r.y - r.x * q.y
  }, 0)
  const turn = Math.sign(area)
  if (!turn) return false
  return poly.every((a, i) => {
    const b = poly[(i + 1) % poly.length]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < 1e-6) return true
    return (turn * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))) / len > d
  })
}

/** 상자 실루엣(뒤 위 · 오른쪽 위 · 오른쪽 아래 · 앞 아래 · 왼쪽 아래 · 왼쪽 위)에서 지붕 네 꼭짓점. 앞 위 꼭짓점은 앞 아래를 기둥 높이만큼 올린 곳 */
const roofOf = (o: Point[]): Point[] => [o[0], o[1], { x: o[3].x + o[1].x - o[2].x, y: o[3].y + o[1].y - o[2].y }, o[5]]

const LAYOUT_CASES = READY_LESSON_IDS.flatMap((id) => SIZES.map(([w, h]) => [id, w, h] as [string, number, number]))

describe('배치', () => {
  it.each(LAYOUT_CASES)('%s %i×%i 무대: 겹침·가림·무대 밖·끝점이 없고, 맞춤이 성립한다', (id, width, height) => {
    const lesson = lessons.find((l) => l.id === id)!
    const scenes = lessonScenes(lesson)
    const fit = fitScenes({ scenes, width, height })
    expect.soft(fit.ok, `${width}×${height} 맞춤`).toBe(true)
    expect(fit.k).toBeGreaterThanOrEqual(0.5)
    expect(fit.k).toBeLessThanOrEqual(0.8)
    const problems: string[] = []
    lesson.steps.forEach((step, i) => {
      for (const { label, scene } of stepScenes(step)) for (const lang of LANGS) {
        const l = layoutScene({ scene, lang, width, height, fit })
        expect(l.mode).toBe(modeFor(width))
        problems.push(...problemsOf({ l, scene, where: `${width}x${height} ${lang} step ${i + 1} ${label}`, lessonId: id }))
      }
    })
    expect([...new Set(problems)]).toEqual([])
  })
})
