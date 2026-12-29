import { useState } from 'react';
import { Navigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AdminMark } from '../../components/brand/Logo';
import { useAdminSession } from '../../stores/auth';
import { api, ApiError } from '../../services/api';
import { usePageMeta } from '../../lib/hooks';
import { Button } from '../../components/ui/Button';

export function AdminLogin() {
  const { t } = useTranslation();
  const token = useAdminSession((s) => s.token);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(false);

  usePageMeta(t('admin.login'), { hidden: true });

  if (token) {
    return <Navigate to="/admin/apercu" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsChecking(true);
    try {
      await api.auth.login(password);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : '';
      setError(
        code === 'wrong-password'
          ? t('admin.wrongPassword')
          : code === 'too-many'
            ? t('admin.tooManyTries')
            : code === 'no-password'
              ? t('admin.noPasswordYet')
              : t('admin.serverDown'),
      );
      setPassword('');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-chalk px-gutter py-20">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <AdminMark className="mx-auto mb-6 h-16 text-brick" />
          <h1 className="display text-3xl">{t('admin.login')}</h1>
          <p className="mt-2 text-soft">{t('admin.loginText')}</p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-lg border-2 border-line bg-white p-6">
          <div className="mb-4">
            <label htmlFor="password" className="mb-2 block text-sm font-medium">
              {t('admin.password')}
            </label>
            <input
              type="password"
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoFocus
              className="w-full rounded-md border-2 border-line px-4 py-2 focus:border-brick focus:outline-none"
            />
          </div>

          {error && (
            <div role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <Button type="submit" look="brick" className="w-full" disabled={isChecking}>
            {isChecking ? t('common.loading') : t('admin.loginButton')}
          </Button>
        </form>

      </div>
    </div>
  );
}
