import { Banknote, Receipt } from 'lucide-react'
import type { SearchModule } from '../types'

export const finance: SearchModule = {
  id: 'finance',
  lists: [{ source: 'invoice', path: '/finance/invoices', label: 'search.scope.invoice' }],
  entries: [
    {
      id: 'take-payment',
      kind: 'action',
      title: 'search.action.payment',
      icon: Banknote,
      href: '/finance/payments/record',
      roles: ['admin', 'accountant'],
      permission: { action: 'manage', resource: 'billing' },
      requiresActiveSchool: true,
      usual: { accountant: 1 },
    },
    {
      id: 'bill-students',
      kind: 'action',
      title: 'search.action.invoices',
      icon: Receipt,
      href: '/finance/invoices/generate',
      roles: ['admin', 'accountant'],
      permission: { action: 'manage', resource: 'billing' },
      requiresActiveSchool: true,
      usual: { admin: 2, accountant: 2 },
    },
  ],
}
