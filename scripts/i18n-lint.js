#!/usr/bin/env node

/**
 * i18n Lint - Detect German text in English builds
 * Scans source files for German characters and common German words.
 *
 * Comments are ignored. German text that was already hardcoded when this check
 * started to run is listed in i18n-german-baseline.json; anything new fails.
 * The list must only shrink. After moving text into the locale files run:
 *   node scripts/i18n-lint.js --update-baseline
 * Show every open line: node scripts/i18n-lint.js --all
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT = path.join(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'src');
const PUBLIC_LOCALES_DIR = path.join(__dirname, '../public/locales/en');

// German patterns to detect
const GERMAN_PATTERNS = [
  // German characters
  { pattern: /[äöüßÄÖÜ]/g, name: 'German characters (ä, ö, ü, ß)' },
  
  // Common German words (as whole words)
  { pattern: /\bund\b/gi, name: 'German word: und' },
  { pattern: /\boder\b/gi, name: 'German word: oder' },
  { pattern: /\bGewinn\b/g, name: 'German word: Gewinn' },
  { pattern: /\bUmsatz\b/g, name: 'German word: Umsatz' },
  { pattern: /\bPreis\b/g, name: 'German word: Preis' },
  { pattern: /\bVerfügbarkeit\b/g, name: 'German word: Verfügbarkeit' },
  { pattern: /\bQuartal\b/g, name: 'German word: Quartal' },
  { pattern: /\bKnappheit\b/g, name: 'German word: Knappheit' },
  { pattern: /\bTestbericht\b/g, name: 'German word: Testbericht' },
  { pattern: /\bFirma\b/g, name: 'German word: Firma' },
  { pattern: /\bUnternehmen\b/g, name: 'German word: Unternehmen' },
  { pattern: /\bEntwicklung\b/g, name: 'German word: Entwicklung' },
  { pattern: /\bMarkt\b/g, name: 'German word: Markt' },
  { pattern: /\bProdukt\b/g, name: 'German word: Produkt' },
  { pattern: /\bVerkauf\b/g, name: 'German word: Verkauf' },
];

const EXCLUDED_PATTERNS = [
  /node_modules/,
  /\.test\./,
  /\.spec\./,
  /i18n/,
  /LanguageContext/,
  /germanToEnglish/, // DE → EN translation table
  /locales/,
];

const BASELINE_FILE = path.join(__dirname, 'i18n-german-baseline.json');
const SHOW = process.argv.includes('--all') ? Infinity : 3;
let filesScanned = 0;
const findings = []; // German lines in source files: { file, line, content }
let issuesFound = []; // German text in the English locale files

/**
 * Check if file should be excluded
 */
function shouldExcludeFile(filePath) {
  return EXCLUDED_PATTERNS.some(pattern => pattern.test(filePath));
}

/**
 * Blank out comments but keep line breaks, so line numbers stay correct.
 * Comments may be written in German; only text that can reach the player counts.
 */
function stripComments(source) {
  let out = '';
  let quote = null; // open string delimiter: ' " or `
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    const next = source[i + 1];
    if (quote) {
      if (c === '\\') {
        out += c + (next ?? '');
        i += 2;
        continue;
      }
      // Quotes in JSX text (don't) never close: a line break ends ' and ".
      if (c === quote || (c === '\n' && quote !== '`')) quote = null;
    } else if (c === '/' && next === '/' && source[i - 1] !== ':') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    } else if (c === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      const stop = end === -1 ? source.length : end + 2;
      out += source.slice(i, stop).replace(/[^\n]/g, '');
      i = stop;
      continue;
    } else if (c === '"' || c === "'" || c === '`') {
      quote = c;
    }
    out += c;
    i++;
  }
  return out;
}

/**
 * Scan file for German text
 */
function scanFile(filePath) {
  if (shouldExcludeFile(filePath)) return;

  const lines = stripComments(fs.readFileSync(filePath, 'utf-8')).split('\n');
  const file = path.relative(ROOT, filePath).split(path.sep).join('/');
  filesScanned++;

  lines.forEach((line, index) => {
    if (GERMAN_PATTERNS.some(({ pattern }) => line.search(pattern) !== -1)) {
      findings.push({ file, line: index + 1, content: line.trim() });
    }
  });
}

/**
 * Recursively scan directory
 */
function scanDirectory(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    
    if (entry.isDirectory()) {
      if (!shouldExcludeFile(fullPath)) {
        scanDirectory(fullPath);
      }
    } else if (entry.isFile() && /\.(tsx?|jsx?)$/.test(entry.name)) {
      scanFile(fullPath);
    }
  }
}

/**
 * Scan English translation files specifically
 */
function scanEnglishTranslations() {
  console.log('\n🔍 Scanning English translation files...');
  
  if (!fs.existsSync(PUBLIC_LOCALES_DIR)) {
    console.log('  ⚠️  No English translations found');
    return;
  }

  const files = fs.readdirSync(PUBLIC_LOCALES_DIR);
  
  for (const file of files) {
    if (file.endsWith('.json')) {
      const filePath = path.join(PUBLIC_LOCALES_DIR, file);
      try {
        const content = fs.readFileSync(filePath, 'utf-8');
        const json = JSON.parse(content);
        const jsonString = JSON.stringify(json, null, 2);
        
        for (const { pattern, name } of GERMAN_PATTERNS) {
          const matches = jsonString.match(pattern);
          if (matches) {
            issuesFound.push({
              file: `public/locales/en/${file}`,
              pattern: name,
              count: matches.length
            });
          }
        }
      } catch (error) {
        console.error(`  ❌ Error reading ${file}: ${error.message}`);
        issuesFound.push({ file: `public/locales/en/${file}`, pattern: 'unreadable file', count: 1 });
      }
    }
  }
}

/**
 * Main execution
 */
console.log('🔍 i18n Lint - German Text Detection');
console.log('='.repeat(50));
console.log('Scanning for German text in source files...\n');

scanDirectory(SRC_DIR);
scanEnglishTranslations();

/** Group source findings as { file: [text, …] } — text, not line numbers, so moved code still matches. */
function toBaseline() {
  const byFile = {};
  for (const { file, content } of findings) (byFile[file] ??= []).push(content);
  return Object.fromEntries(Object.entries(byFile).sort(([a], [b]) => (a < b ? -1 : 1)));
}

if (process.argv.includes('--update-baseline')) {
  fs.writeFileSync(BASELINE_FILE, JSON.stringify(toBaseline(), null, 2) + '\n');
  console.log(`\n📝 Baseline written: ${findings.length} lines`);
}

// Every baseline entry covers exactly one occurrence.
const remaining = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf-8'));
const added = findings.filter(({ file, content }) => {
  const at = remaining[file]?.indexOf(content) ?? -1;
  if (at !== -1) remaining[file].splice(at, 1);
  return at === -1;
});
const resolved = Object.values(remaining).flat().length;

function printByFile(items) {
  const byFile = {};
  for (const item of items) (byFile[item.file] ??= []).push(item);
  for (const [file, list] of Object.entries(byFile)) {
    console.log(`\n📄 ${file} (${list.length})`);
    list.slice(0, SHOW).forEach(({ line, content }) => console.log(`     Line ${line}: ${content.substring(0, 80)}`));
    if (list.length > SHOW) console.log(`     ... and ${list.length - SHOW} more`);
  }
}

console.log(`\n📊 Scan Results`);
console.log('='.repeat(50));
console.log(`Files scanned: ${filesScanned}`);
console.log(`Known hardcoded German lines still to translate: ${findings.length - added.length}`);
if (resolved > 0) {
  console.log(`Baseline entries no longer found: ${resolved} — run with --update-baseline to drop them`);
}
if (process.argv.includes('--all')) printByFile(findings);

if (added.length > 0 || issuesFound.length > 0) {
  console.log(`\n❌ New German text detected: ${added.length} source lines, ${issuesFound.length} issues in English locales`);
  printByFile(added);
  issuesFound.forEach(({ file, pattern, count }) => console.log(`\n📄 ${file}\n     ${pattern} (${count}×)`));
  console.log('\n💡 Tip: Replace hardcoded German text with t() translation calls');
  process.exit(1);
}
console.log('\n✅ No new German text.');
