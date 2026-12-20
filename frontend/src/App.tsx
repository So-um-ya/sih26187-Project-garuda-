import React, { Suspense, lazy } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { ThemeProvider } from './hooks/useTheme'
import Login from './pages/Login'
import Layout from './components/Layout'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const CameraManagement = lazy(() => import('./pages/CameraManagement'))
const ZoneEditor = lazy(() => import('./pages/ZoneEditor'))
const Identities = lazy(() => import('./pages/Identities'))
const EventHistory = lazy(() => import('./pages/EventHistory'))
const Analytics = lazy(() => import('./pages/Analytics'))
const SystemHealth = lazy(() => import('./pages/SystemHealth'))
const Settings = lazy(() => import('./pages/Settings'))
const AuthorizationManagement = lazy(() => import('./pages/AuthorizationManagement'))
const Attendance = lazy(() => import('./pages/Attendance'))
const TacticalRadarPage = lazy(() => import('./pages/TacticalRadarPage'))
const AILearningLab = lazy(() => import('./pages/AILearningLab'))
const BlockchainVault = lazy(() => import('./pages/BlockchainVault'))
const CyberSecurityHub = lazy(() => import('./pages/CyberSecurityHub'))

function RouteLoader() {
  return (
    <div className="flex items-center justify-center h-64 text-xs font-mono text-slate-400">
      Loading module...
    </div>
  )
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { token } = useAuth()
  if (!token) return <Navigate to="/login" replace />
  return <>{children}</>
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Layout>
              <Suspense fallback={<RouteLoader />}>
                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/tactical-map" element={<TacticalRadarPage />} />
                  <Route path="/cameras" element={<CameraManagement />} />
                  <Route path="/zones" element={<ZoneEditor />} />
                  <Route path="/identities" element={<Identities />} />
                  <Route path="/authorization" element={<AuthorizationManagement />} />
                  <Route path="/attendance" element={<Attendance />} />
                  <Route path="/blockchain" element={<BlockchainVault />} />
                  <Route path="/cybersecurity" element={<CyberSecurityHub />} />
                  <Route path="/learning-lab" element={<AILearningLab />} />
                  <Route path="/history" element={<EventHistory />} />
                  <Route path="/analytics" element={<Analytics />} />
                  <Route path="/system-health" element={<SystemHealth />} />
                  <Route path="/settings" element={<Settings />} />
                </Routes>
              </Suspense>
            </Layout>
          </ProtectedRoute>
        }
      />
    </Routes>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </ThemeProvider>
  )
}
