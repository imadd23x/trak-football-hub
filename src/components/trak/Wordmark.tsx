/** TRAK on the signed-out screens. A drawing, not text: its size is its own, outside the named text sizes (TRAK-980). */
export function Wordmark({ size }: { size: 60 | 72 }) {
  return <h1 className="select-none leading-none text-ink"
    style={{ fontFamily: 'var(--t-font)', fontSize: size, fontWeight: 400, letterSpacing: '-0.04em' }}>TRAK</h1>
}
