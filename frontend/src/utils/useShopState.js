import { useEffect, useState } from 'react'
import { buildSlots } from './commerce.js'

const cartsKey = 'acs.carts.v1'
const draftKey = 'acs.pc-draft.v1'
const emptyCart = { key: null, items: {} }
const maxQuantity = 2_147_483_647

function storageState(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Покупатель может продолжать работу с состоянием текущего окна.
  }
}

function newKey() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

function loadCarts() {
  return Object.fromEntries(Object.entries(storageState(cartsKey)).flatMap(([owner, value]) => {
    const countEntries = Object.entries(value?.items ?? {}).filter(([, count]) =>
      Number.isInteger(count) && count > 0 && count <= maxQuantity)
    if (countEntries.length === 0) return []
    const key = /^[a-f0-9-]{36}$/i.test(value?.key) ? value.key : newKey()
    return [[owner, { key, items: Object.fromEntries(countEntries) }]]
  }))
}

function loadDraft() {
  const stored = storageState(draftKey)
  return Object.fromEntries(buildSlots.filter(({ id }) => typeof stored[id] === 'string').map(({ id }) => [id, stored[id]]))
}

function transferGuest(carts, accountId) {
  if (!accountId || !carts.guest) return carts
  const { guest, ...rest } = carts
  const owned = rest[accountId]
  if (!owned?.key) return { ...rest, [accountId]: guest }

  const merged = { ...owned.items }
  for (const [id, amount] of Object.entries(guest.items)) {
    merged[id] = Math.min(maxQuantity, (merged[id] ?? 0) + amount)
  }
  return { ...rest, [accountId]: { key: guest.key, items: merged } }
}

export function useShopState(accountId) {
  const [carts, setCarts] = useState(loadCarts)
  const [draft, setDraft] = useState(loadDraft)
  const owner = accountId || 'guest'
  const cart = transferGuest(carts, accountId)[owner] || emptyCart

  useEffect(() => { store(cartsKey, carts) }, [carts])
  useEffect(() => { store(draftKey, draft) }, [draft])

  function claimGuestCart(customerId) {
    setCarts((current) => transferGuest(current, customerId))
  }

  function changeCart(update) {
    setCarts((current) => {
      const claimed = transferGuest(current, accountId)
      const before = claimed[owner]?.items ?? emptyCart.items
      const items = update(before)
      if (items === before) return claimed
      return { ...claimed, [owner]: Object.keys(items).length ? { key: newKey(), items } : emptyCart }
    })
  }

  function addProducts(products) {
    const lacksStock = (items) => products.find(({ id, stock }) => (items[id] ?? 0) >= stock)
    const unavailable = lacksStock(cart.items)
    if (unavailable) return 'В корзине уже весь доступный остаток «' + unavailable.name + '».'

    changeCart((current) => {
      if (lacksStock(current)) return current
      const added = { ...current }
      for (const { id } of products) added[id] = (added[id] ?? 0) + 1
      return added
    })
    return ''
  }

  function setQuantity(id, quantity) {
    changeCart((current) => {
      if ((current[id] ?? 0) === quantity) return current
      const items = { ...current }
      if (quantity > 0) items[id] = quantity
      else delete items[id]
      return items
    })
  }

  function clearSubmittedCart(key) {
    setCarts((current) => {
      const claimed = transferGuest(current, accountId)
      return claimed[owner]?.key === key ? { ...claimed, [owner]: emptyCart } : claimed
    })
  }

  return { cart, draft, setDraft, addProducts, setQuantity, clearSubmittedCart, claimGuestCart }
}
