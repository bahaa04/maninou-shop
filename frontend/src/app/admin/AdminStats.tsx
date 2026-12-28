import { useTranslation } from 'react-i18next';
import { IconChartLine } from '@tabler/icons-react';

export function AdminStats() {
  const { t } = useTranslation();

  return (
    <div className="rounded-lg border-2 border-line bg-white p-12 text-center">
      <div className="mx-auto mb-4 grid size-16 place-items-center rounded-full bg-purple-100">
        <IconChartLine className="size-8 text-purple-600" />
      </div>
      <h2 className="display mb-2 text-2xl">{t('admin.statsTitle')}</h2>
      <p className="text-soft">{t('admin.notAvailable')}</p>
      <p className="mt-4 text-sm text-mute">{t('admin.statsDescription')}</p>
    </div>
  );
}
