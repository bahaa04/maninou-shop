import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconChevronDown, IconChevronUp, IconEdit, IconPlus, IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../../services/api';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { useAdminCatalog } from '../../stores/adminCatalog';
import { cn, pick, uid } from '../../lib/format';
import { useLang } from '../../i18n';
import type { Category } from '../../data/types';

const parseSizes = (text: string) => [...new Set(text.split('-').map((s) => s.trim()).filter(Boolean))];

export function AdminCategories() {
  const { t } = useTranslation();
  const lang = useLang();
  const { categories, products, status, load, putCategory, setCategories, dropCategory } = useAdminCatalog();
  const [editing, setEditing] = useState<Category | null>(null);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void load();
  }, [load]);

  const count = (id: string) => products.filter((p) => p.categoryId === id).length;

  const remove = (c: Category) => setToDelete(c);

  const confirmRemove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setError('');
    try {
      await api.admin.deleteCategory(toDelete.id);
      dropCategory(toDelete.id);
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'category-in-use' ? t('admin.categoryInUse') : t('admin.serverDown'));
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  const move = async (index: number, by: -1 | 1) => {
    const list = [...categories];
    [list[index], list[index + by]] = [list[index + by], list[index]];
    const ordered = list.map((c, i) => ({ ...c, position: i }));
    setCategories(ordered);
    try {
      await api.admin.orderCategories(ordered.map((c) => c.id));
    } catch {
      setError(t('admin.serverDown'));
      void load();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border-2 border-line bg-white p-4">
        <div>
          <h2 className="text-lg font-semibold">{t('admin.categoriesTitle')}</h2>
          <p className="text-sm text-soft">{t('admin.categoriesDescription')}</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing({ id: uid('c').replace(/[^A-Za-z0-9_-]/g, ''), slug: '', name: { fr: '', en: '', ar: '' }, sizes: [], position: categories.length })}
          className="flex items-center gap-2 rounded-md bg-brick px-4 py-2 font-semibold text-white hover:bg-brick-deep"
        >
          <IconPlus className="size-5" aria-hidden="true" />
          {t('admin.addCategory')}
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border-2 border-brick/40 bg-white p-4 font-medium text-brick">
          {error}
        </p>
      )}

      <ul className="space-y-2">
        {status === 'loading' && <li className="text-mute">{t('common.loading')}…</li>}
        {status === 'ready' && categories.length === 0 && (
          <li className="rounded-lg border-2 border-line bg-white p-8 text-center text-mute">{t('admin.noCategories')}</li>
        )}
        {categories.map((c, i) => {
          const n = count(c.id);
          return (
            <li key={c.id} className="flex items-center gap-4 rounded-lg border-2 border-line bg-white p-4">
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={t('admin.moveUp')}
                  className="rounded p-1 text-soft hover:bg-chalk hover:text-ridge disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <IconChevronUp className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === categories.length - 1}
                  aria-label={t('admin.moveDown')}
                  className="rounded p-1 text-soft hover:bg-chalk hover:text-ridge disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <IconChevronDown className="size-4" />
                </button>
              </div>
              <div className="flex-1">
                <h3 className="font-semibold">{pick(c.name, lang)}</h3>
                <p className="mt-1 text-sm text-mute">
                  {t('admin.productCount', { count: n })} · <span dir="ltr">{c.sizes.join(' ')}</span>
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(c)} aria-label={t('admin.edit')} className="rounded-md border-2 border-line px-3 py-2 hover:bg-chalk">
                  <IconEdit className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(c)}
                  disabled={n > 0}
                  aria-label={t('admin.delete')}
                  title={n > 0 ? t('admin.categoryInUse') : undefined}
                  className={cn('rounded-md border-2 border-line px-3 py-2', n > 0 ? 'cursor-not-allowed text-mute' : 'text-red-600 hover:bg-red-50')}
                >
                  <IconTrash className="size-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {editing && (
        <CategoryForm
          category={editing}
          isNew={!categories.some((c) => c.id === editing.id)}
          onClose={() => setEditing(null)}
          onSaved={(c) => {
            putCategory(c);
            setEditing(null);
            void load();
          }}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => !deleting && setToDelete(null)}
        onConfirm={confirmRemove}
        busy={deleting}
        title={t('admin.deleteCategoryTitle')}
        body={toDelete ? t('admin.confirmDeleteCategory', { name: pick(toDelete.name, lang) }) : ''}
        action={t('admin.delete')}
      />
    </div>
  );
}

function CategoryForm({ category, isNew, onClose, onSaved }: { category: Category; isNew: boolean; onClose: () => void; onSaved: (c: Category) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(category.name);
  const [sizes, setSizes] = useState(category.sizes.join('-'));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const parsed = parseSizes(sizes);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      onSaved(await api.admin.saveCategory({ ...category, name, sizes: parsed }));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'size-in-use') {
        setError(t('admin.sizeInUse', { sizes: (err.data.sizes as string[]).join(', ') }));
      } else setError(t('admin.serverDown'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-ridge/50 p-4" role="dialog" aria-modal="true" aria-labelledby="category-form-title">
      <form onSubmit={save} className="mx-auto my-8 w-full max-w-md space-y-4 rounded-lg border-2 border-line bg-white p-6">
        <h2 id="category-form-title" className="text-2xl font-semibold">
          {isNew ? t('admin.addCategory') : t('admin.editCategory')}
        </h2>
        {(['fr', 'en', 'ar'] as const).map((l) => (
          <div key={l}>
            <label htmlFor={`cat-name-${l}`} className="mb-2 block text-sm font-semibold">
              {t('admin.categoryName')} ({l.toUpperCase()}) {l === 'fr' && '*'}
            </label>
            <input
              id={`cat-name-${l}`}
              dir={l === 'ar' ? 'rtl' : 'ltr'}
              value={name[l]}
              onChange={(e) => setName({ ...name, [l]: e.target.value })}
              required={l === 'fr'}
              autoFocus={l === 'fr'}
              className="w-full rounded-md border-2 border-line px-3 py-2 focus:border-brick focus:outline-none"
            />
          </div>
        ))}
        <div>
          <label htmlFor="cat-sizes" className="mb-2 block text-sm font-semibold">
            {t('admin.sizes')} *
          </label>
          <input
            id="cat-sizes"
            dir="ltr"
            value={sizes}
            onChange={(e) => setSizes(e.target.value)}
            placeholder={t('admin.sizesPlaceholder')}
            required
            className="w-full rounded-md border-2 border-line px-3 py-2 focus:border-brick focus:outline-none"
          />
          <p className="mt-1 text-sm text-mute">{t('admin.sizesHelp')}</p>
          {parsed.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t('admin.sizes')}>
              {parsed.map((s) => (
                <li key={s} className="rounded-full bg-chalk px-2.5 py-0.5 text-sm font-semibold">
                  {s}
                </li>
              ))}
            </ul>
          )}
          {!isNew && <p className="mt-2 text-sm text-soft">{t('admin.sizesChangeHint')}</p>}
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-brick">
            {error}
          </p>
        )}
        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving || !name.fr.trim() || !parsed.length}
            className="flex-1 rounded-md bg-brick px-4 py-2 font-semibold text-white hover:bg-brick-deep disabled:opacity-50"
          >
            {saving ? `${t('common.loading')}…` : t('admin.save')}
          </button>
          <button type="button" onClick={onClose} className="rounded-md border-2 border-line px-4 py-2 font-semibold hover:bg-chalk">
            {t('admin.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}
