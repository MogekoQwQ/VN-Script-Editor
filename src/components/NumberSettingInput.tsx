import { useEffect, useId, useRef, useState } from "react"

type NumberSettingInputProps = {
  label: string
  value: number
  min: number
  max: number
  suffix?: string
  normalize: (value: number) => number
  onValueChange: (value: number) => void
}

export function resolveNumberDraft(draft: string, current: number, normalize: (value: number) => number): number {
  return normalize(draft.trim() === "" ? current : Number(draft))
}

export function NumberSettingInput({ label, value, min, max, suffix, normalize, onValueChange }: NumberSettingInputProps) {
  const id = useId()
  const [draft, setDraft] = useState(String(value))
  const draftRef = useRef(draft)
  const committedRef = useRef(value)
  useEffect(() => {
    committedRef.current = value
    draftRef.current = String(value)
    setDraft(String(value))
  }, [value])

  const commit = (next: number) => {
    const normalized = normalize(next)
    // The draft must reset even when clamping leaves the project value unchanged.
    draftRef.current = String(normalized)
    setDraft(String(normalized))
    if (normalized !== committedRef.current) {
      committedRef.current = normalized
      onValueChange(normalized)
    }
  }
  const submit = () => commit(resolveNumberDraft(draftRef.current, committedRef.current, normalize))
  const step = (delta: number) => commit(resolveNumberDraft(draftRef.current, committedRef.current, normalize) + delta)

  return <div className="panel-field">
    <label className="panel-field-label" htmlFor={id}>{label}</label>
    <div className="panel-inline-control">
      <div className="number-input-box">
      <input id={id} className="reading-wrap-input external-step-input" type="number" min={min} max={max} step={1}
        aria-label={suffix ? `${label} ${suffix}` : label} value={draft}
        onChange={(event) => { draftRef.current = event.target.value; setDraft(event.target.value) }}
        onBlur={submit}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault()
            step(event.key === "ArrowUp" ? 1 : -1)
          } else if (event.key === "Enter") {
            event.preventDefault()
            submit()
            event.currentTarget.blur()
          }
        }} />
        {suffix ? <span className="number-input-suffix" aria-hidden="true">{suffix}</span> : null}
      </div>
      <div className="number-step-buttons">
        <button type="button" className="number-step-button" aria-label={`增大${label}`} disabled={draft === String(value) && value >= max}
          onPointerDown={(event) => event.preventDefault()} onClick={() => step(1)}>▴</button>
        <button type="button" className="number-step-button" aria-label={`减小${label}`} disabled={draft === String(value) && value <= min}
          onPointerDown={(event) => event.preventDefault()} onClick={() => step(-1)}>▾</button>
      </div>
    </div>
  </div>
}
