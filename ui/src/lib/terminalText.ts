// Hooks often write for a terminal: colour codes, and \r to redraw a spinner or progress line.
// The hook panel shows plain text, so both are reduced to what a terminal would leave on screen.

// CSI (colours, cursor moves), OSC (titles, links; ended by BEL or ESC \) and two-byte escapes.
// eslint-disable-next-line no-control-regex
const ESCAPES = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g

/** One line of terminal output as plain text. */
export function terminalLine(line: string): string {
  const plain = line.replace(ESCAPES, '')
  // A \r returns to the line's start, so the last non-empty write wins (a CRLF's \r writes nothing).
  const writes = plain.split('\r').filter(Boolean)
  return writes.length ? writes[writes.length - 1] : ''
}
