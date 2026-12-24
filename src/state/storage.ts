// localStorage 읽기·쓰기. 사생활 보호 창·막힌 저장소·미리보기에서는 접근만 해도 예외가 날 수 있어 늘 try로 감싼다.

export type KeyValue = Pick<Storage, 'getItem' | 'setItem'>

/** 브라우저의 localStorage. 접근이 막혀 있으면 null */
export const browserStorage = (): KeyValue | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export const readJSON = <T,>({ storage, key, fallback }: { storage: KeyValue | null; key: string; fallback: T }): unknown | T => {
  if (!storage) return fallback
  try {
    const raw = storage.getItem(key)
    return raw === null ? fallback : (JSON.parse(raw) as unknown)
  } catch {
    return fallback
  }
}

export const writeJSON = ({ storage, key, value }: { storage: KeyValue | null; key: string; value: unknown }) => {
  if (!storage) return false
  try {
    storage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
