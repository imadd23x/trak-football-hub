import { Bone } from '@/components/trak/Outline'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { cn } from '@/lib/utils'

/** TRAK-726 (player look 3/15): the player's shirt number in kit lettering on an orange square ("you"); his face when
 *  he has no number (null); until it's known (undefined), the shirt's place (TRAK-990). Drawn only, never a link itself:
 *  the frame wraps it where it opens My card. */
export function ShirtBadge({ shirt, name, small, large }: { shirt: number | null | undefined; name: string; small?: boolean; large?: boolean }) {
  if (shirt === undefined) return <Bone className={cn('flex-none', small ? 'size-7 rounded-md' : large ? 'size-16 rounded-xl' : 'size-11 rounded-xl')} />
  if (shirt === null) return <PlayerFace name={name} size={small ? 'sm' : large ? 'xl' : 'lg'} />
  return <span aria-hidden="true" data-shirt={shirt} className={cn('grid flex-none place-items-center bg-you text-on-you font-kit leading-none',
    small ? 'size-7 rounded-md kit-row' : large ? 'size-16 rounded-xl kit-card' : 'size-11 rounded-xl kit-row')}>{shirt}</span>
}
