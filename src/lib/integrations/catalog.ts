import type { IntegrationProvider } from '@/types'
import type { Feature } from '@/lib/domain/plans'

export interface ProviderDefinition {
  id: IntegrationProvider
  name: string
  category: 'Workspace & calendar' | 'Accounting' | 'Messaging' | 'Documents' | 'Developer'
  description: string
  capabilities: string[]
  /** oauth: authorised through the integrations-oauth Edge Function; webhook: an https endpoint; */
  connect: 'oauth' | 'webhook'
  feature: Feature
  scopes?: string[]
  settings: { key: string; label: string; placeholder?: string; required?: boolean }[]
}

export const PROVIDERS: ProviderDefinition[] = [
  {
    id: 'microsoft365', name: 'Microsoft 365', category: 'Workspace & calendar', connect: 'oauth', feature: 'integrations',
    description: 'Sign-in directory, Outlook calendar sync for milestones and time off, Teams notifications.',
    capabilities: ['Outlook calendar sync', 'Teams channel notifications', 'Directory lookup for invitations'],
    scopes: ['offline_access', 'Calendars.ReadWrite', 'User.Read', 'ChannelMessage.Send'],
    settings: [{ key: 'tenant_domain', label: 'Tenant domain', placeholder: 'contoso.onmicrosoft.com', required: true }, { key: 'calendar_name', label: 'Calendar name', placeholder: 'WorkPulse' }],
  },
  {
    id: 'google_workspace', name: 'Google Workspace', category: 'Workspace & calendar', connect: 'oauth', feature: 'integrations',
    description: 'Google Calendar sync for milestones, time off and assignments.',
    capabilities: ['Google Calendar sync', 'Directory lookup for invitations'],
    scopes: ['https://www.googleapis.com/auth/calendar.events', 'openid', 'email'],
    settings: [{ key: 'domain', label: 'Workspace domain', placeholder: 'example.com', required: true }, { key: 'calendar_name', label: 'Calendar name', placeholder: 'WorkPulse' }],
  },
  {
    id: 'xero', name: 'Xero', category: 'Accounting', connect: 'oauth', feature: 'accounting_sync',
    description: 'Push approved billable time as draft invoices; map clients to Xero contacts.',
    capabilities: ['Draft invoices from approved time', 'Contact mapping', 'CSV import file (works without connecting)'],
    scopes: ['offline_access', 'accounting.transactions', 'accounting.contacts'],
    settings: [{ key: 'revenue_account_code', label: 'Revenue account code', placeholder: '200', required: true }, { key: 'tax_type', label: 'Tax type', placeholder: 'OUTPUT' }],
  },
  {
    id: 'quickbooks', name: 'QuickBooks Online', category: 'Accounting', connect: 'oauth', feature: 'accounting_sync',
    description: 'Create invoices from approved billable time and keep customers in sync.',
    capabilities: ['Invoices from approved time', 'Customer mapping', 'CSV import file (works without connecting)'],
    scopes: ['com.intuit.quickbooks.accounting'],
    settings: [{ key: 'service_item', label: 'Service item name', placeholder: 'Professional services', required: true }],
  },
  {
    id: 'slack', name: 'Slack', category: 'Messaging', connect: 'oauth', feature: 'integrations',
    description: 'Post approvals, blockers and schedule changes to a channel.',
    capabilities: ['Channel notifications', 'Automation action target'],
    scopes: ['chat:write', 'channels:read'],
    settings: [{ key: 'channel', label: 'Default channel', placeholder: '#delivery', required: true }],
  },
  {
    id: 'sharepoint', name: 'SharePoint', category: 'Documents', connect: 'oauth', feature: 'integrations',
    description: 'Link project document libraries alongside WorkPulse file storage.',
    capabilities: ['Link project libraries'],
    scopes: ['Sites.Read.All'],
    settings: [{ key: 'site_url', label: 'Site URL', placeholder: 'https://contoso.sharepoint.com/sites/delivery', required: true }],
  },
  {
    id: 'google_drive', name: 'Google Drive', category: 'Documents', connect: 'oauth', feature: 'integrations',
    description: 'Link shared drives to projects.',
    capabilities: ['Link shared drives'],
    scopes: ['https://www.googleapis.com/auth/drive.readonly'],
    settings: [{ key: 'shared_drive', label: 'Shared drive name', placeholder: 'Client Delivery' }],
  },
  {
    id: 'webhook', name: 'Outgoing webhook', category: 'Developer', connect: 'webhook', feature: 'integrations',
    description: 'Send signed JSON events to your own systems from automation rules.',
    capabilities: ['Automation action target', 'HMAC-signed payloads (server-side secret)'],
    settings: [{ key: 'url', label: 'Endpoint URL (https)', placeholder: 'https://hooks.example.com/workpulse', required: true }],
  },
]

export const providerById = (id: IntegrationProvider) => PROVIDERS.find((p) => p.id === id)!
