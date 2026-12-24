/**
 * TRAK-983 (Imad, 23 Dec): one job each. Underline tabs switch between a page's sections, on every role; a segmented
 * control switches the view of the same content; chips filter a list. The look itself, on every role's pages, is
 * measured in e2e/tabs-one-job-trak983.spec.ts.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SectionTabs } from '@/components/trak/standard'

const ROOT = join(process.cwd(), 'src')
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const path = join(dir, entry.name)
  if (entry.isDirectory()) return entry.name === '__tests__' ? [] : files(path)
  return /(?<!\.test)\.tsx$/.test(entry.name) ? [path.slice(ROOT.length + 1)] : []
})
const screens = files(ROOT).filter(name => !name.startsWith('components/arc/') && !name.startsWith('components/ui/')
  && !name.startsWith('components/trak/standard/'))
const using = (pattern: RegExp) => screens.filter(name => pattern.test(readFileSync(join(ROOT, name), 'utf8')))

afterEach(cleanup)

const OPTIONS = [{ value: 'a', label: 'Objectives' }, { value: 'b', label: 'Play It Right' }, { value: 'c', label: 'Reports' }]
function Example({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState('a')
  return <SectionTabs label="Development" value={value} options={OPTIONS} onValueChange={next => { setValue(next); onChange(next) }} />
}

describe('TRAK-983: tabs, segmented controls and chips', () => {
  it('section tabs say which one is shown, and move by click and by arrow keys', async () => {
    const change = vi.fn()
    render(<Example onChange={change} />)
    const shown = () => screen.getAllByRole('tab', { selected: true }).map(tab => tab.textContent)
    expect(screen.getByRole('tablist', { name: 'Development' })).toBeInTheDocument()
    expect(shown()).toEqual(['Objectives'])
    await userEvent.click(screen.getByRole('tab', { name: 'Reports' }))
    expect(shown()).toEqual(['Reports'])
    await userEvent.keyboard('{ArrowLeft}')
    expect(shown()).toEqual(['Play It Right'])
    expect(change.mock.calls).toEqual([['c'], ['b']])
  })

  it('section tabs never point a screen reader at a panel that is not there', () => {
    render(<Example onChange={() => {}} />)
    for (const tab of screen.getAllByRole('tab')) {
      const panel = tab.getAttribute('aria-controls')
      if (panel) expect(document.getElementById(panel)).not.toBeNull()
    }
  })

  it('no screen switches sections with the glass pill', () => {
    expect(using(/glass-segmented/)).toEqual([])
  })

  it('no screen draws a tab row of its own, but the ratings a chart is chosen by', () => {
    expect(using(/role="tablist"/)).toEqual(['components/coach/squad/ReportBands.tsx'])
  })

  it('a list is filtered by chips, never by a segmented control', () => {
    expect(using(/<SegmentedControl(?:(?!\/>).)*?\b(?:onShow|setFilter|setShow)\(/s)).toEqual([])
  })
})
