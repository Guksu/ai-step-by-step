// 서랍: 1199px 이하에서 레슨 목록을 연다. 기본 <dialog>를 쓰므로 포커스 가두기, Esc, 포커스 돌려주기는 브라우저가 맡는다
import { useEffect, useRef, type ReactNode } from 'react'
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import { Icon } from './icons'

export const Drawer = ({
  open,
  onClose,
  lang,
  children,
}: {
  open: boolean
  onClose: () => void
  lang: Lang
  children: ReactNode
}) => {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(
    function syncDialog() {
      const d = ref.current
      if (!d) return
      if (open && !d.open) {
        if (typeof d.showModal === 'function') d.showModal()
        else d.setAttribute('open', '')
      } else if (!open && d.open) {
        if (typeof d.close === 'function') d.close()
        else d.removeAttribute('open')
      }
    },
    [open],
  )
  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-label={COPY[lang].lessons}
      onClose={onClose}
      onClick={(e) => {
        // 서랍 바깥(배경)을 누르면 닫는다
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="drawer-inner">
        <div className="drawer-head">
          <p className="drawer-title">{COPY[lang].lessons}</p>
          <button type="button" className="icon-button" onClick={onClose} aria-label={COPY[lang].close}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
