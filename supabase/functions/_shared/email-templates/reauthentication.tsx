/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import type { MailLanguage } from './language.ts'
import { LetterEmail } from './letter.tsx'

interface ReauthenticationEmailProps {
  lang?: MailLanguage
  token: string
}

export const ReauthenticationEmail = ({ lang, token }: ReauthenticationEmailProps) => (
  <LetterEmail
    lang={lang}
    code={token}
    de={{
      title: 'Dein Bestätigungscode',
      paragraphs: [
        `Gib diesen Code ein, um zu bestätigen, dass du es bist:`,
      ],
      footer: 'Der Code gilt nur kurze Zeit. Wenn du ihn nicht angefordert hast, kannst du diese Mail ignorieren.',
    }}
    en={{
      title: 'Your verification code',
      paragraphs: [
        `Enter this code to confirm that it is you:`,
      ],
      footer: 'The code is only valid for a short time. If you did not request it, you can ignore this email.',
    }}
  />
)

export default ReauthenticationEmail
