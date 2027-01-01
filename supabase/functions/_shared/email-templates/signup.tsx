/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { BilingualEmail } from './bilingual.tsx'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
}

export const SignupEmail = ({ siteName, recipient, confirmationUrl }: SignupEmailProps) => (
  <BilingualEmail
    href={confirmationUrl}
    de={{
      title: 'Bestätige deine E-Mail-Adresse',
      paragraphs: [
        `Danke für deine Anmeldung bei ${siteName}!`,
        `Bitte bestätige deine E-Mail-Adresse ${recipient} mit dieser Schaltfläche:`,
      ],
      button: 'E-Mail-Adresse bestätigen',
      footer: 'Wenn du kein Konto angelegt hast, kannst du diese Mail ignorieren.',
    }}
    en={{
      title: 'Confirm your email address',
      paragraphs: [
        `Thanks for signing up for ${siteName}!`,
        `Please confirm your email address ${recipient} with this button:`,
      ],
      button: 'Confirm email address',
      footer: 'If you did not create an account, you can ignore this email.',
    }}
  />
)

export default SignupEmail
