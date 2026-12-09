/**
 * TRAK-787 (Play It Right in Greek 1/4, index TRAK-786): the code's six part names, all 30 Commitment moments and the
 * page's own words in Greek, on both pages: the old page (Trainings › Play It Right, told ?lang=el) and Development ›
 * Play It Right. Written once and shipped with Trak, nothing translated while someone reads. English stays word for
 * word; the parts not done yet stay English until their step. Test people are footballers; names stay as written.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../tests/support/render-app'
import { signInAs } from '../../../tests/support/session'
import { server } from '../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../tests/msw/supabase'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { MOMENTS, PARTS, shownOrder, speaker, type Moment } from '@/lib/library/play-it-right'
import { partCalls, weekCalls } from '@/lib/play-it-right-player'
import greek from '@/lib/library/play-it-right.el.json'

const G = greek as unknown as {
  code: Record<string, { name: string; line: string }>
  moments: Record<string, Omit<Moment, 'id' | 'sec' | 'wk' | 'type'>>
  senior: { stepsLabel: string[]; tipLabel: string; pillars: Record<string, unknown> }
  page: { words: Record<string, string>; notes: string }
}
const root = resolve(__dirname, '../../..')
const html = readFileSync(resolve(root, 'public/trainings/play-it-right.html'), 'utf8')
const COMMIT = MOMENTS.filter(m => m.sec === 'commit')
/** The players' names in Commitment: they stay as written. */
const NAMES = new Set(COMMIT.flatMap(m => m.panels.flatMap(p => ('who' in p && /^[A-Za-z]+$/.test(p.who) ? [p.who] : []))))

describe('TRAK-787: the Greek', () => {
  it('is the same Greek on both pages (after a change: node scripts/play-it-right-data.mjs)', () => {
    expect(JSON.parse(readFileSync(resolve(root, 'public/trainings/play-it-right.el.json'), 'utf8'))).toEqual(greek)
  })

  it('has the six parts and all 30 Commitment moments, each just as its English is made', () => {
    expect(Object.keys(G.code).sort()).toEqual(PARTS.map(p => p.id).sort())
    expect(COMMIT).toHaveLength(30)
    // Later steps add their parts (TRAK-788 on); each step's test checks its own.
    expect(Object.keys(G.moments)).toEqual(expect.arrayContaining(COMMIT.map(m => m.id)))
    // The same fields, lists of the same length, a caption where the English has one: only the words differ.
    const shape = (v: unknown): unknown => Array.isArray(v) ? v.map(shape)
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v
    for (const { id, sec: _sec, wk: _wk, type: _type, ...words } of COMMIT) expect(shape(G.moments[id]), id).toEqual(shape(words))
    expect(G.senior.stepsLabel).toHaveLength(3)
  })

  it('is Greek, keeps the names, and has no < or & (the old page puts some of it in as HTML)', () => {
    const texts = (v: unknown): string[] => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(texts) : []
    expect(texts([G.code, G.moments, G.senior]).join(' ')).not.toMatch(/[<&]/)
    expect(texts([G.code, G.senior]).join(' ')).not.toMatch(/[A-Za-z]/)
    for (const { id, sec: _sec, wk: _wk, type: _type, ...words } of COMMIT) {
      const said = texts(G.moments[id]).join(' ')
      const english = new Set(texts(words).join(' ').match(/[A-Za-z]+/g))
      expect(said, id).toMatch(/[Α-Ωα-ω]/)
      // Latin only for names, as the English writes them (and the C of 30°C).
      for (const word of new Set(said.match(/[A-Za-z]+/g))) expect(/^[A-Z]/.test(word) && english.has(word), `${id}: ${word}`).toBe(true)
    }
  })

  it('has Greek for every word the old page says, and none it doesn\'t', () => {
    const list = (name: string) => JSON.parse(html.match(new RegExp(`const ${name} = (\\[[^\\]]*\\]);`))![1]) as string[]
    const said = new Set([
      ...[...html.matchAll(/\btx\("((?:[^"\\]|\\.)*)"/g)].map(m => JSON.parse(`"${m[1]}"`) as string),
      ...list('CONF'), ...list('REASONS'), ...list('CONF_WAS'), 'Not started', 'Learning', 'Secure', 'Leading',
    ])
    expect(said.size).toBeGreaterThan(120)
    for (const words of said) expect(G.page.words[words], words).toBeTruthy()
    for (const words of Object.keys(G.page.words)) expect(html.includes(words), words).toBe(true)
  })

  it('gives a speaker\'s badge initials in any alphabet', () => {
    expect(speaker('Kai').initials).toBe('KA')
    expect(speaker('Προπονητής').initials).toBe('ΠΡ')
  })
})

describe('TRAK-787: the old page in Greek', () => {
  // jsdom (vitest's DOM) ships without type declarations; load it untyped to run the real page in a window of its own.
  const { JSDOM, VirtualConsole } = createRequire(import.meta.url)('jsdom')
  const copy = readFileSync(resolve(root, 'public/trainings/play-it-right.el.json'), 'utf8')

  /** The page at its address. Its fetch answers with the Greek, or fails as if offline. */
  function open(query: string, answer: 'greek' | 'fails' = 'greek') {
    const errors: unknown[] = []
    const fetched: string[] = []
    const virtualConsole = new VirtualConsole()
    virtualConsole.on('jsdomError', (e: unknown) => errors.push(e))
    const dom = new JSDOM(html, {
      url: `http://localhost/trainings/play-it-right.html${query}`,
      runScripts: 'dangerously',
      virtualConsole,
      beforeParse(window: { scrollTo: () => void; fetch: (url: string) => Promise<unknown>; HTMLElement: { prototype: { scrollIntoView: () => void } } }) {
        window.scrollTo = () => {}  // jsdom does not implement scrolling
        window.HTMLElement.prototype.scrollIntoView = () => {}
        window.fetch = (url: string) => {
          fetched.push(String(url))
          return answer === 'greek'
            ? Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(copy)) })
            : Promise.reject(new TypeError('Failed to fetch'))
        }
      },
    })
    const doc = dom.window.document as Document
    const click = (id: string) => (doc.getElementById(id) as HTMLElement).click()
    return { doc, errors, fetched, click, view: () => doc.getElementById('view')! }
  }

  // The players' names stay as written, with their badges' initials; so do Play It Right, the club's name and 30°C.
  const KEEP = new Set([...NAMES, ...[...NAMES].map(name => speaker(name).initials), 'C', 'Play', 'It', 'Right', 'Desert', 'Thistle', 'FC'])
  /** The Latin words on show, text by text and in labels, names aside. */
  function english(node: Element) {
    const texts: string[] = []
    const walk = node.ownerDocument.createTreeWalker(node, 4 /* text */)
    for (let t = walk.nextNode(); t; t = walk.nextNode()) texts.push(t.nodeValue ?? '')
    node.querySelectorAll('[aria-label],[placeholder]').forEach(e => texts.push(e.getAttribute('aria-label') ?? '', e.getAttribute('placeholder') ?? ''))
    return [...new Set(texts.join(' ').match(/[A-Za-z]+/g))].filter(w => !KEEP.has(w))
  }

  it('Academy 13–16: the header, tabs, levels, weeks, the moment and the answer, all in Greek', async () => {
    const { doc, errors, fetched, click, view } = open('?lang=el')
    // The first screen waits for the Greek: no English first.
    expect(view().childElementCount).toBe(0)
    await vi.waitFor(() => expect(view().childElementCount).toBeGreaterThan(0))
    expect(fetched).toEqual(['/trainings/play-it-right.el.json'])
    expect(doc.documentElement.lang).toBe('el')
    const app = doc.getElementById('app')!
    expect(english(app)).toEqual([])
    // No season start: week 1, Commitment, its first moment open.
    const c1 = G.moments.c1
    expect(doc.querySelector('#scen h2')?.textContent).toBe(c1.title)
    expect(view().textContent).toContain(`Εβδομάδα 1: ${G.code.commit.name}`)
    expect([...doc.querySelectorAll('#scen .opt .k')].map(k => k.textContent)).toEqual(['Α', 'Β', 'Γ', 'Δ'].slice(0, c1.opts.length))
    expect([...doc.querySelectorAll('#scen .opt')].map(o => o.lastChild?.textContent)).toEqual(shownOrder('c1', c1.opts.length).map(i => c1.opts[i]))
    expect(doc.getElementById('tell-btn')?.textContent).toBe(G.page.words['Need to talk to someone?'])

    // A call that isn't the best, made with certainty.
    click('opt-c1-1'); click('conf-c1-2'); click('lock-c1')
    const answered = doc.getElementById('scen')!
    expect(answered.textContent).toContain(c1.fb[1])
    expect(answered.textContent).toContain(c1.coach)
    expect(answered.textContent).toContain(c1.why.you)
    expect(answered.textContent).toContain(c1.tip)
    expect(answered.textContent).toContain(G.page.words['You were certain.'])
    expect(english(app)).toEqual([])

    // A rank-three moment, ranked and answered.
    const c5 = MOMENTS.find(m => m.id === 'c5')!
    expect(c5.type).toBe('rank')
    click('drop-c5'); click('opt-c5-1'); click('opt-c5-0'); click('opt-c5-2'); click('conf-c5-0'); click('lock-c5')
    expect(doc.getElementById('scen')!.textContent).toContain(G.moments.c5.fb[2])
    expect(english(app)).toEqual([])

    // A moment with the coach in it: the badge is his in Greek.
    click('drop-c9')
    expect([...doc.querySelectorAll('#scen .av')].map(a => a.textContent)).toContain('ΠΡ')
    expect(english(app)).toEqual([])
    expect(errors).toEqual([])
  })

  it('Library, Coach notes and Ages 17–20: their own words in Greek; the stories wait for step 4', async () => {
    const { doc, errors, click, view } = open('?lang=el')
    await vi.waitFor(() => expect(view().childElementCount).toBeGreaterThan(0))

    click('tab-library')
    expect(view().querySelector('.muted.small')?.textContent).toBe('Εμφανίζονται 180 από 180')
    const section = doc.getElementById('lib-sec') as HTMLSelectElement
    section.value = 'commit'
    section.dispatchEvent(new doc.defaultView!.Event('change'))
    expect(view().querySelector('.muted.small')?.textContent).toBe('Εμφανίζονται 30 από 180')
    const item = doc.getElementById('lib-c1') as HTMLDetailsElement
    item.open = true
    item.dispatchEvent(new doc.defaultView!.Event('toggle'))
    expect(item.textContent).toContain(G.moments.c1.coach)
    expect(english(doc.getElementById('app')!)).toEqual([])

    click('tab-coach')
    const notes = view().cloneNode(true) as Element
    // The research links keep their own titles.
    notes.querySelectorAll('a').forEach(a => a.remove())
    expect(english(notes).filter(w => !['Hellison', 'Bredemeier', 'Shields', 'Respect', 'FA'].includes(w))).toEqual([])
    expect(view().querySelectorAll('a')).toHaveLength(5)

    click('tab-senior')
    expect(view().textContent).toContain('Ποσοστό σωστής κρίσης')
    expect([...view().querySelectorAll('.step .lab')].map(l => l.textContent)).toEqual(['Δίλημμα', 'Η κίνηση του ηγέτη', 'Αποτέλεσμα'])
    expect(view().querySelector('.pillar-head h2')?.textContent).toBe(G.code.commit.name)
    expect(errors).toEqual([])
  })

  it('in English it fetches nothing and reads as it always did', () => {
    const { doc, errors, fetched, view } = open('')
    expect(view().childElementCount).toBeGreaterThan(0)
    expect(fetched).toEqual([])
    expect(doc.documentElement.lang).toBe('')
    expect(doc.querySelector('#scen h2')?.textContent).toBe(MOMENTS.find(m => m.id === 'c1')!.title)
    expect(view().textContent).toContain('Week 1: Commitment')
    expect(doc.getElementById('tell-btn')?.textContent).toBe('Need to talk to someone?')
    expect(errors).toEqual([])
  })

  it('if the Greek can\'t be read, it shows in English', async () => {
    const { doc, errors, view } = open('?lang=el', 'fails')
    await vi.waitFor(() => expect(view().childElementCount).toBeGreaterThan(0))
    expect(doc.documentElement.lang).toBe('')
    expect(doc.querySelector('#scen h2')?.textContent).toBe(MOMENTS.find(m => m.id === 'c1')!.title)
    expect(errors).toEqual([])
  })
})

let n = 0
function player() {
  const me = { id: `player-787-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Gavi Páez' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-787', coach_user_id: 'coach-787', age_group: 'U16', status: 'active' }]),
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

describe('TRAK-787: in Trak, in Greek', () => {
  afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE); localStorage.clear() })

  it('Development › Play It Right: Commitment and its moment in Greek, the strip, the calls and the rest', async () => {
    await showLanguage('el')
    const user = userEvent.setup()
    player()
    renderApp('/player/development/play-it-right')
    // The account started now: week 1, Commitment.
    const week = await screen.findByRole('region', { name: G.code.commit.name }, { timeout: 8000 })
    expect(week).toHaveTextContent(G.code.commit.line)
    const parts = within(screen.getByRole('region', { name: 'Και τα έξι μέρη, όποτε θέλεις' })).getAllByRole('link')
    expect(parts.map(p => p.textContent)).toEqual(PARTS.map(p => `${p.n}${G.code[p.id].name}${p.id === 'commit' ? 'Αυτή την εβδομάδα' : `${partCalls(p).length} στιγμές`}`))

    const [first] = weekCalls(1)
    const c = G.moments[first.id]
    await user.click(screen.getByRole('button', { name: 'Παίξε μια στιγμή' }))
    const moment = await screen.findByRole('article', { name: c.title })
    expect(moment).toHaveTextContent(`${G.code.commit.name} · Στιγμή αγώνα`)
    const calls = within(screen.getByRole('list', { name: c.q })).getAllByRole('button')
    expect(calls.map(b => b.textContent)).toEqual(shownOrder(first.id, c.opts.length).map(i => c.opts[i]))

    await user.click(screen.getByRole('button', { name: c.opts[1] }))
    expect(screen.getByText('Η επιλογή σου')).toBeInTheDocument()
    expect(screen.getByText('Η καλύτερη επιλογή')).toBeInTheDocument()
    expect(screen.getByText(c.fb[0])).toBeInTheDocument()
    expect(screen.getByText(c.fb[1])).toBeInTheDocument()
    expect(screen.getByText('Τι είδε ο προπονητής')).toBeInTheDocument()
    expect(screen.getByText(c.coach)).toBeInTheDocument()
    expect(screen.getByText('Για σένα')).toBeInTheDocument()
    expect(screen.getByText('Για τον σύλλογο')).toBeInTheDocument()
    expect(screen.getByText(c.why.you)).toBeInTheDocument()
    expect(screen.getByText(c.tip)).toBeInTheDocument()
  }, 20_000)

  it('a part not in Greek yet keeps its moments in English, under its Greek name', async () => {
    await showLanguage('el')
    const user = userEvent.setup()
    player()
    renderApp('/player/development/play-it-right')
    // The first part whose moments wait for a later step. Step 4 (TRAK-790) retires this test.
    const later = PARTS.find(p => partCalls(p).every(m => !G.moments[m.id]))!
    await user.click(await screen.findByRole('link', { name: new RegExp(G.code[later.id].name) }, { timeout: 8000 }))
    const [next] = partCalls(later)
    const moment = await screen.findByRole('article', { name: next.title })
    expect(moment).toHaveTextContent(`${G.code[later.id].name} · Στιγμή αγώνα`)
    expect(within(screen.getByRole('list', { name: next.q })).getAllByRole('button').map(b => b.textContent))
      .toEqual(shownOrder(next.id, next.opts.length).map(i => next.opts[i]))
  }, 20_000)

  it('Trainings: its words in Greek, and Play It Right told to show its Greek', async () => {
    await showLanguage('el')
    const user = userEvent.setup()
    player()
    server.use(rpc('family_feature_on', () => false))
    renderApp('/player/trainings')
    await screen.findByRole('heading', { name: 'Προπονήσεις' }, { timeout: 8000 })
    const tabs = screen.getByRole('tablist', { name: 'Σελίδες προπόνησης' })
    expect(within(tabs).getAllByRole('tab').map(t => t.textContent)).toEqual(['Κατάλογος προπονήσεων', 'Play It Right'])
    // The catalogue is English for now, at its own address.
    expect(screen.getByTitle('Κατάλογος προπονήσεων')).toHaveAttribute('src', '/trainings/coaching-session-catalogue.html')
    await user.click(within(tabs).getByRole('tab', { name: 'Play It Right' }))
    await waitFor(() => expect(screen.getByTitle('Play It Right')).toHaveAttribute('src', '/trainings/play-it-right.html?lang=el'))
  }, 20_000)
})
