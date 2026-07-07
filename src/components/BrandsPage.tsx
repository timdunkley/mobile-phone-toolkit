import { useState, useEffect, useMemo } from 'react'
import { Search, Grid } from 'lucide-react'
import { invoke } from '@tauri-apps/api/core'
import { cn } from '../lib'
import { BrandPanel } from './BrandPanel'
import { BrandLogo } from './BrandLogo'

export function BrandsPage() {
  const [brands, setBrands] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedBrand, setSelectedBrand] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    invoke<string[]>('get_all_brands')
      .then((data) => {
        const sorted = [...data].sort((a, b) => a.localeCompare(b))
        setBrands(sorted)
        if (sorted.length > 0) {
          setSelectedBrand(sorted[0])
        }
        setLoading(false)
      })
      .catch(() => {
        setLoading(false)
      })
  }, [])

  const filteredBrands = useMemo(() => {
    if (!search.trim()) return brands
    return brands.filter((b) => b.toLowerCase().includes(search.toLowerCase()))
  }, [brands, search])

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex gap-2 overflow-x-auto pb-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-9 w-24 animate-pulse rounded-full bg-surface-200 dark:bg-surface-700" />
          ))}
        </div>
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
        </div>
      </div>
    )
  }

  if (brands.length === 0) {
    return (
      <div className="card p-12 text-center">
        <Grid className="mx-auto mb-4 h-12 w-12 text-surface-300" />
        <h2 className="mb-2 text-lg font-semibold">No brands found</h2>
        <p className="text-sm text-surface-500">No phone manufacturers are currently available in the database.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-400" />
        <input
          type="text"
          placeholder="Filter brands..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input w-full pl-9"
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2">
        {filteredBrands.map((brand) => {
          const isActive = brand === selectedBrand
          return (
            <button
              key={brand}
              onClick={() => setSelectedBrand(brand)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-all',
                isActive
                  ? 'bg-brand-600 text-white'
                  : 'border border-surface-300 bg-white text-surface-700 hover:bg-surface-100 dark:border-surface-600 dark:bg-surface-800 dark:text-surface-300 dark:hover:bg-surface-700',
              )}
            >
              <BrandLogo brand={brand} size={18} />
              {brand}
            </button>
          )
        })}
      </div>

      {filteredBrands.length === 0 && (
        <div className="card p-8 text-center">
          <p className="text-sm text-surface-500">No brands match "{search}"</p>
        </div>
      )}

      {selectedBrand && filteredBrands.includes(selectedBrand) && (
        <div key={selectedBrand} className="transition-opacity duration-300">
          <BrandPanel brand={selectedBrand} />
        </div>
      )}
    </div>
  )
}
