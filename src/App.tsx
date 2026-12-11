import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { ThemeProvider, useTheme } from '@/context/ThemeContext'
import { hasPermission } from '@/lib/domain/permissions'
import { AuthProvider } from '@/context/AuthContext'
import ProtectedRoute from '@/components/ProtectedRoute'
import Layout from '@/components/Layout'
import Login from '@/pages/Login'
import Signup from '@/pages/Signup'
import AcceptInvite from '@/pages/AcceptInvite'
import ForgotPassword from '@/pages/ForgotPassword'

const Overview = lazy(() => import('@/pages/Overview'))
const Portfolio = lazy(() => import('@/pages/Portfolio'))
const Projects = lazy(() => import('@/pages/Projects'))
const ProjectWorkspace = lazy(() => import('@/pages/ProjectWorkspace'))
const CapacityPlanner = lazy(() => import('@/pages/CapacityPlanner'))
const MyWork = lazy(() => import('@/pages/MyWork'))
const Timesheets = lazy(() => import('@/pages/Timesheets'))
const Finance = lazy(() => import('@/pages/Finance'))
const Reports = lazy(() => import('@/pages/Reports'))
const Inbox = lazy(() => import('@/pages/Inbox'))
const ClientPortal = lazy(() => import('@/pages/ClientPortal'))
const Admin = lazy(() => import('@/pages/Admin'))
const Profile = lazy(() => import('@/pages/Profile'))
const Privacy = lazy(() => import('@/pages/Privacy'))
const Integrations = lazy(() => import('@/pages/Integrations'))
const Automation = lazy(() => import('@/pages/Automation'))
const Billing = lazy(() => import('@/pages/Billing'))
const OrgSettings = lazy(() => import('@/pages/OrgSettings'))

const qc = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 10_000, retry: 1 },
  },
})

/** Each role lands on the first area it may use; client guests never see the internal overview. */
function RoleHome() {
  const { role } = useAuth()
  if (hasPermission(role, 'nav.overview')) return <Overview />
  if (hasPermission(role, 'nav.client_portal')) return <Navigate to="/client-portal" replace />
  return <Navigate to="/my-work" replace />
}

function ThemedToaster() {
  const { resolved } = useTheme()
  return <Toaster richColors position="bottom-right" theme={resolved} />
}

function PageFallback() {
  return <div className="p-6 text-xs text-muted-foreground">Loading workspace module…</div>
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/invite" element={<AcceptInvite />} />
              <Route path="/invite/:token" element={<AcceptInvite />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<Layout />}>
                  <Route index element={<RoleHome />} />
                  <Route element={<ProtectedRoute requiredPermission="nav.portfolio" />}><Route path="portfolio" element={<Portfolio />} /><Route path="intake" element={<Portfolio />} /></Route>
                  <Route element={<ProtectedRoute requiredPermission="nav.projects" />}><Route path="projects" element={<Projects />} /></Route>
                  <Route element={<ProtectedRoute requiredPermission="nav.projects" />}><Route path="projects/:projectId" element={<ProjectWorkspace />} /></Route>
                  <Route element={<ProtectedRoute requiredPermission="nav.capacity" />}><Route path="capacity" element={<CapacityPlanner />} /></Route>
                  <Route element={<ProtectedRoute requiredPermission="nav.my_work" />}><Route path="my-work" element={<MyWork />} /></Route>
                  <Route element={<ProtectedRoute requiredPermission="nav.timesheets" />}><Route path="timesheets" element={<Timesheets />} /></Route>
                  <Route element={<ProtectedRoute requiredPermission="nav.finance" />}><Route path="finance" element={<Finance />} /></Route>
                  <Route element={<ProtectedRoute requiredPermission="nav.reports" />}><Route path="reports" element={<Reports />} /></Route>
                  <Route path="inbox" element={<Inbox />} />
                  <Route element={<ProtectedRoute requiredPermission="nav.client_portal" />}><Route path="client-portal" element={<ClientPortal />} /></Route>
                  <Route element={<ProtectedRoute requiredPermission="nav.admin" />}>
                    <Route path="admin" element={<Admin />} />
                    <Route path="integrations" element={<Integrations />} />
                    <Route path="automation" element={<Automation />} />
                    <Route path="billing" element={<Billing />} />
                    <Route path="settings" element={<OrgSettings />} />
                  </Route>
                  <Route path="profile" element={<Profile />} />
                  <Route path="privacy" element={<Privacy />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        <ThemedToaster />
      </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
