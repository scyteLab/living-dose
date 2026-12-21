import { beforeEach, describe, expect, it } from 'vitest'
import { shop } from '@/config/shop'
import { PRODUCTS_BY_ID } from '@/data/products'
import { applyCatalog, isForSale, isRecipeHidden } from '@/lib/catalog/catalog'
import { basketTotals } from '@/lib/shop/cart'
import { checkProductEdit, checkSettings, describeChange } from './catalogAdmin'

describe('live catalogue', () => {
  beforeEach(() => applyCatalog(null))

  it('lays staff prices, names and stock over the app list', () => {
    applyCatalog({
      products: [{ id: 'ugu', name: 'Ugu (fresh)', unit: '300 g', price: 950, active: true, hidden: false }],
      settings: { deliveryFee: 2000, freeDeliveryFrom: 30000 },
    })
    expect(PRODUCTS_BY_ID.ugu).toMatchObject({ name: 'Ugu (fresh)', unit: '300 g', price: 950, available: true })
    expect(shop.deliveryFee).toBe(2000)
    applyCatalog(null)
    expect(PRODUCTS_BY_ID.ugu).toMatchObject({ name: 'Ugu leaves', price: 800 })
    expect(shop.deliveryFee).toBe(1500)
  })

  it('treats products missing from the full server list as not for sale', () => {
    applyCatalog({ products: [{ id: 'ugu', name: 'Ugu leaves', unit: '250 g bunch', price: 800, active: true }] }, { complete: true })
    expect(isForSale(PRODUCTS_BY_ID.ugu)).toBe(true)
    expect(isForSale(PRODUCTS_BY_ID.spinach)).toBe(false)
  })

  it('keeps out-of-stock items in the basket but leaves them out of the order', () => {
    applyCatalog({ products: [{ id: 'spinach', name: 'Spinach', unit: '250 g bunch', price: 700, active: false, hidden: false }] })
    const t = basketTotals({ ugu: 2, spinach: 1 })
    expect(t.lines.map((l) => l.product.id)).toEqual(['ugu'])
    expect(t.unavailable.map((l) => l.product.id)).toEqual(['spinach'])
    expect(t.subtotal).toBe(1600)
  })

  it('hides recipes', () => {
    applyCatalog({ hiddenRecipes: ['jollof-rice'] })
    expect(isRecipeHidden('jollof-rice')).toBe(true)
    applyCatalog(null)
    expect(isRecipeHidden('jollof-rice')).toBe(false)
  })
})

describe('admin checks', () => {
  it('checks product edits', () => {
    expect(checkProductEdit({ name: 'Ugu', unit: '250 g', price: 900 })).toBeNull()
    expect(checkProductEdit({ name: 'U', unit: '250 g', price: 900 })).toBe('name')
    expect(checkProductEdit({ name: 'Ugu', unit: ' ', price: 900 })).toBe('unit')
    expect(checkProductEdit({ name: 'Ugu', unit: '250 g', price: -1 })).toBe('price')
    expect(checkProductEdit({ name: 'Ugu', unit: '250 g', price: 9.5 })).toBe('price')
  })

  it('checks delivery settings', () => {
    expect(checkSettings({ deliveryFee: 1500, freeDeliveryFrom: 25000 })).toBeNull()
    expect(checkSettings({ deliveryFee: -1, freeDeliveryFrom: 25000 })).toBe('fee')
  })

  it('describes changes in plain words for the activity log', () => {
    const before = { name: 'Ugu', unit: '250 g', price: 800, available: true, hidden: false }
    expect(describeChange(before, { ...before, price: 900, available: false })).toBe('price ₦800 → ₦900; out of stock')
    expect(describeChange(before, { ...before, hidden: true, available: false })).toBe('hidden')
    expect(describeChange(before, before)).toBe('')
  })
})
