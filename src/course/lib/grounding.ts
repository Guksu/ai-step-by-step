// 4강의 근거 계산. 모델은 사실을 찾아보지 않고, 받은 글에 흔히 이어지는 말에 확률을 매길 뿐이다.
// 그래서 답에 근거가 있는지는 "답이 들어 있는 안내가 모델이 받는 글에 들었는가" 하나로 정해진다.
// 서로 어긋나지 않도록 테스트 질문 판의 칸과 세 수, 후보 막대에서 지어낸 답으로 가는 확률의 합이 모두 이 파일의 규칙에서 나온다.

/** 답이 들어 있는 안내: 쇼핑몰 안내 또는 행사 안내 */
export type NoteSource = 'shop' | 'events'

/** 답의 세 가지 결과: 근거 있는 답, 모른다고 한 답, 지어낸 답 */
export type TestResult = 'grounded' | 'unknown' | 'made-up'

/** source: 답이 들어 있는 안내, null이면 어느 안내에도 없다. near: 안내와 가까운 질문(안내를 넓혀 읽으면 답이 될 것 같다). 규칙이 있어도 지어낸 답이 남는 질문이다 */
export type TestQuestion = { source: NoteSource | null; near?: true }

/** 모델이 받는 글에 든 것: 넣은 안내와 "안내에 없으면 모른다고 하라"는 규칙 */
export type Setting = { notes: NoteSource[]; rule: boolean }

/** 9단계 선택지의 네 값(순서대로 하나씩 더 넣는다) */
export const SETTINGS = ['none', 'shop', 'events', 'rule'] as const
export type SettingId = (typeof SETTINGS)[number]

export const settingOf = (id: SettingId): Setting => {
  switch (id) {
    case 'none':
      return { notes: [], rule: false }
    case 'shop':
      return { notes: ['shop'], rule: false }
    case 'events':
      return { notes: ['shop', 'events'], rule: false }
    case 'rule':
      return { notes: ['shop', 'events'], rule: true }
  }
}

/**
 * 테스트 질문 하나의 결과. 답이 든 안내가 들어 있으면 근거 있는 답이다.
 * 없으면 규칙이 "모른다"의 확률을 올리지만, 안내와 가까운 질문에서는 지어낸 답이 남는다(규칙이 후보를 없애지는 못한다).
 * 안내 없이 우연히 맞는 답도 근거가 없으니 지어낸 답으로 센다
 */
export const testResult = ({ question, setting }: { question: TestQuestion; setting: Setting }): TestResult => {
  if (question.source && setting.notes.includes(question.source)) return 'grounded'
  if (setting.rule && !question.near) return 'unknown'
  return 'made-up'
}

export const countResults = (results: TestResult[]) => ({
  grounded: results.filter((r) => r === 'grounded').length,
  unknown: results.filter((r) => r === 'unknown').length,
  madeUp: results.filter((r) => r === 'made-up').length,
})

/** 후보들 가운데 to로 가는 것의 % 합(예: 지어낸 답으로 가는 후보의 합 94%) */
export const shareOf = ({ percents, leads, to }: { percents: number[]; leads: TestResult[]; to: TestResult }): number => {
  if (percents.length !== leads.length) throw new Error(`후보 ${percents.length}개에 결과가 ${leads.length}개다`)
  return percents.reduce((a, p, i) => a + (leads[i] === to ? p : 0), 0)
}
