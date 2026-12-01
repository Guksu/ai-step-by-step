import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RichText, parseRich } from './RichText'

describe('parseRich', () => {
  it('허용한 태그만 요소로 바꾼다', () => {
    expect(parseRich('가 <b>나</b> <em>다</em> <code>x</code> <span class="term">토큰</span>')).toEqual([
      '가 ',
      { tag: 'b', children: ['나'] },
      ' ',
      { tag: 'em', children: ['다'] },
      ' ',
      { tag: 'code', children: ['x'] },
      ' ',
      { tag: 'term', children: ['토큰'] },
    ])
  })

  it('허용하지 않은 태그는 글자 그대로 둔다', () => {
    expect(parseRich('<script>alert(1)</script>')).toEqual(['<script>alert(1)</script>'])
    expect(parseRich('<span class="x">a</span>')).toEqual(['<span class="x">a</span>'])
  })

  it('닫히지 않은 태그는 끝까지 감싼다', () => {
    expect(parseRich('<b>a')).toEqual([{ tag: 'b', children: ['a'] }])
  })
})

describe('RichText', () => {
  it('HTML을 해석하지 않고 그린다', () => {
    const { container } = render(<RichText text={'<img src=x onerror="alert(1)"> <b>굵게</b>'} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('b')?.textContent).toBe('굵게')
    expect(container.textContent).toContain('<img src=x')
  })

  it('용어는 span.term이 된다', () => {
    const { container } = render(<RichText text={'<span class="term">토큰(token)</span>'} />)
    expect(container.querySelector('span.term')?.textContent).toBe('토큰(token)')
  })
})
