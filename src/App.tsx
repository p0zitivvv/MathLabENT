import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { SearchModal } from './components/SearchModal';
import { HomePage } from './pages/HomePage';
import { TopicPage } from './pages/TopicPage';
import {
  CalculatorLabPage,
  GraphsLabPage,
  PlanimetryLabPage,
  StereometryLabPage,
  TrigLabPage,
} from './pages/LabsPage';

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
          <Navbar />
          <SearchModal />
          <div className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/topic/:topicId" element={<TopicPage />} />
              <Route path="/lab/planimetry" element={<PlanimetryLabPage />} />
              <Route path="/lab/stereometry" element={<StereometryLabPage />} />
              <Route path="/lab/graphs" element={<GraphsLabPage />} />
              <Route path="/lab/trigonometry" element={<TrigLabPage />} />
              <Route path="/calculator" element={<CalculatorLabPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
          <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-4 px-4 mt-12">
            <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>MathLab ENT 2026 — Интерактивная математическая лаборатория по программе ЕНТ Казахстана</span>
              <span>Формулы · Графики · Планиметрия 2D · Стереометрия 3D</span>
            </div>
          </footer>
        </div>
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
