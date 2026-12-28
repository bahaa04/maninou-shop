import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconKey, IconCheck } from '@tabler/icons-react';
import { api, ApiError } from '../../services/api';
import { Button } from '../../components/ui/Button';

export function AdminPassword() {
  const { t } = useTranslation();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess(false);
    setIsSubmitting(true);

    try {
      if (newPassword.length < 10) {
        setError(t('admin.passwordTooShort'));
        setIsSubmitting(false);
        return;
      }

      if (newPassword !== confirmPassword) {
        setError(t('admin.passwordsDoNotMatch'));
        setIsSubmitting(false);
        return;
      }

      await api.auth.changePassword(currentPassword, newPassword);
      setSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'wrong-password' ? t('admin.wrongCurrentPassword') : t('admin.serverDown'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="rounded-lg border-2 border-line bg-white">
        <div className="border-b-2 border-line p-6">
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-full bg-ridge">
              <IconKey className="size-6 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-semibold">{t('admin.changePassword')}</h2>
              <p className="text-sm text-soft">{t('admin.changePasswordDescription')}</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6">
          <div>
            <label htmlFor="currentPassword" className="mb-2 block text-sm font-medium">
              {t('admin.currentPassword')}
            </label>
            <input
              type="password"
              id="currentPassword"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full rounded-md border-2 border-line px-4 py-2 focus:border-brick focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="newPassword" className="mb-2 block text-sm font-medium">
              {t('admin.newPassword')}
            </label>
            <input
              type="password"
              id="newPassword"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={10}
              className="w-full rounded-md border-2 border-line px-4 py-2 focus:border-brick focus:outline-none"
            />
            <p className="mt-1 text-xs text-mute">{t('admin.passwordRequirements')}</p>
          </div>

          <div>
            <label htmlFor="confirmPassword" className="mb-2 block text-sm font-medium">
              {t('admin.confirmPassword')}
            </label>
            <input
              type="password"
              id="confirmPassword"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={10}
              className="w-full rounded-md border-2 border-line px-4 py-2 focus:border-brick focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 rounded-md bg-green-50 p-3 text-sm text-green-800">
              <IconCheck className="size-5" />
              {t('admin.passwordChanged')}
            </div>
          )}

          <Button type="submit" look="brick" disabled={isSubmitting}>
            {isSubmitting ? t('common.loading') : t('admin.updatePassword')}
          </Button>
        </form>
      </div>

      <div className="mt-6 rounded-lg border-2 border-orange-200 bg-orange-50 p-4">
        <p className="text-sm text-orange-800">
          <strong>{t('admin.important')}:</strong> {t('admin.passwordWarning')}
        </p>
      </div>
    </div>
  );
}
