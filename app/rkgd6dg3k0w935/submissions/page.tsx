import { createClient } from '@/lib/supabase/server'
import { SubmissionsInbox } from '@/components/admin/SubmissionsInbox'
import type { FormSubmission } from '@/types'

export default async function SubmissionsPage() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('form_submissions')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    return (
      <div>
        <h1 className="mb-6 text-2xl font-bold">Form Submissions</h1>
        <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-8 text-center">
          <p className="text-sm font-semibold text-red-700">Failed to load submissions</p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">{error.message}</p>
        </div>
      </div>
    )
  }

  return <SubmissionsInbox submissions={(data ?? []) as FormSubmission[]} />
}
