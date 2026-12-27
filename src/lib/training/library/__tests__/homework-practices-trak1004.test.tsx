/**
 * TRAK-1004 (Play It Right, new look 13/15, index TRAK-1011): report day offers the topics' practices. Each band offers
 * its area's practices that may go to one player; homework given before keeps its own name and steps until it ends.
 * A player's practice opening its topic: src/pages/player/__tests__/homework-practice-topic-trak1004.test.tsx.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CURRICULUM from '@/lib/library/curriculum.json'
import PRACTICES_FILE from '@/lib/library/practices.json'
import EN from '@/locales/en/homework.json'
import { BandHomework } from '@/components/coach/season-plan/HomeworkParts'
import { HOMEWORK, drillName, homeworkFor, homeworkName } from '../homework'

const BANDS = { technical: 'tec', tactical: 'tac', physical: 'phy', attitude: 'att' } as const
/** Old enough for every topic, and a goalkeeper: offered all of them. */
const ANY = { age: 17, position: 'Goalkeeper' }
const topic = (id: string) => CURRICULUM.topics.find(t => t.id === id)!

afterEach(() => { cleanup(); localStorage.clear() })

describe('TRAK-1004: the practices report day offers', () => {
  it('practices.json is each topic that may go to one player, with its practice, as scripts/practices-data.mjs writes it', () => {
    const expected = CURRICULUM.topics.flatMap(({ id, area, name, homework, minAge, rounds, ...topic }) => {
      const practice = rounds.find(round => round.type === 'do')
      return homework === 'anyone' && practice ? [{ id, area, name, minAge, ...('keepersOnly' in topic && { keepersOnly: topic.keepersOnly }), minutes: practice.minutes, step: practice.steps![0] }] : []
    })
    expect(PRACTICES_FILE, 'the topics changed: run node scripts/practices-data.mjs').toEqual(expected)
  })

  it("each band offers its own area's practices, never one that goes to a whole squad only or to nobody", () => {
    for (const [band, area] of Object.entries(BANDS)) {
      const offered = homeworkFor(band as keyof typeof BANDS, ANY).map(p => p.id)
      expect(offered, band).toEqual(CURRICULUM.topics.filter(t => t.area === area && t.homework === 'anyone').map(t => t.id))
      for (const id of offered) expect(id).toMatch(/^[a-z0-9-]{1,60}$/)
    }
    const all = Object.keys(BANDS).flatMap(band => homeworkFor(band as keyof typeof BANDS, ANY).map(p => p.id))
    // Heading and Jockeying are never homework; Sleep and Team talk go to a whole squad only.
    for (const id of ['tec11', 'phy14', 'att17', 'phy08', 'att14']) expect(all, id).not.toContain(id)
    for (const old of HOMEWORK) expect(all, old.id).not.toContain(old.id)
  })

  it('a player is offered only what they may open: nothing above their age, and Goalkeeper hands and feet to a goalkeeper', () => {
    const ids = (age: number | null, position: string | null = 'Midfielder') => Object.keys(BANDS).flatMap(band => homeworkFor(band as keyof typeof BANDS, { age, position }).map(p => p.id))
    const above = (age: number) => CURRICULUM.topics.filter(t => t.minAge > age).map(t => t.id)
    for (const age of [9, 11]) {
      expect(ids(age).filter(id => above(age).includes(id)), `${age}`).toEqual([])
      for (const band of Object.keys(BANDS)) expect(homeworkFor(band as keyof typeof BANDS, { age, position: null }).length, `${band} at ${age}`).toBeGreaterThan(2)
    }
    expect(ids(9)).not.toContain('tac04')
    expect(ids(10)).toContain('tac04')
    // An age not on file is the youngest's.
    expect(ids(null)).toEqual(ids(8))
    expect(ids(17)).not.toContain('tec13')
    expect(ids(17, 'Goalkeeper')).toContain('tec13')
  })

  it('a draft with a drill no longer offered: its name shows, and the sheet opens with nothing selected', async () => {
    const user = userEvent.setup()
    render(<BandHomework band="technical" player={ANY} low pick={{ drill: 'wall-passes', per_week: 1 }} until="2027-01-20" onChange={vi.fn()} />)
    expect(screen.getByText(EN['wall-passes'].name)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Change/ }))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.queryByRole('radio', { checked: true })).toBeNull()
    expect(sheet.getByRole('button', { name: 'Set homework' })).toBeDisabled()
  })

  it('homework given before keeps its own name; a practice is named by its topic; an unknown id shows as it is', () => {
    expect(drillName('pir-match')).toBe(EN['pir-match'].name)
    expect(homeworkName({ drill: 'skipping' })).toBe(EN.skipping.name)
    expect(homeworkName({ drill: 'tec04' })).toBe(topic('tec04').name)
    expect(homeworkName({ drill: 'tec04', title: 'My own drill' })).toBe('My own drill')
    expect(drillName('retired-drill')).toBe('retired-drill')
  })

  it("the coach's sheet lists the band's practices, each with its minutes and first step, then their own", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<BandHomework band="tactical" player={ANY} low pick={undefined} until="2027-01-20" onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: 'Give homework for Tactical' }))
    const sheet = await screen.findByRole('dialog')
    const radios = within(sheet).getAllByRole('radio')
    expect(radios).toHaveLength(homeworkFor('tactical', ANY).length + 1)
    const look = topic('tac01')
    expect(within(sheet).getByRole('radio', { name: look.name })).toBeInTheDocument()
    expect(sheet).toHaveTextContent(look.rounds.find(r => r.type === 'do')!.steps![0])
    await user.click(within(sheet).getByRole('radio', { name: look.name }))
    await user.click(within(sheet).getByRole('button', { name: 'Set homework' }))
    expect(onChange).toHaveBeenCalledWith({ drill: 'tac01', per_week: 2 })
  })
})
