import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useFeature } from '@/components/trak/parked'

/* TRAK-716: a coach's pictures of their own players, in the private player-pictures bucket, each named by its squad
   player id. Only where the academy's player_pictures switch is on; the database refuses everyone else. */
const BUCKET = 'player-pictures'
const KEY = ['player-pictures'] as const
const NONE: ReadonlyMap<string, string> = new Map()

/** The pictures of these squad players, by id, signed for an hour. A player without one, or a failed read, has none, so
 *  their drawn face shows. */
export function usePlayerPictures(ids: string[]): ReadonlyMap<string, string> {
  const on = useFeature('player_pictures')
  const { data } = useQuery({
    queryKey: [...KEY, ids],
    enabled: on && ids.length > 0,
    staleTime: 30 * 60_000,
    meta: { movesNothing: true },
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(ids, 3600)
      if (error) throw error
      return new Map(data.flatMap(d => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])))
    },
  })
  return on ? data ?? NONE : NONE
}

/** Adds or replaces a player's picture (`file`), or removes it (`null`). */
export function useSavePlayerPicture() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File | null }) => {
      const { error } = file
        ? await supabase.storage.from(BUCKET).upload(id, await shrink(file), { upsert: true, contentType: 'image/jpeg' })
        : await supabase.storage.from(BUCKET).remove([id])
      if (error) throw error
    },
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  })
}

/** At most 800 px on the long side, as a JPEG: well under the bucket's 2 MB, and drawing it again drops the photo's
 *  EXIF, a phone's location included. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 800 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Picture not encoded'))), 'image/jpeg', 0.85))
}
