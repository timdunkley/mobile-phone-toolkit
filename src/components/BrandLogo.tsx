import { cn } from '../lib'

const BRANDS_WITH_LOGOS = [
  'apple', 'asus', 'caterpillar', 'google', 'honor', 'huawei',
  'lenovo', 'lg', 'motorola', 'nokia', 'oneplus', 'oppo',
  'samsung', 'sony', 'vivo', 'xiaomi',
]

const FALLBACK_COLORS: Record<string, string> = {
  realme: 'bg-yellow-500',
  poco: 'bg-orange-500',
  redmi: 'bg-red-600',
  nothing: 'bg-white dark:bg-surface-800 border border-surface-300 dark:border-surface-600',
}

const FALLBACK_LETTERS: Record<string, string> = {
  realme: 'R',
  poco: 'P',
  redmi: 'R',
  nothing: 'N',
}

const FALLBACK_TEXT_COLORS: Record<string, string> = {
  realme: 'text-white',
  poco: 'text-white',
  redmi: 'text-white',
  nothing: 'text-surface-700 dark:text-surface-300',
}

interface BrandLogoProps {
  brand: string
  className?: string
  size?: number
}

export function BrandLogo({ brand, className, size = 24 }: BrandLogoProps) {
  const key = brand.toLowerCase()
  const hasLogo = BRANDS_WITH_LOGOS.includes(key)

  if (hasLogo) {
    return (
      <img
        src={`/brands/${key}.svg`}
        alt={`${brand} logo`}
        width={size}
        height={size}
        className={cn('shrink-0', className)}
        style={{ width: size, height: size, objectFit: 'contain' }}
        loading="lazy"
      />
    )
  }

  const letter = FALLBACK_LETTERS[key] ?? brand.charAt(0).toUpperCase()
  const bgColor = FALLBACK_COLORS[key] ?? 'bg-surface-200 dark:bg-surface-700'
  const textColor = FALLBACK_TEXT_COLORS[key] ?? 'text-surface-600 dark:text-surface-300'

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-md text-xs font-bold shrink-0',
        bgColor,
        textColor,
        className,
      )}
      style={{ width: size, height: size }}
      aria-label={`${brand} logo`}
    >
      {letter}
    </span>
  )
}
