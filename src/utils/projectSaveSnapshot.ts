import { APP_NAME, APP_VERSION } from "../constants/app"
import type { VNProject } from "../types"
import { createDefaultCharacterProfile, getActiveSpeakers } from "./characters"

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
// Only fill missing profiles under the existing rules; cleanup/normalization is R1/D1.
export function createProjectSaveSnapshot(project: VNProject): VNProject {
  const missing = getActiveSpeakers(project.lines).filter(name => !project.characters[name])
  const characters = missing.length ? {
    ...project.characters,
    ...Object.fromEntries(missing.map(name => [name, createDefaultCharacterProfile(name)]))
  } : project.characters
  return stampProjectMeta({ ...project, characters })
}
