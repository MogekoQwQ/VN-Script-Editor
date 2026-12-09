import { useCallback, useEffect, useRef } from "react"
import { saveEditorUiState } from "../utils/editorUiStorage"

export function useEditorUiCache(patch: Parameters<typeof saveEditorUiState>[0]) {
  const serialized = JSON.stringify(patch)
  const latest = useRef(serialized)
  latest.current = serialized
  const saved = useRef<string | null>(null)
  const save = useCallback(() => {
    const next = latest.current
    if (saved.current !== next && saveEditorUiState(JSON.parse(next))) saved.current = next
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(save, 300)
    return () => window.clearTimeout(timer)
  }, [serialized, save])
  useEffect(() => {
    window.addEventListener("pagehide", save)
    return () => {
      window.removeEventListener("pagehide", save)
      save()
    }
  }, [save])
}
