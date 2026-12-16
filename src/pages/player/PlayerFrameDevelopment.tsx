import { Navigate } from 'react-router-dom'

/* TRAK-775 (Stats and Development 2/6, index TRAK-773): Development (/player/development) opens on Objectives:
   Development is "what do I do next?". TRAK-856: always, now the player look has no switch. */
export default function PlayerFrameDevelopment() {
  return <Navigate to="/player/development/objectives" replace />
}
