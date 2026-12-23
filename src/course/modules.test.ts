import { describe, expect, it } from 'vitest'
import { nextReadyIn, nextReadyLessonMeta } from './modules'
import type { LessonMeta, Track } from './types'

const m = (id: string, track: Track, ready: boolean): LessonMeta => ({ id, title: { ko: id, en: id }, track, level: 'beginner', ready })

// 04가 준비된 뒤의 모습: 14강 → (04 만드는 사람 둘) → 05의 누구나
const LIST = [m('checking-answers', 'everyone', true), m('chunking', 'builder', true), m('vector-search', 'builder', false), m('tool-use', 'everyone', true), m('mcp', 'builder', true)]

describe('마지막 단계의 다음 레슨 — 고른 길에 따라', () => {
  it('누구나 길은 만드는 사람 레슨을 건너뛴다', () => {
    expect(nextReadyIn({ list: LIST, id: 'checking-answers', track: 'everyone' })?.id).toBe('tool-use')
  })

  it('길을 고르지 않았으면 누구나로 본다(첫 화면의 기본 길)', () => {
    expect(nextReadyIn({ list: LIST, id: 'checking-answers', track: null })?.id).toBe('tool-use')
    expect(nextReadyIn({ list: LIST, id: 'tool-use', track: null })).toBeNull()
  })

  it('만드는 사람 길은 목록 순서로 다음 준비된 레슨(준비 중은 건너뛴다)', () => {
    expect(nextReadyIn({ list: LIST, id: 'checking-answers', track: 'builder' })?.id).toBe('chunking')
    expect(nextReadyIn({ list: LIST, id: 'chunking', track: 'builder' })?.id).toBe('tool-use')
    expect(nextReadyIn({ list: LIST, id: 'tool-use', track: 'builder' })?.id).toBe('mcp')
  })

  it('누구나 길에서 만드는 사람 레슨을 열어 끝내면 다음 누구나 레슨으로 돌아온다', () => {
    expect(nextReadyIn({ list: LIST, id: 'chunking', track: 'everyone' })?.id).toBe('tool-use')
  })

  it('없는 레슨이면 null', () => {
    expect(nextReadyIn({ list: LIST, id: '없는 레슨', track: 'builder' })).toBeNull()
  })

  it('지금 목록(04의 만드는 사람 레슨 넷이 준비됨): 14강 뒤 만드는 사람 길은 문서 쪼개기 → 벡터 검색, 누구나 길과 고르지 않은 길은 도구 쓰기', () => {
    expect(nextReadyLessonMeta({ id: 'checking-answers', track: 'builder' })?.id).toBe('chunking')
    for (const track of ['everyone', null] as const) expect(nextReadyLessonMeta({ id: 'checking-answers', track })?.id).toBe('tool-use')
    expect(nextReadyLessonMeta({ id: 'chunking', track: 'builder' })?.id).toBe('vector-search')
    // 문서 쪼개기를 다른 길에서 열었으면 만드는 사람 레슨을 건너 도구 쓰기
    for (const track of ['everyone', null] as const) expect(nextReadyLessonMeta({ id: 'chunking', track })?.id).toBe('tool-use')
    // 만드는 사람 길: 벡터 검색 → 섞어 찾고 다시 줄 세우기. 다른 길은 만드는 사람 레슨을 건너 도구 쓰기
    expect(nextReadyLessonMeta({ id: 'vector-search', track: 'builder' })?.id).toBe('hybrid-rerank')
    for (const track of ['everyone', null] as const) expect(nextReadyLessonMeta({ id: 'vector-search', track })?.id).toBe('tool-use')
    // 섞어 찾고 다시 줄 세우기 다음은 만드는 사람 길이면 RAG 한 바퀴, 다른 길은 도구 쓰기. RAG 한 바퀴로 04가 끝나 길과 상관없이 도구 쓰기
    expect(nextReadyLessonMeta({ id: 'hybrid-rerank', track: 'builder' })?.id).toBe('rag-end-to-end')
    for (const track of ['everyone', 'builder', null] as const) {
      if (track !== 'builder') expect(nextReadyLessonMeta({ id: 'hybrid-rerank', track })?.id).toBe('tool-use')
      expect(nextReadyLessonMeta({ id: 'rag-end-to-end', track })?.id).toBe('tool-use')
    }
    // 18강 다음: 누구나 길은 끝나고, 만드는 사람 길은 프롬프트 인젝션으로 이어진다
    for (const track of ['everyone', null] as const) expect(nextReadyLessonMeta({ id: 'how-much-to-trust', track })).toBeNull()
    expect(nextReadyLessonMeta({ id: 'how-much-to-trust', track: 'builder' })?.id).toBe('prompt-injection')
    expect(nextReadyLessonMeta({ id: 'prompt-injection', track: 'builder' })?.id).toBe('guardrails-permissions')
    expect(nextReadyLessonMeta({ id: 'guardrails-permissions', track: 'builder' })?.id).toBe('requirements-to-design')
    expect(nextReadyLessonMeta({ id: 'requirements-to-design', track: 'builder' })?.id).toBe('support-bot')
    expect(nextReadyLessonMeta({ id: 'support-bot', track: 'builder' })?.id).toBe('document-qa')
    expect(nextReadyLessonMeta({ id: 'document-qa', track: 'builder' })?.id).toBe('coding-agent')
    expect(nextReadyLessonMeta({ id: 'coding-agent', track: 'builder' })).toBeNull()
  })
})
