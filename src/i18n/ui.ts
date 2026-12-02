// 화면 문구. 레슨의 글은 레슨 데이터에 있고, 여기는 틀(머리·목록·버튼)의 문구만 둔다.
import type { PacketKind } from '../engine/types'
import type { Chapter, Level, Track } from '../course/types'
import type { Lang } from '../engine/types'

type Copy = {
  siteName: string
  switchLang: string
  switchLangLabel: string
  themeToDark: string
  themeToLight: string
  menu: string
  close: string
  lessons: string
  doneCount: (done: number, total: number) => string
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
    trackOption: Record<Track, { name: string; who: string; count: string }>
    continueTitle: string
    continueAt: (lesson: string, step: number) => string
    start: string
    startLine: string
    map: string
    missing: string
    lessonCount: (n: number) => string
    credit: string
    creditLink: string
  }
}

export const COPY: Record<Lang, Copy> = {
  ko: {
    siteName: 'AI 한 걸음씩',
    switchLang: 'English',
    switchLangLabel: 'Switch to English',
    themeToDark: '어두운 테마로 바꾸기',
    themeToLight: '밝은 테마로 바꾸기',
    menu: '강의 목록',
    close: '닫기',
    lessons: '강의 목록',
    doneCount: (done, total) => `${total}개 레슨 중 ${done}개 완료`,
    comingSoon: '준비 중',
    done: '완료',
    level: { beginner: '입문', intermediate: '중급', advanced: '고급' },
    track: { everyone: '누구나', builder: '만드는 사람' },
    minutes: (n) => `${n}분`,
    stepCount: (n) => `${n}단계`,
    crumb: (index, count) => `레슨 ${index}/${count}`,
    chapter: {
      problem: '문제',
      setup: '준비',
      technique: '방법',
      solution: '해결',
      insight: '원리',
      tradeoff: '맞바꿈',
      recap: '복습',
    },
    callout: { insight: '정리', tip: '알아 두기', warn: '주의', next: '다음' },
    forBuilders: '만드는 사람에게',
    changes: '바뀐 것',
    goals: '이 레슨에서 배우는 것',
    back: '이전',
    next: '다음',
    nextLesson: (title) => `다음 레슨: ${title}`,
    toList: '목록으로',
    keys: '← → 단계 · R 다시 재생 · Space 멈춤',
    replay: '다시 재생',
    pause: '멈춤',
    play: '재생',
    legend: '범례',
    packet: {
      prompt: '모델이 읽는 조각',
      token: '모델이 쓴 조각',
      call: '도구 요청',
      result: '도구 결과',
      chunk: '문서 조각',
      bad: '독·실패',
    },
    live: (step, total, title) => `${total}단계 중 ${step}단계: ${title}`,
    stepOf: (step, total) => `${step} / ${total}`,
    stepsNav: '단계',
    stepNav: '이전·다음 단계',
    explain: '단계 설명',
    metrics: '지표',
    tryIt: '만져 보기',
    loading: '레슨을 불러오는 중이에요…',
    home: {
      intro: 'AI가 질문을 받고 답하기까지 무슨 일이 일어나는지, 단계마다 조금씩 바뀌는 그림으로 따라가요.',
      trackQuestion: '어떤 길로 갈까요?',
      trackNote: '고르면 목록에서 그 길의 레슨이 짙게 보여요. 고르지 않아도 모든 레슨을 열 수 있어요.',
      trackOption: {
        everyone: { name: '누구나', who: 'AI를 일과 생활에 쓰는 사람', count: '레슨 18개' },
        builder: { name: '만드는 사람', who: 'AI로 서비스를 만드는 개발자', count: '레슨 40개' },
      },
      continueTitle: '이어 보기',
      continueAt: (lesson, step) => `${lesson} · ${step}단계`,
      start: '첫 레슨부터 시작',
      startLine: '질문 하나의 여행 · 10분',
      map: '강의 지도',
      missing: '찾는 레슨이 아직 없어요. 아래 지도에서 골라 주세요.',
      lessonCount: (n) => `레슨 ${n}개`,
      credit: '배우는 방식은',
      creditLink: 'System Design — an interactive course',
    },
  },
  en: {
    siteName: 'AI, Step by Step',
    switchLang: '한국어',
    switchLangLabel: '한국어로 보기',
    themeToDark: 'Switch to dark theme',
    themeToLight: 'Switch to light theme',
    menu: 'Lessons',
    close: 'Close',
    lessons: 'Lessons',
    doneCount: (done, total) => `${done} of ${total} lessons done`,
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
    callout: { insight: 'In short', tip: 'Good to know', warn: 'Watch out', next: 'Coming up' },
    forBuilders: 'For builders',
    changes: 'What changed',
    goals: "What you'll learn",
    back: 'Back',
    next: 'Next',
    nextLesson: (title) => `Next lesson: ${title}`,
    toList: 'Back to the list',
    keys: '← → steps · R replay · Space pause',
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
    },
    live: (step, total, title) => `Step ${step} of ${total}: ${title}`,
    stepOf: (step, total) => `${step} / ${total}`,
    stepsNav: 'Steps',
    stepNav: 'Previous and next step',
    explain: 'Step explanation',
    metrics: 'Metrics',
    tryIt: 'Try it',
    loading: 'Loading the lesson…',
    home: {
      intro: 'Follow what happens between asking an AI a question and getting its answer, in one picture that changes a little at each step.',
      trackQuestion: 'Which path?',
      trackNote: "Your path's lessons stand out in the list. You can open every lesson either way.",
      trackOption: {
        everyone: { name: 'Everyone', who: 'People who use AI at work and in daily life', count: '18 lessons' },
        builder: { name: 'Builders', who: 'Developers building products with AI', count: '40 lessons' },
      },
      continueTitle: 'Continue',
      continueAt: (lesson, step) => `${lesson} · step ${step}`,
      start: 'Start with the first lesson',
      startLine: "A question's journey · 10 min",
      map: 'Course map',
      missing: "That lesson isn't available yet. Pick one from the map below.",
      lessonCount: (n) => `${n} lessons`,
      credit: 'The way this course teaches comes from',
      creditLink: 'System Design — an interactive course',
    },
  },
}
