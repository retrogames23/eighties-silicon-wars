import type { TFunction } from 'i18next';

const REASONS: Record<string, string> = {
  invalid_credentials: 'toast:auth.invalidCredentials',
  user_already_exists: 'toast:auth.emailExists',
  email_exists: 'toast:auth.emailExists',
  email_not_confirmed: 'toast:auth.reasons.notConfirmed',
  email_address_invalid: 'toast:auth.reasons.invalidEmail',
  validation_failed: 'toast:auth.reasons.invalidEmail',
  over_request_rate_limit: 'toast:auth.reasons.rateLimit',
  over_email_send_rate_limit: 'toast:auth.reasons.rateLimit',
  same_password: 'toast:auth.reasons.samePassword',
  weak_password: 'toast:auth.reasons.weakPassword',
  session_not_found: 'toast:auth.reasons.sessionExpired',
  session_expired: 'toast:auth.reasons.sessionExpired',
  otp_expired: 'toast:auth.reasons.sessionExpired',
};

/**
 * Grund eines Fehlers beim Anmelden in der Sprache des Spielers. Der Server
 * meldet Fehler immer auf Englisch; seine Worte zeigen wir deshalb nie.
 */
export const authError = (t: TFunction, error: unknown): string => {
  const { code, name } = (error ?? {}) as { code?: string; name?: string };
  if (name === 'AuthSessionMissingError') return t('toast:auth.reasons.sessionExpired');
  return t(REASONS[code ?? ''] ?? 'toast:auth.reasons.unknown');
};

/**
 * Ziel der Links in den Konto-Mails. `lang` bestimmt auch die Sprache der Mail
 * (supabase/functions/_shared/email-templates/language.ts).
 */
export const mailTarget = (language: string): string =>
  `${window.location.origin}/?lang=${language.startsWith('de') ? 'de' : 'en'}`;
