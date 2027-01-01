/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import type { MailLanguage } from './language.ts'
import { Address, LetterEmail } from './letter.tsx'

interface EmailChangeEmailProps {
  lang?: MailLanguage
  siteName: string
  oldEmail: string
  email: string
  newEmail: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({ lang, siteName, oldEmail, newEmail, confirmationUrl }: EmailChangeEmailProps) => (
  <LetterEmail
    lang={lang}
    href={confirmationUrl}
    de={{
      title: 'Bestätige deine neue E-Mail-Adresse',
      paragraphs: [
        <>Du möchtest deine E-Mail-Adresse für {siteName} von <Address>{oldEmail}</Address> auf <Address>{newEmail}</Address> ändern.</>,
        `Bitte bestätige die Änderung mit dieser Schaltfläche:`,
      ],
      button: 'Änderung bestätigen',
      footer: 'Wenn du das nicht angefordert hast, sichere bitte sofort dein Konto.',
    }}
    en={{
      title: 'Confirm your new email address',
      paragraphs: [
        <>You asked to change your email address for {siteName} from <Address>{oldEmail}</Address> to <Address>{newEmail}</Address>.</>,
        `Please confirm the change with this button:`,
      ],
      button: 'Confirm change',
      footer: 'If you did not request this, please secure your account immediately.',
    }}
  />
)

export default EmailChangeEmail
