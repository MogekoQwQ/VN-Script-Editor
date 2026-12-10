type RequestKind = "paste" | "import"
export type ProjectRequest = Readonly<{
  session: number
  kind: RequestKind
  request: number
  interaction: number
}>

// One per App. Session replacement is synchronous, independent of React effects.
// Each channel is latest-request-wins; unrelated channels do not supersede each other.
export function createAsyncProjectScope() {
  let session = 0
  let interaction = 0
  const requests = { paste: 0, import: 0 }
  const isSession = (value: number) => value === session
  const isCurrent = (token: ProjectRequest) => isSession(token.session) && requests[token.kind] === token.request
  return {
    get session() { return session },
    isSession,
    reset() { session++; interaction++ },
    changeTarget() { interaction++ },
    begin(kind: RequestKind): ProjectRequest {
      return { session, kind, request: ++requests[kind], interaction }
    },
    isCurrent,
    isTargetCurrent(token: ProjectRequest) { return isCurrent(token) && token.interaction === interaction },
    finish(token: ProjectRequest) {
      if (!isCurrent(token)) return false
      requests[token.kind]++
      return true
    }
  }
}
