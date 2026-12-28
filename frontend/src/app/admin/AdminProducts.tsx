import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  IconArrowLeft,
  IconChevronDown,
  IconChevronRight,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconPlus,
  IconSearch,
  IconStar,
  IconStarFilled,
  IconTrash,
  IconUpload,
  IconX,
} from '@tabler/icons-react';
import { api, ApiError } from '../../services/api';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { useAdminCatalog } from '../../stores/adminCatalog';
import { useCatalog } from '../../stores/catalog';
import { cn, formatDA, normalize, pick, uid } from '../../lib/format';
import { compressImage, embedOf, mediaUrl } from '../../lib/media';
import { productStock } from '../../lib/catalog';
import { useLang } from '../../i18n';
import type { Care, Category, Lang, Localized, Product, ProductColor } from '../../data/types';

const LANGS: Lang[] = ['fr', 'en', 'ar'];
const CARE: Care[] = ['wash30', 'handwash', 'nowash', 'dryclean', 'notumble', 'iron', 'noiron'];
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const MAX_VIDEO_MB = 95;
const emptyText = (): Localized => ({ fr: '', en: '', ar: '' });
const safeId = (prefix: string) => uid(prefix).replace(/[^A-Za-z0-9_-]/g, '');
const baseOf = (p: Product) => p.updatedAt ?? p.createdAt;

export function AdminProducts() {
  const { t } = useTranslation();
  const lang = useLang();
  const { products, categories, status, load, putProduct, dropProduct } = useAdminCatalog();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ product: Product; isNew: boolean } | null>(null);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void load();
  }, [load]);

  const list = useMemo(() => {
    const q = normalize(query);
    return products
      .filter((p) => !category || p.categoryId === category)
      .filter((p) => !q || LANGS.some((l) => normalize(p.name[l]).includes(q)));
  }, [products, query, category]);

  const saved = (p: Product) => {
    putProduct(p);
    void useCatalog.getState().load();
  };

  const quickSave = async (p: Product, patch: Partial<Product>) => {
    setError('');
    try {
      saved(await api.admin.saveProduct({ ...p, ...patch }, baseOf(p)));
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'changed' ? t('admin.productChanged') : t('admin.serverDown'));
      void load();
    }
  };

  const remove = (p: Product) => setToDelete(p);

  const confirmRemove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setError('');
    try {
      await api.admin.deleteProduct(toDelete.id);
      dropProduct(toDelete.id);
      void useCatalog.getState().load();
    } catch {
      setError(t('admin.serverDown'));
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  const startNew = () => {
    if (!categories.length) {
      setError(t('admin.needCategoryFirst'));
      return;
    }
    setEditing({
      isNew: true,
      product: {
        id: safeId('p'),
        slug: '',
        name: emptyText(),
        description: emptyText(),
        material: emptyText(),
        categoryId: category ?? categories[0].id,
        price: 0,
        colors: [],
        care: [],
        onRail: false,
        visible: true,
        createdAt: '',
      },
    });
  };

  if (editing) {
    return (
      <ProductForm
        initial={editing.product}
        isNew={editing.isNew}
        categories={categories}
        onClose={() => setEditing(null)}
        onSaved={(p) => {
          saved(p);
          setEditing(null);
          setExpanded(p.id);
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border-2 border-line bg-white p-4">
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="relative min-w-[220px] flex-1">
            <IconSearch className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('admin.searchProducts')}
              aria-label={t('admin.searchProducts')}
              className="h-10 w-full rounded-md border-2 border-line bg-white px-10 focus:border-brick focus:outline-none"
            />
          </div>
          <button type="button" onClick={startNew} className="flex items-center gap-2 rounded-md bg-brick px-4 py-2 font-semibold text-white hover:bg-brick-deep">
            <IconPlus className="size-5" aria-hidden="true" />
            {t('admin.addProduct')}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {[null, ...categories].map((c) => (
            <button
              key={c?.id ?? 'all'}
              type="button"
              aria-pressed={category === (c?.id ?? null)}
              onClick={() => setCategory(c?.id ?? null)}
              className={cn('rounded-full px-3 py-1.5 text-sm font-semibold transition-colors', category === (c?.id ?? null) ? 'bg-ridge text-white' : 'bg-chalk hover:bg-line')}
            >
              {c ? pick(c.name, lang) : t('admin.allProducts')}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border-2 border-brick/40 bg-white p-4 font-medium text-brick">
          {error}
        </p>
      )}

      <ul className="space-y-2">
        {status === 'loading' && <li className="text-mute">{t('common.loading')}…</li>}
        {status === 'error' && <li className="text-brick">{t('admin.serverDown')}</li>}
        {status === 'ready' && list.length === 0 && (
          <li className="rounded-lg border-2 border-line bg-white p-8 text-center text-mute">{products.length ? t('admin.noMatch') : t('admin.noProducts')}</li>
        )}
        {list.map((p) => {
          const cat = categories.find((c) => c.id === p.categoryId);
          const total = productStock(p);
          const open = expanded === p.id;
          const thumb = p.colors.find((c) => c.images.length)?.images[0];
          return (
            <li key={p.id} className="rounded-lg border-2 border-line bg-white">
              <button type="button" onClick={() => setExpanded(open ? null : p.id)} aria-expanded={open} className="flex w-full items-center gap-4 p-4 text-start hover:bg-chalk">
                {open ? <IconChevronDown className="size-5 shrink-0 text-mute" /> : <IconChevronRight className="size-5 shrink-0 text-mute rtl:rotate-180" />}
                <span className="relative h-16 w-12 shrink-0 overflow-hidden rounded bg-chalk">
                  {thumb && <img src={mediaUrl(thumb)} alt="" loading="lazy" className="size-full object-cover" />}
                </span>
                <span className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-2">
                  <span className="min-w-[200px] flex-1">
                    <span className="block font-semibold">{pick(p.name, lang)}</span>
                    <span className="block text-sm text-mute">{cat ? pick(cat.name, lang) : '—'}</span>
                  </span>
                  <span className="tabular min-w-[100px] font-semibold">{formatDA(p.price, lang)}</span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-1 text-xs font-semibold',
                      total === 0 ? 'bg-red-100 text-red-800' : total <= 5 ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800',
                    )}
                  >
                    {total} {t('admin.left')}
                  </span>
                  {!p.visible && <span className="rounded-full bg-mute/20 px-2 py-1 text-xs font-semibold text-soft">{t('admin.hidden')}</span>}
                  {p.onRail && <span className="rounded-full bg-brick px-2 py-1 text-xs font-semibold text-white">{t('admin.onRailBadge')}</span>}
                </span>
              </button>

              {open && (
                <div className="space-y-4 border-t-2 border-line bg-chalk/30 p-6">
                  <div className="flex flex-wrap gap-2">
                    {p.colors.map((c) => (
                      <span key={c.id} className="flex items-center gap-2 rounded-md border border-line bg-white px-3 py-1.5 text-sm">
                        <span className="size-4 rounded-full border border-line" style={{ backgroundColor: c.hex }} />
                        {pick(c.name, lang)}
                        <span className="tabular text-mute" dir="ltr">
                          {(cat?.sizes ?? Object.keys(c.stock)).map((s) => `${s}:${c.stock[s] ?? 0}`).join('  ')}
                        </span>
                      </span>
                    ))}
                  </div>
                  {pick(p.description, lang) && <p className="max-w-3xl text-sm text-soft">{pick(p.description, lang)}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setEditing({ product: structuredClone(p), isNew: false })} className="flex items-center gap-2 rounded-md bg-ridge px-4 py-2 text-sm font-semibold text-white hover:bg-umber">
                      <IconEdit className="size-4" aria-hidden="true" />
                      {t('admin.edit')}
                    </button>
                    <button type="button" onClick={() => quickSave(p, { visible: !p.visible })} className="flex items-center gap-2 rounded-md border-2 border-line px-4 py-2 text-sm font-semibold hover:bg-white">
                      {p.visible ? <IconEyeOff className="size-4" /> : <IconEye className="size-4" />}
                      {p.visible ? t('admin.hide') : t('admin.show')}
                    </button>
                    <button type="button" onClick={() => quickSave(p, { onRail: !p.onRail })} className="flex items-center gap-2 rounded-md border-2 border-line px-4 py-2 text-sm font-semibold hover:bg-white">
                      {p.onRail ? <IconStarFilled className="size-4 text-brick" /> : <IconStar className="size-4" />}
                      {p.onRail ? t('admin.offRail') : t('admin.putOnRail')}
                    </button>
                    {p.visible && (
                      <a href={`/produit/${p.slug}`} target="_blank" rel="noreferrer" className="rounded-md border-2 border-line px-4 py-2 text-sm font-semibold hover:bg-white">
                        {t('admin.viewInShop')}
                      </a>
                    )}
                    <button type="button" onClick={() => remove(p)} className="ms-auto flex items-center gap-2 rounded-md border-2 border-line px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
                      <IconTrash className="size-4" aria-hidden="true" />
                      {t('admin.delete')}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => !deleting && setToDelete(null)}
        onConfirm={confirmRemove}
        busy={deleting}
        title={t('admin.deleteProductTitle')}
        body={toDelete ? t('admin.confirmDeleteProduct', { name: pick(toDelete.name, lang) }) : ''}
        action={t('admin.delete')}
      />
    </div>
  );
}

interface Upload {
  id: string;
  name: string;
  progress: number;
  error?: string;
}

function ProductForm({
  initial,
  isNew,
  categories,
  onClose,
  onSaved,
}: {
  initial: Product;
  isNew: boolean;
  categories: Category[];
  onClose: () => void;
  onSaved: (p: Product) => void;
}) {
  const { t } = useTranslation();
  const [p, setP] = useState<Product>(initial);
  const [base, setBase] = useState(isNew ? undefined : baseOf(initial));
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [newColor, setNewColor] = useState({ name: '', hex: '#1a1a1a' });
  const [videoMode, setVideoMode] = useState<'file' | 'link'>(initial.video?.kind ?? 'link');
  const fresh = useRef(new Set<string>());
  const sizes = categories.find((c) => c.id === p.categoryId)?.sizes ?? [];

  const set = <K extends keyof Product>(key: K, value: Product[K]) => setP((x) => ({ ...x, [key]: value }));
  const setText = (key: 'name' | 'description' | 'material', l: Lang, value: string) => setP((x) => ({ ...x, [key]: { ...x[key], [l]: value } }));
  const setColor = (id: string, patch: Partial<ProductColor>) => setP((x) => ({ ...x, colors: x.colors.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));

  const discard = (keys: string[]) => {
    for (const k of keys) {
      if (!fresh.current.has(k)) continue;
      fresh.current.delete(k);
      void api.admin.deleteMedia(k).catch(() => {});
    }
  };

  const track = (name: string) => {
    const id = safeId('u');
    setUploads((u) => [...u, { id, name, progress: 0 }]);
    return {
      progress: (r: number) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress: r } : x))),
      done: () => setUploads((u) => u.filter((x) => x.id !== id)),
      fail: (error: string) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, error } : x))),
    };
  };

  const uploadError = (e: unknown) =>
    e instanceof ApiError && e.code === 'file-size' ? t('admin.fileTooBig') : e instanceof ApiError && e.code === 'file-type' ? t('admin.fileType') : t('admin.uploadFailed');

  const addPhotos = async (colorId: string, files: FileList | null) => {
    for (const file of Array.from(files ?? [])) {
      const job = track(file.name);
      try {
        const blob = await compressImage(file);
        const key = await api.admin.upload(blob, p.id, job.progress);
        fresh.current.add(key);
        setP((x) => ({ ...x, colors: x.colors.map((c) => (c.id === colorId ? { ...c, images: [...c.images, key] } : c)) }));
        job.done();
      } catch (e) {
        job.fail(uploadError(e));
      }
    }
  };

  const addVideo = async (file: File | undefined) => {
    if (!file) return;
    if (!VIDEO_TYPES.includes(file.type)) return setMessage(t('admin.fileType'));
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) return setMessage(t('admin.videoTooBig', { mb: MAX_VIDEO_MB }));
    const job = track(file.name);
    try {
      const key = await api.admin.upload(file, p.id, job.progress);
      fresh.current.add(key);
      if (p.video?.kind === 'file') discard([p.video.src]);
      set('video', { kind: 'file', src: key });
      job.done();
    } catch (e) {
      job.fail(uploadError(e));
    }
  };

  const addColor = () => {
    const name = newColor.name.trim();
    if (!name) return;
    setP((x) => ({
      ...x,
      colors: [...x.colors, { id: safeId('col'), name: { fr: name, en: '', ar: '' }, hex: newColor.hex, images: [], stock: Object.fromEntries(sizes.map((s) => [s, 0])) }],
    }));
    setNewColor({ name: '', hex: '#1a1a1a' });
  };

  const removeColor = (c: ProductColor) => {
    discard(c.images);
    setP((x) => ({ ...x, colors: x.colors.filter((y) => y.id !== c.id) }));
  };

  const cancel = () => {
    discard([...fresh.current]);
    onClose();
  };

  const linkOk = !p.video || p.video.kind === 'file' || !!embedOf(p.video.url);
  const problems = [
    !p.name.fr.trim() && t('admin.needName'),
    p.price <= 0 && t('admin.needPrice'),
    !p.colors.length && t('admin.needColor'),
    !linkOk && t('admin.badVideoLink'),
  ].filter(Boolean) as string[];

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problems.length || uploads.some((u) => !u.error)) return;
    setSaving(true);
    setMessage('');
    try {
      const product = await api.admin.saveProduct({ ...p, oldPrice: p.oldPrice && p.oldPrice > p.price ? p.oldPrice : undefined }, base);
      fresh.current.clear();
      onSaved(product);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'changed') {
        const latest = err.data.product as Product;
        setP((x) => ({
          ...x,
          colors: x.colors.map((c) => {
            const fromServer = latest.colors.find((y) => y.id === c.id);
            return fromServer ? { ...c, stock: { ...c.stock, ...fromServer.stock } } : c;
          }),
        }));
        setBase(baseOf(latest));
        setMessage(t('admin.productChangedForm'));
      } else setMessage(t('admin.serverDown'));
    } finally {
      setSaving(false);
    }
  };

  const field = 'w-full rounded-md border-2 border-line px-3 py-2 focus:border-brick focus:outline-none';

  return (
    <form onSubmit={save} className="space-y-6 rounded-lg border-2 border-line bg-white p-6">
      <div className="flex items-center gap-3">
        <button type="button" onClick={cancel} aria-label={t('admin.cancel')} className="rounded-md p-2 hover:bg-chalk">
          <IconArrowLeft className="size-5 rtl:rotate-180" />
        </button>
        <h2 className="text-2xl font-semibold">{isNew ? t('admin.addProduct') : t('admin.editProduct')}</h2>
      </div>

      <section className="grid gap-4 md:grid-cols-3">
        {LANGS.map((l) => (
          <div key={l}>
            <label htmlFor={`name-${l}`} className="mb-1 block text-sm font-semibold">
              {t('admin.productName')} ({l.toUpperCase()}) {l === 'fr' && '*'}
            </label>
            <input id={`name-${l}`} dir={l === 'ar' ? 'rtl' : 'ltr'} value={p.name[l]} onChange={(e) => setText('name', l, e.target.value)} className={field} />
          </div>
        ))}
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <div>
          <label htmlFor="category" className="mb-1 block text-sm font-semibold">
            {t('admin.category')} *
          </label>
          <select id="category" value={p.categoryId} onChange={(e) => set('categoryId', e.target.value)} className={field}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name.fr}
              </option>
            ))}
          </select>
          {!isNew && p.categoryId !== initial.categoryId && <p className="mt-1 text-sm text-brick">{t('admin.categoryChangeHint')}</p>}
        </div>
        <div>
          <label htmlFor="price" className="mb-1 block text-sm font-semibold">
            {t('admin.price')} (DA) *
          </label>
          <input id="price" type="number" inputMode="numeric" min={0} value={p.price || ''} onChange={(e) => set('price', Math.max(0, Math.round(Number(e.target.value))))} className={field} />
        </div>
        <div>
          <label htmlFor="oldPrice" className="mb-1 block text-sm font-semibold">
            {t('admin.oldPrice')}
          </label>
          <input
            id="oldPrice"
            type="number"
            inputMode="numeric"
            min={0}
            value={p.oldPrice || ''}
            onChange={(e) => set('oldPrice', e.target.value ? Math.max(0, Math.round(Number(e.target.value))) : undefined)}
            className={field}
          />
          <p className="mt-1 text-sm text-mute">{t('admin.oldPriceHelp')}</p>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {LANGS.map((l) => (
          <div key={l}>
            <label htmlFor={`desc-${l}`} className="mb-1 block text-sm font-semibold">
              {t('admin.description')} ({l.toUpperCase()})
            </label>
            <textarea id={`desc-${l}`} rows={4} dir={l === 'ar' ? 'rtl' : 'ltr'} value={p.description[l]} onChange={(e) => setText('description', l, e.target.value)} className={field} />
          </div>
        ))}
        {LANGS.map((l) => (
          <div key={`m-${l}`}>
            <label htmlFor={`material-${l}`} className="mb-1 block text-sm font-semibold">
              {t('product.fabric')} ({l.toUpperCase()})
            </label>
            <input id={`material-${l}`} dir={l === 'ar' ? 'rtl' : 'ltr'} value={p.material[l]} onChange={(e) => setText('material', l, e.target.value)} className={field} />
          </div>
        ))}
      </section>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t('product.care')}</legend>
        <div className="flex flex-wrap gap-2">
          {CARE.map((c) => (
            <label key={c} className="flex cursor-pointer items-center gap-2 rounded-md border-2 border-line px-3 py-1.5 text-sm has-[:checked]:border-brick has-[:checked]:bg-brick/5">
              <input type="checkbox" checked={p.care.includes(c)} onChange={(e) => set('care', e.target.checked ? [...p.care, c] : p.care.filter((x) => x !== c))} className="accent-brick" />
              {t(`care.${c}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <section>
        <h3 className="mb-1 text-sm font-semibold">{t('admin.colors')} *</h3>
        <p className="mb-3 text-sm text-mute">{t('admin.colorsHelp')}</p>
        <div className="mb-4 flex flex-wrap gap-2">
          <input
            value={newColor.name}
            onChange={(e) => setNewColor({ ...newColor, name: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addColor())}
            placeholder={t('admin.colorNamePlaceholder')}
            aria-label={t('admin.colorName')}
            className={cn(field, 'min-w-[200px] flex-1')}
          />
          <input type="color" value={newColor.hex} onChange={(e) => setNewColor({ ...newColor, hex: e.target.value })} aria-label={t('admin.colorShade')} className="h-11 w-20 cursor-pointer rounded-md border-2 border-line p-0.5" />
          <button type="button" onClick={addColor} disabled={!newColor.name.trim()} className="rounded-md bg-ridge px-4 py-2 font-semibold text-white hover:bg-umber disabled:opacity-50">
            {t('admin.addColor')}
          </button>
        </div>

        <div className="space-y-4">
          {p.colors.map((c) => (
            <div key={c.id} className="rounded-lg border-2 border-line bg-chalk/60 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <input type="color" value={c.hex} onChange={(e) => setColor(c.id, { hex: e.target.value })} aria-label={t('admin.colorShade')} className="h-10 w-14 cursor-pointer rounded-md border-2 border-line p-0.5" />
                {LANGS.map((l) => (
                  <input
                    key={l}
                    dir={l === 'ar' ? 'rtl' : 'ltr'}
                    value={c.name[l]}
                    onChange={(e) => setColor(c.id, { name: { ...c.name, [l]: e.target.value } })}
                    placeholder={`${t('admin.colorName')} (${l.toUpperCase()})`}
                    aria-label={`${t('admin.colorName')} (${l.toUpperCase()})`}
                    className="min-w-[8rem] flex-1 rounded-md border-2 border-line bg-white px-3 py-1.5 text-sm focus:border-brick focus:outline-none"
                  />
                ))}
                <button type="button" onClick={() => removeColor(c)} aria-label={t('admin.removeColor')} className="rounded-md p-2 text-red-600 hover:bg-red-50">
                  <IconX className="size-5" />
                </button>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-sm font-semibold">{t('admin.photos')}</p>
                <div className="flex flex-wrap gap-2">
                  {c.images.map((img, i) => (
                    <div key={img} className="group relative h-28 w-20 overflow-hidden rounded-md border border-line bg-white">
                      <img src={mediaUrl(img)} alt="" className="size-full object-cover" />
                      {i === 0 && <span className="absolute inset-x-0 bottom-0 bg-ridge/80 py-0.5 text-center text-[0.7rem] text-white">{t('admin.cover')}</span>}
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-ridge/75 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                        {i > 0 && (
                          <button
                            type="button"
                            onClick={() => setColor(c.id, { images: [img, ...c.images.filter((x) => x !== img)] })}
                            className="rounded bg-white px-1.5 py-0.5 text-[0.7rem] font-semibold"
                          >
                            {t('admin.makeCover')}
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={t('admin.removePhoto')}
                          onClick={() => {
                            discard([img]);
                            setColor(c.id, { images: c.images.filter((x) => x !== img) });
                          }}
                          className="rounded bg-white p-1 text-red-600"
                        >
                          <IconTrash className="size-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <label className="grid h-28 w-20 cursor-pointer place-items-center rounded-md border-2 border-dashed border-line bg-white text-center text-xs text-soft hover:border-ridge">
                    <span>
                      <IconUpload className="mx-auto mb-1 size-5" aria-hidden="true" />
                      {t('admin.addPhotos')}
                    </span>
                    <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => (addPhotos(c.id, e.target.files), (e.target.value = ''))} />
                  </label>
                </div>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-sm font-semibold">{t('admin.stockBySize')}</p>
                {sizes.length === 0 ? (
                  <p className="text-sm text-brick">{t('admin.categoryHasNoSizes')}</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-8">
                    {sizes.map((s) => (
                      <label key={s} className="flex flex-col gap-1 text-xs font-semibold text-soft">
                        {s}
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={c.stock[s] ?? 0}
                          onChange={(e) => setColor(c.id, { stock: { ...c.stock, [s]: Math.max(0, Math.round(Number(e.target.value) || 0)) } })}
                          className="w-full rounded-md border-2 border-line bg-white px-2 py-1 text-center text-sm text-ridge focus:border-brick focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-1 text-sm font-semibold">{t('admin.videoUrl')}</h3>
        <div className="mb-3 flex gap-2">
          {(['file', 'link'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={videoMode === m}
              onClick={() => setVideoMode(m)}
              className={cn('rounded-full px-3 py-1.5 text-sm font-semibold', videoMode === m ? 'bg-ridge text-white' : 'bg-chalk hover:bg-line')}
            >
              {m === 'file' ? t('admin.videoFile') : t('admin.videoLink')}
            </button>
          ))}
        </div>
        {videoMode === 'link' ? (
          <>
            <input
              type="url"
              dir="ltr"
              value={p.video?.kind === 'link' ? p.video.url : ''}
              onChange={(e) => set('video', e.target.value.trim() ? { kind: 'link', url: e.target.value.trim() } : undefined)}
              placeholder="https://www.instagram.com/reel/…"
              className={cn(field, !linkOk && 'border-brick')}
            />
            <p className="mt-1 text-sm text-mute">{t('admin.videoLinkHelp')}</p>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {p.video?.kind === 'file' && (
              <video src={mediaUrl(p.video.src)} controls preload="metadata" className="h-40 rounded-md bg-ridge">
                <track kind="captions" />
              </video>
            )}
            <label className="cursor-pointer rounded-md border-2 border-line bg-white px-4 py-2 text-sm font-semibold hover:bg-chalk">
              {p.video?.kind === 'file' ? t('admin.replaceVideo') : t('admin.uploadVideo')}
              <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" onChange={(e) => (addVideo(e.target.files?.[0]), (e.target.value = ''))} />
            </label>
            <p className="w-full text-sm text-mute">{t('admin.videoFileHelp', { mb: MAX_VIDEO_MB })}</p>
          </div>
        )}
        {p.video && (
          <button
            type="button"
            onClick={() => {
              if (p.video?.kind === 'file') discard([p.video.src]);
              set('video', undefined);
            }}
            className="mt-2 text-sm font-semibold text-red-600 hover:underline"
          >
            {t('admin.removeVideo')}
          </button>
        )}
      </section>

      {uploads.length > 0 && (
        <ul className="space-y-1 text-sm" aria-live="polite">
          {uploads.map((u) => (
            <li key={u.id} className={cn('flex items-center gap-3', u.error && 'text-brick')}>
              <span className="min-w-0 flex-1 truncate">{u.name}</span>
              {u.error ? (
                <>
                  <span>{u.error}</span>
                  <button type="button" onClick={() => setUploads((x) => x.filter((y) => y.id !== u.id))} aria-label={t('common.close')}>
                    <IconX className="size-4" />
                  </button>
                </>
              ) : (
                <progress value={u.progress} max={1} className="w-40" />
              )}
            </li>
          ))}
        </ul>
      )}

      <section className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={p.visible} onChange={(e) => set('visible', e.target.checked)} className="size-4 accent-brick" />
          {t('admin.visible')}
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={p.onRail} onChange={(e) => set('onRail', e.target.checked)} className="size-4 accent-brick" />
          {t('admin.onRail')}
        </label>
      </section>

      {(message || problems.length > 0) && (
        <div role="alert" className="rounded-md border-2 border-brick/40 bg-brick/5 p-3 text-sm text-brick">
          {message && <p className="font-semibold">{message}</p>}
          {problems.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </div>
      )}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={saving || problems.length > 0 || uploads.some((u) => !u.error)}
          className="flex-1 rounded-md bg-brick px-4 py-3 font-semibold text-white hover:bg-brick-deep disabled:opacity-50"
        >
          {saving ? `${t('common.loading')}…` : uploads.some((u) => !u.error) ? t('admin.waitUploads') : t('admin.save')}
        </button>
        <button type="button" onClick={cancel} className="rounded-md border-2 border-line px-5 py-3 font-semibold hover:bg-chalk">
          {t('admin.cancel')}
        </button>
      </div>
    </form>
  );
}
