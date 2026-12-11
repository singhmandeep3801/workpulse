import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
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

const qc = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 10_000, retry: 1 },
  },
})

function PageFallback() {
  return <div className="p-6 text-xs text-muted-foreground">Loading workspace module…</div>
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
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
                  <Route index element={<Overview />} />
                  <Route path="portfolio" element={<Portfolio />} />
                  <Route path="projects" element={<Projects />} />
                  <Route path="projects/:projectId" element={<ProjectWorkspace />} />
                  <Route path="capacity" element={<CapacityPlanner />} />
                  <Route path="my-work" element={<MyWork />} />
                  <Route path="timesheets" element={<Timesheets />} />
                  <Route path="finance" element={<Finance />} />
                  <Route path="reports" element={<Reports />} />
                  <Route path="inbox" element={<Inbox />} />
                  <Route path="client-portal" element={<ClientPortal />} />
                  <Route path="admin" element={<Admin />} />
                  <Route path="profile" element={<Profile />} />
                  <Route path="privacy" element={<Privacy />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster richColors position="bottom-right" />
      </AuthProvider>
    </QueryClientProvider>
  )
}
