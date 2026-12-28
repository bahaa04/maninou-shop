import { useAdminSession } from '../stores/auth';
import type { Catalog, Category, NewOrder, Order, OrderStatus, Overview, PixelSettings, Product } from '../data/types';

const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly data: Record<string, unknown>;
  constructor(status: number, code: string, data: Record<string, unknown> = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export class OutOfStockError extends ApiError {}

interface Options {
  admin?: boolean;
  body?: unknown;
}

async function request<T>(method: string, path: string, { admin, body }: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (admin) headers.Authorization = `Bearer ${useAdminSession.getState().token ?? ''}`;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'network');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.ok) return data as T;
  const code = typeof data.error === 'string' ? data.error : 'server';
  if (admin && res.status === 401) useAdminSession.getState().signOut();
  if (code === 'out-of-stock') throw new OutOfStockError(res.status, code, data);
  throw new ApiError(res.status, code, data);
}

function upload(file: Blob, productId: string, onProgress?: (ratio: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `${BASE}/api/admin/media?productId=${encodeURIComponent(productId)}`);
    xhr.setRequestHeader('Authorization', `Bearer ${useAdminSession.getState().token ?? ''}`);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onerror = () => reject(new ApiError(0, 'network'));
    xhr.onload = () => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = {};
      }
      if (xhr.status === 201 && typeof data.key === 'string') return resolve(data.key);
      if (xhr.status === 401) useAdminSession.getState().signOut();
      reject(new ApiError(xhr.status, typeof data.error === 'string' ? data.error : 'server', data));
    };
    xhr.send(file);
  });
}

interface OrderPage {
  orders: Order[];
  next: string | null;
}

export interface Health {
  ok: boolean;
  missing: string[];
  firestore: string;
  optional: { metaConversionsApi: boolean; tiktokEventsApi: boolean; yalidine: boolean; whatsappAlerts: boolean };
}

export const api = {
  catalog: () => request<Catalog>('GET', '/api/catalog'),
  health: () => request<Health>('GET', '/api/health'),

  orders: {
    create: (input: NewOrder) => request<{ order: Order }>('POST', '/api/orders', { body: input }),
  },

  auth: {
    async login(password: string) {
      const { token } = await request<{ token: string }>('POST', '/api/auth/login', { body: { password } });
      useAdminSession.getState().signIn(token);
    },
    check: () => request<{ ok: boolean }>('GET', '/api/auth/check', { admin: true }),
    logout: () => useAdminSession.getState().signOut(),
    async changePassword(current: string, next: string) {
      const { token } = await request<{ token: string }>('POST', '/api/admin/password', { admin: true, body: { current, next } });
      useAdminSession.getState().signIn(token);
    },
  },

  admin: {
    catalog: () => request<Catalog>('GET', '/api/admin/catalog', { admin: true }),
    saveProduct: (product: Product, baseUpdatedAt?: string) =>
      request<Product>('PUT', `/api/admin/products/${product.id}`, { admin: true, body: { product, baseUpdatedAt } }),
    deleteProduct: (id: string) => request('DELETE', `/api/admin/products/${id}`, { admin: true }),
    saveCategory: (c: Category) => request<Category>('PUT', `/api/admin/categories/${c.id}`, { admin: true, body: c }),
    orderCategories: (ids: string[]) => request('POST', '/api/admin/categories/order', { admin: true, body: { ids } }),
    deleteCategory: (id: string) => request('DELETE', `/api/admin/categories/${id}`, { admin: true }),
    upload,
    deleteMedia: (key: string) => request('DELETE', `/api/admin/media?key=${encodeURIComponent(key)}`, { admin: true }),
    orders: (p: { status?: OrderStatus; q?: string; cursor?: string | null } = {}) => {
      const qs = new URLSearchParams();
      if (p.status) qs.set('status', p.status);
      if (p.q) qs.set('q', p.q);
      if (p.cursor) qs.set('cursor', p.cursor);
      return request<OrderPage>('GET', `/api/admin/orders?${qs}`, { admin: true });
    },
    updateOrder: (id: string, patch: { status?: OrderStatus; adminNote?: string; tracking?: string }) =>
      request<Order>('PATCH', `/api/admin/orders/${id}`, { admin: true, body: patch }),
    deleteOrder: (id: string) => request('DELETE', `/api/admin/orders/${id}`, { admin: true }),
    createParcel: (id: string) => request<Order>('POST', `/api/admin/orders/${id}/parcel`, { admin: true }),
    syncParcels: () => request<{ checked: number; updated: number }>('POST', '/api/admin/parcels/sync', { admin: true }),
    overview: () => request<Overview>('GET', '/api/admin/overview', { admin: true }),
    pixels: () => request<PixelSettings>('GET', '/api/admin/settings/pixels', { admin: true }),
    savePixels: (p: PixelSettings) => request<PixelSettings>('PUT', '/api/admin/settings/pixels', { admin: true, body: p }),
  },
};
