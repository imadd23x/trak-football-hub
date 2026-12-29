import { X } from 'lucide-react'
import { IconButton } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'

/** The top of what opens over Home: its title and Close. */
export function SheetTop({ title }: { title: string }) {
  const { t } = useTranslation()
  return <div className="flex items-center justify-between gap-3">
    <p className="m-0 min-w-0 text-heading font-medium leading-tight text-ink">{title}</p>
    <IconButton kind="outlined" label={t('coachSchedule:close')}><X size={18} aria-hidden="true" /></IconButton>
  </div>
}
