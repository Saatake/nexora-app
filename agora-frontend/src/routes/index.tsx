import { lazy, Suspense, type ComponentType, type ReactElement } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/useAuth';

// Cada página vira um chunk próprio: a home e o login não baixam o código do dashboard/editor.
const HomePage = lazy(() => import('../pages/HomePage'));
const AuthPage = lazy(() => import('../pages/AuthPage'));
const ForgotPasswordPage = lazy(() => import('../pages/ForgotPasswordPage'));
const ConfirmEmailPage = lazy(() => import('../pages/ConfirmEmailPage'));
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage'));
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const MyProjectsPage = lazy(() => import('../pages/MyProjectsPage'));
const NewProjectPage = lazy(() => import('../pages/NewProjectPage'));
const EditProjectPage = lazy(() => import('../pages/EditProjectPage'));
const ExploreProjectsPage = lazy(() => import('../pages/ExploreProjectsPage'));
const RankingPage = lazy(() => import('../pages/RankingPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const ProjectDetailsPage = lazy(() => import('../pages/ProjectDetailsPage'));
const PortfolioEditorPage = lazy(() => import('../pages/PortfolioEditorPage'));
const PublicPortfolioPage = lazy(() => import('../pages/PublicPortfolioPage'));

const PrivateRoute = ({ children }: { children: ReactElement }) => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;
  return isAuthenticated ? children : <Navigate to="/login" />;
};

const AiAccessRoute = ({ children }: { children: ReactElement }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;
  if (!isAuthenticated) return <Navigate to="/login" />;
  return user?.hasAiAccess ? children : <Navigate to="/dashboard" />;
};

const PublicHome = () => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;
  return isAuthenticated ? <Navigate to="/dashboard" /> : <HomePage />;
};

type Guard = typeof PrivateRoute;

const publicRoutes: [path: string, Page: ComponentType][] = [
  ['/login', AuthPage],
  ['/register', AuthPage],
  ['/forgot-password', ForgotPasswordPage],
  ['/confirmar-email', ConfirmEmailPage],
  ['/reset-password', ResetPasswordPage],
  ['/portfolio/:slug', PublicPortfolioPage],
];

const privateRoutes: [path: string, Page: ComponentType, Guard?][] = [
  ['/dashboard', DashboardPage],
  ['/projects', MyProjectsPage],
  ['/projects/new', NewProjectPage],
  ['/projects/:id/edit', EditProjectPage],
  ['/projects/:id', ProjectDetailsPage],
  ['/explore', ExploreProjectsPage],
  ['/ranking', RankingPage],
  ['/profile', ProfilePage],
  ['/portfolio/edit', PortfolioEditorPage, AiAccessRoute],
  ['/profile/:id', ProfilePage],
];

const AppRoutes = () => (
  <BrowserRouter>
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<PublicHome />} />

        {publicRoutes.map(([path, Page]) => (
          <Route key={path} path={path} element={<Page />} />
        ))}

        {privateRoutes.map(([path, Page, Guard = PrivateRoute]) => (
          <Route
            key={path}
            path={path}
            element={
              <Guard>
                <Page />
              </Guard>
            }
          />
        ))}

        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Suspense>
  </BrowserRouter>
);

export default AppRoutes;
