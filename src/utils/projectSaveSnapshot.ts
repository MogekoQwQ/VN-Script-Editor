import { APP_NAME, APP_VERSION } from "../constants/app"
import type { VNProject } from "../types"
import { synchronizeProjectCharacters } from "./characterSync"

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

// Build an isolated, consistent role map from the latest text, without ending
// native editing or mutating the completed-operation role baseline in memory.
export function createProjectSaveSnapshot(project: VNProject): VNProject {
  return stampProjectMeta(synchronizeProjectCharacters(project, { normalizeSpeakers: false }))
}
