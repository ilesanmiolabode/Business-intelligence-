/**
 * Password rules.
 *
 * Length first: at least 12 characters. Then a number and a symbol. We also
 * check the password against a short list of passwords known to appear in
 * breaches — the real check is the Have I Been Pwned range API on the server,
 * which never sends the full password anywhere.
 */

export const MIN_PASSWORD_LENGTH = 12

export interface PasswordCheck {
  ok: boolean
  /** Plain-language reasons it is not accepted yet. */
  problems: string[]
  /** 0..4, used for the strength meter. */
  score: number
  label: 'weak' | 'fair' | 'good' | 'strong'
}

/** A few of the most common breached passwords, for the offline demo check. */
const KNOWN_BREACHED = [
  'password',
  'password1',
  'password123',
  '123456',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty',
  'qwerty123',
  'letmein',
  'welcome',
  'admin',
  'admin123',
  'iloveyou',
  'monkey',
  'dragon',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'trustno1',
  'whatever',
  'abc123',
  'password!',
  'password12',
  'password123!',
  'changeme',
]

export function checkPassword(password: string): PasswordCheck {
  const problems: string[] = []
  const lower = password.toLowerCase()

  if (password.length < MIN_PASSWORD_LENGTH) {
    problems.push(`Use at least ${MIN_PASSWORD_LENGTH} characters.`)
  }
  if (!/[0-9]/.test(password)) problems.push('Add a number.')
  if (!/[^A-Za-z0-9]/.test(password)) problems.push('Add a symbol, like ! or #.')
  if (!/[A-Za-z]/.test(password)) problems.push('Add a letter.')
  if (KNOWN_BREACHED.some((bad) => lower.startsWith(bad) || lower === bad)) {
    problems.push('That password has appeared in a known breach. Choose a different one.')
  }

  let score = 0
  if (password.length >= MIN_PASSWORD_LENGTH) score++
  if (password.length >= 16) score++
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) score++
  if (problems.length > 0) score = Math.min(score, 1)

  const label: PasswordCheck['label'] =
    score <= 1 ? 'weak' : score === 2 ? 'fair' : score === 3 ? 'good' : 'strong'

  return { ok: problems.length === 0, problems, score, label }
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())
}

/** A TOTP code is six digits. */
export function isTotpCode(value: string): boolean {
  return /^\d{6}$/.test(value.trim())
}
