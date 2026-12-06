import { useMemo } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, loadAll } from './api'
import { useQueue } from './queue'

export const flatten = (data) => data?.pages.flatMap((p) => p.edges.map((e) => e.node)) ?? []

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api('/users/me') })

// الصفحة الرئيسية: صفحات من 10 منتجات (cursor) نحمّل التالية مع التمرير
export const useProducts = () =>
  useInfiniteQuery({
    queryKey: ['products'],
    queryFn: ({ pageParam }) => api('/products', { query: { first: 10, after: pageParam } }),
    initialPageParam: undefined,
    getNextPageParam: (last) => (last.pageInfo.hasNextPage ? last.pageInfo.endCursor : undefined),
  })

// تفاصيل المنتج: نعرض فوراً اللي عندنا من القائمة، وبالخلفية نجيب الأحدث (فيه الوصف)
export function useProduct(id) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: ['product', id],
    queryFn: () => api(`/products/${id}`),
    initialData: () => {
      for (const [, data] of qc.getQueriesData({ queryKey: ['products'] })) {
        const hit = data?.pages?.flatMap((p) => p.edges.map((e) => e.node)).find((n) => n.id === id)
        if (hit) return hit
      }
      return undefined
    },
    initialDataUpdatedAt: () => Date.now() - 60_000,
  })
}

const fetchMyProducts = () => loadAll('/products/my')
const fetchMyCarts = () => loadAll('/carts/me')
const fetchUnpaid = () => loadAll('/carts/unpaid_sells', { cap: 20 })

export const useMyProducts = () => useQuery({ queryKey: ['mine', 'products'], queryFn: fetchMyProducts })
export const useMyCarts = (opts = {}) => useQuery({ queryKey: ['carts', 'all'], queryFn: fetchMyCarts, ...opts })
export const useUnpaid = (opts = {}) => useQuery({ queryKey: ['unpaid', 'all'], queryFn: fetchUnpaid, ...opts })

// نحمّل مسبقاً (وهم يتحفظون في الجهاز) عشان تشتغل الصفحات بدون نت حتى لو ما زرتها قبل
export function prefetchOfflineData(qc) {
  qc.prefetchQuery({ queryKey: ['me'], queryFn: () => api('/users/me') })
  qc.prefetchQuery({ queryKey: ['carts', 'all'], queryFn: fetchMyCarts })
  qc.prefetchQuery({ queryKey: ['mine', 'products'], queryFn: fetchMyProducts })
  qc.prefetchQuery({ queryKey: ['unpaid', 'all'], queryFn: fetchUnpaid })
}
export const useUsers = () => useQuery({ queryKey: ['users', 'all'], queryFn: () => loadAll('/users', { first: 5, cap: 40 }), staleTime: 5 * 60_000 })

/* ===== العمليات المعلّقة للمستخدم الحالي ===== */
export function usePendingItems() {
  const { items, userId } = useQueue()
  return useMemo(() => items.filter((i) => i.userId === userId), [items, userId])
}

// { [productId]: { delete, update, buy } } عشان نعلّم البطاقات المتأثرة
export function pendingFlags(items) {
  const out = {}
  for (const it of items) {
    if (it.state === 'failed') continue
    const pid = it.payload?.productId
    const key = { 'product.delete': 'delete', 'product.update': 'update', 'cart.buy': 'buy' }[it.type]
    if (pid != null && key) (out[pid] ??= {})[key] = it
  }
  return out
}
