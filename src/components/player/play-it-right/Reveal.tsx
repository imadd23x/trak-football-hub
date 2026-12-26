import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { motionTokens } from '@/components/arc/lib/motion-tokens'

/** TRAK-998: what a round shows next rises in, `delay` seconds later if asked; with reduced motion on it only fades, at once. */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduced = useReducedMotion()
  return <motion.div className={className} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
    transition={{ delay: reduced ? 0 : delay, duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}>{children}</motion.div>
}
