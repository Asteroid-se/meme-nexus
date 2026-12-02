import { supabase } from './supabase'
import type { CertBand } from './game'

// ─── Tipler ──────────────────────────────────────────────────
export type Role = { name: string; isImportant: boolean }

export type EventInfo = {
  id: string
  slug: string
  name: string
  logoUrl: string | null
  primaryColor: string
  hostNamePossessive: string
  sponsorName: string | null
  rewardText: string | null
  playLimit: number
  certBands: CertBand[]
  roles: Role[]
}

export type Person = { personId: string; displayName: string; isSponsor: boolean }
export type MediaType = 'image' | 'video'
export type Question = {
  no: number
  imageUrl: string
  options: string[]
  mediaType: MediaType
  videoUrl: string | null
  prompt: string | null
}
export type StartedGame = { sessionId: string; remainingAfter: number; questions: Question[] }
export type AnswerResult = { isCorrect: boolean; correctIndex: number; revealUrl: string | null }
export type FinishResult = {
  score: number
  totalMs: number
  certificateNo: number
  rank: number
  fullName: string
  role: string
  remaining: number
}
export type JokerResult = { removed: number[] } | { percents: number[] }
export type LeaderboardRow = { rank: number; displayName: string; role: string; score: number; totalMs: number }

export type GameErrorCode =
  | 'LIMIT_REACHED'
  | 'INVALID_NAME'
  | 'UNKNOWN_EVENT'
  | 'UNKNOWN_PERSON'
  | 'NOT_ENOUGH_MEMES'
  | 'NETWORK'
  | 'SERVER'

const KNOWN: GameErrorCode[] = ['LIMIT_REACHED', 'INVALID_NAME', 'UNKNOWN_EVENT', 'UNKNOWN_PERSON', 'NOT_ENOUGH_MEMES']

export class GameError extends Error {
  code: GameErrorCode
  constructor(code: GameErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'GameError'
    this.code = code
  }
}

function toGameError(err: unknown): GameError {
  if (err instanceof GameError) return err
  const msg = err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : String(err)
  const known = KNOWN.find((k) => msg.includes(k))
  if (known) return new GameError(known, msg)
  if (/fetch|network|Failed to|Load failed|timeout/i.test(msg) || err instanceof TypeError) return new GameError('NETWORK', msg)
  return new GameError('SERVER', msg)
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  let res: { data: unknown; error: unknown }
  try {
    res = await supabase.rpc(fn, args)
  } catch (e) {
    throw toGameError(e)
  }
  if (res.error) throw toGameError(res.error)
  return res.data as T
}

// ─── Wrapper'lar ─────────────────────────────────────────────
type RawEvent = {
  id: string; slug: string; name: string; logo_url: string | null; primary_color: string
  host_name_possessive: string; sponsor_name: string | null; reward_text: string | null
  play_limit: number; cert_bands: CertBand[] | null; roles: { name: string; is_important: boolean }[] | null
}

export async function getEvent(slug: string): Promise<EventInfo> {
  const e = await call<RawEvent | null>('get_event', { p_slug: slug })
  if (!e) throw new GameError('UNKNOWN_EVENT')
  return {
    id: e.id,
    slug: e.slug,
    name: e.name,
    logoUrl: e.logo_url,
    primaryColor: e.primary_color,
    hostNamePossessive: e.host_name_possessive,
    sponsorName: e.sponsor_name,
    rewardText: e.reward_text,
    playLimit: e.play_limit,
    certBands: e.cert_bands ?? [],
    roles: (e.roles ?? []).map((r) => ({ name: r.name, isImportant: r.is_important })),
  }
}

export async function getRolePeople(slug: string, role: string): Promise<Person[]> {
  const rows = await call<{ person_id: string; display_name: string; is_sponsor: boolean }[] | null>('get_role_people', {
    p_slug: slug,
    p_role: role,
  })
  return (rows ?? []).map((r) => ({ personId: r.person_id, displayName: r.display_name, isSponsor: r.is_sponsor }))
}

export type IdentityArgs = { slug: string; deviceId: string; personId: string | null; fullName: string | null }

export async function getRemainingPlays(a: IdentityArgs): Promise<number> {
  return call<number>('get_remaining_plays', {
    p_slug: a.slug,
    p_device_id: a.deviceId,
    p_person_id: a.personId,
    p_full_name: a.fullName,
  })
}

export type StartArgs = IdentityArgs & { role: string }

export async function startGame(a: StartArgs): Promise<StartedGame> {
  const g = await call<{
    session_id: string
    remaining_after: number
    questions: {
      no: number
      image_url: string
      options: string[]
      media_type?: MediaType | null
      video_url?: string | null
      prompt?: string | null
    }[]
  }>(
    'start_game',
    { p_slug: a.slug, p_role: a.role, p_person_id: a.personId, p_full_name: a.fullName, p_device_id: a.deviceId },
  )
  return {
    sessionId: g.session_id,
    remainingAfter: g.remaining_after,
    questions: g.questions.map((q) => ({
      no: q.no,
      imageUrl: q.image_url,
      options: q.options,
      mediaType: q.media_type === 'video' && q.video_url ? 'video' : 'image',
      videoUrl: q.video_url ?? null,
      prompt: q.prompt ?? null,
    })),
  }
}

export async function markShown(sessionId: string, no: number): Promise<void> {
  await call<null>('mark_shown', { p_session: sessionId, p_no: no })
}

export async function submitAnswer(sessionId: string, no: number, choice: number | null): Promise<AnswerResult> {
  const r = await call<{ is_correct: boolean; correct_index: number; reveal_url?: string | null }>('submit_answer', {
    p_session: sessionId,
    p_no: no,
    p_choice: choice,
  })
  return { isCorrect: r.is_correct, correctIndex: r.correct_index, revealUrl: r.reveal_url ?? null }
}

export async function useJoker(sessionId: string, no: number, joker: 'fifty' | 'crowd'): Promise<JokerResult> {
  return call<JokerResult>('use_joker', { p_session: sessionId, p_no: no, p_joker: joker })
}

export async function finishGame(sessionId: string): Promise<FinishResult> {
  const r = await call<{
    score: number; total_ms: number; certificate_no: number; rank: number; full_name: string; role: string; remaining: number
  }>('finish_game', { p_session: sessionId })
  return {
    score: r.score,
    totalMs: r.total_ms,
    certificateNo: r.certificate_no,
    rank: r.rank,
    fullName: r.full_name,
    role: r.role,
    remaining: r.remaining,
  }
}

export async function getLeaderboard(slug: string, limit = 50): Promise<LeaderboardRow[]> {
  const rows = await call<{ rank: number; display_name: string; role: string; score: number; total_ms: number }[] | null>(
    'get_leaderboard',
    { p_slug: slug, p_limit: limit },
  )
  return (rows ?? []).map((r) => ({ rank: r.rank, displayName: r.display_name, role: r.role, score: r.score, totalMs: r.total_ms }))
}
