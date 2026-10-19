#!/usr/bin/env node
// DoG v0.9 programmatic kernel: check that a skill carries usable eval cases.
// Usage: skill-evals-present.js <skillDir>
// Verdict: fail if evals/evals.json is missing, unparsable, has fewer than two cases,
// or a case lacks a prompt or a non-empty assertion.

const { existsSync, readFileSync } = require('node:fs')
const { join } = require('node:path')

function emit(verdict, evidence) {
  process.stdout.write(JSON.stringify({ verdict, evidence }))
}

function assertionText(assertion) {
  if (typeof assertion === 'string') return assertion
  if (!assertion || typeof assertion !== 'object') return ''
  return assertion.text || assertion.name || assertion.description || ''
}

function main() {
  const skillDir = process.argv[2]
  if (!skillDir) throw new Error('missing skill directory argument')

  const file = join(skillDir, 'evals', 'evals.json')
  if (!existsSync(file)) {
    emit('fail', { outcome: 'evals/evals.json is missing', file })
    return
  }

  let data
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    emit('fail', { outcome: `evals/evals.json is not valid JSON: ${error.message}` })
    return
  }

  const evals = Array.isArray(data) ? data : Array.isArray(data.evals) ? data.evals : []
  const problems = []
  if (evals.length < 2) problems.push(`expected at least 2 evals, found ${evals.length}`)

  evals.forEach((evalCase, index) => {
    if (!evalCase || typeof evalCase.prompt !== 'string' || evalCase.prompt.trim() === '') {
      problems.push(`eval ${index} has no prompt`)
    }
    const assertions = Array.isArray(evalCase && evalCase.assertions) ? evalCase.assertions : []
    if (assertions.length === 0) {
      problems.push(`eval ${index} has no assertions`)
      return
    }
    assertions.forEach((assertion, assertionIndex) => {
      if (String(assertionText(assertion)).trim() === '') {
        problems.push(`eval ${index} assertion ${assertionIndex} has no text`)
      }
    })
  })

  if (problems.length > 0) {
    emit('fail', { outcome: problems.join('; '), count: evals.length })
    return
  }

  emit('pass', {
    outcome: 'eval cases and assertions are present',
    count: evals.length,
    ids: evals.map((evalCase) => evalCase.id),
  })
}

main()
