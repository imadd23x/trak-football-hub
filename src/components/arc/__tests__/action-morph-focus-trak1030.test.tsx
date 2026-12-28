/**
 * TRAK-1030: Create's form takes the cursor to its first control two frames after it opens. On a slow phone those frames
 * come after the coach has tapped Title: the cursor stays there, and what they type is kept.
 */
import { afterEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ActionMorph } from '../action-morph/action-morph'

const form = { id: 'event', title: 'New event', content: <><button aria-pressed="true">Training</button><input aria-label="Title" /></> }

/** The form, just opened from the menu. The returned call lets the frames it waits for go by. */
function openForm() {
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run))
  const shape = (view: string) => <ActionMorph label="Create" trigger="+" rows={[]} faces={[form]} view={view} onViewChange={() => {}} onSelect={() => {}} />
  render(shape('menu')).rerender(shape('event'))
  return () => { while (frames.length) frames.shift()!(0) }
}
afterEach(() => { vi.unstubAllGlobals() })

it('a coach already in Title stays there, and what they type is kept', async () => {
  const framesGoBy = openForm()
  const title = await screen.findByLabelText('Title')
  await userEvent.click(title)
  framesGoBy()
  await userEvent.keyboard('Rondos')
  expect(title).toHaveValue('Rondos')
})

it('a form nobody has touched gets the cursor on its first control', async () => {
  const framesGoBy = openForm()
  const first = await screen.findByRole('button', { name: 'Training' })
  framesGoBy()
  expect(first).toHaveFocus()
})
