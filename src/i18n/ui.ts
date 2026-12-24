// 화면 문구. 레슨의 글은 레슨 데이터에 있고, 여기는 틀(머리·목록·버튼)의 문구만 둔다.
import type { PacketKind } from '../engine/types'
import type { Chapter, Level, Track } from '../course/types'
import type { Lang } from '../engine/types'

type Copy = {
  siteName: string
  switchLang: string
  themeToDark: string
  themeToLight: string
  menu: string
  close: string
  lessons: string
  doneCount: (done: number, total: number) => string
  /** 스크린 리더용 완료 수. "1/40"을 분수로 읽지 않도록 문장으로 쓴다 */
  doneCountSpoken: (done: number, total: number) => string
  skipToContent: string
  comingSoon: string
  done: string
  level: Record<Level, string>
  track: Record<Track, string>
  minutes: (n: number) => string
  stepCount: (n: number) => string
  crumb: (index: number, count: number) => string
  chapter: Record<Chapter, string>
  callout: Record<'insight' | 'tip' | 'warn' | 'next', string>
  forBuilders: string
  changes: string
  goals: string
  back: string
  next: string
  nextLesson: (title: string) => string
  toList: string
  keys: string
  replay: string
  pause: string
  play: string
  legend: string
  packet: Record<PacketKind, string>
  live: (step: number, total: number, title: string) => string
  stepOf: (step: number, total: number) => string
  stepsNav: string
  stepNav: string
  explain: string
  metrics: string
  tryIt: string
  loading: string
  home: {
    intro: string
    trackQuestion: string
    trackNote: string
    firstForEveryone: (n: number) => string
    trackOption: Record<Track, { name: string; who: string; count: string }>
    continueTitle: string
    continueAt: (lesson: string, step: number) => string
    start: string
    startLine: string
    map: string
    missing: string
    credit: string
    creditLink: string
    creditAfter: string
  }
}

export const COPY: Record<Lang, Copy> = {
  ko: {
    siteName: 'AI 한 걸음씩',
    switchLang: 'English',
    themeToDark: '어두운 테마로 바꾸기',
    themeToLight: '밝은 테마로 바꾸기',
    menu: '레슨',
    close: '닫기',
    lessons: '레슨',
    doneCount: (done, total) => `${done}/${total} 완료`,
    doneCountSpoken: (done, total) => `${total}개 중 ${done}개 완료`,
    skipToContent: '본문으로 건너뛰기',
    comingSoon: '준비 중',
    done: '완료',
    level: { beginner: '입문', intermediate: '중급', advanced: '고급' },
    track: { everyone: '누구나', builder: '개발자' },
    minutes: (n) => `${n}분`,
    stepCount: (n) => `${n}단계`,
    crumb: (index, count) => `레슨 ${index}/${count}`,
    chapter: {
      problem: '문제',
      setup: '준비',
      technique: '방법',
      solution: '해결',
      insight: '원리',
      tradeoff: '장단점',
      recap: '복습',
    },
    callout: { insight: '정리', tip: '참고', warn: '주의', next: '다음 레슨' },
    forBuilders: '개발자 노트',
    changes: '달라진 점',
    goals: '목표',
    back: '이전',
    next: '다음',
    nextLesson: (title) => `다음: ${title}`,
    toList: '첫 화면',
    keys: '← → 단계 · R 다시 재생 · Space 멈춤/재생',
    replay: '다시 재생',
    pause: '멈춤',
    play: '재생',
    legend: '범례',
    packet: {
      prompt: '모델이 읽는 토큰',
      token: '모델이 쓴 토큰',
      call: '도구 호출',
      result: '도구 결과',
      chunk: '문서 조각',
      bad: '오류·실패',
      fix: '숫자를 고치는 신호',
    },
    live: (step, total, title) => `${total}단계 중 ${step}단계: ${title}`,
    stepOf: (step, total) => `${step} / ${total}`,
    stepsNav: '단계',
    stepNav: '단계 넘기기',
    explain: '단계 설명',
    metrics: '지표',
    tryIt: '직접 해 보기',
    loading: '불러오는 중…',
    home: {
      intro: '그림으로 따라가는 AI의 답변 과정',
      trackQuestion: '과정 선택',
      trackNote: '선택한 과정에 없는 레슨은 흐리게 보여요. 흐린 레슨도 열 수 있어요.',
      firstForEveryone: (n) => `앞 ${n}개는 누구나`,
      trackOption: {
        everyone: { name: '누구나', who: 'AI를 쓰는 사람', count: '레슨 18개' },
        builder: { name: '개발자', who: 'AI로 서비스를 만드는 사람', count: '레슨 40개' },
      },
      continueTitle: '이어 보기',
      continueAt: (lesson, step) => `${lesson} · ${step}단계`,
      start: '첫 레슨 시작',
      startLine: '질문이 답이 되기까지 · 10분',
      map: '전체 레슨',
      missing: '그 레슨은 열 수 없어요.',
      credit: '가르치는 방식은',
      creditLink: 'System Design — an interactive course',
      creditAfter: '(Dilum Sanjaya)에서 빌려 왔어요. 코드와 그림은 새로 만들었어요.',
    },
  },
  en: {
    siteName: 'AI, Step by Step',
    switchLang: '한국어',
    themeToDark: 'Switch to dark theme',
    themeToLight: 'Switch to light theme',
    menu: 'Lessons',
    close: 'Close',
    lessons: 'Lessons',
    doneCount: (done, total) => `${done}/${total} done`,
    doneCountSpoken: (done, total) => `${done} of ${total} done`,
    skipToContent: 'Skip to content',
    comingSoon: 'Soon',
    done: 'Done',
    level: { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' },
    track: { everyone: 'Everyone', builder: 'Builders' },
    minutes: (n) => `${n} min`,
    stepCount: (n) => `${n} steps`,
    crumb: (index, count) => `Lesson ${index} of ${count}`,
    chapter: {
      problem: 'Problem',
      setup: 'Setup',
      technique: 'Technique',
      solution: 'Solution',
      insight: 'How it works',
      tradeoff: 'Trade-off',
      recap: 'Recap',
    },
    callout: { insight: 'Summary', tip: 'Note', warn: 'Caution', next: 'Up next' },
    forBuilders: 'For builders',
    changes: 'Changes',
    goals: 'Goals',
    back: 'Back',
    next: 'Next',
    nextLesson: (title) => `Next: ${title}`,
    toList: 'Home',
    keys: '← → step · R replay · Space pause/play',
    replay: 'Replay',
    pause: 'Pause',
    play: 'Play',
    legend: 'Legend',
    packet: {
      prompt: 'Tokens being read',
      token: 'Tokens written',
      call: 'Tool call',
      result: 'Tool result',
      chunk: 'Document chunk',
      bad: 'Poison or failure',
      fix: 'Fixing the numbers',
    },
    live: (step, total, title) => `Step ${step} of ${total}: ${title}`,
    stepOf: (step, total) => `${step} / ${total}`,
    stepsNav: 'Steps',
    stepNav: 'Step controls',
    explain: 'Step explanation',
    metrics: 'Metrics',
    tryIt: 'Try it',
    loading: 'Loading…',
    home: {
      intro: 'How AI answers a question, one step at a time',
      trackQuestion: 'Choose a path',
      trackNote: 'Lessons not in your path are dimmed. You can still open dimmed lessons.',
      firstForEveryone: (n) => `First ${n} for everyone`,
      trackOption: {
        everyone: { name: 'Everyone', who: 'People who use AI', count: '18 lessons' },
        builder: { name: 'Builders', who: 'Developers building with AI', count: '40 lessons' },
      },
      continueTitle: 'Continue',
      continueAt: (lesson, step) => `${lesson} · step ${step}`,
      start: 'Start lesson 1',
      startLine: "A question's journey · 10 min",
      map: 'All lessons',
      missing: "That lesson isn't available.",
      credit: 'Teaching approach adapted from',
      creditLink: 'System Design — an interactive course',
      creditAfter: ' by Dilum Sanjaya. Code and illustrations are original.',
    },
  },
}
