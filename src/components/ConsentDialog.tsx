import { AlertTriangle, Shield, X } from 'lucide-react'
import { cn } from '../lib'

interface ConsentDialogProps {
  open: boolean
  onConfirm: () => void
  onCancel: () => void
  loading?: boolean
}

export function ConsentDialog({ open, onConfirm, onCancel, loading }: ConsentDialogProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="consent-title">
      <div className="mx-4 w-full max-w-lg animate-in rounded-xl bg-white p-8 shadow-2xl dark:bg-surface-900">
        <div className="mb-6 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <h2 id="consent-title" className="text-lg font-semibold text-surface-900 dark:text-surface-100">
                Ownership Verification Required
              </h2>
              <p className="text-sm text-surface-500">Confirm device ownership to continue</p>
            </div>
          </div>
          <button
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg p-1.5 text-surface-400 transition-colors hover:bg-surface-100 hover:text-surface-600 dark:hover:bg-surface-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-6 space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-900/10">
            <p className="mb-1 text-sm font-medium text-amber-800 dark:text-amber-300">
              By proceeding, you confirm:
            </p>
            <ul className="ml-4 list-disc space-y-1.5 text-sm text-amber-700 dark:text-amber-400">
              <li>You are the legitimate owner of this device</li>
              <li>You have explicit written permission from the owner</li>
              <li>You understand this may void warranty and cause data loss</li>
              <li>You accept all legal responsibility for this action</li>
            </ul>
          </div>

          <div className="rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-900/10">
            <p className="text-xs leading-relaxed text-red-700 dark:text-red-400">
              <strong>⚠️ Legal Warning:</strong> Unauthorized use is illegal. This tool is for
              legitimate device recovery only. Misuse may violate local and international laws.
            </p>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onCancel}
            disabled={loading}
            className="btn-secondary flex-1"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={cn('btn-destructive flex-1', loading && 'opacity-50')}
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Verifying...
              </span>
            ) : (
              <>
                <Shield className="h-4 w-4" />
                I Confirm Ownership
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
