import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api, { AUTH_TOKEN_KEY } from '@/api/axios';
import { useAuth } from '@/contexts/useAuth';
import { getErrorMessage } from '../utils/errorMessages';
import { passwordRequirements } from '../constants/passwordRequirements';

export const useAuthForm = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [isLogin, setIsLogin] = useState(() => location.pathname !== '/register');
  const [syncedPath, setSyncedPath] = useState(location.pathname);

  // Sincroniza com a URL durante o render (sem efeito extra / render em cascata).
  if (syncedPath !== location.pathname) {
    setSyncedPath(location.pathname);
    setIsLogin(location.pathname !== '/register');
  }

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    course: '',
    bio: '',
    formation: '',
    roleType: 'Estudante',
  });
  const [confirmPassword, setConfirmPassword] = useState('');

  // Shared UI state
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const loginResponse = await api.post('/auth/login', {
        email: loginEmail,
        password: loginPassword,
      });
      if (loginResponse.data?.token) {
        localStorage.setItem(AUTH_TOKEN_KEY, loginResponse.data.token);
      }
      const meResponse = await api.get('/users/me');
      login(meResponse.data);
      navigate('/dashboard');
    } catch (err: unknown) {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      setError(getErrorMessage(err, 'Erro ao realizar login'));
      setLoading(false);
    }
  };

  const normalizeRegisterErrors = (message: string) => {
    const parts = message
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (parts.length === 0) return message;
    const mapped = parts.map((item) => {
      if (item.includes('is already taken')) return 'Este e-mail já está cadastrado.';
      if (item.includes('Passwords must have at least one non alphanumeric character'))
        return 'A senha precisa ter pelo menos 1 símbolo.';
      if (item.includes('Passwords must have at least one lowercase'))
        return 'A senha precisa ter pelo menos 1 letra minúscula.';
      if (item.includes('Passwords must have at least one uppercase'))
        return 'A senha precisa ter pelo menos 1 letra maiúscula.';
      if (item.includes('Passwords must have at least one digit'))
        return 'A senha precisa ter pelo menos 1 número.';
      if (item.includes('Passwords must be at least'))
        return 'A senha precisa ter no mínimo 6 caracteres.';
      return item;
    });
    return Array.from(new Set(mapped)).join('\n');
  };

  const handleRegisterChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const unmetPasswordRequirements = passwordRequirements
    .filter((req) => !req.test(formData.password))
    .map((req) => req.label.toLowerCase());

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    if (formData.password !== confirmPassword) {
      setError('As senhas não coincidem.');
      setLoading(false);
      return;
    }
    if (unmetPasswordRequirements.length > 0) {
      setError(`A senha precisa ter ${unmetPasswordRequirements.join(', ')}.`);
      setLoading(false);
      return;
    }
    try {
      const response = await api.post('/auth/register', formData);
      setSuccess(
        response.data.message ||
          'Cadastro realizado com sucesso! Verifique seu e-mail para confirmar a conta.',
      );
      resetRegisterForm();
      setTimeout(() => {
        setIsLogin(true);
        setSuccess('');
      }, 3000);
    } catch (err: unknown) {
      const message = getErrorMessage(err, 'Erro ao realizar cadastro');
      setError(normalizeRegisterErrors(message));
    } finally {
      setLoading(false);
    }
  };

  const resetRegisterForm = () => {
    setFormData({
      name: '',
      email: '',
      password: '',
      course: '',
      bio: '',
      formation: '',
      roleType: 'Estudante',
    });
    setConfirmPassword('');
  };

  const switchMode = (mode: boolean) => {
    setIsLogin(mode);
    setError('');
    setSuccess('');
    resetRegisterForm();
  };

  return {
    isLogin,
    loginEmail,
    setLoginEmail,
    loginPassword,
    setLoginPassword,
    formData,
    setFormData,
    confirmPassword,
    setConfirmPassword,
    showPassword,
    setShowPassword,
    error,
    success,
    loading,
    handleLogin,
    handleRegisterChange,
    handleRegister,
    switchMode,
  };
};
