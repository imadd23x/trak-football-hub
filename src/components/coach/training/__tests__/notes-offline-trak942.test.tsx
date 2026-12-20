// TRAK-942 (J4), found in the TRAK-899 live run, step 6.7: a training note saved in airplane mode kept loading, with
// no message. Done when a note saved offline shows a clear error, keeps the text, and saves exactly one row on Retry.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../tests/msw/server'
import { SUPABASE_URL } from '../../../../../tests/msw/supabase'
import '@/lib/i18n'
import { createQueryClient } from '@/lib/query-client'
import { NotesForm } from '../NotesForm'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'coach-942' } }) }))

afterEach(() => { cleanup(); onlineManager.setOnline(true) })

describe('TRAK-942: a training note saved offline', () => {
  it("says it didn't save, keeps the words, and Retry saves one note", async () => {
    let online = false
    const saves: unknown[] = []
    server.use(http.post(`${SUPABASE_URL}/rest/v1/training_notes`, async ({ request }) => {
      if (!online) return HttpResponse.error()
      saves.push({ onConflict: new URL(request.url).searchParams.get('on_conflict'), body: await request.json() })
      return HttpResponse.json({ event_id: 'ev-942' })
    }))
    const closed = vi.fn()
    onlineManager.setOnline(false)
    render(<QueryClientProvider client={createQueryClient()}>
      <NotesForm training={{ id: 'ev-942' }} planned={false} onReview={vi.fn()} onClosed={closed} />
    </QueryClientProvider>)

    const note = screen.getByRole('textbox')
    fireEvent.change(note, { target: { value: 'Rondos ran long' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and close' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save. Check your connection and try again.')
    expect(note).toHaveValue('Rondos ran long')
    expect(closed).not.toHaveBeenCalled()

    online = true
    onlineManager.setOnline(true)
    fireEvent.click(screen.getByRole('button', { name: 'Save and close' }))
    await waitFor(() => expect(closed).toHaveBeenCalledTimes(1))
    expect(saves).toEqual([{ onConflict: 'event_id', body: { event_id: 'ev-942', again: null, note: 'Rondos ran long' } }])
  })
})
