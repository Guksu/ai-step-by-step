import { describe, expect, it } from 'vitest'
import { formatHash, parseHash } from './route'
import { emptyProgress, loadProgress, markStep, saveProgress, PROGRESS_KEY } from './progress'
import { defaultLang, loadSettings, saveSettings } from './settings'
import { readJSON, writeJSON, type KeyValue } from './storage'

const LESSON_STEPS = { 'question-journey': 10 }

const memory = (): KeyValue & { data: Map<string, string> } => {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  }
}

const broken: KeyValue = {
  getItem: () => {
    throw new Error('SecurityError')
  },
  setItem: () => {
    throw new Error('QuotaExceededError')
  },
}

describe('주소', () => {
  it('비었거나 #/이면 첫 화면', () => {
    for (const hash of ['', '#', '#/']) {
      expect(parseHash({ hash, lessons: LESSON_STEPS })).toEqual({ route: { view: 'home' }, canonical: '#/' })
    }
  })

  it('레슨과 단계를 읽는다', () => {
    expect(parseHash({ hash: '#/question-journey/5', lessons: LESSON_STEPS })).toEqual({
      route: { view: 'lesson', id: 'question-journey', step: 5 },
      canonical: '#/question-journey/5',
    })
  })

  it('단계가 없으면 1단계', () => {
    expect(parseHash({ hash: '#/question-journey', lessons: LESSON_STEPS }).route).toEqual({
      view: 'lesson',
      id: 'question-journey',
      step: 1,
    })
  })

  it('범위 밖 단계는 가까운 끝으로 보정하고 주소도 고친다', () => {
    expect(parseHash({ hash: '#/question-journey/99', lessons: LESSON_STEPS })).toEqual({
      route: { view: 'lesson', id: 'question-journey', step: 10 },
      canonical: '#/question-journey/10',
    })
    expect(parseHash({ hash: '#/question-journey/0', lessons: LESSON_STEPS }).route).toMatchObject({ step: 1 })
    expect(parseHash({ hash: '#/question-journey/abc', lessons: LESSON_STEPS }).route).toMatchObject({ step: 1 })
  })

  it('모르는 레슨은 첫 화면으로 보내고 무엇을 못 찾았는지 남긴다', () => {
    expect(parseHash({ hash: '#/no-such-lesson/3', lessons: LESSON_STEPS })).toEqual({
      route: { view: 'home', missing: 'no-such-lesson' },
      canonical: '#/',
    })
  })

  it('깨진 퍼센트 인코딩은 던지지 않고 모르는 주소로 본다', () => {
    for (const hash of ['#/%E0%A4%A', '#/question-journey/%', '#/%', '#/question-journey/%E0%A4%A']) {
      expect(() => parseHash({ hash, lessons: LESSON_STEPS }), hash).not.toThrow()
      const r = parseHash({ hash, lessons: LESSON_STEPS })
      expect(r.canonical, hash).toBe('#/')
      expect(r.route.view, hash).toBe('home')
    }
  })

  it('쓰기', () => {
    expect(formatHash({ view: 'home' })).toBe('#/')
    expect(formatHash({ view: 'lesson', id: 'question-journey', step: 3 })).toBe('#/question-journey/3')
  })
})

describe('저장소', () => {
  it('JSON을 읽고 쓴다', () => {
    const s = memory()
    expect(writeJSON({ storage: s, key: 'k', value: { a: 1 } })).toBe(true)
    expect(readJSON({ storage: s, key: 'k', fallback: null })).toEqual({ a: 1 })
  })

  it('저장소가 막혀 있어도 던지지 않고 기본값을 낸다', () => {
    expect(readJSON({ storage: broken, key: 'k', fallback: 'x' })).toBe('x')
    expect(writeJSON({ storage: broken, key: 'k', value: 1 })).toBe(false)
    expect(readJSON({ storage: null, key: 'k', fallback: 'y' })).toBe('y')
  })

  it('깨진 JSON은 기본값', () => {
    const s = memory()
    s.setItem('k', '{not json')
    expect(readJSON({ storage: s, key: 'k', fallback: 7 })).toBe(7)
  })
})

describe('진도', () => {
  it('단계를 지나면 마지막 자리와 닿은 단계를 적는다', () => {
    const p = markStep({ progress: emptyProgress(), id: 'question-journey', step: 4, total: 10 })
    expect(p.last).toEqual({ id: 'question-journey', step: 4 })
    expect(p.reached['question-journey']).toBe(4)
    expect(p.completed).toEqual([])
    // 뒤로 가도 닿은 단계는 줄지 않는다
    const back = markStep({ progress: p, id: 'question-journey', step: 2, total: 10 })
    expect(back.reached['question-journey']).toBe(4)
    expect(back.last).toEqual({ id: 'question-journey', step: 2 })
  })

  it('마지막 단계에 닿으면 완료로 적는다(한 번만)', () => {
    let p = markStep({ progress: emptyProgress(), id: 'question-journey', step: 10, total: 10 })
    p = markStep({ progress: p, id: 'question-journey', step: 10, total: 10 })
    expect(p.completed).toEqual(['question-journey'])
  })

  it('저장·복원', () => {
    const s = memory()
    const p = markStep({ progress: emptyProgress(), id: 'question-journey', step: 10, total: 10 })
    saveProgress({ storage: s, progress: p })
    expect(s.data.has(PROGRESS_KEY)).toBe(true)
    expect(loadProgress(s)).toEqual(p)
  })

  it('저장소가 막혔을 때 빈 진도로 시작하고, 저장은 조용히 실패한다', () => {
    expect(loadProgress(broken)).toEqual(emptyProgress())
    expect(() => saveProgress({ storage: broken, progress: emptyProgress() })).not.toThrow()
  })

  it('모양이 틀린 저장값은 버린다', () => {
    const s = memory()
    s.setItem(PROGRESS_KEY, JSON.stringify({ completed: 'x', last: 5 }))
    expect(loadProgress(s)).toEqual(emptyProgress())
  })
})

describe('설정', () => {
  it('언어 기본값은 브라우저 언어, 모르면 한국어', () => {
    expect(defaultLang(['en-US', 'ko'])).toBe('en')
    expect(defaultLang(['ko-KR'])).toBe('ko')
    expect(defaultLang(['fr-FR'])).toBe('ko')
    expect(defaultLang([])).toBe('ko')
  })

  it('저장·복원, 막혔을 때 기본값', () => {
    const s = memory()
    saveSettings({ storage: s, settings: { lang: 'en', theme: 'dark', track: 'builder' } })
    expect(loadSettings({ storage: s, languages: ['ko'] })).toEqual({ lang: 'en', theme: 'dark', track: 'builder' })
    expect(loadSettings({ storage: broken, languages: ['en'] })).toEqual({ lang: 'en', theme: null, track: null })
  })

  it('모르는 값은 기본값으로', () => {
    const s = memory()
    s.setItem('aisbs.settings', JSON.stringify({ lang: 'fr', theme: 'pink', track: 'x' }))
    expect(loadSettings({ storage: s, languages: ['ko'] })).toEqual({ lang: 'ko', theme: null, track: null })
  })
})
