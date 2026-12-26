import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"

import { GuestRoute } from "@/components/auth/GuestRoute"
import { MentorRoute } from "@/components/auth/MentorRoute"
import { ProtectedRoute } from "@/components/auth/ProtectedRoute"
import { ConfigErrorScreen } from "@/components/layout/ConfigErrorScreen"
import { AuthProvider } from "@/hooks/AuthProvider"
import { AppLayout } from "@/layouts/AppLayout"
import { MentorLayout } from "@/layouts/MentorLayout"
import { supabaseConfigError } from "@/lib/supabase"
import { CohortDetailPage } from "@/pages/CohortDetailPage"
import { CohortsPage } from "@/pages/CohortsPage"
import { DashboardPage } from "@/pages/DashboardPage"
import { GsocOrganizationsPage } from "@/pages/GsocOrganizationsPage"
import { AdminsPage } from "@/pages/AdminsPage"
import { AdminMentorStudentPage } from "@/pages/AdminMentorStudentPage"
import { LoginPage } from "@/pages/LoginPage"
import { MentorDetailPage } from "@/pages/MentorDetailPage"
import { MentorHomePage } from "@/pages/MentorHomePage"
import { MentorOverviewPage } from "@/pages/MentorOverviewPage"
import { MentorStudentPage } from "@/pages/MentorStudentPage"
import { MentorsPage } from "@/pages/MentorsPage"
import { OrganizationDetailPage } from "@/pages/OrganizationDetailPage"
import { OrganizationsPage } from "@/pages/OrganizationsPage"
import { NotFoundPage } from "@/pages/NotFoundPage"
import { ReportsPage } from "@/pages/ReportsPage"
import { SetupPasswordPage } from "@/pages/SetupPasswordPage"
import { StudentProfilePage } from "@/pages/StudentProfilePage"
import { StudentsPage } from "@/pages/StudentsPage"
import { SyncPage } from "@/pages/SyncPage"

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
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
                <Route path="/mentors" element={<MentorsPage />} />
                <Route path="/mentors/:mentorId" element={<MentorDetailPage />} />
                <Route path="/mentors/:mentorId/students/:studentId" element={<AdminMentorStudentPage />} />
                <Route path="/organizations" element={<OrganizationsPage />} />
                <Route path="/organizations/:organizationId" element={<OrganizationDetailPage />} />
                <Route path="/admins" element={<AdminsPage />} />
                <Route path="/cohorts" element={<CohortsPage />} />
                <Route path="/cohorts/:cohortId" element={<CohortDetailPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/gsoc-organizations" element={<GsocOrganizationsPage />} />
                <Route path="/sync" element={<SyncPage />} />
              </Route>
            </Route>
          )}
          {supabaseConfigError ? null : (
            <Route element={<MentorRoute />}>
              <Route element={<MentorLayout />}>
                <Route path="/mentor" element={<MentorOverviewPage />} />
                <Route
                  path="/mentor/activity"
                  element={
                    <StudentsPage
                      readOnly
                      title="Student Activity"
                      description="Browse cohort students and open any student profile. This view is read-only."
                      profileBasePath="/mentor/activity"
                      gsocOrganizationsPath="/mentor/gsoc-organizations"
                    />
                  }
                />
                <Route
                  path="/mentor/activity/:studentId"
                  element={
                    <StudentProfilePage
                      readOnly
                      listPath="/mentor/activity"
                      gsocOrganizationsPath="/mentor/gsoc-organizations"
                    />
                  }
                />
                <Route path="/mentor/students" element={<MentorHomePage />} />
                <Route path="/mentor/organizations" element={<OrganizationsPage mentorView />} />
                <Route
                  path="/mentor/organizations/:organizationId"
                  element={<OrganizationDetailPage mentorView />}
                />
                <Route
                  path="/mentor/organizations/:organizationId/students/:studentId"
                  element={<MentorStudentPage />}
                />
                <Route
                  path="/mentor/gsoc-organizations"
                  element={<GsocOrganizationsPage readOnly />}
                />
              </Route>
            </Route>
          )}
          {supabaseConfigError ? null : (
            <Route path="/setup-password" element={<SetupPasswordPage />} />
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
