#!/usr/bin/env node
// DoG v0.9 programmatic kernel: every file under references/ is linked directly from SKILL.md.
// Usage: skill-reference-direct.js <skillDir>

const { existsSync, readFileSync, readdirSync } = require('node:fs')
const { join, relative } = require('node:path')

function markdownFiles(dir) {
  if (!existsSync(dir)) return []
  const found = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...markdownFiles(full))
    else if (entry.isFile() && entry.name.endsWith('.md')) found.push(full)
  }
  return found
}

function localLinks(text) {
  return [...text.matchAll(/\]\(([^)]+)\)/g)]
    .map((match) => match[1])
    .filter((link) => !/^(https?:|mailto:|#)/.test(link))
    .map((link) => link.split('#')[0].split('?')[0])
    .filter(Boolean)
}

function main() {
  const skillDir = process.argv[2]
  if (!skillDir) throw new Error('missing skill directory argument')
  const skillPath = join(skillDir, 'SKILL.md')
  if (!existsSync(skillPath)) {
    process.stdout.write(JSON.stringify({ verdict: 'fail', evidence: { outcome: 'SKILL.md is missing' } }))
    return
  }

  const direct = new Set(localLinks(readFileSync(skillPath, 'utf8')).map((link) => link.replace(/^\.\//, '')))
  const references = markdownFiles(join(skillDir, 'references')).map((file) => relative(skillDir, file))
  const missing = references.filter((reference) => !direct.has(reference))

  process.stdout.write(JSON.stringify(
    missing.length === 0
      ? { verdict: 'pass', evidence: { outcome: 'every reference file is linked directly from SKILL.md', references } }
      : { verdict: 'fail', evidence: { outcome: 'reference files missing a direct link from SKILL.md', missing, references } },
  ))
}

main()
