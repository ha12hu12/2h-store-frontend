import { QueryClient, onlineManager } from '@tanstack/react-query'
import { get, set, del, createStore } from 'idb-keyval'
import { APP_VERSION } from '../config'

const WEEK = 7 * 24 * 3600 * 1000

// React Query ما يقرأ حالة النت وقت الفتح، فلو انفتح التطبيق بدون نت يحاول يجلب وينفشل. نعرّفه من البداية.
onlineManager.setOnline(navigator.onLine)

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: WEEK,
      refetchOnWindowFocus: true,
      retry: (count, err) => (err?.status >= 400 && err?.status < 500 ? false : count < 2),
    },
    mutations: { retry: false },
  },
})

/* نحفظ آخر بيانات في IndexedDB عشان التطبيق يفتح ويعرض المنتجات حتى بدون نت */
const store = createStore('2h-store-cache', 'kv')
const KEEP_PAGES = 3 // نحفظ أول 3 صفحات فقط من المنتجات (الصور نصوص وتكبّر الحجم)

function trim(client) {
  const queries = client.clientState.queries.map((q) => {
    const d = q.state.data
    if (q.queryKey[0] === 'products' && d?.pages) {
      return { ...q, state: { ...q.state, data: { pages: d.pages.slice(0, KEEP_PAGES), pageParams: d.pageParams.slice(0, KEEP_PAGES) } } }
    }
    return q
  })
  return { ...client, clientState: { ...client.clientState, queries } }
}

export const persister = {
  persistClient: async (client) => {
    try {
      await set('rq', trim(client), store)
    } catch {
      /* التخزين ممتلئ أو غير متاح: نكمل بدون حفظ */
    }
  },
  restoreClient: async () => {
    try {
      return await get('rq', store)
    } catch {
      return undefined
    }
  },
  removeClient: async () => {
    try {
      await del('rq', store)
    } catch {
      /* تجاهل */
    }
  },
}

export const persistOptions = {
  persister,
  maxAge: WEEK,
  buster: APP_VERSION,
  dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' },
}
