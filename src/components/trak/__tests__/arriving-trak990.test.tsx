import { act, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Arriving, Outline, useArrived, useStillReading } from '@/components/trak/Outline'
import { Section } from '@/components/player/Section'

// TRAK-990: a page keeps its outline until everything it reads is in, then shows all of it at once.
type Answer = { answer: (value: string) => void; fail: () => void }
const reads = new Map<string, Answer>()
const read = (name: string) => new Promise<string>((resolve, reject) => reads.set(name, { answer: resolve, fail: () => reject(new Error('unavailable')) }))

function Part({ name, after }: { name: string; after?: string }) {
  const { data, isError } = useQuery({ queryKey: [name], queryFn: () => read(name) })
  return <section><h2>{isError ? `${name} failed` : data ?? `${name} waits`}</h2>{after && data && <Part name={after} />}</section>
}
/** A part that reads for itself, without the shared reads. */
function OwnRead({ name }: { name: string }) {
  const [data, setData] = useState<string>()
  useEffect(() => { void read(name).then(setData) }, [name])
  useStillReading(!data)
  return <h2>{data ?? `${name} waits`}</h2>
}
const show = (children: React.ReactNode, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => render(
  <QueryClientProvider client={client}><Arriving outline={<Outline label="Loading the page">…</Outline>}>{children}</Arriving></QueryClientProvider>)
// In small steps: React draws at the end of each.
const settle = async (ms = 200) => { for (let passed = 0; passed < ms; passed += 40) await act(async () => { await vi.advanceTimersByTimeAsync(40) }) }
const outline = () => screen.queryByRole('status', { name: 'Loading the page' })
/** What can be seen: jsdom has no Tailwind, so the class that hides the page under its outline is asked for. */
const headings = () => screen.queryAllByRole('heading').filter(heading => !heading.closest('.invisible')).map(heading => heading.textContent)

describe('Arriving', () => {
  afterEach(() => { vi.useRealTimers(); reads.clear() })

  it('keeps the outline until every part is in, then shows them together', async () => {
    vi.useFakeTimers()
    show(<><Part name="events" /><Part name="reports" /></>)
    await settle()
    expect(outline()).toBeInTheDocument()
    expect(headings()).toEqual([])
    reads.get('events')!.answer('3 events')
    await settle()
    expect(outline()).toBeInTheDocument()
    expect(headings()).toEqual([])
    reads.get('reports')!.answer('2 reports')
    await settle()
    expect(outline()).not.toBeInTheDocument()
    expect(headings()).toEqual(['3 events', '2 reports'])
  })

  it('waits for a part that another one leads to', async () => {
    vi.useFakeTimers()
    show(<Part name="plan" after="players" />)
    await settle()
    reads.get('plan')!.answer('The plan')
    await settle()
    expect(outline()).toBeInTheDocument()
    reads.get('players')!.answer('Its players')
    await settle()
    expect(headings()).toEqual(['The plan', 'Its players'])
  })

  it('shows a page read before at once, with no outline', () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
    client.setQueryData(['events'], '3 events')
    show(<Part name="events" />, client)
    expect(outline()).not.toBeInTheDocument()
    expect(headings()).toEqual(['3 events'])
  })

  it("lets a part that failed say so, and doesn't hold the rest", async () => {
    vi.useFakeTimers()
    show(<><Part name="events" /><Part name="reports" /></>)
    await settle()
    reads.get('events')!.answer('3 events')
    reads.get('reports')!.fail()
    await settle()
    expect(headings()).toEqual(['3 events', 'reports failed'])
  })

  it('waits for a part that reads for itself', async () => {
    vi.useFakeTimers()
    show(<OwnRead name="week" />)
    await settle()
    expect(outline()).toBeInTheDocument()
    expect(headings()).toEqual([])
    reads.get('week')!.answer('This week')
    await settle()
    expect(outline()).not.toBeInTheDocument()
    expect(headings()).toEqual(['This week'])
  })

  it("doesn't wait for a read that moves nothing (a face's picture)", async () => {
    vi.useFakeTimers()
    const Face = () => <h2>{useQuery({ queryKey: ['face'], queryFn: () => read('face'), meta: { movesNothing: true } }).data ?? 'initials'}</h2>
    show(<><Part name="events" /><Face /></>)
    await settle()
    reads.get('events')!.answer('3 events')
    await settle()
    expect(outline()).not.toBeInTheDocument()
    expect(headings()).toEqual(['3 events', 'initials'])
  })

  it('leaves a part alone on a page without an outline', () => {
    render(<OwnRead name="week" />)
    expect(headings()).toEqual(['week waits'])
  })

  it("doesn't hold the rest while a part that failed is tried again", async () => {
    vi.useFakeTimers()
    show(<><Part name="events" /><Part name="reports" /></>, new QueryClient({ defaultOptions: { queries: { retry: 3, retryDelay: 60_000 } } }))
    await settle()
    reads.get('events')!.answer('3 events')
    reads.get('reports')!.fail()
    await settle()
    expect(headings()).toEqual(['3 events', 'reports waits'])
  })

  it('tells a part when the page is there to see, and at once where there is no outline', async () => {
    vi.useFakeTimers()
    const seen: boolean[] = []
    const Watch = () => { const arrived = useArrived(); useEffect(() => { seen.push(arrived) }, [arrived]); return null }
    show(<><Part name="events" /><Watch /></>)
    await settle()
    expect(seen).toEqual([false])
    reads.get('events')!.answer('3 events')
    await settle()
    expect(seen).toEqual([false, true])
    render(<Watch />)
    expect(seen).toEqual([false, true, true])
  })

  it('is the only outline: a section draws its own only when it comes later than the page', async () => {
    vi.useFakeTimers()
    const Rows = ({ name }: { name: string }) => <Section label={name} read={useQuery({ queryKey: [name], queryFn: () => read(name) })} empty="None yet.">{rows => <p>{rows}</p>}</Section>
    const outlines = () => screen.queryAllByRole('status', { hidden: true }).map(status => status.getAttribute('aria-label'))
    show(<><Rows name="events" /><Rows name="reports" /></>)
    await settle()
    expect(outlines()).toEqual(['Loading the page'])
    reads.get('events')!.answer('3 events')
    await settle(8_500)
    expect(outlines()).toEqual(['Loading…'])
    expect(screen.getByText('3 events')).toBeVisible()
    reads.get('reports')!.answer('2 reports')
    await settle(2_000)
    expect(outlines()).toEqual([])
    expect(screen.getByText('2 reports')).toBeVisible()
  })

  it("doesn't hold a page for one slow part longer than 8 seconds, and never goes back", async () => {
    vi.useFakeTimers()
    show(<><Part name="events" /><Part name="reports" after="notes" /></>)
    await settle()
    reads.get('events')!.answer('3 events')
    await settle(7_000)
    expect(outline()).toBeInTheDocument()
    await settle(1_500)
    expect(outline()).not.toBeInTheDocument()
    expect(headings()).toEqual(['3 events', 'reports waits'])
    reads.get('reports')!.answer('2 reports')
    await settle()
    expect(outline()).not.toBeInTheDocument()
    expect(headings()).toEqual(['3 events', '2 reports', 'notes waits'])
  })
})
