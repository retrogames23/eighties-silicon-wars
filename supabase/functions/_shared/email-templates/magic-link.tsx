/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import type { MailLanguage } from './language.ts'
import { LetterEmail } from './letter.tsx'

interface MagicLinkEmailProps {
  lang?: MailLanguage
  siteName: string
  confirmationUrl: string
}

export const MagicLinkEmail = ({ lang, siteName, confirmationUrl }: MagicLinkEmailProps) => (
  <LetterEmail
    lang={lang}
    href={confirmationUrl}
    de={{
      title: 'Dein Link zum Anmelden',
      paragraphs: [
        `Mit dieser Schaltfläche meldest du dich bei ${siteName} an. Der Link gilt nur kurze Zeit.`,
      ],
      button: 'Anmelden',
      footer: 'Wenn du diesen Link nicht angefordert hast, kannst du diese Mail ignorieren.',
    }}
    en={{
      title: 'Your sign-in link',
      paragraphs: [
        `Use this button to sign in to ${siteName}. The link is only valid for a short time.`,
      ],
      button: 'Sign in',
      footer: 'If you did not request this link, you can ignore this email.',
    }}
  />
)

export default MagicLinkEmail
