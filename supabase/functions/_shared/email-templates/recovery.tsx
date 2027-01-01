/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import type { MailLanguage } from './language.ts'
import { LetterEmail } from './letter.tsx'

interface RecoveryEmailProps {
  lang?: MailLanguage
  siteName: string
  confirmationUrl: string
}

export const RecoveryEmail = ({ lang, siteName, confirmationUrl }: RecoveryEmailProps) => (
  <LetterEmail
    lang={lang}
    href={confirmationUrl}
    de={{
      title: 'Setze dein Passwort zurück',
      paragraphs: [
        `Du möchtest dein Passwort für ${siteName} zurücksetzen. Mit dieser Schaltfläche wählst du ein neues:`,
      ],
      button: 'Neues Passwort wählen',
      footer: 'Wenn du das nicht angefordert hast, kannst du diese Mail ignorieren. Dein Passwort bleibt dann unverändert.',
    }}
    en={{
      title: 'Reset your password',
      paragraphs: [
        `You asked to reset your password for ${siteName}. Use this button to choose a new one:`,
      ],
      button: 'Choose a new password',
      footer: 'If you did not request this, you can ignore this email. Your password will stay the same.',
    }}
  />
)

export default RecoveryEmail
