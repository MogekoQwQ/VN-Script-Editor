import { useState, type ReactNode } from "react"
import { loadEditorUiState } from "../utils/editorUiStorage"
import { useEditorUiCache } from "../hooks/useEditorUiCache"

export function PreferenceDetails({ preference, className, title, children }: {
  preference: "statsExpanded" | "plainTextSettingsExpanded"
  className: string
  title: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(() => loadEditorUiState()[preference])
  useEditorUiCache({ [preference]: open })
  return <details className={className} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{title}</summary>
    {children}
  </details>
}
