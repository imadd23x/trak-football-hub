import { forwardRef, useEffect, useId, useState, type ComponentProps } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from './input'
import { cn } from '@/lib/utils'
import { useTranslation } from '@/lib/i18n'
import { IconButton } from '@/components/trak/standard'

interface PasswordInputProps extends Omit<ComponentProps<'input'>, 'type'> {
  label: string
}

// Keep the native input's value, autocomplete and validation behavior. Each
// field has its own reveal control; clicking it must never submit its form.
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ label, id, className, value, disabled, ...props }, ref) => {
    const generatedId = useId()
    const inputId = id ?? generatedId
    const [visible, setVisible] = useState(false)
    const { t } = useTranslation()
    // Clearing a controlled form should also clear its reveal state.
    useEffect(() => { if (value === '') setVisible(false) }, [value])
    return <div className="relative">
      <Input {...props} ref={ref} id={inputId} aria-label={label}
        type={visible ? 'text' : 'password'} value={value} disabled={disabled}
        className={cn('h-11 pr-12', className)} />
      <IconButton disabled={disabled} aria-controls={inputId} aria-pressed={visible}
        label={t(visible ? 'common:hideWhat' : 'common:showWhat', { what: label.toLowerCase() })}
        onClick={() => setVisible(current => !current)} className="absolute bottom-0 right-0">
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </IconButton>
    </div>
  },
)
PasswordInput.displayName = 'PasswordInput'
