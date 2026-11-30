import {
  Routes,
  Route,
  Navigate,
} from "react-router";

import LoginPage from "./pages/auth/LoginPage.jsx";
import RegisterPage from "./pages/auth/RegisterPage.jsx";

import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage.jsx";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage.jsx";
import VerifyEmailPage from "./pages/auth/VerifyEmailPage.jsx";
import ResendVerificationPage from "./pages/auth/ResendVerificationPage.jsx";

import DashboardPage from "./pages/account/DashboardPage.jsx";
import ChangePasswordPage from "./pages/account/ChangePasswordPage.jsx";

import AdminPage from "./pages/admin/AdminPage.jsx";

import ProtectedRoute from "./components/routing/ProtectedRoute.jsx";
import GuestRoute from "./components/routing/GuestRoute.jsx";

function App() {

  return (

    <Routes>

      {/* Guest-only pages */}
      <Route element={<GuestRoute />}>

        <Route
          path="/login"
          element={<LoginPage />}
        />

        <Route
          path="/register"
          element={<RegisterPage />}
        />

      </Route>


      {/* Public recovery and verification pages */}
      <Route
        path="/forgot-password"
        element={<ForgotPasswordPage />}
      />

      <Route
        path="/reset-password"
        element={<ResetPasswordPage />}
      />

      <Route
        path="/verify-email"
        element={<VerifyEmailPage />}
      />

      <Route
        path="/resend-verification"
        element={<ResendVerificationPage />}
      />


      {/* Authenticated user pages */}
      <Route element={<ProtectedRoute />}>

        <Route path="/dashboard" element={<DashboardPage />} />

        <Route
          path="/change-password"
          element={<ChangePasswordPage />}
        />

      </Route>


      {/* Admin-only route */}
      <Route element={<ProtectedRoute requiredRole="admin" />}>

        <Route path="/admin" element={<AdminPage />} />
      </Route>


      {/* Default route */}
      <Route
        path="/"
        element={<Navigate to="/login" replace />}
      />


      {/* Unknown routes */}
      <Route
        path="*"
        element={<Navigate to="/login" replace />}
      />

    </Routes>

  );

}

export default App;