import { Navigate } from 'react-router-dom'
import { PLAY_IT_RIGHT } from '@/lib/play-it-right-player'

/* Development (/player/development) opens on its first tab: Play It Right (TRAK-1065, Kostas 29 Dec; Objectives before,
   TRAK-775). */
export default function PlayerFrameDevelopment() {
  return <Navigate to={PLAY_IT_RIGHT} replace />
}
