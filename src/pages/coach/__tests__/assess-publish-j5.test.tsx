// @story J5
/**
 * J5 (MVP Requirements): six sliders produce the band, then "Message to [first
 * name]: only [first name] sees this." (TRAK-63) and an optional "Private note:
 * only you can see this." Nothing reaches the family until the coach presses
 * Publish. A waiting-for-parent player cannot be opened, and a consent
 * withdrawal mid-edit fails the save and keeps the values.
 * TRAK-182 (Imad, 15–16 Oct): four steps (Player, Ratings, Message & note,
 * Review); Review offers Publish and Save draft when there is a message.
 */
import { setSlider, sliderValue, sliderDisabled } from '../../../../tests/support/slider'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CoachAssessPage from '@/pages/coach/CoachAssessPage'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL } from '../../../../tests/msw/supabase'
import { assessStep, nextButton, saveAssessment } from '../../../../tests/support/assess-steps'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { ReactNode } from 'react'
import { pickOption } from '@/test/arc-select'

// TRAK-176: coach screens read the coach's squads through the query cache.
function queries() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> }
}

const auth = vi.hoisted(() => ({ user: { id: 'coach-a' }, profile: { full_name: 'Coach A' } }))
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/lib/telemetry', () => ({ trackEvent: vi.fn(), startTimer: () => () => 100 }))

const endpoint = (table: string) => `${SUPABASE_URL}/rest/v1/${table}`
const RLS_REFUSAL = { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy' }
const existing = { id: 'assessment-a', squad_player_id: 'player-a', created_at: '2026-09-20T18:00:00Z', work_rate: 8, tactical: 8, attitude: 8,
  technical: 8, physical: 8, coachability: 8, appearance: 'sub', session_id: 'session-1' }

interface Write { table: string; method: 'post' | 'patch'; body: Record<string, unknown> }
let writes: Write[]
// refuseNote: the private-note write is refused. sharedGone: an update to the
// shared message matches no row (removed, or no longer this coach's).
let faults: { refuseNote: boolean; sharedGone: boolean; sharedFails?: boolean }
let consent: { required: boolean; afterRefusal: boolean; refuseInsert: boolean; refused: boolean }

function showForm(path = '/coach/assess') {
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/coach/assess" element={<CoachAssessPage />} />
    <Route path="/coach/home" element={<p>Coach home</p>} />
  </Routes></MemoryRouter>, queries())
}

// TRAK-500: selecting a player starts a new assessment, with no session.
async function choose(_player: 'player-b') {
  await pickOption('Player', 'Bella Synthetic')
}

// Alex's saved assessment is edited by opening it (TRAK-69), not by selecting Alex again (TRAK-500).
async function openSaved() {
  showForm(`/coach/assess?assessment=${existing.id}`)
  await screen.findByText('Alex Synthetic')
}

const messageBox = () => screen.getByLabelText(/^Message to/i)
const noteBox = () => screen.getByLabelText(/^Private note/i)
const toMessage = async () => { await assessStep('Message'); return messageBox() }
const toNote = async () => { await assessStep('Note'); return noteBox() }
const shared = () => writes.filter(w => w.table === 'coach_shared_feedback').map(w => w.body)
const assessed = () => writes.filter(w => w.table === 'coach_assessments').map(w => w.body)

beforeEach(() => {
  writes = []
  consent = { required: false, afterRefusal: false, refuseInsert: false, refused: false }
  faults = { refuseNote: false, sharedGone: false, sharedFails: false }
  server.use(
    http.get(endpoint('squad_players'), () => HttpResponse.json([
      { id: 'player-a', player_name: 'Alex Synthetic' },
      { id: 'player-b', player_name: 'Bella Synthetic' },
    ])),
    // Read only by id: opening the saved one, then loading it.
    http.get(endpoint('coach_assessments'), ({ request }) => {
      const id = new URL(request.url).searchParams.get('id')?.replace('eq.', '')
      return HttpResponse.json(id === existing.id ? [existing] : [])
    }),
    http.get(endpoint('coach_shared_feedback'), () => HttpResponse.json([
      { body: 'Published feedback for Alex', published_at: '2026-09-19T12:00:00Z' },
    ])),
    http.get(endpoint('coach_assessment_notes'), () => HttpResponse.json([])),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/coach_squad_player_consent_required`, () =>
      HttpResponse.json(consent.refused ? consent.afterRefusal : consent.required)),
    ...['coach_assessments', 'coach_assessment_notes', 'coach_shared_feedback'].flatMap(table =>
      (['post', 'patch'] as const).map(method => http[method](endpoint(table), async ({ request }) => {
        if (table === 'coach_assessments' && consent.refuseInsert) {
          consent.refused = true
          return HttpResponse.json(RLS_REFUSAL, { status: 403 })
        }
        // sharedFails: the message write fails after the assessment row has saved.
        if (table === 'coach_shared_feedback' && faults.sharedFails) {
          return HttpResponse.json({ message: 'Synthetic outage' }, { status: 503 })
        }
        if (table === 'coach_assessment_notes' && faults.refuseNote) {
          return HttpResponse.json(RLS_REFUSAL, { status: 403 })
        }
        writes.push({ table, method, body: await request.json() as Record<string, unknown> })
        const params = new URL(request.url).searchParams
        const id = params.get('id')?.replace('eq.', '')
        if (table === 'coach_assessments') return HttpResponse.json([{ id: method === 'post' ? 'assessment-b' : id }])
        if (table === 'coach_shared_feedback' && method === 'patch' && !faults.sharedGone) {
          return HttpResponse.json([{ assessment_id: params.get('assessment_id')?.replace('eq.', '') }])
        }
        return HttpResponse.json([])
      }))),
  )
})

afterEach(() => cleanup())

// TRAK-182: walking the steps adds real interaction; CI under load needs more than 5 s.
describe('J5: message to the player, private note, publish', { timeout: 20_000 }, () => {
  it('labels the message for the player only, and the note as private, message first', async () => {
    showForm()
    await choose('player-b')
    await toMessage()
    // TRAK-63 (25 Sep): parents see bands only, never the coach's message.
    // Imad, 22 Dec: a lock beside the message's heading says it, as the private note's does.
    expect(screen.getByRole('button', { name: 'Only Bella sees this' })).toBeInTheDocument()
    expect(screen.queryByText(/parents/i)).toBeNull()
    expect(screen.getByText(/Message to Bella/)).toBeInTheDocument()
    // TRAK-182 (Imad, 16 Oct): one step for both, message first, each in its own
    // labelled box saying who sees it.
    const message = screen.getByLabelText(/^Message to/i)
    const note = screen.getByLabelText(/^Private note/i)
    // TRAK-852 (Imad, 16 Dec): the lock beside the heading says it, not a line under it.
    expect(screen.getByRole('button', { name: 'Who sees the private note' })).toHaveAccessibleDescription('Only you can see this')
    expect(message.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  // TRAK-72 item 7: the player's message and the private note never look interchangeable. TRAK-852 (Imad, 16 Dec):
  // no more yellow box under a red label. Both are the same plain box, and the note is told apart by its lock.
  it('draws the message and the private note as the same plain box, the note told apart by its lock', async () => {
    showForm()
    await choose('player-b')
    const message = await toMessage() as HTMLTextAreaElement
    const messageClass = message.className
    const note = await toNote() as HTMLTextAreaElement
    expect(message.dataset.tone).toBe('message')
    expect(note.dataset.tone).toBe('private')
    expect(messageClass).toMatch(/\bbg-surface\b/)
    expect(messageClass).toMatch(/\bborder-line\b/)
    expect(messageClass).not.toMatch(/sky-|amber-|warning/)
    expect(note.className).toBe(messageClass)
    expect(message.rows).toBe(note.rows)
    expect(document.querySelector('label[for="assess-note"]')!.className).not.toMatch(/uppercase|warning/)
  })

  // MVP Requirements J5: the message reaches the player only on Publish (published_at set)…
  it('Publish sends a new message to the player', async () => {
    showForm()
    await choose('player-b')
    await userEvent.type(await toMessage(), 'Good pressing today')
    expect(screen.getByText(/Not sent yet\. Publish sends it to Bella/)).toBeInTheDocument()
    await saveAssessment()
    await screen.findByText('Coach home')
    expect(shared()).toHaveLength(1)
    expect(shared()[0]).toMatchObject({ body: 'Good pressing today' })
    expect(typeof shared()[0].published_at).toBe('string')
  })

  // J7 (TRAK-10): the pilot count is distinct assessments per coach, so the
  // event must name the row the database returned, new or edited.
  it('the save event names the saved assessment, for a new one and an edit', async () => {
    const { trackEvent } = await import('@/lib/telemetry')
    const saves = () => vi.mocked(trackEvent).mock.calls.filter(([type]) => type === 'assessment_submitted')
    vi.mocked(trackEvent).mockClear()
    showForm()
    await choose('player-b')
    await saveAssessment()
    await screen.findByText('Coach home')
    expect(saves()).toHaveLength(1)
    expect(saves()[0][1]).toMatchObject({ assessment_id: 'assessment-b', updated: false })

    cleanup()
    await openSaved()
    await toMessage()
    await screen.findByDisplayValue('Published feedback for Alex')
    await saveAssessment()
    await screen.findByText('Coach home')
    expect(saves()).toHaveLength(2)
    expect(saves()[1][1]).toMatchObject({ assessment_id: 'assessment-a', updated: true })
  })

  it('an edited published message is sent again on Publish', async () => {
    await openSaved()
    await toMessage()
    await screen.findByDisplayValue('Published feedback for Alex')
    expect(screen.getByText(/Published\. Alex can read it now/)).toBeInTheDocument()
    await userEvent.type(messageBox(), ' and more')
    expect(screen.getByText(/Edited\. Publish sends Alex the new version/)).toBeInTheDocument()
    await saveAssessment()
    await screen.findByText('Coach home')
    expect(shared()).toHaveLength(1)
    expect(shared()[0]).toMatchObject({ body: 'Published feedback for Alex and more' })
    expect(typeof shared()[0].published_at).toBe('string')
  })

  it('an unchanged published message is not sent again', async () => {
    await openSaved()
    await toMessage()
    await screen.findByDisplayValue('Published feedback for Alex')
    await userEvent.type(await toNote(), 'Private follow-up')
    await saveAssessment()
    await screen.findByText('Coach home')
    expect(shared()).toEqual([])
  })

  it('an empty message box sends nothing', async () => {
    showForm()
    await choose('player-b')
    await saveAssessment()
    await screen.findByText('Coach home')
    expect(shared()).toEqual([])
  })

  // TRAK-182 (Imad, 15 Oct): with a message, Review offers Publish and Save draft; without, one Save.
  it('offers Publish and Save draft with a message, and one Save without', async () => {
    showForm()
    await choose('player-b')
    await assessStep('Review')
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull()
    await userEvent.type(await toMessage(), 'Good pressing today')
    await assessStep('Review')
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })

  // …and Save draft keeps it unpublished (published_at empty).
  it('Save draft saves the message unpublished, so the family sees nothing', async () => {
    showForm()
    await choose('player-b')
    await userEvent.type(await toMessage(), 'Good pressing today')
    await assessStep('Review')
    expect(screen.getByText('Good pressing today')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await screen.findByText('Coach home')
    expect(shared()).toEqual([expect.objectContaining({ body: 'Good pressing today', published_at: null })])
    // TRAK-200 (Imad, 18 Oct): a draft's bands stay hidden from the family too.
    expect(assessed()).toEqual([expect.objectContaining({ published_at: null })])
  })

  // TRAK-200: Publish shows the bands; a new assessment saves published.
  it('Publish saves the assessment published, never as a draft', async () => {
    showForm()
    await choose('player-b')
    await userEvent.type(await toMessage(), 'Good pressing today')
    await assessStep('Review')
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await screen.findByText('Coach home')
    expect(assessed()).toHaveLength(1)
    expect(assessed()[0].published_at).not.toBeNull()
  })

  // TRAK-200: a draft opened again and published becomes visible to the family.
  it('publishing a saved draft publishes its bands', async () => {
    server.use(
      http.get(endpoint('coach_assessments'), () => HttpResponse.json([{ ...existing, published_at: null }])),
      http.get(endpoint('coach_shared_feedback'), () => HttpResponse.json([{ body: 'Draft for Alex', published_at: null }])),
    )
    await openSaved()
    await toMessage()
    await screen.findByDisplayValue('Draft for Alex')
    await assessStep('Review')
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await screen.findByText('Coach home')
    expect(assessed()).toEqual([expect.objectContaining({ published_at: expect.any(String) })])
  })

  // TRAK-248: the family already sees this assessment's bands, but there's no
  // message yet. Save draft on a new message must keep the bands where they are;
  // only the message waits. Taking bands back is the card's Unpublish.
  it('Save draft on a published assessment keeps its bands published', async () => {
    server.use(
      http.get(endpoint('coach_assessments'), () => HttpResponse.json([{ ...existing, published_at: '2026-09-20T19:00:00Z' }])),
      http.get(endpoint('coach_shared_feedback'), () => HttpResponse.json([])),
    )
    await openSaved()
    await userEvent.type(await toMessage(), 'Good pressing today')
    await assessStep('Review')
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await screen.findByText('Coach home')
    expect(shared()).toEqual([expect.objectContaining({ body: 'Good pressing today', published_at: null })])
    expect(assessed()).toHaveLength(1)
    expect(assessed()[0]).not.toHaveProperty('published_at', null)
  })

  // Kostas's #313 review: "Save draft" on a message the player has read would
  // un-send it. A published message gets one Save, which leaves it published;
  // taking it back stays Unpublish's job.
  it('a published message survives the save: one Save, no Save draft', async () => {
    await openSaved()
    await toMessage()
    await screen.findByDisplayValue('Published feedback for Alex')
    await assessStep('Review')
    expect(screen.queryByRole('button', { name: 'Save draft' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Coach home')
    expect(shared()).toEqual([])
  })

  it('an edited published message gets one Publish, no Save draft', async () => {
    await openSaved()
    await userEvent.type(await toMessage(), ' and more')
    await assessStep('Review')
    expect(screen.queryByRole('button', { name: 'Save draft' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument()
    // The private note is marked as the coach's own on Review too, by its lock.
    expect(screen.getByRole('button', { name: 'Only you can see this' })).toBeInTheDocument()
  })

  it('Unpublish retracts a published message at once, and writes nothing else', async () => {
    await openSaved()
    await toMessage()
    await screen.findByDisplayValue('Published feedback for Alex')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Unpublish message' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Unpublish message' }))
    await screen.findByText(/Not sent yet\. Publish sends it to Alex/)
    expect(writes).toEqual([{ table: 'coach_shared_feedback', method: 'patch', body: { published_at: null } }])
    expect(screen.queryByRole('button', { name: 'Unpublish message' })).toBeNull()
    expect(messageBox()).toHaveValue('Published feedback for Alex')
  })
})

// TRAK-182: walking the steps adds real interaction; CI under load needs more than 5 s.
describe('J5: consent', { timeout: 20_000 }, () => {
  it('a player waiting for a parent cannot be opened: the whole form is locked', async () => {
    consent.required = true
    showForm()
    await choose('player-b')
    expect(await screen.findByText(/waiting for a parent/i)).toBeInTheDocument()
    // TRAK-182: the steps past the player stay shut, so no slider, message or note can be reached.
    await waitFor(() => expect(nextButton()).toBeDisabled())
    expect(screen.queryAllByRole('slider')).toEqual([])
    expect(screen.queryByLabelText(/^Message to/i)).toBeNull()
  })

  // Control for the test above: the lock is caused by consent, not by the form.
  it('the form is open when no consent is needed', async () => {
    showForm()
    await choose('player-b')
    await assessStep('Ratings')
    for (const slider of screen.getAllByRole('slider')) expect(sliderDisabled(slider)).toBe(false)
  })

  it('withdrawal while the form is open fails the save and keeps what the coach entered', async () => {
    consent.refuseInsert = true
    consent.afterRefusal = true
    showForm()
    await choose('player-b')
    await assessStep('Ratings')
    setSlider(screen.getAllByRole('slider')[0], 9)
    await userEvent.type(await toMessage(), 'Great week')
    await userEvent.type(await toNote(), 'Watch the left foot')
    await saveAssessment()

    expect(screen.queryByText('Coach home')).toBeNull()
    expect(writes).toEqual([])
    // Everything entered is still there, and locked: Back walks through it.
    await assessStep('Note')
    expect(noteBox()).toHaveValue('Watch the left foot')
    expect(noteBox()).toBeDisabled()
    await assessStep('Message')
    expect(messageBox()).toHaveValue('Great week')
    expect(messageBox()).toBeDisabled()
    await assessStep('Ratings')
    expect(sliderValue(screen.getAllByRole('slider')[0])).toBe(9)
    await assessStep('Player')
    expect(await screen.findByText(/waiting for a parent/i)).toBeInTheDocument()
  })
})

// Tarek's #117 review: Unpublish used to run the whole save first, so a
// retraction depended on unrelated writes succeeding.
// TRAK-182: walking the steps adds real interaction; CI under load needs more than 5 s.
describe('J5: Unpublish is a retraction and nothing else', { timeout: 20_000 }, () => {
  it('does not save edited scores or a private draft', async () => {
    await openSaved()
    await assessStep('Ratings')
    setSlider(screen.getAllByRole('slider')[0], 3)
    await userEvent.type(await toNote(), 'Private draft')
    await toMessage()
    await screen.findByDisplayValue('Published feedback for Alex')
    await userEvent.click(screen.getByRole('button', { name: 'Unpublish message' }))
    await screen.findByText(/Not sent yet\. Publish sends it to Alex/)
    expect(writes.map(w => w.table)).toEqual(['coach_shared_feedback'])
    // The unsaved edits are still there, still unsaved.
    await assessStep('Note')
    expect(noteBox()).toHaveValue('Private draft')
    await assessStep('Ratings')
    expect(sliderValue(screen.getAllByRole('slider')[0])).toBe(3)
  })

  it('still retracts when the private note would have been refused', async () => {
    faults.refuseNote = true
    await openSaved()
    await userEvent.type(await toNote(), 'Private draft')
    await toMessage()
    await screen.findByDisplayValue('Published feedback for Alex')
    await userEvent.click(screen.getByRole('button', { name: 'Unpublish message' }))
    await screen.findByText(/Not sent yet\. Publish sends it to Alex/)
    expect(shared()).toEqual([{ published_at: null }])
  })

  it('stays available after consent is withdrawn, while everything else is locked', async () => {
    consent.required = true
    await openSaved()
    expect(await screen.findByText(/waiting for a parent/i)).toBeInTheDocument()
    // TRAK-182: the later steps are shut, so the retraction is offered on the first one.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Unpublish message' })).toBeEnabled())
    expect(nextButton()).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Unpublish message' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Unpublish message' })).toBeNull())
    expect(writes).toEqual([{ table: 'coach_shared_feedback', method: 'patch', body: { published_at: null } }])
  })

  it('says so when the retraction matched no row, and keeps offering it', async () => {
    faults.sharedGone = true
    await openSaved()
    await toMessage()
    await screen.findByDisplayValue('Published feedback for Alex')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Unpublish message' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Unpublish message' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Unpublish message' })).toBeEnabled())
    expect(screen.getByText(/Published\. Alex can read it now/)).toBeInTheDocument()
  })
})

// Imad's handoff, 20 Oct: the scores save before the message. On Publish they are
// visible to the family at once (TRAK-200), so a failed message must not say
// "nothing new reached the family"; on Save draft they aren't, so it may.
describe('J5: a failed message save says what the family can see', { timeout: 20_000 }, () => {
  it('on Publish: the scores are already visible, so it never says nothing reached the family', async () => {
    const error = vi.spyOn(toast, 'error')
    faults.sharedFails = true
    showForm()
    await choose('player-b')
    await userEvent.type(await toMessage(), 'Good pressing today')
    await assessStep('Review')
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(error).toHaveBeenCalled())
    const said = String(error.mock.calls.at(-1)![0])
    expect(assessed()[0].published_at).not.toBeNull()
    expect(said).not.toMatch(/nothing new reached the family/)
    expect(said).toMatch(/Bella and their family can see the scores/)
    expect(said).toMatch(/Not saved: the message to Bella/)
    error.mockRestore()
  })

  it('on Save draft: the scores stay hidden, so the family sees nothing yet', async () => {
    const error = vi.spyOn(toast, 'error')
    faults.sharedFails = true
    showForm()
    await choose('player-b')
    await userEvent.type(await toMessage(), 'Good pressing today')
    await assessStep('Review')
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(error).toHaveBeenCalled())
    const said = String(error.mock.calls.at(-1)![0])
    expect(assessed()[0].published_at).toBeNull()
    expect(said).toMatch(/nothing reached the family/)
    expect(said).toMatch(/Not saved: the message to Bella/)
    error.mockRestore()
  })
})
