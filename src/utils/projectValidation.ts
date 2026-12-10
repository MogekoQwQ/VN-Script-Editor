import { isValidHexColor } from "./colors"

// External format whitelist. Incomplete script/Menu structure is deliberately not validated here.
export function isObjectLike(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function hasSupportedProjectVersion(value: unknown): boolean {
  return isObjectLike(value) && (value.version === undefined || value.version === 1)
}

function fields(value: Record<string, unknown>, allowed: string[], path: string): string | null {
  const unknown = Object.keys(value).find(key => !allowed.includes(key))
  return unknown === undefined ? null : `${path}.${unknown}：无法识别的字段，未忽略其内容。`
}

export function getProjectValidationError(value: unknown): string | null {
  if (!isObjectLike(value)) return "项目：必须是对象。"
  if (!hasSupportedProjectVersion(value)) return "version：不支持的项目版本。"
  let error = fields(value, ["version", "title", "characters", "lines", "settings", "meta"], "项目")
  if (error) return error
  if (value.title !== undefined && typeof value.title !== "string") return "title：必须是文字。"
  if (!Array.isArray(value.lines)) return "lines：必须是脚本行数组。"
  for (let i = 0; i < value.lines.length; i++) {
    const line: unknown = value.lines[i], path = `lines[${i}]`
    if (!isObjectLike(line)) return `${path}：必须是脚本行对象。`
    error = fields(line, ["id", "speaker", "content"], path)
    if (error) return error
    for (const key of ["speaker", "content"]) {
      if (typeof line[key] !== "string") return `${path}.${key}：必须是文字，不能安全转换。`
    }
    // IDs are technical keys, not text: missing/invalid/duplicate values can be regenerated.
  }
  if (value.characters !== undefined) {
    if (!isObjectLike(value.characters)) return "characters：必须是角色字典。"
    const names = new Set<string>()
    for (const [name, profile] of Object.entries(value.characters)) {
      const normalized = name.trim(), path = `characters[${JSON.stringify(name)}]`
      if (!normalized) return `${path}：角色名称不能为空。`
      if (names.has(normalized)) return `${path}：规范化后角色重名，不能自动合并资料。`
      names.add(normalized)
      if (typeof profile === "string") continue // Verified legacy name -> export-ID format.
      if (!isObjectLike(profile)) return `${path}：必须是角色资料对象或旧格式导出 ID。`
      error = fields(profile, ["id", "color"], path)
      if (error) return error
      for (const key of ["id", "color"]) {
        if (profile[key] !== undefined && typeof profile[key] !== "string") return `${path}.${key}：必须是文字。`
      }
      if (typeof profile.color === "string" && !isValidHexColor(profile.color)) return `${path}.color：需要六位十六进制颜色。`
    }
  }
  if (value.settings !== undefined) {
    if (!isObjectLike(value.settings)) return "settings：必须是设置对象。"
    const settings = value.settings
    error = fields(settings, ["exportHeadings", "indent", "readingWrapChars", "editorFontSize", "characterOrder"], "settings")
    if (error) return error
    if (settings.exportHeadings !== undefined && typeof settings.exportHeadings !== "boolean") return "settings.exportHeadings：必须是布尔值。"
    if (settings.indent !== undefined && typeof settings.indent !== "string") return "settings.indent：必须是文字。"
    for (const key of ["readingWrapChars", "editorFontSize"]) {
      if (settings[key] !== undefined && (typeof settings[key] !== "number" || !Number.isFinite(settings[key]))) return `settings.${key}：必须是有限数值。`
    }
    if (settings.characterOrder !== undefined && (!Array.isArray(settings.characterOrder) || !settings.characterOrder.every(name => typeof name === "string"))) return "settings.characterOrder：必须是名称数组。"
  }
  if (value.meta !== undefined) {
    if (!isObjectLike(value.meta)) return "meta：必须是元信息对象。"
    error = fields(value.meta, ["appName", "appVersion", "createdAt", "updatedAt"], "meta")
    if (error) return error
    for (const [key, entry] of Object.entries(value.meta)) {
      if (entry !== undefined && typeof entry !== "string") return `meta.${key}：必须是文字。`
    }
  }
  return null
}

export function validateProjectLike(value: unknown): boolean {
  return getProjectValidationError(value) === null
}
