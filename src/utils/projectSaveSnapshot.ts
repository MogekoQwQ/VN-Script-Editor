import { APP_NAME, APP_VERSION } from "../constants/app"
import type { VNProject } from "../types"
import { createDefaultCharacterProfile, getActiveSpeakers, lookupCharacter } from "./characters"

export function stampProjectMeta(project: VNProject, timestamp = new Date().toISOString()): VNProject {
  return {
    ...project,
    meta: {
      appName: APP_NAME,
      appVersion: APP_VERSION,
      createdAt: project.meta?.createdAt ?? timestamp,
      updatedAt: timestamp
    }
  }
}

// Save/export the latest live text without committing/blur or mutating its role map.
// Only fill missing profiles here; completed-edit synchronization remains R1.
// Live speaker whitespace is retained; restore/import normalizes its candidate in D1.
export function createProjectSaveSnapshot(project: VNProject): VNProject {
  const missing = getActiveSpeakers(project.lines).filter(name => !lookupCharacter(project.characters, name))
  const characters = missing.length ? {
    ...project.characters,
    ...Object.fromEntries(missing.map(name => [name, createDefaultCharacterProfile(name)]))
  } : project.characters
  return stampProjectMeta({ ...project, characters })
}
