import { useParams } from 'react-router-dom'
import { DetailLink, DetailOverList } from '@/components/player/DetailOverList'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-696: the test list TRAK-696 asks for while the frame's sections are empty ("build it on a test route"), at
   /player/detail-check, for e2e/player-detail-over-list.spec.ts. Synthetic rows, no reads, no words to translate.
   shortcut: a test page in the app; slice 6 (TRAK-704, Events' pop-up) moves the spec onto Events and deletes this. */

const ROWS = Array.from({ length: 40 }, (_, index) => String(index + 1))

export default function DetailOverListCheck() {
  const { id } = useParams()
  return <main className="arc mx-auto trak-page px-5 pb-8">
    <ul className={`divide-y divide-line overflow-hidden ${CARD_EDGE}`}>
      {ROWS.map(row => <li key={row}>
        <DetailLink to={`/player/detail-check/${row}`} className="flex min-h-[52px] items-center px-5 text-body text-ink hover:bg-raised">Row {row}</DetailLink>
      </li>)}
    </ul>
    <DetailOverList list="/player/detail-check" title={`Row ${id ?? ''}`}><p className="pb-6 text-ink-2">Detail {id}</p></DetailOverList>
  </main>
}
