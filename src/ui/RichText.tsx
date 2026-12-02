// 레슨 본문의 작은 HTML을 허용 목록으로 걸러 React 요소로 그린다.
// dangerouslySetInnerHTML을 쓰지 않는다 — 허용한 네 태그 밖의 것은 모두 글자로 남는다.
import { Fragment, type ReactNode } from 'react'

type Tag = 'b' | 'em' | 'code' | 'term'
export type RichNode = string | { tag: Tag; children: RichNode[] }

const TOKEN = /<(\/?)(b|em|code|span)((?:\s+class="term")?)>/g

export const parseRich = (input: string): RichNode[] => {
  const root: { tag: Tag | null; children: RichNode[] } = { tag: null, children: [] }
  const stack: { tag: Tag | null; children: RichNode[]; raw: string }[] = [{ ...root, raw: '' }]
  const push = (node: RichNode) => {
    const top = stack[stack.length - 1]
    const last = top.children[top.children.length - 1]
    if (typeof node === 'string' && typeof last === 'string') top.children[top.children.length - 1] = last + node
    else top.children.push(node)
  }
  let i = 0
  for (const m of input.matchAll(TOKEN)) {
    const [raw, close, name, cls] = m
    const at = m.index ?? 0
    if (at > i) push(input.slice(i, at))
    i = at + raw.length
    // span은 class="term"일 때만 허용한다
    if (name === 'span' && !close && !cls) {
      push(raw)
      continue
    }
    const tag: Tag = name === 'span' ? 'term' : (name as Tag)
    if (!close) {
      stack.push({ tag, children: [], raw })
      continue
    }
    const top = stack[stack.length - 1]
    if (stack.length > 1 && top.tag === tag) {
      stack.pop()
      push({ tag, children: top.children })
    } else {
      push(raw)
    }
  }
  if (i < input.length) push(input.slice(i))
  // 닫히지 않은 태그는 끝까지 감싼 것으로 본다
  while (stack.length > 1) {
    const top = stack.pop()!
    push({ tag: top.tag as Tag, children: top.children })
  }
  return stack[0].children
}

const renderNodes = (nodes: RichNode[]): ReactNode =>
  nodes.map((n, i) => {
    if (typeof n === 'string') return <Fragment key={i}>{n}</Fragment>
    const children = renderNodes(n.children)
    if (n.tag === 'term') return <span key={i} className="term">{children}</span>
    if (n.tag === 'b') return <b key={i}>{children}</b>
    if (n.tag === 'em') return <em key={i}>{children}</em>
    return <code key={i}>{children}</code>
  })

export const RichText = ({ text }: { text: string }) => <>{renderNodes(parseRich(text))}</>
