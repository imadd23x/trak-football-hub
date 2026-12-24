import { Navigate, useNavigate, useLocation } from 'react-router-dom'
import { COACH_HOW_PATH } from '@/lib/coach-places'
import { ArrowLeft } from 'lucide-react'
import { MobileShell, NavBar } from '@/components/trak'
import { familyH2 } from '@/components/trak/FamilyPage'
import { useFrameTrail } from '@/components/trak/FamilyFrame'
import { WhoCanSee } from '@/components/player/WhoCanSee'
import { useAuth } from '@/contexts/AuthContext'
import { BANDS, BAND_TEXT } from '@/lib/types'
import { useTranslation } from '@/lib/i18n'
import { bandWord } from '@/lib/band-words'

// TRAK-410: the page's words are in howTrakWorks.json; each band's line is band_<band>.
type BandKey = 'exceptional' | 'good' | 'steady' | 'developing' | 'difficult'

// TRAK-556 (Imad, 23 Nov): five bands on whole scores; an average rounds to the nearest whole score.
const RANGES: Record<string, string> = {
  exceptional: '10',
  good:        '7 – 9',
  steady:      '5 – 6',
  developing:  '3 – 4',
  difficult:   '0 – 2',
}

export default function HowTrakWorks() {
  const navigate = useNavigate()
  const location = useLocation()
  const { profile } = useAuth()
  const { t, i18n } = useTranslation()
  const role = profile?.role === 'coach' ? 'coach' : profile?.role === 'parent' ? 'parent' : 'player'
  // TRAK-992: the page opens from a row of Settings (a parent's Profile), so a frame names it there and leads back.
  const inFrame = useFrameTrail(t('howTrakWorks:title'), role === 'parent' ? '/parent/profile' : '/player/profile')
  // TRAK-418: a coach has a page of their own; an old link or bookmark lands there.
  if (role === 'coach') return <Navigate to={COACH_HOW_PATH} replace />

  return (
    <MobileShell>
      {/* Top bar; a frame has its own. */}
      {!inFrame && <div className="pt-3 pb-3 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center justify-center"
          style={{
            width: 32, height: 32, borderRadius: 999,
            background: 'rgb(var(--t-surface))', border: '1px solid rgb(var(--t-line))',
            color: 'rgb(var(--t-ink))',
          }}
          aria-label={t('common:back')}
        >
          <ArrowLeft size={14} />
        </button>
        <span className="text-[16px] font-medium text-ink" style={{ fontFamily: 'var(--t-font)' }}>
          {t('howTrakWorks:title')}
        </span>
      </div>}

      <div className={`pt-2 pb-6 space-y-4 ${inFrame ? 'laptop:pt-6' : ''}`}>
        {/* TRAK-992 (Imad, 22 Dec): a player reads who sees their Trak here, first. */}
        {role === 'player' && <div className="pb-2"><WhoCanSee /></div>}
        {/* Intro. TRAK-855 (P2c): each card's heading is a sentence-case h2, as the family pages' (familyH2). */}
        <div className="rounded-2xl p-5 laptop:p-6 border border-line bg-surface">
          <h2 className={familyH2}>{t('howTrakWorks:ideaLabel')}</h2>
          <p className="text-[13px] text-ink-2 mt-2.5 leading-relaxed" style={{ fontFamily: 'var(--t-font)' }}>
            {t('howTrakWorks:ideaBefore')}<span className="text-ink font-medium">{t('howTrakWorks:ideaBand')}</span>{t('howTrakWorks:ideaAfter')}
          </p>
        </div>

        {/* TRAK-229: the bands on a light card like the rest, each in its light tint. */}
        <div className="rounded-2xl p-5 laptop:p-6 border border-line bg-surface">
          <h2 className={familyH2}>{t('howTrakWorks:bandsLabel')}</h2>
          <div className="mt-3 space-y-2.5">
            {BANDS.map(b => {
              const key = b.word.toLowerCase() as BandKey
              return (
                <div key={key} className="flex items-start gap-3">
                  <span
                    className="inline-flex items-center justify-center h-6 px-2.5 rounded-lg text-[11px] font-semibold flex-shrink-0"
                    style={{ background: b.bg, color: b.text, border: `1px solid ${b.border}`, minWidth: 92 }}
                  >
                    {bandWord(b.word)}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] text-ink" style={{ fontFamily: 'var(--t-font)' }}>
                      {t(`howTrakWorks:band_${key}`)}
                    </p>
                    {/* TRAK-855 (P2c): sentence case at a readable size, not 9 px mono capitals. */}
                    <p className="text-xs text-ink-3 mt-0.5" style={{ fontFamily: 'var(--t-font)' }}>
                      {t('howTrakWorks:rating', { range: RANGES[key] })}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Rating Engine */}
        <div className="rounded-2xl p-5 laptop:p-6 border border-line bg-surface">
          <h2 className={familyH2}>{t('howTrakWorks:engineLabel')}</h2>
          <div className="mt-2.5 space-y-2.5 text-[12px] text-ink-2 leading-relaxed"
            style={{ fontFamily: 'var(--t-font)' }}>
            <p>
              {t('howTrakWorks:engineStartBefore')}<span className="text-ink font-medium">{(6.5).toLocaleString(i18n.language)}</span>{t('howTrakWorks:engineStartAfter')}
            </p>
            <p>{t('howTrakWorks:engineAdjust')}</p>
            <p>{t('howTrakWorks:engineCoach')}</p>
          </div>
        </div>

        {/* Why bands not numbers: it names three bands in their readable shades (TRAK-229). */}
        <div className="rounded-2xl p-5 laptop:p-6 border border-line bg-surface">
          <h2 className={familyH2}>{t('howTrakWorks:whyLabel')}</h2>
          <p className="text-[12px] text-ink-2 mt-2.5 leading-relaxed"
            style={{ fontFamily: 'var(--t-font)' }}>
            {t('howTrakWorks:why1')}<span style={{ color: BAND_TEXT.Good }}>{bandWord('Good')}</span>{t('howTrakWorks:why2')}<span
              style={{ color: BAND_TEXT.Difficult }}>{bandWord('Difficult')}</span>{t('howTrakWorks:why3')}<span
              style={{ color: BAND_TEXT.Exceptional }}>{bandWord('Exceptional')}</span>{t('howTrakWorks:why4')}
          </p>
        </div>
      </div>

      <NavBar role={role} activeTab={location.pathname} onNavigate={navigate} />
    </MobileShell>
  )
}
