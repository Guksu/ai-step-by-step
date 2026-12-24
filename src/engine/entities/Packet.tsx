// 패킷의 모양(무대의 패킷 층, 범례, 층을 쌓은 기둥의 올라가기가 함께 쓴다).
import type { PacketKind } from '../types'

/** 패킷의 모양. 색만이 아니라 모양이 다르다. 묶음(burst)의 점은 작다(반지름 3) */
export const PacketShape = ({ kind, small = false }: { kind: PacketKind; small?: boolean }) => {
  switch (kind) {
    case 'prompt':
      return small ? <circle className="pk pk-prompt pk-small" r={3} /> : <circle className="pk pk-prompt" r={5} />
    case 'token':
      return <rect className="pk pk-token" x={-5} y={-5} width={10} height={10} rx={3} transform="rotate(30)" />
    case 'call':
      return <circle className="pk pk-call" r={4.5} />
    case 'result':
      return <rect className="pk pk-result" x={-4.5} y={-4.5} width={9} height={9} rx={2} />
    case 'chunk':
      return <rect className="pk pk-chunk" x={-3} y={-6.5} width={6} height={13} rx={2} />
    case 'bad':
      return <path className="pk pk-bad" d="M0 -6 L6 0 L0 6 L-6 0 Z" />
    // 8강의 수정: 아래를 향한 세모(숫자를 위에서 아래로 고쳐 간다)
    case 'fix':
      return <path className="pk pk-fix" d="M-6 -4.5 L6 -4.5 L0 6 Z" />
  }
}
