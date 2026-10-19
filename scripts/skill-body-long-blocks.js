#!/usr/bin/env node
// DoG v0.9 programmatic kernel: SKILL.md body has no example or table longer than 20 lines.
// Usage: skill-body-long-blocks.js <skillDir>

const { existsSync, readFileSync } = require('node:fs')
const { join } = require('node:path')

function main() {
  const skillDir = process.argv[2]
  if (!skillDir) throw new Error('missing skill directory argument')
  const skillPath = join(skillDir, 'SKILL.md')
  if (!existsSync(skillPath)) {
    process.stdout.write(JSON.stringify({ verdict: 'fail', evidence: { outcome: 'SKILL.md is missing' } }))
    return
  }

  const lines = readFileSync(skillPath, 'utf8').split(/\r?\n/)
  const violations = []
  let fenceStart = 0
  let inFence = false
  let tableStart = 0
  let tableLines = 0

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.startsWith('```')) {
      if (!inFence) {
        inFence = true
        fenceStart = index + 1
      } else {
        inFence = false
        const count = index - fenceStart
        if (count > 20) violations.push({ kind: 'fenced block', start: fenceStart, end: index, lines: count })
      }
      continue
    }
    if (inFence) continue

    if (/^\s*\|/.test(line)) {
      if (tableLines === 0) tableStart = index + 1
      tableLines += 1
    } else {
      if (tableLines > 20) violations.push({ kind: 'table', start: tableStart, end: index, lines: tableLines })
      tableLines = 0
    }
  }
  if (tableLines > 20) violations.push({ kind: 'table', start: tableStart, end: lines.length, lines: tableLines })

  process.stdout.write(JSON.stringify(
    violations.length === 0
      ? { verdict: 'pass', evidence: { outcome: 'no example or table in the body exceeds 20 lines' } }
      : { verdict: 'fail', evidence: { outcome: 'the body contains an example or table longer than 20 lines', violations } },
  ))
}

main()
