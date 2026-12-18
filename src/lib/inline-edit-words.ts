import { i18n } from '@/lib/i18n'
import type { InlineEditWords } from '@/components/arc/inline-edit/inline-edit'

/** TRAK-882: Inline edit's words in the reader's language, as the Date reel's (TRAK-880). */
export const inlineEditWords = (): InlineEditWords => ({
  activate: i18n.t('common:ieActivate'), keys: i18n.t('common:ieKeys'), keysMultiline: i18n.t('common:ieKeysMultiline'),
  cancel: i18n.t('common:ieCancel'), retry: i18n.t('common:ieRetry'),
  save: noun => i18n.t('common:ieSave', { noun }), saving: noun => i18n.t('common:ieSaving', { noun }),
  saved: label => i18n.t('common:ieSaved', { label }), failed: (text, noun) => i18n.t('common:ieFailed', { text, noun }),
})
