/**
 * TRAK-789 (Play It Right in Greek 3/4, index TRAK-786): Training conduct's and Match day's 60 moments in Greek, on both
 * pages, as Commitment's are since TRAK-787 and Behaviour and attitude's and Sportsmanship's since TRAK-788. Written once
 * and shipped with Trak, nothing translated while someone reads. English stays word for word; Off the field and the
 * senior stories wait for step 4.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../tests/support/render-app'
import { signInAs } from '../../../tests/support/session'
import { server } from '../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../tests/msw/supabase'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { MOMENTS, PARTS, shownOrder, speaker, type Moment } from '@/lib/library/play-it-right'
import { partCalls } from '@/lib/play-it-right-player'
import greek from '@/lib/library/play-it-right.el.json'

const G = greek as unknown as {
  code: Record<string, { name: string; line: string }>
  moments: Record<string, Omit<Moment, 'id' | 'sec' | 'wk' | 'type'>>
}
const root = resolve(__dirname, '../../..')
/** This step's two parts, and every part in Greek so far. */
const STEP = MOMENTS.filter(m => m.sec === 'train' || m.sec === 'match')
const DONE = new Set(['commit', 'attitude', 'sport', 'train', 'match'])
const texts = (v: unknown): string[] => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(texts) : []
/** Words in Latin letters, accents included (Tomás). */
const LATIN = /\p{Script=Latin}+/gu
/** A moment's words: what the Greek gives in its place. */
const wordsOf = ({ id: _id, sec: _sec, wk: _wk, type: _type, ...words }: Moment) => words
/** The players' names in this step, GPS and the C of 33°C: they stay as the English writes them. */
const NAMES = new Set(STEP.flatMap(m => texts(G.moments[m.id]).join(' ').match(LATIN) ?? []))

describe('TRAK-789: the Greek', () => {
  it('has the first five parts: Training conduct and Match day join the three before them', () => {
    expect(STEP).toHaveLength(60)
    // Step 4 (TRAK-790) adds Off the field; each step's test checks its own.
    expect(Object.keys(G.moments)).toEqual(expect.arrayContaining(MOMENTS.filter(m => DONE.has(m.sec)).map(m => m.id)))
  })

  it('makes each of the 60 moments just as its English is, the two follow-ups too', () => {
    // The same fields, lists of the same length, a caption where the English has one: only the words differ.
    const shape = (v: unknown): unknown => Array.isArray(v) ? v.map(shape)
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v
    for (const m of STEP) expect(shape(G.moments[m.id]), m.id).toEqual(shape(wordsOf(m)))
    expect(G.moments.t1.next?.opts).toHaveLength(3)
    expect(G.moments.m3.next?.opts).toHaveLength(3)
  })

  it('is Greek, keeps the names as the English writes them, and has no < or & (the old page puts some in as HTML)', () => {
    for (const m of STEP) {
      const said = texts(G.moments[m.id]).join(' ')
      expect(said, m.id).toMatch(/\p{Script=Greek}/u)
      expect(said, m.id).not.toMatch(/[<&]/)
      const english = new Set(texts(wordsOf(m)).join(' ').match(LATIN))
      for (const word of new Set(said.match(LATIN))) expect(/^\p{Lu}/u.test(word) && english.has(word), `${m.id}: ${word}`).toBe(true)
    }
    expect(NAMES).toContain('Jayden')
    expect(NAMES).toContain('GPS')
  })
})

describe('TRAK-789: the old page in Greek', () => {
  // jsdom (vitest's DOM) ships without type declarations; load it untyped to run the real page in a window of its own.
  const { JSDOM, VirtualConsole } = createRequire(import.meta.url)('jsdom')
  const html = readFileSync(resolve(root, 'public/trainings/play-it-right.html'), 'utf8')
  const copy = readFileSync(resolve(root, 'public/trainings/play-it-right.el.json'), 'utf8')
  // The names stay as written, with their badges' initials; so do Play It Right and the club's name.
  const KEEP = new Set([...NAMES, ...[...NAMES].map(name => speaker(name).initials), 'Play', 'It', 'Right', 'Desert', 'Thistle', 'FC'])

  it('weeks 4, 5, 10, 11, 16 and 17: all 60 moments answered, t1\'s and m3\'s follow-ups too, and no English left', async () => {
    const errors: unknown[] = []
    const virtualConsole = new VirtualConsole()
    virtualConsole.on('jsdomError', (e: unknown) => errors.push(e))
    const dom = new JSDOM(html, {
      url: 'http://localhost/trainings/play-it-right.html?lang=el',
      runScripts: 'dangerously',
      virtualConsole,
      beforeParse(window: { scrollTo: () => void; fetch: (url: string) => Promise<unknown>; HTMLElement: { prototype: { scrollIntoView: () => void } } }) {
        window.scrollTo = () => {}  // jsdom does not implement scrolling
        window.HTMLElement.prototype.scrollIntoView = () => {}
        window.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(copy)) })
      },
    })
    const doc = dom.window.document as Document
    const click = (id: string) => (doc.getElementById(id) as HTMLElement).click()
    const app = () => doc.getElementById('app')!
    /** The Latin words on show, text by text and in labels, names aside. */
    function english() {
      const shown: string[] = []
      const walk = doc.createTreeWalker(app(), 4 /* text */)
      for (let t = walk.nextNode(); t; t = walk.nextNode()) shown.push(t.nodeValue ?? '')
      app().querySelectorAll('[aria-label],[placeholder]').forEach(e => shown.push(e.getAttribute('aria-label') ?? '', e.getAttribute('placeholder') ?? ''))
      return [...new Set(shown.join(' ').match(LATIN))].filter(w => !KEEP.has(w))
    }
    await vi.waitFor(() => expect(doc.getElementById('view')!.childElementCount).toBeGreaterThan(0))

    let answered = 0
    for (const week of [4, 5, 10, 11, 16, 17]) {
      click(`week-${week}`)
      const ids = [...doc.querySelectorAll('.drop')].map(b => b.id.slice('drop-'.length))
      expect(ids.map(id => MOMENTS.find(m => m.id === id)!.wk), `week ${week}`).toEqual(ids.map(() => week))
      for (const id of ids) {
        const m = MOMENTS.find(x => x.id === id)!
        const g = G.moments[id]
        click(`drop-${id}`)
        expect(doc.querySelector('#scen h2')?.textContent).toBe(g.title)
        // Not the best call, made with some certainty; a rank moment ranked second, first, third.
        if (m.type === 'rank') { click(`opt-${id}-1`); click(`opt-${id}-0`); click(`opt-${id}-2`) } else click(`opt-${id}-1`)
        click(`conf-${id}-${answered % 3}`); click(`lock-${id}`); answered++
        const scen = doc.getElementById('scen')!
        expect(scen.textContent).toContain(g.coach)
        expect(scen.textContent).toContain(g.why.club)
        expect(scen.textContent).toContain(g.tip)
        if (m.next) {
          click(`next-${id}-2`)
          expect(doc.getElementById('scen')!.textContent).toContain(g.next!.fb[2])
        }
        expect(english(), id).toEqual([])
      }
    }
    expect(answered).toBe(60)
    expect(errors).toEqual([])
  }, 20_000)
})

let n = 0
function player() {
  const me = { id: `player-789-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Gavi Páez' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-789', coach_user_id: 'coach-789', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('my_session_is_live', () => true),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'player_look'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
}

describe('TRAK-789: in Trak, in Greek', () => {
  afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE); localStorage.clear() })

  for (const id of ['train', 'match']) {
    it(`Development › Play It Right: the ${id} row opens its first moment, and its answer, in Greek`, async () => {
      await showLanguage('el')
      const user = userEvent.setup()
      player()
      renderApp('/player/development/play-it-right')
      const part = PARTS.find(p => p.id === id)!
      await user.click(await screen.findByRole('link', { name: new RegExp(G.code[id].name) }, { timeout: 8000 }))
      const [first] = partCalls(part)
      const g = G.moments[first.id]
      const moment = await screen.findByRole('article', { name: g.title })
      expect(moment).toHaveTextContent(`${G.code[id].name} · Στιγμή αγώνα`)
      const calls = within(screen.getByRole('list', { name: g.q })).getAllByRole('button')
      expect(calls.map(b => b.textContent)).toEqual(shownOrder(first.id, g.opts.length).map(i => g.opts[i]))

      await user.click(screen.getByRole('button', { name: g.opts[1] }))
      expect(screen.getByText(g.fb[0])).toBeInTheDocument()
      expect(screen.getByText(g.fb[1])).toBeInTheDocument()
      expect(screen.getByText(g.coach)).toBeInTheDocument()
      expect(screen.getByText(g.why.you)).toBeInTheDocument()
      expect(screen.getByText(g.tip)).toBeInTheDocument()
    }, 20_000)
  }
})
