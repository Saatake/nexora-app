import { Link } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, Check } from 'lucide-react';
import fundoLivro from '@/assets/livro-coluna.webp';
import AgoraLogo from '@/components/AgoraLogo';
import { useResetPassword } from '@/features/auth/hooks/useResetPassword';
import { passwordRequirements } from '@/features/auth/constants/passwordRequirements';

const ResetPasswordPage = () => {
  const { email, setEmail, newPassword, setNewPassword, showPassword, setShowPassword, error, success, loading, handleSubmit } = useResetPassword();

  return (
    <div 
      className='min-h-screen flex flex-col items-center justify-center p-4 relative overflow-hidden bg-cover bg-center bg-no-repeat'
      style={{ backgroundImage: `url(${fundoLivro})` }}
    >
      <div className='mb-6 relative z-10'>
        <AgoraLogo className='text-white drop-shadow-lg' />
      </div>

      <div className='relative z-10 w-full max-w-md bg-[var(--agora-panel)] rounded-xl shadow-2xl p-8 md:p-10'>
        <div className='mb-8'>
          <h1 className='text-3xl font-bold text-gray-900'>Nova senha</h1>
          <p className='text-sm text-gray-500 mt-2'>Defina sua nova senha para continuar.</p>
        </div>

        {error && <div className='mb-4 text-sm text-red-600 bg-red-100 p-3 rounded-lg text-center'>{error}</div>}
        {success && <div className='mb-4 text-sm text-emerald-700 bg-emerald-100 p-3 rounded-lg text-center'>{success}</div>}

        <form onSubmit={handleSubmit} className='space-y-5'>
          <div className='space-y-1'>
            <div className='relative'>
              <div className='absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none'>
                <Mail className='h-5 w-5 text-gray-400' />
              </div>
              <input
                type='email'
                placeholder='seu.email@universidade.edu.br'
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className='pl-10 w-full px-4 py-3 border border-gray-300 rounded focus:ring-1 focus:ring-green-800 focus:border-green-800 transition-all font-medium text-gray-800 placeholder-gray-400'
              />
            </div>
          </div>

          <div className='space-y-1'>
            <div className='relative'>
              <div className='absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none'>
                <Lock className='h-5 w-5 text-gray-400' />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder='Nova senha'
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className='pl-10 pr-10 w-full px-4 py-3 border border-gray-300 rounded focus:ring-1 focus:ring-green-800 focus:border-green-800 transition-all font-medium text-gray-800 placeholder-gray-400'
              />
              <button 
                type='button' 
                onClick={() => setShowPassword((s) => !s)} 
                className='absolute right-3 top-1/2 -translate-y-1/2 text-gray-500'
              >
                {showPassword ? <EyeOff className='h-5 w-5' /> : <Eye className='h-5 w-5' />}
              </button>
            </div>
            <div className='mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1'>
              {passwordRequirements.map((req) => {
                const met = req.test(newPassword);
                return (
                  <div
                    key={req.label}
                    className={`flex items-center gap-1.5 text-xs transition-colors ${
                      met ? 'text-emerald-700 font-medium' : 'text-gray-400'
                    }`}
                  >
                    <Check className={`h-3.5 w-3.5 shrink-0 ${met ? 'opacity-100' : 'opacity-40'}`} />
                    <span>{req.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type='submit'
            disabled={loading}
            className='w-full py-3 bg-[#0a5c2f] hover:bg-[#084925] disabled:bg-green-400 text-white text-sm font-bold rounded shadow transition-colors'
          >
            {loading ? 'Salvando...' : 'Redefinir senha'}
          </button>
        </form>

        <p className='text-center text-sm text-gray-600 mt-6'>
          Lembrou a senha? <Link to='/login' className='font-bold text-[var(--agora-accent)]'>Entrar</Link>
        </p>
      </div>
    </div>
  );
};

export default ResetPasswordPage;
