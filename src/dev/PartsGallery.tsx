// 개발 빌드에만 있는 예시 무대(#/_parts). 그림 요소를 레슨보다 먼저 만들므로 레슨 없이 브라우저로 볼 곳이 필요하다.
// 맞춤 예산 장면, 아이콘, 설명 칸의 코드 조각과 긴 표를 보여 준다. 앱(App)을 띄우지 않으므로 진도와 설정을 쓰지 않는다(main.tsx에서 따로 연다).
// 주소: #/_parts/budget/{스케치}/{장면 번호}?lang=en&theme=dark, #/_parts/icons, #/_parts/explain
//       #/_parts/sample/{예시}/{단계(1부터)}는 새 요소 예시다(partSamples.ts). 언어와 테마가 주소에 없으면 앱 설정을 읽기만 한다
import type { Step } from '../course/types'
import { STAGE_ICON_PATHS, StageIcon } from '../engine/entities/StageIcon'
import { Stage } from '../engine/Stage'
import type { IconName, Lang } from '../engine/types'
import { StepPanel } from '../ui/StepPanel'
import { BUDGET_SKETCHES } from './budgetScenes'
import { PART_SAMPLES } from './partSamples'

export type PartsRoute = { page: 'budget'; sketch: number; scene: number } | { page: 'sample'; sample: number; step: number } | { page: 'icons' } | { page: 'explain' }

/** 예시 목록: 브라우저 확인 도구(check.cjs --dev)가 레슨처럼 주소와 단계 수로 하나씩 연다 */
export const partsManifest = () => PART_SAMPLES.map((s) => ({ id: `_parts/sample/${s.id}`, steps: s.steps.length }))

/**
 * 언어와 테마: 주소에 있으면 그 값을 쓰고, 없으면 앱 설정(aisbs.settings)을 읽기만 한다. 확인 도구는 앱처럼 설정을 넣어 두고 연다.
 * 예시 무대는 저장소에 쓰지 않는다(parts.test.tsx)
 */
export const partsPrefs = (hash: string): { lang: Lang; theme: 'light' | 'dark' | null } => {
  const params = new URLSearchParams(hash.split('?')[1] ?? '')
  let stored: { lang?: unknown; theme?: unknown } = {}
  try {
    stored = JSON.parse(window.localStorage.getItem('aisbs.settings') ?? '{}') ?? {}
  } catch {
    stored = {}
  }
  const lang = params.get('lang') ?? stored.lang
  const theme = params.get('theme') ?? stored.theme
  return { lang: lang === 'en' ? 'en' : 'ko', theme: theme === 'dark' || theme === 'light' ? theme : null }
}

/** 주소를 읽는다. 모르는 주소는 첫 예산 장면으로 보낸다 */
export const parsePartsHash = (hash: string): { route: PartsRoute; lang: Lang; theme: 'light' | 'dark' | null } => {
  const [path, query = ''] = hash.replace(/^#\/_parts\/?/, '').split('?')
  const params = new URLSearchParams(query)
  const lang: Lang = params.get('lang') === 'en' ? 'en' : 'ko'
  const t = params.get('theme')
  const theme = t === 'dark' || t === 'light' ? t : null
  const [page, a, b] = path.split('/')
  if (page === 'icons') return { route: { page: 'icons' }, lang, theme }
  if (page === 'explain') return { route: { page: 'explain' }, lang, theme }
  if (page === 'sample') {
    const n = Math.max(0, PART_SAMPLES.findIndex((s) => s.id === a))
    const step = Math.min(Math.max(0, (Number(b) || 1) - 1), PART_SAMPLES[n].steps.length - 1)
    return { route: { page: 'sample', sample: n, step }, lang, theme }
  }
  const i = Math.max(0, BUDGET_SKETCHES.findIndex((s, n) => `${s.id}${s.version === 'revised' ? '~' : ''}` === a || String(n) === a))
  const scene = Math.min(Math.max(0, Number(b) || 0), BUDGET_SKETCHES[i].scenes.length - 1)
  return { route: { page: 'budget', sketch: i, scene }, lang, theme }
}

const key = (i: number) => `${BUDGET_SKETCHES[i].id}${BUDGET_SKETCHES[i].version === 'revised' ? '~' : ''}`

const T = (ko: string, en = ko) => ({ ko, en })

/** 설명 칸 예시: 개발자 레슨의 코드 조각과 긴 표(글은 예시) */
const SAMPLE_STEP: Step = {
  short: T('예시', 'Sample'),
  chapter: 'technique',
  title: T('도구 호출을 스키마에 맞춰요', 'Fit the tool call to a schema'),
  body: [T('주문 시스템은 이름과 값이 정해진 도구 호출만 읽어요. <code>size</code>는 숫자여야 해요.', 'The order system only reads tool calls with set names and values. <code>size</code> must be a number.')],
  snippet: {
    title: T('도구 호출 한 장', 'One tool call'),
    text: T('{\n  "order_id": "20241130-118",\n  "size": 270,\n  "reason": "사이즈 교환을 원해요. 신지 않았고 상자도 그대로 있어요."\n}', '{\n  "order_id": "20241130-118",\n  "size": 270,\n  "reason": "I want a different size. Unworn, box intact."\n}'),
  },
  table: {
    caption: T('실패 유형 다섯', 'Five failure kinds'),
    head: [T('유형', 'Kind'), T('문항', 'Items'), T('고칠 곳', 'Fix in')],
    rows: [
      [T('근거 없음', 'No source'), T('7'), T('<b>검색</b>', '<b>Search</b>')],
      [T('다른 문서', 'Wrong document'), T('4'), T('청크 · 머리글', 'Chunks · headers')],
      [T('오래된 문서', 'Stale document'), T('3'), T('색인 갱신', 'Index refresh')],
      [T('추론 오류', 'Reasoning error'), T('2'), T('지시', 'Instructions')],
      [T('조건 누락', 'Missed condition'), T('2'), T('평가 세트', 'Eval set')],
    ],
  },
  callout: { kind: 'tip', text: T('코드는 설명 칸에만 두고 무대 글자는 짧게 둬요.', 'Keep code in the side panel and stage text short.') },
  metrics: {},
  scene: { entities: {}, links: {}, flows: [] },
}

const Nav = ({ route, lang }: { route: PartsRoute; lang: Lang }) => (
  <nav className="parts-nav" aria-label="parts">
    <p>
      <a href={`#/_parts/icons?lang=${lang}`}>icons</a> · <a href={`#/_parts/explain?lang=${lang}`}>explain</a> · <a href={`#/_parts/budget/0?lang=${lang === 'ko' ? 'en' : 'ko'}`}>{lang === 'ko' ? 'en' : 'ko'}</a>
    </p>
    <ol>
      {PART_SAMPLES.map((s, i) => (
        <li key={s.id}>
          <a href={`#/_parts/sample/${s.id}/1?lang=${lang}`} aria-current={route.page === 'sample' && route.sample === i ? 'page' : undefined}>
            {s.title}
          </a>
        </li>
      ))}
    </ol>
    <ol>
      {BUDGET_SKETCHES.map((s, i) => (
        <li key={i}>
          <a href={`#/_parts/budget/${key(i)}/0?lang=${lang}`} aria-current={route.page === 'budget' && route.sketch === i ? 'page' : undefined}>
            {s.id}
            {s.version === 'revised' ? ' (수정)' : ''}
          </a>
        </li>
      ))}
    </ol>
  </nav>
)

export const PartsGallery = ({ hash, reducedMotion }: { hash: string; reducedMotion: boolean }) => {
  const { route } = parsePartsHash(hash)
  const { lang } = partsPrefs(hash)
  return (
    <div className="lesson-layout" data-parts="">
      <div className="sidebar">
        <Nav route={route} lang={lang} />
      </div>
      <main className="lesson-main" id="main" tabIndex={-1}>
        {route.page === 'budget' && (
          <>
            <h1 className="lesson-title">
              {BUDGET_SKETCHES[route.sketch].id}: {route.scene + 1}/{BUDGET_SKETCHES[route.sketch].scenes.length}
            </h1>
            <p>{BUDGET_SKETCHES[route.sketch].step}</p>
            <p>
              {BUDGET_SKETCHES[route.sketch].scenes.map((_, n) => (
                <a key={n} href={`#/_parts/budget/${key(route.sketch)}/${n}?lang=${lang}`} aria-current={n === route.scene ? 'page' : undefined}>
                  [{n + 1}]{' '}
                </a>
              ))}
            </p>
            <div className="stage">
              <div className="stage-box">
                <Stage
                  key={`${route.sketch}:${route.scene}`}
                  scene={BUDGET_SKETCHES[route.sketch].scenes[route.scene]}
                  fitScenes={BUDGET_SKETCHES[route.sketch].scenes}
                  lang={lang}
                  label={BUDGET_SKETCHES[route.sketch].id}
                  paused={false}
                  replayKey={0}
                  reducedMotion={reducedMotion}
                />
              </div>
            </div>
          </>
        )}
        {route.page === 'sample' && <SampleView sample={PART_SAMPLES[route.sample]} step={route.step} lang={lang} reducedMotion={reducedMotion} />}
        {route.page === 'icons' && (
          <ul className="parts-icons">
            {(Object.keys(STAGE_ICON_PATHS) as IconName[]).map((name) => (
              <li key={name}>
                <svg width="48" height="48" viewBox="-4 -4 32 32" className="parts-icon" aria-hidden="true">
                  <StageIcon name={name} x={0} y={0} />
                </svg>
                <span className="mono">{name}</span>
              </li>
            ))}
          </ul>
        )}
        {route.page === 'explain' && <h1 className="lesson-title">Step.snippet · Step.table</h1>}
      </main>
      <aside className="explain" aria-label="explain">
        {route.page === 'explain' && <StepPanel step={SAMPLE_STEP} index={1} total={1} lang={lang} nav={null} />}
      </aside>
    </div>
  )
}

/** 새 요소 예시 한 단계. 레슨처럼 단계를 넘겨도 그림이 흔들리지 않도록 예시의 모든 단계로 맞춤을 잡는다 */
const SampleView = ({ sample, step, lang, reducedMotion }: { sample: (typeof PART_SAMPLES)[number]; step: number; lang: Lang; reducedMotion: boolean }) => (
  <>
    <h1 className="lesson-title">
      {sample.title}: {step + 1}/{sample.steps.length}
    </h1>
    <p>{sample.note}</p>
    <p>
      {sample.steps.map((_, n) => (
        <a key={n} href={`#/_parts/sample/${sample.id}/${n + 1}`} aria-current={n === step ? 'page' : undefined}>
          [{n + 1}]{' '}
        </a>
      ))}
    </p>
    <div className="stage">
      <div className="stage-box">
        <Stage key={`${sample.id}:${step}`} scene={sample.steps[step]} fitScenes={sample.steps} lang={lang} label={sample.title} paused={false} replayKey={0} reducedMotion={reducedMotion} />
      </div>
    </div>
  </>
)
