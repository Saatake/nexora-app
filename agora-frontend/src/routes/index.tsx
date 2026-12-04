import { type ReactElement } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

import HomePage from '../pages/HomePage';
import AuthPage from '../pages/AuthPage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import ConfirmEmailPage from '../pages/ConfirmEmailPage';
import ResetPasswordPage from '../pages/ResetPasswordPage';
import DashboardPage from '../pages/DashboardPage';
import MyProjectsPage from '../pages/MyProjectsPage';
import NewProjectPage from '../pages/NewProjectPage';
import EditProjectPage from '../pages/EditProjectPage';
import ExploreProjectsPage from '../pages/ExploreProjectsPage';
import RankingPage from '../pages/RankingPage';
import ProfilePage from '../pages/ProfilePage';
import ProjectDetailsPage from '../pages/ProjectDetailsPage';
import PortfolioEditorPage from '../pages/PortfolioEditorPage';
import PublicPortfolioPage from '../pages/PublicPortfolioPage';
import VerifyDocumentPage from '../pages/VerifyDocumentPage';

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

const AppRoutes = () => {
  const { isAuthenticated, isLoading } = useAuth();

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={isLoading ? null : isAuthenticated ? <Navigate to="/dashboard" /> : <HomePage />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/confirmar-email" element={<ConfirmEmailPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/portfolio/:slug" element={<PublicPortfolioPage />} />
        <Route path="/verificar" element={<VerifyDocumentPage />} />
        <Route path="/verificar/:code" element={<VerifyDocumentPage />} />
        
        <Route 
          path="/dashboard" 
          element={
            <PrivateRoute>
              <DashboardPage />
            </PrivateRoute>
          } 
        />
        <Route 
          path="/projects" 
          element={
            <PrivateRoute>
              <MyProjectsPage />
            </PrivateRoute>
          } 
        />
        <Route 
          path="/projects/new" 
          element={
            <PrivateRoute>
              <NewProjectPage />
            </PrivateRoute>
          } 
        />
        <Route 
          path="/projects/:id/edit" 
          element={
            <PrivateRoute>
              <EditProjectPage />
            </PrivateRoute>
          } 
        />
        <Route 
          path="/projects/:id" 
          element={
            <PrivateRoute>
              <ProjectDetailsPage />
            </PrivateRoute>
          } 
        />
        <Route 
          path="/explore" 
          element={
            <PrivateRoute>
              <ExploreProjectsPage />
            </PrivateRoute>
          } 
        />
        <Route 
          path="/ranking" 
          element={
            <PrivateRoute>
              <RankingPage />
            </PrivateRoute>
          } 
        />
        <Route 
          path="/profile" 
          element={
            <PrivateRoute>
              <ProfilePage />
            </PrivateRoute>
          } 
        />
        <Route
          path="/portfolio/edit"
          element={
            <AiAccessRoute>
              <PortfolioEditorPage />
            </AiAccessRoute>
          }
        />
        <Route 
          path="/profile/:id" 
          element={
            <PrivateRoute>
              <ProfilePage />
            </PrivateRoute>
          } 
        />
        
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
};

export default AppRoutes;
