import { i18n } from '@/lib/i18n'

/** TRAK-880 (Imad, 17 Dec): the Date reel's words in the reader's language, for the date fields that use it (Answer by, Due). */
export const reelWords = () => ({
  confirm: i18n.t('common:done'), tomorrow: i18n.t('common:tomorrow'), presets: i18n.t('common:quickPicks'),
  date: i18n.t('common:day'), month: i18n.t('common:month'), year: i18n.t('common:year'),
})
