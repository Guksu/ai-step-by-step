// 해시 주소: #/ 첫 화면, #/{레슨 id}/{단계}. 단계마다 링크가 되도록 단계 번호(1부터)를 주소에 둔다.

export type Route = { view: 'home'; missing?: string } | { view: 'lesson'; id: string; step: number }

export const formatHash = (route: Route) => (route.view === 'home' ? '#/' : `#/${route.id}/${route.step}`)

/** lessons: 준비된 레슨 id → 단계 수 */
export const parseHash = ({ hash, lessons }: { hash: string; lessons: Record<string, number> }): { route: Route; canonical: string } => {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  if (parts.length === 0) return { route: { view: 'home' }, canonical: '#/' }
  const [id, rawStep] = parts
  const total = lessons[id]
  if (total === undefined) return { route: { view: 'home', missing: id }, canonical: '#/' }
  const n = Number.parseInt(rawStep ?? '1', 10)
  const step = Number.isFinite(n) ? Math.max(1, Math.min(total, n)) : 1
  const route: Route = { view: 'lesson', id, step }
  return { route, canonical: formatHash(route) }
}
