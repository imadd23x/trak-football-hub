/**
 * TRAK-784 (Languages extra 1/2, Kostas 8 Dec): Trak's ready-made objectives read in each person's language, whichever
 * language the coach saved them in. Words a coach wrote show as written: nothing is machine-translated ("No AI").
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { objectiveKey, sameObjective, shownObjective } from '@/lib/objective-words'
import { addOwnObjective, libraryFor, togglePlayerObjective } from '@/lib/player-objectives'
import { SquadObjectives } from '@/components/player/ObjectivesLook'
import { GamePlanSection } from '@/components/player/GamePlanSection'
import type { SharedPlan } from '@/lib/games/share'
import english from '@/locales/en/objectives.json'
import greek from '@/locales/el/objectives.json'

afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

const OWN = 'Talk to the full back before every goal kick'
type Key = keyof typeof english

describe('TRAK-784: ready-made objectives in the reader\'s language', () => {
  it('shows each ready-made objective in the language showing, whichever language it was saved in', async () => {
    for (const key of Object.keys(english) as Key[]) {
      expect(shownObjective(english[key]), key).toBe(english[key])
      expect(shownObjective(greek[key]), key).toBe(english[key])
    }
    await showLanguage('el')
    for (const key of Object.keys(english) as Key[]) {
      expect(shownObjective(greek[key]), key).toBe(greek[key])
      expect(shownObjective(english[key]), key).toBe(greek[key])
    }
  })

  it('shows a coach\'s own words exactly as written, in either language', async () => {
    expect(shownObjective(OWN)).toBe(OWN)
    expect(shownObjective('')).toBe('')
    expect(shownObjective(null)).toBeNull()
    await showLanguage('el')
    expect(shownObjective(OWN)).toBe(OWN)
  })

  it('recognises saved words with extra spaces or in another case', () => {
    expect(objectiveKey('  stay   COMPACT ')).toBe('preset3Title')
    expect(objectiveKey(` ${greek.libAttacker5}`)).toBe('libAttacker5')
    expect(objectiveKey(OWN)).toBeNull()
  })

  it('gives no two objectives the same words, in any language', () => {
    const seen = new Map<string, string>()
    for (const [code, words] of [['en', english], ['el', greek]] as const) {
      for (const [key, text] of Object.entries(words)) {
        const plain = text.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
        expect(seen.get(plain) ?? key, `${code} ${key} reads like ${seen.get(plain)}`).toBe(key)
        seen.set(plain, key)
      }
    }
  })

  it('finds the season objective a player objective supports, saved in either language', async () => {
    // "Screens the back four" supports "Stay compact".
    const onEnglish = libraryFor('Midfielder', [{ id: 's1', title: greek.preset3Title }])
    expect(onEnglish.find(o => o.title === english.libMidfielder5)).toEqual({ title: english.libMidfielder5, seasonObjectiveId: 's1', supports: english.preset3Title })
    await showLanguage('el')
    const onGreek = libraryFor('Midfielder', [{ id: 's1', title: english.preset3Title }])
    expect(onGreek.find(o => o.title === greek.libMidfielder5)).toEqual({ title: greek.libMidfielder5, seasonObjectiveId: 's1', supports: greek.preset3Title })
  })

  it('treats one ready-made objective saved in two languages as the same one', () => {
    expect(sameObjective(english.libDefender3, greek.libDefender3)).toBe(true)
    expect(sameObjective(english.libDefender3, english.libDefender4)).toBe(false)
    expect(sameObjective(OWN, OWN.toUpperCase())).toBe(true)
    expect(sameObjective(OWN, english.libDefender3)).toBe(false)
    const picked = [{ title: english.libDefender3, source: 'library' as const, seasonObjectiveId: null }]
    // Tapping the Greek one unticks the one saved in English, rather than adding it twice.
    expect(togglePlayerObjective(picked, { title: greek.libDefender3, source: 'library', seasonObjectiveId: null })).toEqual({ picked: [], refused: false })
    // Typing a ready-made one in the other language adds no second copy.
    expect(addOwnObjective(picked, greek.libDefender3, [])).toEqual({ picked, refused: false })
  })

  it('reads in the player\'s language on their objectives and game plan', async () => {
    const squad = [{ id: 'a', place: 1, title: greek.preset0Title, looks_like: greek.preset0Looks }, { id: 'b', place: 2, title: OWN, looks_like: 'Every time' }]
    const plan = { role: 'starter', updated: false, player: { goals: [{ title: greek.preset1Title, looksLike: greek.preset1Looks }], job: '', note: '' } } as unknown as SharedPlan
    render(<><SquadObjectives objectives={squad} /><GamePlanSection plan={plan} as="player" coachName="Rami" childName="" /></>)
    expect(screen.getByText(english.preset0Title)).toBeInTheDocument()
    expect(screen.getByText(english.preset0Looks)).toBeInTheDocument()
    expect(screen.getByText(`1 · ${english.preset1Title}`)).toBeInTheDocument()
    expect(screen.getByText(english.preset1Looks)).toBeInTheDocument()
    expect(screen.getByText(OWN)).toBeInTheDocument()
    cleanup()

    await showLanguage('el')
    const saved = [{ ...squad[0], title: english.preset0Title, looks_like: english.preset0Looks }, squad[1]]
    render(<SquadObjectives objectives={saved} />)
    expect(screen.getByText(greek.preset0Title)).toBeInTheDocument()
    expect(screen.getByText(greek.preset0Looks)).toBeInTheDocument()
    expect(screen.getByText(OWN)).toBeInTheDocument()
  })
})
