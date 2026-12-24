import { Chip } from '@/components/trak/standard'

interface PillSelectorProps {
  options: { label: string; value: string }[]
  value: string
  onChange: (value: string) => void
  label?: string
}

export function PillSelector({ options, value, onChange, label }: PillSelectorProps) {
  return (
    <div className="space-y-2">
      {label && (
        <span
          className="text-note font-medium tracking-[0.12em] uppercase text-ink-3"
          style={{ fontFamily: 'var(--t-font-mono)' }}
        >
          {label}
        </span>
      )}
      <div className="flex flex-wrap gap-2">
        {options.map(opt => (
          <Chip
            key={opt.value}
            onClick={() => onChange(opt.value)} on={value === opt.value}>
            {opt.label}
          </Chip>
        ))}
      </div>
    </div>
  )
}
