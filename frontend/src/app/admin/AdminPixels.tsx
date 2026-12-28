import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconBrandGoogle, IconBrandMeta, IconBrandSnapchat, IconBrandTiktok, IconCheck } from '@tabler/icons-react';
import { api, type Health } from '../../services/api';
import { Button } from '../../components/ui/Button';
import { cn } from '../../lib/format';
import type { PixelPlatform, PixelSettings } from '../../data/types';

const PLATFORMS: { key: PixelPlatform; Icon: typeof IconBrandMeta; testCode: boolean; server?: keyof Health['optional'] }[] = [
  { key: 'meta', Icon: IconBrandMeta, testCode: true, server: 'metaConversionsApi' },
  { key: 'tiktok', Icon: IconBrandTiktok, testCode: true, server: 'tiktokEventsApi' },
  { key: 'snapchat', Icon: IconBrandSnapchat, testCode: false },
  { key: 'google', Icon: IconBrandGoogle, testCode: false },
];

const ID_FORMAT = /^[A-Za-z0-9_-]*$/;

export function AdminPixels() {
  const { t } = useTranslation();
  const [pixels, setPixels] = useState<PixelSettings | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => {
    api.admin.pixels().then(setPixels, () => setState('error'));
    api.health().then(setHealth, () => {});
  }, []);

  if (!pixels) return <p className="text-mute">{state === 'error' ? t('admin.serverDown') : `${t('common.loading')}…`}</p>;

  const update = (key: PixelPlatform, patch: Partial<PixelSettings[PixelPlatform]>) => {
    setPixels({ ...pixels, [key]: { ...pixels[key], ...patch } });
    setState('idle');
  };
  const invalid = PLATFORMS.some(({ key }) => !ID_FORMAT.test(pixels[key].id) || (pixels[key].enabled && !pixels[key].id.trim()));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('saving');
    try {
      setPixels(await api.admin.savePixels(pixels));
      setState('saved');
    } catch {
      setState('error');
    }
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="rounded-lg border-2 border-line bg-white p-6">
        <h2 className="display text-2xl">{t('admin.pixelsTitle')}</h2>
        <p className="mt-2 max-w-3xl text-soft">{t('admin.pixelsIntro')}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {PLATFORMS.map(({ key, Icon, testCode, server }) => {
          const p = pixels[key];
          const badId = !ID_FORMAT.test(p.id) || (p.enabled && !p.id.trim());
          return (
            <fieldset key={key} className="rounded-lg border-2 border-line bg-white p-5">
              <legend className="sr-only">{t(`admin.pixel.${key}.name`)}</legend>
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Icon className="size-7" aria-hidden="true" />
                  <h3 className="text-lg font-semibold">{t(`admin.pixel.${key}.name`)}</h3>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={p.enabled} onChange={(e) => update(key, { enabled: e.target.checked })} className="size-5 accent-brick" />
                  {p.enabled ? t('admin.pixelOn') : t('admin.pixelOff')}
                </label>
              </div>

              <label className="mt-4 block text-sm font-medium" htmlFor={`pixel-${key}`}>
                {t(`admin.pixel.${key}.idLabel`)}
              </label>
              <input
                id={`pixel-${key}`}
                dir="ltr"
                value={p.id}
                onChange={(e) => update(key, { id: e.target.value.trim() })}
                placeholder={t(`admin.pixel.${key}.placeholder`)}
                aria-invalid={badId}
                className={cn('mt-1 w-full rounded-md border-2 px-3 py-2 font-mono focus:border-brick focus:outline-none', badId ? 'border-brick' : 'border-line')}
              />
              <p className="mt-1 text-sm text-mute">{t(`admin.pixel.${key}.where`)}</p>

              {testCode && (
                <>
                  <label className="mt-4 block text-sm font-medium" htmlFor={`pixel-${key}-test`}>
                    {t('admin.pixelTestCode')}
                  </label>
                  <input
                    id={`pixel-${key}-test`}
                    dir="ltr"
                    value={p.testCode ?? ''}
                    onChange={(e) => update(key, { testCode: e.target.value.trim() })}
                    placeholder="TEST12345"
                    className="mt-1 w-full rounded-md border-2 border-line px-3 py-2 font-mono focus:border-brick focus:outline-none"
                  />
                  <p className="mt-1 text-sm text-mute">{t('admin.pixelTestHelp')}</p>
                </>
              )}

              {server && health && (
                <p className={cn('mt-4 rounded-md p-3 text-sm', health.optional[server] ? 'bg-green-50 text-green-800' : 'bg-chalk text-soft')}>
                  {health.optional[server] ? t('admin.serverEventsOn') : t('admin.serverEventsOff')}
                </p>
              )}
            </fieldset>
          );
        })}
      </div>

      <div className="flex items-center gap-4">
        <Button type="submit" look="brick" disabled={state === 'saving' || invalid}>
          {state === 'saving' ? `${t('common.loading')}…` : t('admin.save')}
        </Button>
        {state === 'saved' && (
          <span role="status" className="flex items-center gap-1 text-sm font-semibold text-green-700">
            <IconCheck className="size-4" aria-hidden="true" />
            {t('common.saved')}
          </span>
        )}
        {state === 'error' && (
          <span role="alert" className="text-sm font-semibold text-brick">
            {t('admin.serverDown')}
          </span>
        )}
      </div>
    </form>
  );
}
