import { useId } from 'react'
import { Phone } from 'lucide-react'
import { useTranslation } from '@/lib/i18n'
import type { HelpContacts } from '@/lib/help-contacts'
import { FOCUS } from './round'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'

/** One number: the whole row is the call. */
function Call({ name, about, phone }: { name: string; about?: string; phone: string }) {
  const { t } = useTranslation()
  return <li>
    <a href={`tel:${phone.replace(/\s/g, '')}`} className={`flex min-h-14 items-center gap-3 ${CARD_EDGE} px-4 py-2.5 text-ink no-underline ${FOCUS}`}>
      <Phone size={18} aria-hidden="true" className="flex-none text-brand" />
      <span className="grid min-w-0 flex-1 leading-snug">
        <span className="text-body font-medium [overflow-wrap:anywhere]"><span className="sr-only">{t('playItRight:call')} </span>{name}</span>
        {about && <span className="text-meta text-ink-3">{about}</span>}
      </span>
      <span className="flex-none text-body font-medium tabular-nums">{phone}</span>
    </a>
  </li>
}

/** TRAK-1001: who to call, on every screen of a safety topic. Ask for help always says who to tell, then the numbers on
 *  file; the others show the ambulance's number. A number that isn't there leaves no line. `section`: a part of the
 *  topic's page, under its own heading there, not the foot of a lesson's round. */
export function WhoToCall({ contacts, askForHelp, section = false }: { contacts: HelpContacts; askForHelp: boolean; section?: boolean }) {
  const { t } = useTranslation()
  // The topic's page and its lesson can both be there, one over the other.
  const title = useId()
  const emergency = askForHelp ? contacts?.emergency_phone : contacts?.ambulance_phone
  const calls = [
    askForHelp && { name: contacts?.contact_name, about: t('playItRight:atAcademy'), phone: contacts?.contact_phone },
    askForHelp && { name: contacts?.helpline_name, about: t('playItRight:helpline'), phone: contacts?.helpline_phone },
    { name: t('playItRight:emergency'), phone: emergency },
  ].filter((c): c is { name: string; about?: string; phone: string } => !!c && !!c.name && !!c.phone)
  const tell = askForHelp && <p className="m-0 text-body font-medium leading-snug text-ink">{t('playItRight:tellAdult')}</p>
  if (calls.length === 0) return tell || null
  return <section aria-labelledby={title} className={section ? 'grid gap-3' : 'grid gap-3 border-t border-line pt-5'}>
    <SectionLabel as={section ? 'h2' : 'h3'} id={title}>{t('playItRight:whoToCall')}</SectionLabel>
    {tell}
    <ul className="m-0 grid list-none gap-2 p-0">{calls.map(c => <Call key={c.phone + c.name} {...c} />)}</ul>
  </section>
}
