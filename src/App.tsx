import { Loader2 } from 'lucide-react';
import { useAuth } from './hooks/useAuth';
import { useTheme } from './hooks/useTheme';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated, isLoading, login, isLoggingIn, loginError, logout } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory dark:bg-midnight-canvas">
        <div className="flex items-center gap-2.5 text-sm font-medium text-navy dark:text-champagne-light">
          <Loader2 className="h-4 w-4 animate-spin" />
          Chargement du Command Center...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Login
        onLogin={login}
        isLoggingIn={isLoggingIn}
        error={loginError}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <Dashboard
      theme={theme}
      onToggleTheme={toggleTheme}
      onLogout={() => void logout()}
    />
  );
}
