/**
 * TRAK-790 (Play It Right in Greek 4/4, index TRAK-786): Off the field's 30 moments and the six stories for ages 17–20
 * in Greek, on both pages, after Commitment (TRAK-787), Behaviour and attitude and Sportsmanship (TRAK-788) and
 * Training conduct and Match day (TRAK-789). With this step Play It Right is all in Greek for Greek readers. Written once
 * and shipped with Trak, nothing translated while someone reads. English stays word for word.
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
import content from '@/lib/library/play-it-right.json'
import greek from '@/lib/library/play-it-right.el.json'

interface Story {
  title: string
  scene: string
  steps: string[]
  why: { you: string; club: string; game: string }
  tip: string
  qs: { q: string; opts: string[]; fb: string[]; reflect: string }[]
}
const G = greek as unknown as {
  code: Record<string, { name: string; line: string }>
  moments: Record<string, Omit<Moment, 'id' | 'sec' | 'wk' | 'type'>>
  senior: { stepsLabel: string[]; tipLabel: string; pillars: Record<string, Story> }
}
/** The six stories in English, as the page has them. */
const EN = (content as unknown as { senior: { pillars: Record<string, Story> } }).senior.pillars
const root = resolve(__dirname, '../../..')
/** This step's part. */
const STEP = MOMENTS.filter(m => m.sec === 'off')
const texts = (v: unknown): string[] => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(texts) : []
/** Words in Latin letters, accents included (Tomás). */
const LATIN = /\p{Script=Latin}+/gu
/** A moment's words: what the Greek gives in its place. */
const wordsOf = ({ id: _id, sec: _sec, wk: _wk, type: _type, ...words }: Moment) => words
/** The same fields, lists of the same length, a caption where the English has one: only the words differ. */
const shape = (v: unknown): unknown => Array.isArray(v) ? v.map(shape)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v
/** The names in this step (the players, the stories' people, YouTube and Instagram): they stay as the English writes them. */
const NAMES = new Set([...STEP.map(m => G.moments[m.id]), ...Object.values(G.senior.pillars)].flatMap(v => texts(v).join(' ').match(LATIN) ?? []))

describe('TRAK-790: the Greek', () => {
  it('has every moment of all six parts: Play It Right is all in Greek', () => {
    expect(STEP).toHaveLength(30)
    expect(Object.keys(G.moments).sort()).toEqual(MOMENTS.map(m => m.id).sort())
  })

  it('makes each of the 30 moments just as its English is, o1\'s follow-up too', () => {
    for (const m of STEP) expect(shape(G.moments[m.id]), m.id).toEqual(shape(wordsOf(m)))
    expect(G.moments.o1.next?.opts).toHaveLength(3)
  })

  it('is Greek, keeps the names as the English writes them, and has no < or & (the old page puts some in as HTML)', () => {
    for (const m of STEP) {
      const said = texts(G.moments[m.id]).join(' ')
      expect(said, m.id).toMatch(/\p{Script=Greek}/u)
      expect(said, m.id).not.toMatch(/[<&]/)
      const english = new Set(texts(wordsOf(m)).join(' ').match(LATIN))
      for (const word of new Set(said.match(LATIN))) expect(/^\p{Lu}/u.test(word) && english.has(word), `${m.id}: ${word}`).toBe(true)
    }
    expect(NAMES).toContain('Amara')
    expect(NAMES).toContain('YouTube')
  })

  it('tells all six stories for ages 17–20, each made just as its English is', () => {
    expect(Object.keys(G.senior.pillars).sort()).toEqual(PARTS.map(p => p.id).sort())
    for (const part of PARTS) {
      const g = G.senior.pillars[part.id]
      const e = EN[part.id]
      expect(shape(g), part.id).toEqual(shape(e))
      for (const said of texts(g)) expect(said, part.id).toMatch(/\p{Script=Greek}/u)
      expect(texts(g).join(' '), part.id).not.toMatch(/[<&]/)
      const english = new Set(texts(e).join(' ').match(LATIN))
      for (const word of new Set(texts(g).join(' ').match(LATIN))) expect(/^\p{Lu}/u.test(word) && english.has(word), `${part.id}: ${word}`).toBe(true)
      // The page writes "Better: <the best option>. <why>", so no option ends in a full stop.
      for (const q of g.qs) for (const o of q.opts) expect(o, part.id).not.toMatch(/[.;]$/)
    }
    expect(NAMES).toContain('Kofi')
    expect(NAMES).toContain('Instagram')
  })
})

describe('TRAK-790: the old page in Greek', () => {
  // jsdom (vitest's DOM) ships without type declarations; load it untyped to run the real page in a window of its own.
  const { JSDOM, VirtualConsole } = createRequire(import.meta.url)('jsdom')
  const html = readFileSync(resolve(root, 'public/trainings/play-it-right.html'), 'utf8')
  const copy = readFileSync(resolve(root, 'public/trainings/play-it-right.el.json'), 'utf8')
  // The names stay as written, with their badges' initials; so do Play It Right and the club's name.
  const KEEP = new Set([...NAMES, ...[...NAMES].map(name => speaker(name).initials), 'Play', 'It', 'Right', 'Desert', 'Thistle', 'FC'])

  /** The old page, in Greek, in a window of its own. */
  async function open() {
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
    return { doc, errors, click, english }
  }

  it('weeks 6, 12 and 18: all 30 moments answered, o1\'s follow-up too, and no English left', async () => {
    const { doc, errors, click, english } = await open()
    let answered = 0
    for (const week of [6, 12, 18]) {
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
    expect(answered).toBe(30)
    expect(errors).toEqual([])
  }, 20_000)

  it('Ages 17–20: all six stories and their 18 decisions in Greek, and no English left', async () => {
    const { doc, errors, click, english } = await open()
    click('tab-senior')
    let decided = 0
    for (const part of PARTS) {
      click(`chip-senior-${part.id}`)
      const g = G.senior.pillars[part.id]
      const story = doc.querySelector('.example')!
      expect(story.querySelector('h3')?.textContent).toBe(g.title)
      for (const said of [g.scene, ...g.steps, g.why.you, g.why.club, g.why.game, g.tip]) expect(story.textContent).toContain(said)
      g.qs.forEach((q, i) => {
        // Not the best call: its answer, the better one and the question to think about.
        click(`sopt-${part.id}-${i}-1`); decided++
        const box = doc.querySelectorAll('.sq')[i]
        for (const said of [q.q, q.fb[1], q.opts[0], q.fb[0], q.reflect]) expect(box.textContent).toContain(said)
      })
      expect(english(), part.id).toEqual([])
    }
    expect(decided).toBe(18)
    expect(errors).toEqual([])
  }, 20_000)
})

let n = 0
function player() {
  const me = { id: `player-790-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Gavi Páez' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-790', coach_user_id: 'coach-790', age_group: 'U16', status: 'active' }]),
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

describe('TRAK-790: in Trak, in Greek', () => {
  afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE); localStorage.clear() })

  it('Development › Play It Right: the Off the field row opens its first moment, and its answer, in Greek', async () => {
    await showLanguage('el')
    const user = userEvent.setup()
    player()
    renderApp('/player/development/play-it-right')
    const part = PARTS.find(p => p.id === 'off')!
    await user.click(await screen.findByRole('link', { name: new RegExp(G.code.off.name) }, { timeout: 8000 }))
    const [first] = partCalls(part)
    const g = G.moments[first.id]
    const moment = await screen.findByRole('article', { name: g.title })
    expect(moment).toHaveTextContent(`${G.code.off.name} · Στιγμή αγώνα`)
    const calls = within(screen.getByRole('list', { name: g.q })).getAllByRole('button')
    expect(calls.map(b => b.textContent)).toEqual(shownOrder(first.id, g.opts.length).map(i => g.opts[i]))

    await user.click(screen.getByRole('button', { name: g.opts[1] }))
    expect(screen.getByText(g.fb[0])).toBeInTheDocument()
    expect(screen.getByText(g.fb[1])).toBeInTheDocument()
    expect(screen.getByText(g.coach)).toBeInTheDocument()
    expect(screen.getByText(g.why.you)).toBeInTheDocument()
    expect(screen.getByText(g.tip)).toBeInTheDocument()
  }, 20_000)
})
