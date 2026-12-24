/**
 * TRAK-949 (J4): Can't make it and its Undo, tried with no connection, say so in a clear line in the reader's
 * language, not the browser's "TypeError: Failed to fetch". The answer and reason stay selected, and a second try
 * once online records one absence (or one undo).
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { Toaster } from 'sonner'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import en from '@/locales/en/family.json'
import el from '@/locales/el/family.json'
import elCommon from '@/locales/el/common.json'
import { CantMakeIt, UndoCantMakeIt } from '../CantMakeIt'
import type { PlayerEvent } from '@/lib/player-events'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL } from '../../../../tests/msw/supabase'

const endpoint = (name: string) => `${SUPABASE_URL}/rest/v1/${name}`
const EVENT = { id: 'ev-1', kind: 'training', title: 'Training', date: '2099-11-14', time: '10:00', startsAt: '2099-11-14T06:00:00Z',
  status: 'scheduled' } as PlayerEvent
const CHILD = { id: 'child-1', name: 'Synthetic Child' }

let offline: boolean
let absent: boolean
let calls: string[]

beforeEach(() => {
  offline = false; absent = false; calls = []
  server.use(
    http.get(endpoint('squad_players'), () => HttpResponse.json([{ id: 'squad-1' }])),
    http.get(endpoint('event_absences'), () => HttpResponse.json(absent ? { reason: 'school' } : null)),
    http.post(endpoint('rpc/report_cant_make_it'), () => {
      if (offline) return HttpResponse.error()
      calls.push('report'); absent = true
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(endpoint('rpc/undo_cant_make_it'), () => {
      if (offline) return HttpResponse.error()
      calls.push('undo'); absent = false
      return new HttpResponse(null, { status: 204 })
    }),
  )
})
afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

function show(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>)
}

describe('TRAK-949: Can\'t make it with no connection', () => {
  it('says to check the connection, keeps the reason, and a second try online records one absence', async () => {
    offline = true
    const user = userEvent.setup()
    show(<CantMakeIt event={EVENT} child={CHILD} />)
    await user.click(await screen.findByRole('button', { name: en.cantMakeIt_parent }))
    await user.click(screen.getByRole('radio', { name: 'School' }))
    await user.click(screen.getByRole('button', { name: en.tellCoach_parent }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(en.couldntSendAnswer_parent)
    expect(alert).not.toHaveTextContent(/TypeError|fetch/i)
    expect(screen.getByRole('radio', { name: 'School' })).toBeChecked()

    offline = false
    await user.click(screen.getByRole('button', { name: en.tellCoach_parent }))
    expect(await screen.findByText(en.told_parent.replace('{{name}}', CHILD.name))).toBeInTheDocument()
    expect(calls).toEqual(['report'])
  })

  it('Undo says it in Greek, and a second try online undoes once', async () => {
    await showLanguage('el')
    absent = true; offline = true
    const user = userEvent.setup()
    show(<CantMakeIt event={EVENT} child={CHILD} />)
    await user.click(await screen.findByRole('button', { name: elCommon.undoAnswer }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(el.couldntSendAnswer_parent)
    expect(alert).not.toHaveTextContent(/TypeError|fetch/i)

    offline = false
    await user.click(screen.getByRole('button', { name: elCommon.undoAnswer }))
    expect(await screen.findByRole('button', { name: el.cantMakeIt_parent })).toBeInTheDocument()
    expect(calls).toEqual(['undo'])
  })

  it('the event row\'s Undo, only ever the player\'s own, says it to them in Greek', async () => {
    absent = true; offline = true
    const user = userEvent.setup()
    await showLanguage('el')
    // TRAK-991: the row has already changed back, so a toast says it.
    show(<><UndoCantMakeIt event={EVENT} child={CHILD} label="Undo" /><Toaster /></>)
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText(el.couldntSendAnswer_you)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/TypeError|fetch/i)

    offline = false
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(calls).toEqual(['undo']))
  })
})
