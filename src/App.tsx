import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AuthProvider } from './context/AuthContext';
import { CurriculumProvider } from './context/CurriculumContext';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { SearchModal } from './components/SearchModal';
import { AccountPage } from './pages/AccountPage';
import { AccessPage } from './pages/AccessPage';
import { ActivatePage } from './pages/ActivatePage';
import { AdminPage } from './pages/AdminPage';
import { LoginPage, RegisterPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { TopicPage } from './pages/TopicPage';
import {
  CalculatorLabPage,
  GraphsLabPage,
  PlanimetryLabPage,
  StereometryLabPage,
  TrigLabPage,
} from './pages/LabsPage';

const ProtectedShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ProtectedRoute>
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <Navbar />
      <SearchModal />
      <div className="flex-1">{children}</div>
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-4 px-4 mt-12">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>MathLab ENT 2026 — Интерактивная математическая лаборатория по программе ЕНТ Казахстана</span>
          <span>Формулы · Графики · Планиметрия 2D · Стереометрия 3D</span>
        </div>
      </footer>
    </div>
  </ProtectedRoute>
);

export const App: React.FC = () => {
  return (
    <AppProvider>
      <AuthProvider>
        <CurriculumProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="/access" element={<AccessPage />} />
              <Route path="/activate" element={<ActivatePage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route
                path="/"
                element={
                  <ProtectedShell>
                    <HomePage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/topic/:topicId"
                element={
                  <ProtectedShell>
                    <TopicPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/lab/planimetry"
                element={
                  <ProtectedShell>
                    <PlanimetryLabPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/lab/stereometry"
                element={
                  <ProtectedShell>
                    <StereometryLabPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/lab/graphs"
                element={
                  <ProtectedShell>
                    <GraphsLabPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/lab/trigonometry"
                element={
                  <ProtectedShell>
                    <TrigLabPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/calculator"
                element={
                  <ProtectedShell>
                    <CalculatorLabPage />
                  </ProtectedShell>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </CurriculumProvider>
      </AuthProvider>
    </AppProvider>
  );
};

export default App;
