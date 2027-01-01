export type MailLanguage = 'de' | 'en'

/**
 * Sprache des Spielers. Das Spiel gibt sie im Ziel des Bestätigungslinks mit
 * (redirect_to=https://…/?lang=de), sonst erfährt der Mailversand sie nicht.
 * Fehlt sie, enthält die Mail beide Sprachen.
 */
export const mailLanguage = (confirmationUrl: string | null | undefined): MailLanguage | undefined => {
  try {
    const target = new URL(confirmationUrl ?? '').searchParams.get('redirect_to')
    const lang = new URL(target ?? '').searchParams.get('lang')
    return lang === 'de' || lang === 'en' ? lang : undefined
  } catch {
    return undefined
  }
}
