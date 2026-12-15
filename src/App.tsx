import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/authStore';
import { Layout } from '@/components/shared/Layout';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { LoginPage } from '@/features/auth/LoginPage';
import { AcceptInvitePage } from '@/features/auth/AcceptInvitePage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { AccountPage } from '@/features/account/AccountPage';
import { AuditLogsPage } from '@/features/audit/AuditLogsPage';
import { SecurityPage } from '@/features/security/SecurityPage';
import { SessionsPage } from '@/features/sessions/SessionsPage';
import { APIKeysPage } from '@/features/api-keys/APIKeysPage';
import { PayoutsPage } from '@/features/payouts/PayoutsPage';
import { WalletPage } from '@/features/wallet/WalletPage';
import { OnrampOrdersPage } from '@/features/onramp/OnrampOrdersPage';
import { WebhookSettingsPage } from '@/features/settings/WebhookSettingsPage';
import { CheckoutSettingsPage } from '@/features/checkout/CheckoutSettingsPage';
import { PaymentLinksPage } from '@/features/checkout/PaymentLinksPage';
import { CheckoutSessionsPage } from '@/features/checkout/CheckoutSessionsPage';
import { KYBPage } from '@/features/kyb/KYBPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Layout>{children}</Layout>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  const { initialize, isInitialized } = useAuthStore();

  useEffect(() => {
    initialize();
  }, [initialize]);

  // Wait for auth initialization before rendering routes
  if (!isInitialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background" role="status" aria-label="Loading">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <ErrorBoundary>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicRoute>
              <LoginPage />
            </PublicRoute>
          }
        />
        <Route
          path="/invite/:token"
          element={<AcceptInvitePage />}
        />
        <Route
          path="/forgot-password"
          element={
            <PublicRoute>
              <ForgotPasswordPage />
            </PublicRoute>
          }
        />
        <Route
          path="/reset-password/:token"
          element={<ResetPasswordPage />}
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/payouts"
          element={
            <ProtectedRoute>
              <PayoutsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/wallet"
          element={
            <ProtectedRoute>
              <WalletPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/onramp"
          element={
            <ProtectedRoute>
              <OnrampOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/account"
          element={
            <ProtectedRoute>
              <AccountPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/audit-logs"
          element={
            <ProtectedRoute>
              <AuditLogsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/security"
          element={
            <ProtectedRoute>
              <SecurityPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/sessions"
          element={
            <ProtectedRoute>
              <SessionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/api-keys"
          element={
            <ProtectedRoute>
              <APIKeysPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings/webhook"
          element={
            <ProtectedRoute>
              <WebhookSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout/settings"
          element={
            <ProtectedRoute>
              <CheckoutSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout/links"
          element={
            <ProtectedRoute>
              <PaymentLinksPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout/sessions"
          element={
            <ProtectedRoute>
              <CheckoutSessionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/kyb"
          element={
            <ProtectedRoute>
              <KYBPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
