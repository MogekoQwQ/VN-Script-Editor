import { useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react"
import { createPortal } from "react-dom"

export function tooltipPosition(anchor: { left: number; top: number; bottom: number }, size: { width: number; height: number }, viewport: { width: number; height: number }) {
  const left = Math.max(8, Math.min(anchor.left, viewport.width - size.width - 8))
  const preferredTop = anchor.top >= size.height + 14 ? anchor.top - size.height - 6 : anchor.bottom + 6
  return { left, top: Math.max(8, Math.min(preferredTop, viewport.height - size.height - 8)) }
}

export function InfoTooltip({ label, text, children = "i", buttonProps }: { label: string; text?: string; children?: ReactNode; buttonProps?: ButtonHTMLAttributes<HTMLButtonElement> }) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const tooltip = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ left: 8, top: 8 })
  const visible = open && !!text
  useLayoutEffect(() => {
    if (!visible) return
    const place = () => {
      if (trigger.current && tooltip.current) setPosition(tooltipPosition(trigger.current.getBoundingClientRect(), tooltip.current.getBoundingClientRect(), { width: innerWidth, height: innerHeight }))
    }
    place()
    window.addEventListener("resize", place)
    window.addEventListener("scroll", place, true)
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true) }
  }, [visible, text])
  return <>
    <button {...buttonProps} ref={trigger} type="button" className={buttonProps?.className ?? "info-tooltip-trigger"} aria-label={label} aria-describedby={visible ? id : undefined}
      onMouseEnter={() => { if (text) setOpen(true) }} onMouseLeave={() => { if (document.activeElement !== trigger.current) setOpen(false) }}
      onFocus={() => { if (text) setOpen(true) }} onBlur={() => setOpen(false)} onKeyDown={event => { if (event.key === "Escape") setOpen(false) }}>{children}</button>
    {visible && createPortal(<div ref={tooltip} id={id} role="tooltip" className="info-tooltip-content" style={position}>{text}</div>, document.body)}
  </>
}
