import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { Select } from './components/Select'

const OPTIONS = [
  { value: 'status', label: 'Sort by status' },
  { value: 'name', label: 'Sort by name' },
  { value: 'behind', label: 'Sort by behind' },
]

function Harness({ onChange = () => {} }: { onChange?: (v: string) => void }) {
  const [v, setV] = useState('status')
  return (
    <>
      <Select
        aria-label="Sort by"
        value={v}
        options={OPTIONS}
        onChange={(x) => {
          setV(x)
          onChange(x)
        }}
      />
      <button>elsewhere</button>
    </>
  )
}

describe('Select (in-app dropdown)', () => {
  afterEach(cleanup)

  it('opens a styled list, marks the current option and picks with a click', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    const box = screen.getByRole('combobox', { name: 'Sort by' })
    expect(box).toHaveTextContent('Sort by status')
    expect(screen.queryByRole('listbox')).toBeNull()
    fireEvent.click(box)
    const list = screen.getByRole('listbox')
    expect(list).toHaveClass('select-list')
    expect(box).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('option', { name: 'Sort by status' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('option', { name: 'Sort by name' }))
    expect(onChange).toHaveBeenCalledWith('name')
    expect(box).toHaveTextContent('Sort by name')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('works from the keyboard like a native select', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    const box = screen.getByRole('combobox', { name: 'Sort by' })
    // Closed: Down changes the value directly, as on Windows.
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    expect(onChange).toHaveBeenLastCalledWith('name')
    // Alt+Down opens; arrows move; Enter picks.
    fireEvent.keyDown(box, { key: 'ArrowDown', altKey: true })
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    expect(box.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: 'Sort by behind' }).id)
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).toHaveBeenLastCalledWith('behind')
    // Escape closes without changing; typing jumps to a match.
    fireEvent.keyDown(box, { key: 'Enter' })
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    fireEvent.keyDown(box, { key: 's' })
    expect(box).toHaveTextContent('Sort by status')
  })

  it('closes on a click elsewhere', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('combobox', { name: 'Sort by' }))
    fireEvent.mouseDown(screen.getByText('elsewhere'))
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})
