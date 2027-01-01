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
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

/** Ein Brief in einer Sprache. */
export interface Letter {
  title: string
  paragraphs: React.ReactNode[]
  button?: string
  footer: string
}

interface BilingualEmailProps {
  de: Letter
  en: Letter
  /** Ziel der Schaltfläche, in beiden Sprachen dasselbe. */
  href?: string
  /** Einmal-Code, falls statt einer Schaltfläche einer gebraucht wird. */
  code?: string
}

/**
 * Jede Mail enthält beide Sprachen: Der Mailversand kennt die Sprache des
 * Spielers nicht.
 */
export const BilingualEmail = ({ de, en, href, code }: BilingualEmailProps) => (
  <Html lang="de" dir="ltr">
    <Head>
      <style>{darkModeCss}</style>
    </Head>
    <Preview>{`${de.title} / ${en.title}`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Part lang="de" letter={de} href={href} code={code} />
        <Hr style={{ margin: '30px 0' }} />
        <Part lang="en" letter={en} href={href} code={code} />
      </Container>
    </Body>
  </Html>
)

const Part = ({ lang, letter, href, code }: { lang: string; letter: Letter; href?: string; code?: string }) => (
  <Section lang={lang}>
    <Heading style={h1}>{letter.title}</Heading>
    {letter.paragraphs.map((paragraph, i) => (
      <Text key={i} style={text}>{paragraph}</Text>
    ))}
    {code && <Text style={codeStyle}>{code}</Text>}
    {href && letter.button && (
      <Button className="dm-btn" style={button} href={href}>{letter.button}</Button>
    )}
    <Text style={footer}>{letter.footer}</Text>
  </Section>
)

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }
const container = { padding: '20px 25px' }
const h1 = {
  fontSize: '22px',
  fontWeight: 'bold' as const,
  color: '#000000',
  margin: '0 0 20px',
}
const text = {
  fontSize: '14px',
  color: '#55575d',
  lineHeight: '1.5',
  margin: '0 0 25px',
}
const codeStyle = {
  fontFamily: 'Courier, monospace',
  fontSize: '22px',
  fontWeight: 'bold' as const,
  color: '#000000',
  margin: '0 0 30px',
}
const button = {
  backgroundColor: '#000000',
  color: '#ffffff',
  fontSize: '14px',
  border: '1px solid #000000',
  borderRadius: '8px',
  padding: '12px 20px',
  textDecoration: 'none',
}
const footer = { fontSize: '12px', color: '#999999', margin: '30px 0 0' }
// Rendered as a text child, which React may HTML-escape: keep this CSS free of >, &, and quotes.
const darkModeCss = `
  @media (prefers-color-scheme: dark) {
    .dm-btn { background-color: #ffffff !important; color: #000000 !important; }
  }
  [data-ogsc] .dm-btn { background-color: #ffffff !important; color: #000000 !important; }
  [data-ogsb] .dm-btn { background-color: #ffffff !important; color: #000000 !important; }
`
