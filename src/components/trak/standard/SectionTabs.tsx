import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'

/** TRAK-983: the underlined words that switch between a page's sections, the same on every role. The page draws the
 *  section itself (often at its own address). An inner page (a match, a training) has them in Arc's page header. */
export function SectionTabs<T extends string>({ label, value, options, onValueChange, onAgain, className }: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onValueChange: (value: T) => void
  /** The tab already shown is selected again. */
  onAgain?: () => void
  className?: string
}) {
  return <Tabs className={`arc w-full min-w-0 ${className ?? ''}`} value={value} onValueChange={next => onValueChange(next as T)}>
    <TabsList fill aria-label={label}>
      {/* The section isn't one of Arc's panels, so a tab names none. */}
      {options.map(option => <TabsTrigger key={option.value} value={option.value} aria-controls={undefined}
        onMouseDown={option.value === value ? onAgain : undefined}
        onKeyDown={event => { if (option.value === value && (event.key === 'Enter' || event.key === ' ')) onAgain?.() }}>{option.label}</TabsTrigger>)}
    </TabsList>
  </Tabs>
}
