// 설정: 언어, 테마(null이면 시스템 설정을 따른다), 선택한 과정(null이면 아직 안 골랐다).
import type { Lang } from '../engine/types'
import type { Track } from '../course/types'
import { readJSON, writeJSON, type KeyValue } from './storage'

export const SETTINGS_KEY = 'aisbs.settings'

export type Theme = 'light' | 'dark'

export type Settings = { lang: Lang; theme: Theme | null; track: Track | null }

/** 기본 언어는 브라우저 언어. 한국어·영어가 아니면 한국어 */
export const defaultLang = (languages: readonly string[]): Lang => {
  for (const l of languages) {
    const code = l.toLowerCase()
    if (code.startsWith('ko')) return 'ko'
    if (code.startsWith('en')) return 'en'
  }
  return 'ko'
}

export const loadSettings = ({ storage, languages }: { storage: KeyValue | null; languages: readonly string[] }): Settings => {
  const raw = readJSON({ storage, key: SETTINGS_KEY, fallback: null })
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    lang: v.lang === 'ko' || v.lang === 'en' ? v.lang : defaultLang(languages),
    theme: v.theme === 'light' || v.theme === 'dark' ? v.theme : null,
    track: v.track === 'everyone' || v.track === 'builder' ? v.track : null,
  }
}

export const saveSettings = ({ storage, settings }: { storage: KeyValue | null; settings: Settings }) =>
  writeJSON({ storage, key: SETTINGS_KEY, value: settings })
