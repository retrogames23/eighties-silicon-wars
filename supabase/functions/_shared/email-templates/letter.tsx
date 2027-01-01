/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

import type { MailLanguage } from './language.ts'

/** Ein Brief in einer Sprache. */
export interface Letter {
  title: string
  paragraphs: React.ReactNode[]
  button?: string
  footer: string
}

interface LetterEmailProps {
  /** Sprache des Spielers; unbekannt = beide Sprachen untereinander. */
  lang?: MailLanguage
  de: Letter
  en: Letter
  /** Ziel der Schaltfläche, in beiden Sprachen dasselbe. */
  href?: string
  /** Einmal-Code, falls statt einer Schaltfläche einer gebraucht wird. */
  code?: string
}

const SITE_URL = 'https://computertycoon.app'
const TAGLINE = {
  de: 'Computer Tycoon ist ein Wirtschaftsspiel über die Heimcomputer der Achtziger.',
  en: 'Computer Tycoon is a business game about the home computers of the eighties.',
}

/** Rahmen aller Konto-Mails: Name und Zeichen des Spiels, darunter der Brief. */
export const LetterEmail = ({ lang, de, en, href, code }: LetterEmailProps) => {
  const letters = { de, en }
  const shown: MailLanguage[] = lang ? [lang] : ['de', 'en']
  return (
    <Html lang={shown[0]} dir="ltr">
      <Head />
      <Preview>{shown.map((l) => letters[l].title).join(' / ')}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Link href={SITE_URL} style={brand}>
              <Img src={`${SITE_URL}/icons/icon-192.png`} width="40" height="40" alt="" style={logo} />
              Computer Tycoon
            </Link>
          </Section>
          <Section style={content}>
            {shown.map((l, i) => (
              <React.Fragment key={l}>
                {i > 0 && <Hr style={{ margin: '30px 0' }} />}
                <Part lang={l} letter={letters[l]} href={href} code={code} />
              </React.Fragment>
            ))}
          </Section>
          <Section style={content}>
            <Hr style={{ margin: '0 0 15px' }} />
            {shown.map((l) => (
              <Text key={l} lang={l} style={small}>{TAGLINE[l]}</Text>
            ))}
            <Text style={small}>
              <Link href={SITE_URL} style={{ color: '#5f6672' }}>computertycoon.app</Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

const Part = ({ lang, letter, href, code }: { lang: string; letter: Letter; href?: string; code?: string }) => (
  <Section lang={lang}>
    <Heading style={h1}>{letter.title}</Heading>
    {letter.paragraphs.map((paragraph, i) => (
      <Text key={i} style={text}>{paragraph}</Text>
    ))}
    {code && <Text style={codeStyle}>{code}</Text>}
    {href && letter.button && (
      <Button style={button} href={href}>{letter.button}</Button>
    )}
    <Text style={footer}>{letter.footer}</Text>
  </Section>
)

// Die Farben des Spiels, auf hellem Grund: Mailprogramme färben dunkle Mails oft um.
const main = { backgroundColor: '#f1f3f5', fontFamily: 'Arial, sans-serif', padding: '20px 0' }
const container = { backgroundColor: '#ffffff', maxWidth: '520px', borderRadius: '12px', overflow: 'hidden' as const }
const header = { backgroundColor: '#11141a', padding: '18px 25px' }
const brand = {
  color: '#6ccb85',
  fontFamily: 'Courier New, Courier, monospace',
  fontSize: '20px',
  fontWeight: 'bold' as const,
  textDecoration: 'none',
}
const logo = { display: 'inline-block', verticalAlign: 'middle', marginRight: '12px' }
const content = { padding: '25px 25px 10px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#11141a', margin: '0 0 18px' }
const text = { fontSize: '16px', color: '#3b414b', lineHeight: '1.5', margin: '0 0 20px' }
const codeStyle = {
  fontFamily: 'Courier New, Courier, monospace',
  fontSize: '28px',
  fontWeight: 'bold' as const,
  letterSpacing: '4px',
  color: '#11141a',
  margin: '0 0 24px',
}
const button = {
  backgroundColor: '#1f7a3a',
  color: '#ffffff',
  fontSize: '16px',
  fontWeight: 'bold' as const,
  borderRadius: '8px',
  padding: '14px 22px',
  textDecoration: 'none',
}
const footer = { fontSize: '14px', color: '#5f6672', lineHeight: '1.5', margin: '24px 0 0' }
const small = { fontSize: '13px', color: '#5f6672', lineHeight: '1.5', margin: '0 0 6px' }
