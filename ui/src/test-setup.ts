import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// The first render in a test file is slow while the whole suite runs in parallel (cold module
// imports); the default 1 s made the first `findBy…` time out now and then under load. Stays
// below vitest's 5 s test timeout.
configure({ asyncUtilTimeout: 4000 })

// Most tests are about the file lists and the one-file diff; the stacked diff has its own tests
// (diffStack.test.tsx), which switch it on.
import { beforeEach } from 'vite-plus/test'
import { useLayout } from './layout'
beforeEach(() => useLayout.setState({ diffLayout: 'single' }))
