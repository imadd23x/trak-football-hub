/**
 * TRAK-906 (Reports, rethought 2/4): the day's card names the one button needed next. Nothing ready: Start with the
 * first still to do, no Send. Some ready: Continue, and Send the ready ones. All ready: Send them all, nothing to
 * continue. English and Greek. Test people are named after footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { DayCard, type DayState } from '../ReportDayList'

afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

const card = (states: DayState[], next?: { id: string; name: string }) => {
  const ready = states.filter(s => s === 'ready').length, toSend = states.filter(s => s !== 'sent').length
  render(<QueryClientProvider client={new QueryClient()}>
    <DayCard states={states} ready={ready} toSend={toSend} next={next} onStart={() => {}} onSend={() => {}} />
  </QueryClientProvider>)
}
const buttons = () => screen.queryAllByRole('button').map(b => b.textContent)

describe('TRAK-906: the card says what to do next', () => {
  it('nothing ready: Start with the first still to do, and no Send', () => {
    card(['todo', 'todo', 'todo'], { id: 'p1', name: 'Pedri González' })
    expect(screen.getByText('0 of 3 ready to send')).toBeTruthy()
    expect(buttons()).toEqual(['Start with Pedri González'])
  })

  it('some ready: Continue, and Send the ready ones', () => {
    card(['ready', 'todo', 'sent'], { id: 'p2', name: 'Gavi Páez' })
    expect(screen.getByText('1 of 2 ready to send')).toBeTruthy()
    expect(buttons()).toEqual(['Continue with Gavi Páez', 'Send 1 ready report'])
  })

  it('all ready: Send them all, nothing to continue', () => {
    card(['ready', 'ready', 'sent'])
    expect(buttons()).toEqual(['Send 2 reports'])
  })

  it('in Greek', async () => {
    await showLanguage('el')
    card(['ready', 'todo'], { id: 'p2', name: 'Gavi Páez' })
    expect(screen.getByText('1 από 2 έτοιμες για αποστολή')).toBeTruthy()
    expect(buttons()).toEqual(['Συνεχίστε με Gavi Páez', 'Αποστολή 1 έτοιμης αναφοράς'])
  })
})
