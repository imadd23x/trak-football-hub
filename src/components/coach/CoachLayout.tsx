import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'

/* TRAK-199 (team decision, 21 Oct): a coach's screens use a tablet's or a
   laptop's width; players and parents keep the phone column on every device.
   While a coach is signed in, html[data-layout="coach"] switches on the wider
   page widths and the laptop rail in src/index.css. On a phone nothing changes. */
/** The sign-in and set-up pages look the same whoever opens them. */
const SIGNED_OUT = /^\/($|onboarding\/|reset-password|auth\/|parent-in)/

export function CoachLayout() {
  const { profile } = useAuth()
  const { pathname } = useLocation()
  const coach = profile?.role === 'coach'
  // TRAK-985: every role has orange pill buttons (src/index.css) but the player, whose buttons follow the player's look.
  const player = profile?.role === 'player' && !SIGNED_OUT.test(pathname)

  // Before the browser paints, so a coach's first screen already opens at its width.
  useLayoutEffect(() => {
    const root = document.documentElement
    if (coach) root.dataset.layout = 'coach'
    else delete root.dataset.layout
  }, [coach])
  useLayoutEffect(() => {
    const root = document.documentElement
    if (player) root.dataset.person = 'player'
    else delete root.dataset.person
  }, [player])

  return null
}
