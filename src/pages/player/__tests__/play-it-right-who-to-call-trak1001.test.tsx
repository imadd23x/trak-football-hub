/**
 * TRAK-1001 (Play It Right, new content 6/12, index TRAK-995; DB19): Ask for help says who to call, the academy's
 * contact and a helpline, and a tap calls. Head knocks and Heat show the ambulance's number. With nothing on file, or
 * no signal, it says who to tell, and never an empty line. Opening Ask for help asks for nothing about what was played.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'

const ON_FILE = { contact_name: 'Eleni Markou', contact_phone: '+30 210 000 0001', helpline_name: 'Children’s Line', helpline_phone: '00001', emergency_phone: '999', ambulance_phone: '998' }
const NONE = { contact_name: null, contact_phone: null, helpline_name: null, helpline_phone: null, emergency_phone: '112', ambulance_phone: '112' }
const TELL = 'Tell an adult you trust: a parent, your coach or another grown-up.'

let n = 0
function open(id: string, contacts: typeof ON_FILE | typeof NONE | null | 'fails') {
  const me = { id: `player-1001-${++n}` }
  signInAs(me)
  /** What was asked of the played table, and every body sent. */
  const played: string[] = [], bodies: string[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Alexia Putellas' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1001', coach_user_id: 'coach-1001', age_group: 'U16', status: 'active' }]),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    contacts === 'fails'
      ? http.post(`${SUPABASE_URL}/rest/v1/rpc/my_help_contacts`, () => HttpResponse.json({ message: 'no' }, { status: 500 }))
      : rpc('my_help_contacts', () => contacts ? [contacts] : []),
    http.get(`${SUPABASE_URL}/rest/v1/play_it_right_played`, () => { played.push('GET'); return HttpResponse.json([]) }),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, async ({ request }) => {
      played.push('POST'); bodies.push(await request.text())
      return new HttpResponse(null, { status: 201 })
    }),
  )
  renderApp(`/player/development/play-it-right/topic/${id}`)
  return { played, bodies }
}
const heading = (name: string) => screen.findByRole('heading', { name, level: 2 }, { timeout: 8000 })
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const calls = async () => (await within(await screen.findByRole('region', { name: 'Who to call' })).findAllByRole('link'))
  .map(a => [a.textContent, a.getAttribute('href')])

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

describe('TRAK-1001: Ask for help says who to call', () => {
  it('the academy’s contact, the helpline and the emergency number, each a tap away, on every screen of it', async () => {
    const { played, bodies } = open('att17', ON_FILE)
    await heading('Ask for help')
    const all = [
      ['Call Eleni MarkouAt your academy+30 210 000 0001', 'tel:+302100000001'],
      ['Call Children’s LineHelpline00001', 'tel:00001'],
      ['Call Emergency number999', 'tel:999'],
    ]
    expect(await calls()).toEqual(all)
    expect(screen.getByText(TELL)).toBeInTheDocument()
    await press('Start')
    for (const name of ['Low for weeks', 'A secret', 'Do not tell anyone']) {
      await heading(name)
      expect(await calls()).toEqual(all)
      // Nothing to type or choose about what happened.
      expect(document.querySelector('article :is(input, textarea, select, [role="radio"], [role="checkbox"])')).toBeNull()
      await press('I know this')
    }
    await heading('Now try it')
    expect(await calls()).toEqual(all)
    await press('Done')
    await heading('Done')
    expect(await calls()).toEqual(all)
    // Not even that it was opened.
    expect(played).toEqual([])
    expect(bodies).toEqual([])
  }, 40_000)

  it('nothing on file: who to tell, the emergency number, and no empty line', async () => {
    open('att17', NONE)
    await heading('Ask for help')
    expect(await calls()).toEqual([['Call Emergency number112', 'tel:112']])
    expect(screen.getByText(TELL)).toBeInTheDocument()
  }, 30_000)

  it.each([['no academy', null], ['no answer', 'fails']] as const)('%s: who to tell, alone', async (_, contacts) => {
    open('att17', contacts)
    await heading('Ask for help')
    expect(screen.getByText(TELL)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Who to call' })).toBeNull()
    expect(document.querySelector('a[href^="tel:"]')).toBeNull()
  }, 30_000)
})

describe('TRAK-1001: the other safety topics', () => {
  it.each([['phy14', 'Head knocks'], ['phy15', 'Heat, sun and storms']])('%s shows the ambulance’s number, and is still saved', async (id, name) => {
    const { played } = open(id, ON_FILE)
    await heading(name)
    expect(await calls()).toEqual([['Call Emergency number998', 'tel:998']])
    expect(screen.queryByText(TELL)).toBeNull()
    expect(screen.queryByText('Eleni Markou')).toBeNull()
    await press('Start')
    await press('I know this')
    await waitFor(() => expect(played).toContain('POST'))
  }, 30_000)

  it('without a number there is no empty box, and any other topic has none', async () => {
    open('phy14', null)
    await heading('Head knocks')
    expect(screen.queryByRole('region', { name: 'Who to call' })).toBeNull()
    cleanup()
    open('tec05', ON_FILE)
    await heading('First touch')
    expect(document.querySelector('a[href^="tel:"]')).toBeNull()
  }, 30_000)
})
