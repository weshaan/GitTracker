import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"

import { GuestRoute } from "@/components/auth/GuestRoute"
import { ProtectedRoute } from "@/components/auth/ProtectedRoute"
import { ConfigErrorScreen } from "@/components/layout/ConfigErrorScreen"
import { AuthProvider } from "@/hooks/AuthProvider"
import { AppLayout } from "@/layouts/AppLayout"
import { supabaseConfigError } from "@/lib/supabase"
import { CohortDetailPage } from "@/pages/CohortDetailPage"
import { CohortsPage } from "@/pages/CohortsPage"
import { DashboardPage } from "@/pages/DashboardPage"
import { GsocOrganizationsPage } from "@/pages/GsocOrganizationsPage"
import { LoginPage } from "@/pages/LoginPage"
import { NotFoundPage } from "@/pages/NotFoundPage"
import { PlaybookPage } from "@/pages/PlaybookPage"
import { ReportsPage } from "@/pages/ReportsPage"
import { StudentProfilePage } from "@/pages/StudentProfilePage"
import { StudentsPage } from "@/pages/StudentsPage"
import { SyncPage } from "@/pages/SyncPage"

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/playbook" element={<PlaybookPage />} />
          <Route
            path="/The-Open-Source-Contributor-Playbook.pdf"
            element={<Navigate to="/playbook" replace />}
          />
          {supabaseConfigError ? (
            <Route
              path="*"
              element={<ConfigErrorScreen message={supabaseConfigError} />}
            />
          ) : null}
          {supabaseConfigError ? null : (
            <Route element={<GuestRoute />}>
              <Route path="/login" element={<LoginPage />} />
            </Route>
          )}
          {supabaseConfigError ? null : (
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/students" element={<StudentsPage />} />
                <Route path="/students/:studentId" element={<StudentProfilePage />} />
                <Route path="/cohorts" element={<CohortsPage />} />
                <Route path="/cohorts/:cohortId" element={<CohortDetailPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/gsoc-organizations" element={<GsocOrganizationsPage />} />
                <Route path="/sync" element={<SyncPage />} />
              </Route>
            </Route>
          )}
          {supabaseConfigError ? null : (
            <Route path="/signup" element={<Navigate to="/login" replace />} />
          )}
          {supabaseConfigError ? null : (
            <Route path="*" element={<NotFoundPage />} />
          )}
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
