import { useEffect } from "react"
import { saveEditorUiState } from "../utils/editorUiStorage"

export function useEditorUiCache(patch: Parameters<typeof saveEditorUiState>[0]) {
  const serialized = JSON.stringify(patch)
  useEffect(() => {
    const save = () => saveEditorUiState(JSON.parse(serialized))
    const timer = window.setTimeout(save, 300)
    window.addEventListener("pagehide", save)
    return () => { window.clearTimeout(timer); window.removeEventListener("pagehide", save) }
  }, [serialized])
}
