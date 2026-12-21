import { i18n } from '@/lib/i18n'

/** TRAK-962: a day and a time read as words, "Sat 28 Nov at 19:00", not "Sat 28 Nov · 19:00". Either may be missing. */
export const dayAtTime = (day?: string | null, time?: string | null) =>
  day && time ? i18n.t('common:dayAtTime', { day, time }) : day || time || ''
