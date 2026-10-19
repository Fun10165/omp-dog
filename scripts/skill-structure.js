#!/usr/bin/env node
// DoG v0.9 programmatic kernel: skill structure check.
// Usage: skill-structure.js <skillDir>
// Verdict: fail on missing SKILL.md, missing/invalid frontmatter, or description over 1024 chars.
// Pass otherwise, with warnings for guideline issues (body length, name-as-H1, broken or deep references).

const { existsSync, readFileSync, statSync } = require('node:fs')
const { join, resolve, sep } = require('node:path')

function emit(verdict, evidence) {
  process.stdout.write(JSON.stringify({ verdict, evidence }))
}

function parseFrontmatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!match) return null
  const data = {}
  let key = null
  let buffer = []
  const flush = () => {
    if (key) data[key] = buffer.join('\n').trim()
  }
  for (const line of match[1].split(/\r?\n/)) {
    const field = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (field) {
      flush()
      key = field[1]
      buffer = [field[2]]
      continue
    }
    if (key && /^\s+/.test(line)) {
      buffer.push(line.trim())
      continue
    }
    if (line.trim() === '') {
      if (key) buffer.push('')
      continue
    }
    flush()
    key = null
    buffer = []
  }
  flush()
  for (const [name, value] of Object.entries(data)) {
    data[name] = value
      .replace(/^[>|][+-]?\s*/, '')
      .replace(/^["']|["']$/g, '')
      .trim()
  }
  return { data, bodyStart: match[0].length }
}

function localLinks(text) {
  return [...text.matchAll(/\]\(([^)]+)\)/g)]
    .map((match) => match[1])
    .filter((link) => !/^(https?:|mailto:|#)/.test(link))
    .map((link) => link.split('#')[0].split('?')[0])
    .filter(Boolean)
}

function referencedPaths(text) {
  const codePaths = [...text.matchAll(/`([^`\n]+)`/g)]
    .map((match) => match[1].trim())
    .filter((path) => /^(?:references|scripts|assets)\//.test(path))
    .filter((path) => !path.includes('*'))
  return [...new Set([...localLinks(text), ...codePaths])]
}

function referenceNotes(text, links) {
  const lines = text.split(/\r?\n/)
  const warnings = []
  for (const link of links) {
    const index = lines.findIndex((line) => line.includes(link))
    if (index === -1) continue
    const context = [lines[index - 1], lines[index], lines[index + 1]].filter(Boolean).join(' ')
    const hasPurpose = /用途|用于|提供|包含|purpose|provides|contains/i.test(context)
    const hasTiming = /读取|何时|当.{0,12}时|use when|read when|when to read/i.test(context)
    if (!hasPurpose || !hasTiming) {
      warnings.push(`reference ${link} lacks a purpose or read-timing note`)
    }
  }
  return warnings
}

function main() {
  const skillDir = process.argv[2]
  if (!skillDir) throw new Error('missing skill directory argument')
  const skillPath = join(skillDir, 'SKILL.md')
  if (!existsSync(skillPath)) {
    emit('fail', { outcome: 'SKILL.md is missing', skillDir })
    return
  }

  const text = readFileSync(skillPath, 'utf8')
  const frontmatter = parseFrontmatter(text)
  if (!frontmatter) {
    emit('fail', { outcome: 'SKILL.md has no YAML frontmatter' })
    return
  }

  const name = frontmatter.data.name || ''
  const description = frontmatter.data.description || ''
  const body = text.slice(frontmatter.bodyStart)
  const bodyLines = body.split(/\r?\n/).length
  const hard = []
  const warnings = []

  if (!name) hard.push('frontmatter.name is missing')
  if (!description) hard.push('frontmatter.description is missing')
  if (description.length > 1024) {
    hard.push(`description is ${description.length} characters, over the 1024 limit`)
  }
  if (bodyLines > 500) {
    warnings.push(`body is ${bodyLines} lines, over the 500-line guideline`)
  }

  const heading = body.match(/^#\s+(.+)$/m)
  if (heading && name && heading[1].trim().toLowerCase() === name.trim().toLowerCase()) {
    warnings.push('body repeats the skill name as an H1 heading')
  }

  const root = resolve(skillDir)
  const references = []
  for (const link of referencedPaths(text)) {
    const target = resolve(root, link)
    if (target !== root && !target.startsWith(root + sep)) {
      warnings.push(`reference escapes the skill directory: ${link}`)
      continue
    }
    if (!existsSync(target)) {
      warnings.push(`reference does not exist: ${link}`)
      continue
    }
    references.push(link)
    if (statSync(target).isFile() && target.endsWith('.md')) {
      const nested = localLinks(readFileSync(target, 'utf8'))
      if (nested.length > 0) {
        warnings.push(`reference file ${link} links to another local file; keep references one level deep`)
      }
    }
  }
  warnings.push(...referenceNotes(text, references))

  if (hard.length > 0) {
    emit('fail', {
      outcome: hard.join('; '),
      name,
      descriptionLength: description.length,
      bodyLines,
      warnings,
    })
    return
  }

  emit('pass', {
    outcome: 'SKILL.md structure is valid',
    name,
    descriptionLength: description.length,
    bodyLines,
    references,
    warnings,
  })
}

main()
