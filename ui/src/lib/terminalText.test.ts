import { describe, expect, it } from 'vite-plus/test'
import { terminalLine } from './terminalText'
import { useApp } from '../store'

describe('terminalLine', () => {
  it('drops colour codes a hook prints (gitleaks)', () => {
    expect(terminalLine('Secret:      \x1b[1;3mREDACTED\x1b[0m')).toBe('Secret:      REDACTED')
  })
  it('drops OSC links and keeps their text', () => {
    expect(terminalLine('see \x1b]8;;https://x.test\x07docs\x1b]8;;\x07')).toBe('see docs')
  })
  it('keeps what a spinner redraw leaves on screen', () => {
    expect(terminalLine('⠋ Running\r⠙ Running\r✔ Done')).toBe('✔ Done')
    expect(terminalLine('plain line\r')).toBe('plain line')
  })
})

describe('hook panel lines', () => {
  it('are stored without colour codes, streamed or from the error detail', () => {
    const p = 'C:/r'
    useApp.getState().hooksStarted(p, 'commit')
    useApp.getState().hookOutput(p, '\x1b[31merror\x1b[0m')
    expect(useApp.getState().hookRuns[p].lines).toEqual(['error'])
    useApp.getState().hooksStarted(p, 'commit')
    useApp.getState().hookFailed(
      p,
      { kind: 'hookRejected', message: 'x', detail: 'a \x1b[1mb\x1b[0m', hook: 'pre-commit' } as never,
      {
        kind: 'commit',
        message: 'm',
        amend: false,
        andPush: false,
      } as never,
    )
    expect(useApp.getState().hookRuns[p].lines).toEqual(['a b'])
  })
})
