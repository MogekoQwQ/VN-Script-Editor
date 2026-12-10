import type { CharacterMap, CharacterProfile, VNProject } from "../types"
import { DEFAULT_CHARACTER_COLOR } from "./colors"
import { isRoleSpeaker, MENU_SPEAKERS, normalizeSpeaker } from "./lineTypes"

export type SpeakerSuggestion = {
  displayName: string
  id: string
  matchValues: string[]
}

export function filterSpeakerSuggestions(options: SpeakerSuggestion[], query: string): SpeakerSuggestion[] {
  const normalized = normalizeSpeaker(query).toLowerCase()
  if (!normalized || normalized === "#") return []
  if (normalized.startsWith("#")) return MENU_SPEAKERS
    .filter((marker) => marker.startsWith(normalized))
    .map((marker) => ({ displayName: marker, id: "", matchValues: [marker] }))
  return options.filter((option) => option.matchValues.some((value) => value.includes(normalized)))
}

export function quoteRenpySpeakerName(name: string): string {
  const normalizedName = normalizeSpeaker(name)
  return `"${normalizedName.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r\n|\r|\n/g, "\\n")}"`
}

// All consumers resolve defaults here, independently of UI placeholders.
export function resolveCharacterExportId(profile: CharacterProfile | string | undefined, name: string): string {
  const custom = typeof profile === "string" ? profile : profile?.id
  return custom?.trim() ? custom : quoteRenpySpeakerName(name)
}

export function createDefaultCharacterProfile(
  displayName: string,
  preferredId?: string
): CharacterProfile {
  const normalizedPreferredId = typeof preferredId === "string" ? preferredId.trim() : ""

  return {
    id: normalizedPreferredId,
    color: DEFAULT_CHARACTER_COLOR
  }
}

// Role names are arbitrary strings, including Object.prototype property names.
export function lookupCharacter(characters: CharacterMap, name: string): CharacterProfile | undefined {
  return Object.prototype.hasOwnProperty.call(characters, name) ? characters[name] : undefined
}

export function getCharacterProfile(
  project: VNProject,
  speaker: string
): CharacterProfile | undefined {
  const normalizedSpeaker = normalizeSpeaker(speaker)
  return lookupCharacter(project.characters, normalizedSpeaker)
}

export function ensureCharacterProfile(
  characters: CharacterMap,
  speaker: string,
  preferredId?: string
): CharacterMap {
  const normalizedSpeaker = normalizeSpeaker(speaker)

  if (!isRoleSpeaker(normalizedSpeaker) || lookupCharacter(characters, normalizedSpeaker)) {
    return characters
  }

  return {
    ...characters,
    [normalizedSpeaker]: createDefaultCharacterProfile(normalizedSpeaker, preferredId)
  }
}

export function getActiveSpeakers(lines: VNProject["lines"]) {
  const activeSpeakers: string[] = []
  const seen = new Set<string>()

  lines.forEach((line) => {
    const speaker = normalizeSpeaker(line.speaker)

    if (!isRoleSpeaker(speaker) || seen.has(speaker)) {
      return
    }

    seen.add(speaker)
    activeSpeakers.push(speaker)
  })

  return activeSpeakers
}

export function resolveCharacterDisplayOrder(
  activeSpeakers: string[],
  characterOrder: string[] | undefined
) {
  const normalizedOrder = Array.isArray(characterOrder) ? characterOrder : []
  const activeSpeakerSet = new Set(activeSpeakers)
  const orderedSpeakers: string[] = []
  const seen = new Set<string>()

  normalizedOrder.forEach((displayName) => {
    if (!activeSpeakerSet.has(displayName) || seen.has(displayName)) {
      return
    }

    seen.add(displayName)
    orderedSpeakers.push(displayName)
  })

  activeSpeakers.forEach((displayName) => {
    if (seen.has(displayName)) {
      return
    }

    seen.add(displayName)
    orderedSpeakers.push(displayName)
  })

  return orderedSpeakers
}

export function renameCharacterOrderEntry(
  characterOrder: string[] | undefined,
  currentName: string,
  nextName: string
) {
  const normalizedOrder = Array.isArray(characterOrder) ? characterOrder : []
  const nextOrder: string[] = []
  const seen = new Set<string>()

  normalizedOrder.forEach((displayName) => {
    const nextDisplayName = displayName === currentName ? nextName : displayName

    if (seen.has(nextDisplayName)) {
      return
    }

    seen.add(nextDisplayName)
    nextOrder.push(nextDisplayName)
  })

  return nextOrder
}

function stripOuterQuotes(value: string) {
  const trimmedValue = value.trim()

  if (trimmedValue.length >= 2 && trimmedValue.startsWith('"') && trimmedValue.endsWith('"')) {
    return trimmedValue.slice(1, -1)
  }

  return trimmedValue
}

export function buildSpeakerSuggestions(
  lines: VNProject["lines"],
  characters: CharacterMap,
  query: string
): SpeakerSuggestion[] {
  return buildCharacterSuggestions(getActiveSpeakers(lines), characters, query)
}

export function buildCharacterSuggestions(names: string[], characters: CharacterMap, query: string): SpeakerSuggestion[] {
  const normalizedQuery = normalizeSpeaker(query).toLowerCase()
  return names
    .map((displayName) => {
      const exportId = resolveCharacterExportId(lookupCharacter(characters, displayName), displayName)
      const strippedExportId = stripOuterQuotes(exportId)

      return {
        displayName,
        id: exportId,
        matchValues: [
          displayName.toLowerCase(),
          exportId.toLowerCase(),
          strippedExportId.toLowerCase()
        ].filter(Boolean)
      }
    })
    .filter((suggestion) => {
      if (!normalizedQuery) {
        return true
      }

      return suggestion.matchValues.some((value) => value.includes(normalizedQuery))
    })
}
