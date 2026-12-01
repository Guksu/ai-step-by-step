// 첫 화면: 한 줄 소개, 길 고르기, 이어 보기, 모듈 9개 지도
import { getLesson } from '../course/lessons'
import { ALL_LESSONS, MODULES } from '../course/modules'
import type { Track } from '../course/types'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import type { Progress } from '../state/progress'
import { LessonRow, outsideTrack } from './CourseList'
import { Icon } from './icons'

const TRACKS: Track[] = ['everyone', 'builder']

/** 모듈이 어느 길에 속하는지 한 마디로 */
const moduleAudience = ({ lessons, lang }: { lessons: { track: Track }[]; lang: Lang }) => {
  const everyone = lessons.filter((l) => l.track === 'everyone').length
  if (everyone === lessons.length) return COPY[lang].track.everyone
  if (everyone === 0) return COPY[lang].track.builder
  return lang === 'ko' ? `앞 ${everyone}개는 모두` : `First ${everyone} for everyone`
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
  const last = progress.last ? getLesson(progress.last.id) : null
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
          <p className="map-progress">{copy.doneCount(doneCount, ALL_LESSONS.length)}</p>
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
                    current={false}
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
          {lang === 'ko' ? ' (Dilum Sanjaya). 코드와 그림은 새로 만들었어요.' : ' by Dilum Sanjaya. The code and pictures here are new.'}
        </p>
      </footer>
    </main>
  )
}
