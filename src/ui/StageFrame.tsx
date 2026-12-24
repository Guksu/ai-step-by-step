// 무대 틀: 지표 줄(지표 칩 + 다시·멈춤) + SVG 무대 + 아래 직접 해 보기 + 범례(HTML).
// 다시·멈춤 버튼은 그림의 오른쪽 위 요소를 가리므로 그림 위에 얹지 않는다
import type { ReactNode } from 'react'
import type { Control, ControlValue, Lesson } from '../course/types'
import { PacketShape, Stage } from '../engine/Stage'
import type { Lang, Scene } from '../engine/types'
import { COPY } from '../i18n/ui'
import { Icon } from './icons'

const ControlView = ({
  control,
  value,
  lang,
  onChange,
}: {
  control: Control
  value: ControlValue
  lang: Lang
  onChange: (v: ControlValue) => void
}) => {
  const copy = COPY[lang]
  const id = `control-${control.id}`
  if (control.type === 'slider') {
    const v = typeof value === 'number' ? value : control.initial
    return (
      <div className="control control-slider">
        <div className="control-head">
          <label htmlFor={id} className="control-label">
            <span className="control-kicker">{copy.tryIt}</span>
            {control.label[lang]}
          </label>
          <output htmlFor={id} className="control-value">
            {control.format(v)[lang]}
          </output>
        </div>
        <input
          id={id}
          type="range"
          min={control.min}
          max={control.max}
          step={control.step}
          value={v}
          aria-valuetext={control.format(v)[lang]}
          onChange={(e) => onChange(Number(e.currentTarget.value))}
        />
      </div>
    )
  }
  if (control.type === 'toggle') {
    return (
      <div className="control control-toggle">
        <label className="control-label">
          <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.currentTarget.checked)} />
          {control.label[lang]}
        </label>
      </div>
    )
  }
  return (
    <fieldset className="control control-choice">
      <legend className="control-label">{control.label[lang]}</legend>
      {control.options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={id} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          {o.label[lang]}
        </label>
      ))}
    </fieldset>
  )
}

export const StageFrame = ({
  lesson,
  metrics,
  scene,
  fitScenes,
  title,
  lang,
  paused,
  replayKey,
  reducedMotion,
  control,
  controlValue,
  onControl,
  onReplay,
  onTogglePause,
}: {
  lesson: Lesson
  metrics: ReactNode
  scene: Scene
  fitScenes: Scene[]
  title: string
  lang: Lang
  paused: boolean
  replayKey: number
  reducedMotion: boolean
  control?: Control
  controlValue?: ControlValue
  onControl: (v: ControlValue) => void
  onReplay: () => void
  onTogglePause: () => void
}) => {
  const copy = COPY[lang]
  return (
    // 그림의 이름은 SVG(role="img")에서 한 번만 읽히도록 감싸는 칸에는 이름을 두지 않는다
    <div className="stage">
      <div className="stage-head">
        {metrics}
        <div className="stage-tools">
          <button type="button" className="icon-button" onClick={onReplay} aria-label={copy.replay} title={copy.replay}>
            <Icon name="replay" size={18} />
          </button>
          {!reducedMotion && (
            <button
              type="button"
              className="icon-button"
              onClick={onTogglePause}
              aria-label={paused ? copy.play : copy.pause}
              aria-pressed={paused}
              title={paused ? copy.play : copy.pause}
            >
              <Icon name={paused ? 'play' : 'pause'} size={18} />
            </button>
          )}
        </div>
      </div>
      <div className="stage-box">
        <Stage
          scene={scene}
          fitScenes={fitScenes}
          lang={lang}
          label={title}
          paused={paused}
          replayKey={replayKey}
          reducedMotion={reducedMotion}
          // 무대는 레슨 화면과 함께 레슨마다 새로 생긴다. 생길 때가 곧 레슨에 들어온 때이므로 첫 장면을 차례로 쌓는다
          buildIn
        />
      </div>
      {control && controlValue !== undefined && (
        <ControlView control={control} value={controlValue} lang={lang} onChange={onControl} />
      )}
      <ul className="legend" aria-label={copy.legend}>
        {lesson.legend.map((kind) => (
          <li key={kind}>
            <svg width={16} height={16} viewBox="-8 -8 16 16" aria-hidden="true" className="legend-shape">
              <PacketShape kind={kind} />
            </svg>
            {lesson.legendNames?.[kind]?.[lang] ?? copy.packet[kind]}
          </li>
        ))}
      </ul>
    </div>
  )
}
