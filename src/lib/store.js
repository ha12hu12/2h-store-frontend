import { useSyncExternalStore } from 'react'

// مخزن صغير (بدل مكتبة): يحتفظ بحالة، ويُعلم المشتركين لما تتغير
export function createStore(initial) {
  let state = initial
  const subs = new Set()
  return {
    get: () => state,
    set(next) {
      const value = typeof next === 'function' ? next(state) : next
      if (Object.is(value, state)) return
      state = value
      subs.forEach((fn) => fn())
    },
    subscribe(fn) {
      subs.add(fn)
      return () => subs.delete(fn)
    },
  }
}

export const useStore = (store) => useSyncExternalStore(store.subscribe, store.get, store.get)
