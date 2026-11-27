import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Vitest tanpa `globals`, jadi Testing Library tidak membersihkan render antartes secara otomatis.
afterEach(cleanup)
