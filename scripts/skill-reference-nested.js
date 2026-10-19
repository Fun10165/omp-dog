#!/usr/bin/env node
// DoG v0.9 programmatic kernel: reference files do not link to other local files.
// Usage: skill-reference-nested.js <skillDir>

const { existsSync, readFileSync, readdirSync } = require('node:fs')
const { dirname, join, relative, resolve } = require('node:path')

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

  const violations = []
  for (const file of markdownFiles(join(skillDir, 'references'))) {
    for (const link of localLinks(readFileSync(file, 'utf8'))) {
      violations.push({
        file: relative(skillDir, file),
        link,
        target: relative(skillDir, resolve(dirname(file), link)),
      })
    }
  }

  process.stdout.write(JSON.stringify(
    violations.length === 0
      ? { verdict: 'pass', evidence: { outcome: 'reference files do not link to other local files' } }
      : { verdict: 'fail', evidence: { outcome: 'reference files link to other local files', violations } },
  ))
}

main()
