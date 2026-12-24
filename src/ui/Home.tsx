// 첫 화면: 한 줄 소개, 과정 선택, 이어 보기, 모듈 9개 지도
import { ALL_LESSONS, MODULES, lessonMeta } from '../course/modules'
import type { Track } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import type { Progress } from '../state/progress'
import { LessonRow, outsideTrack } from './CourseList'
import { Icon } from './icons'

const TRACKS: Track[] = ['everyone', 'builder']

/** 모듈이 어느 과정에 속하는지 한마디로 적는다 */
const moduleAudience = ({ lessons, lang }: { lessons: { track: Track }[]; lang: Lang }) => {
  const everyone = lessons.filter((l) => l.track === 'everyone').length
  if (everyone === lessons.length) return COPY[lang].track.everyone
  if (everyone === 0) return COPY[lang].track.builder
  return COPY[lang].home.firstForEveryone(everyone)
}

export const Home = ({
  lang,
  progress,
  track,
  missing,
  onTrack,
}: {
  lang: Lang
  progress: Progress
  track: Track | null
  missing?: string
  onTrack: (t: Track) => void
}) => {
  const copy = COPY[lang]
  const last = progress.last ? lessonMeta(progress.last.id) : null
  const doneCount = progress.completed.length
  return (
    <main className="home" id="main" tabIndex={-1}>
      <section className="home-intro">
        <h1 className="home-title">{copy.home.intro}</h1>
        {missing && (
          <p className="home-missing" role="status">
            {copy.home.missing}
          </p>
        )}
        <div className="home-start">
          {last && progress.last ? (
            <a className="button button-primary button-large" href={`#/${last.id}/${progress.last.step}`}>
              <span className="button-text">
                {copy.home.continueTitle}
                <span className="button-sub">{copy.home.continueAt(last.title[lang], progress.last.step)}</span>
              </span>
              <Icon name="next" size={18} />
            </a>
          ) : (
            <a className="button button-primary button-large" href="#/question-journey/1">
              <span className="button-text">
                {copy.home.start}
                <span className="button-sub">{copy.home.startLine}</span>
              </span>
              <Icon name="next" size={18} />
            </a>
          )}
        </div>
      </section>

      <fieldset className="track-choice">
        <legend className="section-title">{copy.home.trackQuestion}</legend>
        <div className="track-options">
          {TRACKS.map((t) => {
            const o = copy.home.trackOption[t]
            return (
              <label key={t} className={`track-option${track === t ? ' is-selected' : ''}`}>
                <input type="radio" name="track" value={t} checked={track === t} onChange={() => onTrack(t)} />
                <span className="track-name">
                  {o.name}
                  <span className="track-count">{o.count}</span>
                </span>
                <span className="track-who">{o.who}</span>
                <span className="track-check" aria-hidden="true">
                  <Icon name="check" size={16} />
                </span>
              </label>
            )
          })}
        </div>
        <p className="track-note">{copy.home.trackNote}</p>
      </fieldset>

      <section className="map" aria-labelledby="map-title">
        <div className="map-head">
          <h2 id="map-title" className="section-title">
            {copy.home.map}
          </h2>
          <p className="map-progress">
            <span aria-hidden="true">{copy.doneCount(doneCount, ALL_LESSONS.length)}</span>
            <span className="sr-only">{copy.doneCountSpoken(doneCount, ALL_LESSONS.length)}</span>
          </p>
        </div>
        <ol className="map-grid">
          {MODULES.map((m) => (
            <li key={m.id} className="map-module">
              <p className="map-module-head">
                <span className="mono map-number">{m.number}</span>
                <span className="map-audience">{moduleAudience({ lessons: m.lessons, lang })}</span>
              </p>
              <h3 className="map-module-title">{m.title[lang]}</h3>
              <p className="map-module-line">{m.line[lang]}</p>
              <ul className="lesson-list">
                {m.lessons.map((l) => (
                  <LessonRow
                    key={l.id}
                    lesson={l}
                    lang={lang}
                    done={progress.completed.includes(l.id)}
                    faded={outsideTrack({ lesson: l, track })}
                  />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      <footer className="home-footer">
        <p>
          {copy.home.credit}{' '}
          <a href="https://designed-to-scale.vercel.app/" rel="noreferrer">
            {copy.home.creditLink}
          </a>
          {copy.home.creditAfter}
        </p>
      </footer>
    </main>
  )
}
