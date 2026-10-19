#!/usr/bin/env node
// DoG v0.9 programmatic kernel: scan a skill for author-context residue.
// Usage: skill-context-scan.js <skillDir>
// Verdict: fail on absolute user paths, credential-like strings, or --no-verify.
// Pass otherwise, with warnings for TODO markers, install instructions, changelog/license sections,
// and unguarded destructive commands.

const { existsSync, readFileSync, readdirSync } = require('node:fs')
const { join, relative } = require('node:path')

const HARD_RULES = [
  { label: 'absolute user path', pattern: /\/Users\/[^\s)`"']+/g },
  { label: 'absolute home path', pattern: /\/home\/[^\s)`"']+/g },
  { label: 'absolute Windows path', pattern: /[A-Za-z]:\\[^\s)`"']+/g },
  { label: 'credential-like assignment', pattern: /(?:API[_-]?KEY|SECRET|PASSWORD|TOKEN)\s*[:=]\s*['"]?[A-Za-z0-9_-]{8,}/gi },
  { label: 'credential-like token', pattern: /(?:sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[A-Z0-9]{16})/g },
]

const WARN_RULES = [
  { label: 'safety bypass flag', pattern: /--no-verify\b/g },
  { label: 'unfinished marker', pattern: /\b(?:TODO|FIXME)\b/g },
  { label: 'install instruction', pattern: /\b(?:npm|pnpm|yarn)\s+(?:install|add)\b/g },
  { label: 'install instruction', pattern: /\b(?:pip|uv)\s+(?:install|add)\b/g },
  { label: 'install instruction', pattern: /\bbrew\s+install\b/g },
  { label: 'install instruction', pattern: /\bapt(?:-get)?\s+install\b/g },
  { label: 'changelog or license section', pattern: /^#{1,6}\s*(?:changelog|license)\b/gim },
  { label: 'unguarded destructive command', pattern: /\brm\s+-rf\b/g },
]

function markdownFiles(dir) {
  if (!existsSync(dir)) return []
  const found = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      found.push(...markdownFiles(full))
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      found.push(full)
    }
  }
  return found
}

function shannonEntropy(value) {
  const counts = new Map()
  for (const char of value) counts.set(char, (counts.get(char) || 0) + 1)
  let entropy = 0
  for (const count of counts.values()) {
    const probability = count / value.length
    entropy -= probability * Math.log2(probability)
  }
  return entropy
}

function scanFile(file, root) {
  const hard = []
  const warn = []
  const lines = readFileSync(file, 'utf8').split(/\r?\n/)
  const path = relative(root, file)
  lines.forEach((line, index) => {
    for (const rule of HARD_RULES) {
      rule.pattern.lastIndex = 0
      const match = rule.pattern.exec(line)
      if (match) hard.push({ file: path, line: index + 1, label: rule.label, match: match[0] })
    }
    for (const rule of WARN_RULES) {
      rule.pattern.lastIndex = 0
      const match = rule.pattern.exec(line)
      if (match) warn.push({ file: path, line: index + 1, label: rule.label, match: match[0] })
    }
    for (const token of line.match(/[A-Za-z0-9_-]{20,}/g) || []) {
      if (!/[A-Za-z]/.test(token) || !/[0-9]/.test(token)) continue
      const entropy = shannonEntropy(token)
      if (entropy >= 3.8) {
        hard.push({ file: path, line: index + 1, label: 'high-entropy token', match: `${token.slice(0, 12)}...` })
      }
    }
  })
  return { hard, warn }
}

function main() {
  const skillDir = process.argv[2]
  if (!skillDir) throw new Error('missing skill directory argument')

  const skillPath = join(skillDir, 'SKILL.md')
  const files = [
    ...(existsSync(skillPath) ? [skillPath] : []),
    ...markdownFiles(join(skillDir, 'references')),
  ]

  if (files.length === 0) {
    process.stdout.write(JSON.stringify({
      verdict: 'fail',
      evidence: { outcome: 'no SKILL.md or references markdown found', skillDir },
    }))
    return
  }

  const hard = []
  const warn = []
  for (const file of files) {
    const result = scanFile(file, skillDir)
    hard.push(...result.hard)
    warn.push(...result.warn)
  }

  const verdict = hard.length > 0 ? 'fail' : 'pass'
  process.stdout.write(JSON.stringify({
    verdict,
    evidence: hard.length > 0
      ? { outcome: 'author-context residue found', hard, warnings: warn }
      : { outcome: 'no author-context residue found', warnings: warn },
  }))
}

main()
