/**
 * TRAK-413: the bell's own words (the tabs, Mark read, Dismiss, the count, the empty list) were Arc's fixed English on
 * every screen. Coaches', parents' and players' bells now say them in the language showing; English is word for word
 * what it was.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AlertsBell, type BellAlert } from '@/components/trak/AlertsBell'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import english from '@/locales/en/events.json'
import greek from '@/locales/el/events.json'

const ALERTS: BellAlert[] = [
  { id: 'a1', title: 'Bukayo Saka', description: 'Training, Tue 10 Dec', date: '2026-12-08T09:00:00Z' },
  { id: 'a2', title: 'Declan Rice', description: 'vs Panionios, Sat 14 Dec', date: '2026-12-08T08:00:00Z' },
]
const bell = (alerts = ALERTS) => render(<AlertsBell storageKey="trak:bell-413" alerts={alerts} />)
const open = async (bellName: string, panelName: string) => {
  await userEvent.click(screen.getByRole('button', { name: bellName }))
  return screen.findByRole('dialog', { name: panelName })
}

beforeEach(() => { localStorage.clear() })
afterEach(async () => {
  cleanup()
  localStorage.clear()
  await i18n.changeLanguage(SOURCE_LANGUAGE)
})

describe("TRAK-413: the bell's own words", () => {
  it('has every English word in Greek, with the same {{…}} slots', () => {
    const bellKeys = (words: object) => Object.keys(words).filter(key => key.startsWith('bell')).sort()
    expect(bellKeys(greek)).toEqual(bellKeys(english))
    const slots = (s: string) => [...s.matchAll(/{{(\w+)}}/g)].map(m => m[1]).sort()
    for (const key of bellKeys(english)) {
      expect(slots((greek as Record<string, string>)[key]), key).toEqual(slots((english as Record<string, string>)[key]))
    }
  })

  it('says them in English as before', async () => {
    bell()
    const panel = await open('Alerts, 2 unread', 'Alerts')
    expect(within(panel).getByText('2 updates waiting for you')).toBeInTheDocument()
    expect(within(panel).getByRole('group', { name: 'Show notifications' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'All' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Unread' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Mark all read' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Close notifications' })).toBeInTheDocument()
    expect(within(panel).getByRole('list', { name: 'All notifications' })).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: 'Bukayo Saka, unread. Show details' }))
    expect(within(panel).getByRole('button', { name: 'Bukayo Saka, unread. Hide details' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Dismiss' })).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: 'Mark read' }))
    expect(await within(panel).findByRole('button', { name: 'Mark unread' })).toBeInTheDocument()
    expect(within(panel).getByText('1 update waiting for you')).toBeInTheDocument()
    // The footer: how many are read, then Clear read.
    expect(within(panel).getByRole('button', { name: 'Clear read' }).previousElementSibling).toHaveTextContent(/^1 read$/)
  })

  it('and in Greek', async () => {
    await showLanguage('el')
    bell()
    const panel = await open('Ειδοποιήσεις, 2 αδιάβαστες', 'Ειδοποιήσεις')
    expect(within(panel).getByText('2 νέες ενημερώσεις')).toBeInTheDocument()
    expect(within(panel).getByRole('group', { name: 'Εμφάνιση ειδοποιήσεων' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Όλες' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Αδιάβαστες' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Όλες διαβασμένες' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Κλείσιμο ειδοποιήσεων' })).toBeInTheDocument()
    expect(within(panel).getByRole('list', { name: 'Όλες οι ειδοποιήσεις' })).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: 'Bukayo Saka, αδιάβαστη. Εμφάνιση λεπτομερειών' }))
    expect(within(panel).getByRole('button', { name: 'Bukayo Saka, αδιάβαστη. Απόκρυψη λεπτομερειών' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Αφαίρεση' })).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: 'Σήμανση ως διαβασμένη' }))
    expect(await within(panel).findByRole('button', { name: 'Σήμανση ως αδιάβαστη' })).toBeInTheDocument()
    expect(within(panel).getByText('1 νέα ενημέρωση')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Αφαίρεση διαβασμένων' }).previousElementSibling).toHaveTextContent(/^1 διαβασμένη$/)
  })

  it('says an empty bell in Greek', async () => {
    await showLanguage('el')
    bell([])
    const panel = await open('Ειδοποιήσεις', 'Ειδοποιήσεις')
    expect(within(panel).getByText('Τίποτα καινούριο')).toBeInTheDocument()
    expect(within(panel).getByText('Καμία ειδοποίηση')).toBeInTheDocument()
    expect(within(panel).getByText('Οι νέες ενημερώσεις θα εμφανίζονται εδώ.')).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: 'Αδιάβαστες' }))
    expect(await within(panel).findByText('Καμία αδιάβαστη')).toBeInTheDocument()
    expect(within(panel).getByText('Όλες έχουν διαβαστεί.')).toBeInTheDocument()
  })
})
