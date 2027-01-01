/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { BilingualEmail } from './bilingual.tsx'

interface InviteEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const InviteEmail = ({ siteName, siteUrl, confirmationUrl }: InviteEmailProps) => (
  <BilingualEmail
    href={confirmationUrl}
    de={{
      title: 'Du bist eingeladen',
      paragraphs: [
        `Du bist zu ${siteName} (${siteUrl}) eingeladen. Nimm die Einladung an und lege dein Konto an:`,
      ],
      button: 'Einladung annehmen',
      footer: 'Wenn du diese Einladung nicht erwartet hast, kannst du diese Mail ignorieren.',
    }}
    en={{
      title: 'You are invited',
      paragraphs: [
        `You are invited to join ${siteName} (${siteUrl}). Accept the invitation and create your account:`,
      ],
      button: 'Accept invitation',
      footer: 'If you were not expecting this invitation, you can ignore this email.',
    }}
  />
)

export default InviteEmail
