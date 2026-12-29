#!/usr/bin/env node
// TRAK-1004 (Play It Right, new look 13/15): report day offers the topics' practices as homework. The coach's and the
// player's screens name them without loading every topic, so this writes the little they show, from
// src/lib/library/curriculum.json, to src/lib/library/practices.json: each topic that may go to one player
// (homework "anyone") with who may see it and its practice's minutes and first step. Run it after the topics change:
// homework-practices-trak1004.test.tsx fails until the two match.
// TRAK-1006: practices.el.json has the same practices' names and first steps in Greek, from curriculum.el.json.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const OUT = resolve('src/lib/library/practices.json')
const { topics } = JSON.parse(readFileSync(resolve('src/lib/library/curriculum.json'), 'utf8'))
const practices = topics.flatMap(({ id, area, name, homework, minAge, keepersOnly, rounds }) => {
  const practice = rounds.find(round => round.type === 'do')
  return homework === 'anyone' && practice ? [{ id, area, name, minAge, keepersOnly, minutes: practice.minutes, step: practice.steps[0] }] : []
})
writeFileSync(OUT, `${JSON.stringify(practices, null, 1)}\n`)
console.log(`Wrote ${OUT}: ${practices.length} practices`)

const OUT_EL = resolve('src/lib/library/practices.el.json')
const greek = JSON.parse(readFileSync(resolve('src/lib/library/curriculum.el.json'), 'utf8'))
const words = Object.fromEntries(practices.map(({ id }) => {
  const practice = topics.find(topic => topic.id === id).rounds.find(round => round.type === 'do')
  return [id, { name: greek.topics[id].name, step: greek.rounds[practice.id].steps[0] }]
}))
writeFileSync(OUT_EL, `${JSON.stringify(words, null, 1)}\n`)
console.log(`Wrote ${OUT_EL}`)
