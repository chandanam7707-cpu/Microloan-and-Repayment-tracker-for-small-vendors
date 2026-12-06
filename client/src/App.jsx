import { lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from './context/AuthContext.jsx';
import { DataProvider } from './context/DataContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { LangProvider } from './i18n/LangContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import AppShell from './components/layout/AppShell.jsx';
import Login from './pages/Login.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Loans = lazy(() => import('./pages/Loans.jsx'));
const LoanDetail = lazy(() => import('./pages/LoanDetail.jsx'));
const CashFlow = lazy(() => import('./pages/CashFlow.jsx'));
const Planner = lazy(() => import('./pages/Planner.jsx'));
const Seasonal = lazy(() => import('./pages/Seasonal.jsx'));
const Health = lazy(() => import('./pages/Health.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <LangProvider>
        <ToastProvider>
          <DataProvider>
            <BrowserRouter>
              <AuthProvider>
                <Routes>
                  <Route path="/login" element={<Login />} />
                  <Route element={<AppShell />}>
                    <Route index element={<Dashboard />} />
                    <Route path="loans" element={<Loans />} />
                    <Route path="loans/:id" element={<LoanDetail />} />
                    <Route path="cash" element={<CashFlow />} />
                    <Route path="planner" element={<Planner />} />
                    <Route path="seasonal" element={<Seasonal />} />
                    <Route path="health" element={<Health />} />
                    <Route path="profile" element={<Profile />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AuthProvider>
            </BrowserRouter>
          </DataProvider>
        </ToastProvider>
        </LangProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
