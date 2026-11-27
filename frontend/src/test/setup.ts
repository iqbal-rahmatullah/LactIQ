import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Vitest tanpa `globals`, jadi Testing Library tidak membersihkan render antartes secara otomatis.
afterEach(cleanup)

// jsdom belum punya showModal/close untuk <dialog> (dipakai komponen Dialog).
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
  this.setAttribute('open', '')
}
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
  this.removeAttribute('open')
  this.dispatchEvent(new Event('close'))
}
