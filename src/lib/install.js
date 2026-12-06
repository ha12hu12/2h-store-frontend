import { createStore, useStore } from './store'

// نلتقط حدث التثبيت مبكراً (قبل ما React يشتغل) عشان ما يفوتنا
let deferred = null
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
export const installStore = createStore({ canInstall: false, installed: standalone() })

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e
  installStore.set((s) => ({ ...s, canInstall: true }))
})
window.addEventListener('appinstalled', () => {
  deferred = null
  installStore.set({ canInstall: false, installed: true })
})

export const useInstall = () => useStore(installStore)

export async function promptInstall() {
  if (!deferred) return false
  deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  installStore.set((s) => ({ ...s, canInstall: false }))
  return outcome === 'accepted'
}
