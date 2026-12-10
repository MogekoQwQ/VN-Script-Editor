import type { VNProject } from "../types"

export const STORAGE_KEY = "vn-script-editor-current-project"
type ProjectStorageAccess = Pick<Storage, "getItem" | "setItem" | "removeItem">
type StorageProvider = () => ProjectStorageAccess

export type LocalProjectLoadResult =
  | { kind: "missing" }
  | { kind: "valid"; project: VNProject }
  | { kind: "invalid"; raw: string; reason: "json" | "model" | "version" }
  | { kind: "unavailable" }

// S1 rejects explicitly unsupported versions; full model/ID validation belongs to D1.
export function hasSupportedProjectVersion(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const version = (value as { version?: unknown }).version
  return version === undefined || version === 1
}

export function readLocalProject(
  normalize: (value: unknown) => VNProject | null,
  storage: StorageProvider = () => localStorage
): LocalProjectLoadResult {
  let raw: string | null
  try {
    raw = storage().getItem(STORAGE_KEY)
  } catch {
    return { kind: "unavailable" }
  }
  if (raw === null) return { kind: "missing" }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { kind: "invalid", raw, reason: "json" }
  }
  if (!hasSupportedProjectVersion(parsed)) return { kind: "invalid", raw, reason: "version" }
  try {
    const project = normalize(parsed)
    return project ? { kind: "valid", project } : { kind: "invalid", raw, reason: "model" }
  } catch {
    return { kind: "invalid", raw, reason: "model" }
  }
}

// One per mounted App. All writes/deletes to the project slot pass this boundary.
// A failed replacement keeps protection; only a successful explicit write opens it.
export function createProjectStorage(
  initial: LocalProjectLoadResult,
  storage: StorageProvider = () => localStorage
) {
  let blocked = initial.kind === "invalid" || initial.kind === "unavailable"
  const write = (project: VNProject) => {
    try {
      storage().setItem(STORAGE_KEY, JSON.stringify(project))
      return true
    } catch {
      return false
    }
  }
  return {
    get blocked() { return blocked },
    save(project: VNProject): boolean { return !blocked && write(project) },
    clear(): boolean {
      if (blocked) return false
      try { storage().removeItem(STORAGE_KEY); return true } catch { return false }
    },
    replaceAfterConfirmation(project: VNProject): boolean {
      // A read failure must remain distinguishable from an empty slot, even on retry.
      try { storage().getItem(STORAGE_KEY) } catch { return false }
      if (!write(project)) return false
      blocked = false
      return true
    }
  }
}
