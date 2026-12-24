// 빈칸 문장 카드(5강): 문장 한 줄(빈칸은 밑줄 칸)과, 그 아래에 빈칸에 들어갈 수 있는 단어 라벨을 놓는다.
// 같은 자리에 쓰이는 말이 무엇인지 보여 주는 카드라, 라벨은 지도의 점과 같은 보라(모델 색)로 칠한다
import { BLANK, CARD_R, FONT_SMALL, type BlankLayout } from '../measure'

export const Blank = ({ body }: { body: BlankLayout }) => (
  <g className="card-blank">
    <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />
    {body.title && (
      <text className="card-title" x={body.pad} y={body.titleY + 12} fontSize={FONT_SMALL}>
        {body.title}
      </text>
    )}
    {body.lines.map((line, i) =>
      line.runs.map((run, j) =>
        'slot' in run ? (
          // 빈칸: 색뿐 아니라 줄로도 빈칸인 것을 알 수 있도록 옅은 칸 아래에 굵은 밑줄을 긋는다
          <g key={`${i}-${j}`} className="blank-slot" transform={`translate(${run.x + 2} ${line.y + 2})`}>
            <rect width={run.slot - 4} height={body.lineH - 6} rx={4} />
            <path d={`M0 ${body.lineH - 5}H${run.slot - 4}`} />
          </g>
        ) : (
          <text key={`${i}-${j}`} className="card-text" x={run.x} y={line.y + body.lineH / 2 + body.font * 0.36} fontSize={body.font}>
            {run.text}
          </text>
        ),
      ),
    )}
    {body.options.map((o, i) => (
      <g key={i} className="blank-option" transform={`translate(${o.x} ${o.y})`}>
        <rect width={o.w} height={BLANK.optH} rx={BLANK.optH / 2} />
        <text x={o.w / 2} y={BLANK.optH / 2 + 4.2} fontSize={FONT_SMALL} textAnchor="middle">
          {o.text}
        </text>
      </g>
    ))}
  </g>
)
