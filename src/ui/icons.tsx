// 화면 틀의 선 아이콘. 24 격자, 선 1.75, 글자색을 따른다
type Name = 'menu' | 'sun' | 'moon' | 'replay' | 'pause' | 'play' | 'check' | 'chevron' | 'close' | 'prev' | 'next' | 'lock'

const PATHS: Record<Name, string[]> = {
  menu: ['M4 7h16M4 12h16M4 17h16'],
  sun: ['M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z', 'M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4'],
  moon: ['M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'],
  replay: ['M4 12a8 8 0 1 0 2.4-5.7', 'M4 4v4.5h4.5'],
  pause: ['M8.5 5v14M15.5 5v14'],
  play: ['M7 4.5v15l12-7.5z'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  chevron: ['M8 10l4 4 4-4'],
  close: ['M6 6l12 12M18 6L6 18'],
  prev: ['M14.5 6l-6 6 6 6'],
  next: ['M9.5 6l6 6-6 6'],
  lock: ['M7 11V8a5 5 0 0 1 10 0v3', 'M5.5 11h13v9h-13z'],
}

export const Icon = ({ name, size = 20 }: { name: Name; size?: number }) => (
  <svg
    className="icon"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {PATHS[name].map((d, i) => (
      <path key={i} d={d} />
    ))}
  </svg>
)
