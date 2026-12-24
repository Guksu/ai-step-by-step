// 레슨 화면: 왼쪽 목록, 가운데(머리·지표·무대·단계 줄), 오른쪽 설명.
// 폭에 따라 세 칸 → 두 칸(목록은 서랍) → 한 열(아래에 이전·다음 고정 바)로 바뀐다. 바꾸는 것은 CSS다.
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { lessonScenes } from '../course/lib'
import { nextReadyLessonMeta } from '../course/modules'
import type { ControlValue, Lesson } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import type { Progress } from '../state/progress'
import type { Route } from '../state/route'
import type { Track } from '../course/types'
import { CourseList } from './CourseList'
import { Drawer } from './Drawer'
import { Goals } from './Goals'
import { Icon } from './icons'
import { LessonHeader } from './LessonHeader'
import { MetricChips } from './MetricChips'
import { StageFrame } from './StageFrame'
import { StepPanel } from './StepPanel'
import { StepRail } from './StepRail'

/** 늘 최신 값을 가리키는 ref. 한 번 붙인 이벤트 처리기가 지금 상태를 읽게 한다(값은 그린 뒤에 옮긴다) */
const useLatest = <T,>(value: T) => {
  const ref = useRef(value)
  useEffect(function keepLatest() {
    ref.current = value
  })
  return ref
}

const tagOf = (el: EventTarget | null) => (el instanceof HTMLElement ? el.tagName : '')

/**
 * 화살표·Space를 넘겨주는 곳: 글을 쓰거나 값을 고르는 칸, 그리고 포커스를 받은 가로 스크롤 줄(지표 칩 줄)이다.
 * 버튼·링크 위에서도 화살표는 단계를 넘긴다
 */
const ownsArrows = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.dataset.scrollX === 'true')

/** 버튼 위의 Space는 그 버튼을 누른다 */
const ownsSpace = (el: EventTarget | null) => ownsArrows(el) || ['BUTTON', 'SUMMARY'].includes(tagOf(el))

const TOP_BAR = 56

/** 좁은 화면에서 무대가 위쪽 바과 아래 고정 바 사이에 다 보이지 않으면 무대 위로 스크롤한다 */
const keepStageInView = ({ reducedMotion }: { reducedMotion: boolean }) => {
  if (typeof window.matchMedia !== 'function' || !window.matchMedia('(max-width: 767px)').matches) return
  const head = document.querySelector('.stage-head')
  const box = document.querySelector('.stage-box')
  const bar = document.querySelector('.bottom-bar')
  if (!head || !box) return
  const barTop = bar ? bar.getBoundingClientRect().top : window.innerHeight
  const b = box.getBoundingClientRect()
  if (b.top >= TOP_BAR && b.bottom <= barTop) return
  const top = head.getBoundingClientRect().top + window.scrollY - TOP_BAR - 8
  window.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' })
}

export const LessonPage = ({
  lesson,
  step,
  lang,
  progress,
  track,
  reducedMotion,
  drawerOpen,
  onCloseDrawer,
  navigate,
}: {
  lesson: Lesson
  step: number
  lang: Lang
  progress: Progress
  track: Track | null
  reducedMotion: boolean
  drawerOpen: boolean
  onCloseDrawer: () => void
  navigate: (route: Route, opts?: { replace?: boolean }) => void
}) => {
  const copy = COPY[lang]
  const total = lesson.steps.length
  const s = lesson.steps[step - 1]
  const [values, setValues] = useState<Record<string, ControlValue>>({})
  const [paused, setPaused] = useState(false)
  const [replayKey, setReplayKey] = useState(0)

  const controlKey = s.control ? `${step}:${s.control.id}` : ''
  const controlValue = s.control ? (values[controlKey] ?? s.control.initial) : undefined
  const view = s.control && s.view && controlValue !== undefined ? s.view(controlValue) : { scene: s.scene, metrics: s.metrics }
  // 조절이 알릴 글을 주는 단계(4강 9단계)에만 알림 영역을 둔다. 단계 제목 알림과 겹쳐 읽히지 않도록
  // 처음 열 때는 비워 두고, 값을 바꾼 뒤에만 채운다
  const announce = 'announce' in view ? view.announce : undefined
  const changed = !!s.control && values[controlKey] !== undefined

  const goStep = (n: number) => {
    const next = Math.max(1, Math.min(total, n))
    if (next !== step) navigate({ view: 'lesson', id: lesson.id, step: next }, { replace: true })
  }
  // 다시 재생은 멈춤을 풀고 처음부터 흐르게 한다
  const replay = () => {
    setPaused(false)
    setReplayKey((k) => k + 1)
  }

  // 키 처리기는 한 번만 붙이고, 지금 단계를 아는 함수는 ref로 건넨다
  const goStepRef = useLatest((delta: number) => goStep(step + delta))
  const replayRef = useLatest(replay)

  // 키: ← → 단계, R 다시 재생, Space 멈춤·재생
  useEffect(
    function listenKeys() {
      const onKey = (e: KeyboardEvent) => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return
        if (document.querySelector('dialog[open]')) return
        const target = e.target
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          if (ownsArrows(target)) return
          e.preventDefault()
          goStepRef.current(e.key === 'ArrowRight' ? 1 : -1)
        } else if (e.key === 'r' || e.key === 'R') {
          if (ownsArrows(target)) return
          replayRef.current()
        } else if (e.key === ' ' || e.code === 'Space') {
          if (ownsSpace(target)) return
          e.preventDefault()
          setPaused((p) => !p)
        }
      }
      window.addEventListener('keydown', onKey)
      return () => window.removeEventListener('keydown', onKey)
    },
    // 두 ref는 처음 만든 객체가 끝까지 같아서 처리기는 한 번만 붙는다
    [goStepRef, replayRef],
  )

  // 단계가 바뀌면(처음 열 때는 빼고) 좁은 화면에서 무대가 보이게 한다. 앞 단계와 비교한다. "처음인가" 표시를
  // 뒤집는 방식은 StrictMode(개발)가 효과를 두 번 돌릴 때 레슨을 열자마자 스크롤해 배포판과 달랐다
  const prevStep = useRef(step)
  useEffect(
    function scrollToStage() {
      if (prevStep.current === step) return
      prevStep.current = step
      keepStageInView({ reducedMotion })
    },
    // 단계가 바뀔 때만
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step],
  )

  // 목록 순서로 선택한 과정의 다음 준비된 레슨(준비 중인 레슨, 누구나 과정이면 개발자 레슨도 건너뛴다). 없으면 첫 화면
  const nextMeta = nextReadyLessonMeta({ id: lesson.id, track })
  const isLast = step === total
  const nextHref = isLast ? (nextMeta?.ready ? `#/${nextMeta.id}/1` : '#/') : `#/${lesson.id}/${step + 1}`
  const nextText = isLast ? (nextMeta?.ready ? copy.nextLesson(nextMeta.title[lang]) : copy.toList) : copy.next

  const onNext = (e: MouseEvent) => {
    if (isLast) return // 다른 레슨·첫 화면으로는 기록을 남기는 보통 링크로 간다
    e.preventDefault()
    goStep(step + 1)
  }
  const onBack = (e: MouseEvent) => {
    e.preventDefault()
    goStep(step - 1)
  }

  const navButtons = (where: 'panel' | 'bar') => (
    <>
      <a
        className={`button button-outline${step === 1 ? ' is-disabled' : ''}`}
        href={step === 1 ? undefined : `#/${lesson.id}/${step - 1}`}
        aria-disabled={step === 1 || undefined}
        onClick={onBack}
        data-nav={`${where}-back`}
      >
        <Icon name="prev" size={18} />
        {copy.back}
      </a>
      <a className="button button-primary" href={nextHref} onClick={onNext} data-nav={`${where}-next`}>
        <span className="button-text">{nextText}</span>
        <Icon name="next" size={18} />
      </a>
    </>
  )

  const list = (onNavigate?: () => void) => (
    <CourseList lang={lang} current={{ id: lesson.id, step }} progress={progress} track={track} onNavigate={onNavigate} />
  )

  return (
    <div className="lesson-layout">
      <div className="sidebar">{list()}</div>
      <Drawer open={drawerOpen} onClose={onCloseDrawer} lang={lang}>
        {list(onCloseDrawer)}
      </Drawer>
      <main className="lesson-main" id="main" tabIndex={-1}>
        <LessonHeader lesson={lesson} lang={lang} />
        <StageFrame
          lesson={lesson}
          metrics={<MetricChips defs={lesson.metrics} metrics={view.metrics} lang={lang} />}
          scene={view.scene}
          fitScenes={lessonScenes(lesson)}
          title={s.title[lang]}
          lang={lang}
          paused={paused}
          replayKey={replayKey}
          reducedMotion={reducedMotion}
          control={s.control}
          controlValue={controlValue}
          onControl={(v) => setValues((prev) => ({ ...prev, [controlKey]: v }))}
          onReplay={replay}
          onTogglePause={() => setPaused((p) => !p)}
        />
        <StepRail lesson={lesson} step={step} lang={lang} onGo={goStep} />
      </main>
      <aside className="explain" aria-label={copy.explain}>
        <StepPanel step={s} index={step} total={total} lang={lang} nav={navButtons('panel')} />
        <Goals lesson={lesson} reached={progress.reached[lesson.id] ?? 0} lang={lang} />
      </aside>
      <nav className="bottom-bar" aria-label={copy.stepNav}>
        {navButtons('bar')}
      </nav>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {copy.live(step, total, s.title[lang])}
      </p>
      {announce && (
        <p className="sr-only" aria-live="polite" aria-atomic="true" data-live="control">
          {changed ? announce[lang] : ''}
        </p>
      )}
    </div>
  )
}
