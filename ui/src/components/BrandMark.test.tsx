import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useApp } from '../store'
import { BUSY_DISPLAY_DELAY } from '../hooks'
import { BrandMark } from './BrandMark'

const mount = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BrandMark />
    </QueryClientProvider>,
  ).container.querySelector('svg')!

beforeEach(() => {
  vi.useFakeTimers()
  useApp.setState({ busy: {} })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('brand mark', () => {
  it('has prism fringes behind the strokes and no glint while Git is idle', () => {
    const svg = mount()
    expect(svg.querySelectorAll('.brand-fringe')).toHaveLength(2)
    expect(svg.querySelector('.brand-glint')).toBeNull()
    expect(svg).not.toHaveAttribute('data-working')
  })

  it('runs the glint only once Git has worked a moment, and stops at the end of a pass', () => {
    const svg = mount()
    act(() => useApp.setState({ busy: { 'D:/r': 'fetching' } }))
    expect(svg.querySelector('.brand-glint')).toBeNull()
    act(() => {
      vi.advanceTimersByTime(BUSY_DISPLAY_DELAY)
    })
    const glint = svg.querySelector('.brand-glint')!
    expect(glint).not.toBeNull()

    act(() => useApp.setState({ busy: {} }))
    // Still finishing the pass under way.
    expect(svg.querySelector('.brand-glint')).not.toBeNull()
    fireEvent(glint.querySelector('.late')!, new Event('animationiteration', { bubbles: true }))
    expect(svg.querySelector('.brand-glint')).not.toBeNull()
    act(() => void fireEvent(glint.querySelector('line')!, new Event('animationiteration', { bubbles: true })))
    expect(svg.querySelector('.brand-glint')).toBeNull()
  })

  it('never starts the glint for a quick write', () => {
    const svg = mount()
    act(() => useApp.setState({ busy: { 'D:/r': 'staging' } }))
    act(() => {
      vi.advanceTimersByTime(BUSY_DISPLAY_DELAY / 2)
    })
    act(() => useApp.setState({ busy: {} }))
    act(() => {
      vi.advanceTimersByTime(BUSY_DISPLAY_DELAY)
    })
    expect(svg.querySelector('.brand-glint')).toBeNull()
  })
})
