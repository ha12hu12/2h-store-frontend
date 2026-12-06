// سيرفر تجريبي (Mock) يقلّد الباك إند حق 2h-store في الذاكرة.
// يفيدك تجرّب الواجهة بدون ما تشغّل FastAPI:  npm run mock   (ثم npm run dev مع DEV_API_TARGET=http://localhost:8000)
import http from 'node:http'
import { randomBytes } from 'node:crypto'

const PORT = Number(process.env.PORT || 8000)
const TOKEN_TTL = Number(process.env.MOCK_TOKEN_TTL || 900) * 1000
const DELAY = Number(process.env.MOCK_DELAY || 0)

const svg = (c1, c2, label) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='640' height='480'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${c1}'/><stop offset='1' stop-color='${c2}'/></linearGradient></defs><rect width='640' height='480' fill='url(#g)'/><text x='320' y='270' font-size='80' text-anchor='middle' fill='white' font-family='sans-serif'>${label}</text></svg>`)}`

let seq = { user: 10, product: 100, cart: 500 }
let users, products, carts, idem, accessTokens, refreshTokens, deviceTokens, stats

function reset() {
  users = [
    { id: 1, username: 'hussein', password: '123456', money: 500 },
    { id: 2, username: 'hassan', password: '123456', money: 300 },
    { id: 3, username: 'sara', password: '123456', money: 250 },
    { id: 4, username: 'noor', password: '123456', money: 120 },
  ]
  const P = (id, owner, name, price, amount, c1, c2, extra = {}) => ({ id, owner_id: owner, product_name: name, description: `وصف ${name}. منتج ممتاز بحالة جيدة، التسليم داخل العائلة.`, amount, price, image_url: svg(c1, c2, name.slice(0, 6)), pledge_shares: null, ...extra })
  products = [
    P(1, 2, 'سماعة بلوتوث', 120, 3, '#3a54a4', '#90d0fe'),
    P(2, 3, 'رواية الأيام', 35, 5, '#6b4aa4', '#d0a0fe'),
    P(3, 2, 'علبة حلويات', 60, 0, '#a4543a', '#fed090'),
    P(4, 1, 'شاحن سريع', 45.5, 8, '#2a7a5a', '#90fed0'),
    P(5, 4, 'حقيبة ظهر', 210, 2, '#283236', '#90a0b0'),
    P(6, 3, 'ساعة رياضية', 330, 1, '#a43a6b', '#feb0d0'),
    P(7, 2, 'قهوة مختصة 250 جرام', 55, 12, '#4a3a2a', '#d0b090'),
    P(8, 4, 'طقم أكواب', 80, 4, '#3a7aa4', '#b0e0fe'),
    P(9, 2, 'هدية لأمي (قَطّة)', 100, 1, '#a43a3a', '#feb0b0', { pledge_shares: { hussein: 40, sara: 30, noor: 30 } }),
    P(10, 1, 'لوحة مفاتيح', 150, 2, '#203c94', '#90d0fe'),
  ]
  carts = []
  idem = new Map()
  accessTokens = new Map()
  refreshTokens = new Map()
  deviceTokens = []
  stats = { buyPosts: 0, refreshes: 0, buyByProduct: {}, dropNextBuy: false }
}
reset()

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers })
  res.end(body === undefined ? '' : JSON.stringify(body))
}
const readBody = (req) =>
  new Promise((resolve) => {
    let s = ''
    req.on('data', (c) => (s += c))
    req.on('end', () => {
      try {
        resolve(s ? JSON.parse(s) : {})
      } catch {
        resolve({})
      }
    })
  })
const cookies = (req) =>
  Object.fromEntries(
    (req.headers.cookie || '')
      .split(';')
      .filter(Boolean)
      .map((c) => {
        const i = c.indexOf('=')
        return [c.slice(0, i).trim(), c.slice(i + 1).trim()]
      }),
  )
const cookieHeader = (value, maxAge) => `refresh_token=${value}; Max-Age=${maxAge}; Path=/auth; HttpOnly; Secure; SameSite=None`

const userOf = (id) => users.find((u) => u.id === id)
const pub = (u) => ({ id: u.id, username: u.username })
function authUser(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer /i, '')
  const rec = accessTokens.get(t)
  return rec && rec.exp > Date.now() ? userOf(rec.userId) : null
}
const newAccess = (userId) => {
  const t = `at-${randomBytes(8).toString('hex')}`
  accessTokens.set(t, { userId, exp: Date.now() + TOKEN_TTL })
  return t
}
function issueRefresh(res, userId, extra) {
  const t = `rt-${randomBytes(12).toString('hex')}`
  refreshTokens.set(t, { userId, revoked: false })
  return { 'Set-Cookie': cookieHeader(t, 2592000), ...extra }
}

const cur = (id) => Buffer.from(String(id)).toString('base64')
const uncur = (c) => Number(Buffer.from(c || '', 'base64').toString() || 0)
function page(list, q, max) {
  const first = Math.min(Number(q.get('first')) || 10, max)
  const after = q.get('after') ? uncur(q.get('after')) : 0
  const rest = list.filter((x) => x.id > after).sort((a, b) => a.id - b.id)
  const slice = rest.slice(0, first)
  return { edges: slice.map((n) => ({ node: n, cursor: cur(n.id) })), pageInfo: { hasNextPage: rest.length > first, endCursor: slice.length ? cur(slice[slice.length - 1].id) : null } }
}

const productOut = (p, me, mask) => {
  let shares = p.pledge_shares
  if (shares && mask) shares = me && me.username in shares ? { [me.username]: shares[me.username] } : { message: 'you are not part of the pledge' }
  return { id: p.id, product_name: p.product_name, description: p.description, amount: p.amount, price: p.price, image_url: p.image_url, pledge_shares: shares, owner: pub(userOf(p.owner_id)) }
}

async function handle(req, res) {
  if (DELAY) await new Promise((r) => setTimeout(r, DELAY))
  const url = new URL(req.url, 'http://x')
  const path = url.pathname
  const q = url.searchParams
  const m = req.method
  const body = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(m) ? await readBody(req) : {}
  const ck = cookies(req)
  let mt

  // أدوات للاختبار
  if (path === '/__mock/state') return send(res, 200, { carts, buyPosts: stats.buyPosts, refreshes: stats.refreshes, buyByProduct: stats.buyByProduct, productList: products.map((p) => ({ id: p.id, name: p.product_name, amount: p.amount, price: p.price })), products: products.length, deviceTokens, users: users.map((u) => ({ username: u.username, money: u.money })) })
  if (path === '/__mock/reset') return reset(), send(res, 200, { ok: true })
  if (path === '/__mock/dropNextBuy') return (stats.dropNextBuy = true), send(res, 200, { ok: true }) // يعالج الشراء لكن يقطع الاتصال قبل الرد
  if (path === '/__mock/setAmount') return (products.find((x) => x.id === Number(q.get('id'))).amount = Number(q.get('amount'))), send(res, 200, { ok: true })
  if (path === '/__mock/expire') return accessTokens.clear(), send(res, 200, { ok: true }) // يخلّي كل access token منتهي

  /* ----- auth ----- */
  if (m === 'POST' && path === '/auth/login') {
    const u = users.find((x) => x.username === body.username)
    if (!u) return send(res, 404, { detail: `there is no user with ${body.username} username` })
    if (u.password !== body.password) return send(res, 404, { detail: 'Could not validate credentials' })
    return send(res, 200, { access_token: newAccess(u.id), token_type: 'bearer' }, issueRefresh(res, u.id))
  }
  if (m === 'POST' && path === '/auth/refresh') {
    const t = ck.refresh_token
    if (!t) return send(res, 401, { detail: 'no token was givin ): ' })
    const rec = refreshTokens.get(t)
    if (!rec) return send(res, 401, { detail: 'could not find the token' })
    if (rec.revoked) {
      for (const r of refreshTokens.values()) if (r.userId === rec.userId) r.revoked = true // كشف السرقة
      return send(res, 401, { detail: 'someone tried to steal the tokens... we revoked all tokens dw :)' })
    }
    rec.revoked = true
    stats.refreshes++
    return send(res, 200, { access_token: newAccess(rec.userId), token_type: 'bearer' }, issueRefresh(res, rec.userId))
  }
  if (m === 'POST' && path === '/auth/logout') {
    const rec = refreshTokens.get(ck.refresh_token)
    if (rec) rec.revoked = true
    return send(res, 200, { message: 'successfully logged out' }, { 'Set-Cookie': cookieHeader('', 0) })
  }

  /* ----- كل الباقي يحتاج توكن ----- */
  if (m === 'POST' && path === '/users') {
    if (users.some((u) => u.username === body.username)) return send(res, 409, { detail: `account with user:${body.username} already exist.` })
    const u = { id: ++seq.user, username: body.username, password: body.password, money: 0 }
    users.push(u)
    return send(res, 201, pub(u))
  }
  const me = authUser(req)
  if (!me) return send(res, 401, { detail: 'Could not validate credentials' })

  if (m === 'GET' && path === '/users/me') return send(res, 200, { id: me.id, username: me.username, money: me.money })
  if (m === 'GET' && path === '/users') return send(res, 200, page(users.map(pub), q, 5))
  if (m === 'PATCH' && path === '/users/money') return (me.money = body.money), send(res, 200, { message: 'updated' })
  if (m === 'PATCH' && path === '/users/username') {
    if (users.some((u) => u.username === body.username)) return send(res, 500, { detail: 'Internal Server Error' })
    me.username = body.username
    return send(res, 200, { message: 'updated' })
  }
  if (m === 'PUT' && path === '/users/password') {
    if (body.current_password !== me.password) return send(res, 403, { detail: 'incorrect current password' })
    me.password = body.new_password
    return send(res, 200, { message: 'updated' })
  }
  if (m === 'DELETE' && path === '/users') {
    users = users.filter((u) => u.id !== me.id)
    products = products.filter((p) => p.owner_id !== me.id)
    return send(res, 204)
  }
  if (m === 'POST' && path === '/device-token') {
    if (!deviceTokens.includes(body.token)) deviceTokens.push(body.token)
    return send(res, 201, { message: 'saved' })
  }

  /* ----- products ----- */
  if (m === 'GET' && path === '/products/my') return send(res, 200, page(products.filter((p) => p.owner_id === me.id).map((p) => productOut(p, me, false)), q, 10))
  if (m === 'GET' && path === '/products') return send(res, 200, page(products.map((p) => productOut(p, me, true)), q, 10))
  if (m === 'POST' && path === '/products') {
    const k = `${me.id}:${body.idempotency_key}`
    if (idem.has(k)) {
      const p = products.find((x) => x.id === idem.get(k))
      return p ? send(res, 201, productOut(p, me, false)) : send(res, 409, { detail: 'the product was deleted but the id is still synced' })
    }
    const p = { id: ++seq.product, owner_id: me.id, product_name: body.product_name, description: body.description ?? null, amount: body.amount, price: body.price, image_url: body.image_url ?? null, pledge_shares: body.pledge_shares ?? null }
    products.push(p)
    idem.set(k, p.id)
    return send(res, 201, productOut(p, me, false))
  }
  if ((mt = path.match(/^\/products\/(\d+)$/))) {
    const p = products.find((x) => x.id === Number(mt[1]))
    if (!p) return send(res, 404, { detail: 'Order not found' })
    if (m === 'GET') return send(res, 200, productOut(p, me, false))
    if (p.owner_id !== me.id) return send(res, 403, { detail: 'not allowed' })
    if (m === 'PATCH') return Object.assign(p, body), send(res, 200, { message: 'updated', updated_data: body })
    if (m === 'DELETE') return (products = products.filter((x) => x.id !== p.id)), send(res, 204)
  }

  /* ----- carts ----- */
  if (m === 'GET' && path === '/carts/me') return send(res, 200, page(carts.filter((c) => c.user_id === me.id).map((c) => ({ id: c.id, product: productOut(products.find((p) => p.id === c.product_id), me, true), status: false })), q, 10))
  if (m === 'GET' && path === '/carts/unpaid_sells') {
    const mine = carts.filter((c) => products.find((p) => p.id === c.product_id)?.owner_id === me.id)
    return send(res, 200, page(mine.map((c) => ({ id: c.id, buyer: pub(userOf(c.user_id)), product: productOut(products.find((p) => p.id === c.product_id), me, false), status: false })), q, 10))
  }
  if ((mt = path.match(/^\/carts\/pledges\/(\d+)$/)) && m === 'POST') {
    const p = products.find((x) => x.id === Number(mt[1]))
    if (!p) return send(res, 404, { detail: 'Order not found' })
    const share = p.pledge_shares?.[me.username]
    if (share == null) return send(res, 403, { detail: 'you are not part of the pledge' })
    if (me.money < share) return send(res, 409, { detail: `you dont have enough cash to put in pledge: ${share}` })
    me.money -= share
    carts.push({ id: ++seq.cart, user_id: me.id, product_id: p.id })
    return send(res, 201, { message: 'done' })
  }
  if ((mt = path.match(/^\/carts\/(\d+)$/))) {
    if (m === 'POST') {
      stats.buyPosts++
      stats.buyByProduct[mt[1]] = (stats.buyByProduct[mt[1]] || 0) + 1
      const p = products.find((x) => x.id === Number(mt[1]))
      if (!p) return send(res, 404, { detail: 'Order not found' })
      if (p.amount <= 0) return send(res, 409, { detail: 'the product is out! - sry' })
      if (me.money < p.price) return send(res, 409, { detail: `you dont have enough cash to buy: ${p.price}` })
      p.amount -= 1
      me.money -= p.price
      const c = { id: ++seq.cart, user_id: me.id, product_id: p.id }
      carts.push(c)
      if (stats.dropNextBuy) {
        stats.dropNextBuy = false
        return req.socket.destroy()
      }
      return send(res, 201, { id: c.id })
    }
    const c = carts.find((x) => x.id === Number(mt[1]))
    if (!c) return send(res, 404, { detail: 'cart not found' })
    const p = products.find((x) => x.id === c.product_id)
    if (m === 'PATCH') {
      const share = p.pledge_shares?.[userOf(c.user_id).username]
      me.money += share ?? p.price
      if (share != null) p.price -= share
      carts = carts.filter((x) => x.id !== c.id)
      if (p.pledge_shares && p.price <= 0) products = products.filter((x) => x.id !== p.id)
      return send(res, 200, { message: 'collected' })
    }
    if (m === 'DELETE') {
      if (c.user_id !== me.id) return send(res, 403, { detail: 'not allowed' })
      me.money += p.price
      p.amount += 1
      carts = carts.filter((x) => x.id !== c.id)
      return send(res, 204)
    }
  }
  return send(res, 404, { detail: 'Not Found' })
}

http
  .createServer((req, res) => handle(req, res).catch((e) => (console.error(e), send(res, 500, { detail: 'Internal Server Error' }))))
  .listen(PORT, () => console.log(`mock api on http://localhost:${PORT}  (hussein / 123456)`))
