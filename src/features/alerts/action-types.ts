export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } }

export const TELEGRAM_LINK_TTL_MS = 10 * 60_000
