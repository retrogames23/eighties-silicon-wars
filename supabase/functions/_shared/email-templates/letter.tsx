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

/** Rahmen aller Konto-Mails: ein Farbmonitor im beigen Gehäuse, der Brief steht auf dem Bildschirm. */
export const LetterEmail = ({ lang, de, en, href, code }: LetterEmailProps) => {
  const letters = { de, en }
  const shown: MailLanguage[] = lang ? [lang] : ['de', 'en']
  return (
    <Html lang={shown[0]} dir="ltr">
      <Head>
        {/* Die Mail bringt ihre Farben mit; Mailprogramme sollen sie nicht umfärben. */}
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
      </Head>
      <Preview>{shown.map((l) => letters[l].title).join(' / ')}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={screen}>
            <Link href={SITE_URL}>
              <Img src={`${SITE_URL}/mail/garage.jpg`} width="100%" alt="" style={picture} />
            </Link>
            <Section style={content}>
              <Link href={SITE_URL} style={brand}>Computer Tycoon</Link>
              {shown.map((l, i) => (
                <React.Fragment key={l}>
                  {i > 0 && <Hr style={line} />}
                  <Part lang={l} letter={letters[l]} href={href} code={code} />
                </React.Fragment>
              ))}
            </Section>
          </Section>
          <Section style={casing}>
            {shown.map((l) => (
              <Text key={l} lang={l} style={small}>{TAGLINE[l]}</Text>
            ))}
            <Text style={small}>
              <Link href={SITE_URL} style={{ color: '#40382a' }}>computertycoon.app</Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

/** Mailadresse im Text. Ohne eigenen Link färbt Gmail sie dunkelblau, auf dem dunklen Bildschirm unlesbar. */
export const Address = ({ children }: { children: string }) => (
  <Link href={`mailto:${children}`} style={{ color: BRIGHT, textDecoration: 'none' }}>{children}</Link>
)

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

// Die Farben des Farbmonitors aus src/index.css. Webschriften laden die meisten Mailprogramme nicht.
const BRIGHT = '#ffe6b8'
const AMBER = '#ffb869'
const MONO = "'Share Tech Mono', Consolas, Menlo, 'Courier New', monospace"
const main = { backgroundColor: '#e9e1cd', fontFamily: MONO, margin: '0', padding: '20px 8px' }
const container = { backgroundColor: '#d6caad', maxWidth: '540px', borderRadius: '18px', padding: '10px' }
const screen = {
  backgroundColor: '#170e05',
  border: '8px solid #1d1912',
  borderRadius: '18px',
  borderCollapse: 'separate' as const,
  overflow: 'hidden' as const,
}
const picture = { display: 'block', width: '100%', height: 'auto' }
const content = { padding: '18px 22px 26px' }
const casing = { padding: '14px 14px 6px' }
const brand = { color: AMBER, fontSize: '15px', letterSpacing: '2px', textDecoration: 'none' }
const line = { borderColor: '#62401a', margin: '30px 0' }
const h1 = { fontSize: '23px', lineHeight: '1.3', fontWeight: 'bold' as const, color: BRIGHT, margin: '16px 0 18px' }
const text = { fontSize: '16px', color: AMBER, lineHeight: '1.5', margin: '0 0 20px' }
const codeStyle = {
  color: BRIGHT,
  border: '1px solid #805728',
  borderRadius: '6px',
  fontSize: '30px',
  lineHeight: '1.3',
  fontWeight: 'bold' as const,
  letterSpacing: '6px',
  textAlign: 'center' as const,
  padding: '14px 8px',
  margin: '0 0 24px',
}
const button = {
  backgroundColor: '#ffbb5c',
  color: '#1c0f03',
  fontSize: '16px',
  fontWeight: 'bold' as const,
  borderRadius: '6px',
  padding: '14px 22px',
  textDecoration: 'none',
}
const footer = { fontSize: '14px', color: '#dc994c', lineHeight: '1.5', margin: '24px 0 0' }
const small = { fontSize: '13px', color: '#40382a', lineHeight: '1.5', margin: '0 0 6px' }
