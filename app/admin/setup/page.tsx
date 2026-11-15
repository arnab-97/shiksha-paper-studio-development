import type { Metadata } from 'next'
import { AdminSetupForm } from './admin-setup-form'

export const metadata: Metadata = {
  title: 'Administrator setup | Shiksha Paper Studio',
  description: 'Secure first-time administrator setup for Shiksha Paper Studio.',
  robots: { index: false, follow: false },
}

export default function AdminSetupPage() {
  return <AdminSetupForm />
}
