export type Lang = 'fr' | 'en' | 'ar';
export type Localized = Record<Lang, string>;

export type Care = 'wash30' | 'handwash' | 'nowash' | 'dryclean' | 'notumble' | 'iron' | 'noiron';

export interface ProductColor {
  id: string;
  name: Localized;
  hex: string;
  images: string[];
  stock: Record<string, number>;
}

export type ProductVideo = { kind: 'file'; src: string } | { kind: 'link'; url: string };

export interface Product {
  id: string;
  slug: string;
  name: Localized;
  description: Localized;
  material: Localized;
  categoryId: string;
  price: number;
  oldPrice?: number;
  colors: ProductColor[];
  care: Care[];
  onRail: boolean;
  visible: boolean;
  video?: ProductVideo;
  createdAt: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  slug: string;
  name: Localized;
  sizes: string[];
  position: number;
}

export interface CartLine {
  productId: string;
  colorId: string;
  size: string;
  qty: number;
}

export type OrderStatus = 'new' | 'noanswer' | 'confirmed' | 'shipped' | 'delivered' | 'returned' | 'cancelled';
export type DeliveryMode = 'home' | 'desk';

export const RELEASED_STATUSES: readonly OrderStatus[] = ['cancelled', 'returned'];
export const CLOSED_STATUSES: readonly OrderStatus[] = ['delivered', 'cancelled', 'returned'];
export const TO_CALL_STATUSES: readonly OrderStatus[] = ['new', 'noanswer'];

export interface OrderItem {
  productId: string;
  colorId: string;
  slug: string;
  name: Localized;
  color: Localized;
  size: string;
  image: string;
  unitPrice: number;
  qty: number;
}

export interface OrderDelivery {
  wilaya: number;
  commune: string;
  mode: DeliveryMode;
  address?: string;
  communeId: number;
  officeId?: number;
  office?: string;
  fee: number;
}

export interface Parcel {
  label?: string;
  status?: string;
  statusAt?: string;
  syncedAt?: string;
  pendingAt?: string;
}

export interface Order {
  id: string;
  number: string;
  createdAt: string;
  customer: { fullName: string; phone: string; phone2?: string };
  delivery: OrderDelivery;
  items: OrderItem[];
  subtotal: number;
  note?: string;
  adminNote?: string;
  tracking?: string;
  parcel?: Parcel;
  status: OrderStatus;
  history: { status: OrderStatus; at: string }[];
  lang: Lang;
}

export const orderTotal = (o: Pick<Order, 'subtotal' | 'delivery'>) => o.subtotal + o.delivery.fee;

export interface NewOrder {
  id: string;
  customer: { fullName: string; phone: string; phone2?: string };
  delivery: { wilaya: number; mode: DeliveryMode; communeId?: number; officeId?: number; address?: string };
  note?: string;
  lines: CartLine[];
  lang: Lang;
  website?: string;
  startedAt?: number;
  turnstile?: string;
  tracking?: { fbp?: string; fbc?: string; ttp?: string; ttclid?: string; url?: string };
}

export type PixelPlatform = 'meta' | 'tiktok' | 'snapchat' | 'google';

interface PixelConfig {
  id: string;
  enabled: boolean;
  testCode?: string;
}

export type PixelSettings = Record<PixelPlatform, PixelConfig>;
export type PublicPixels = Partial<Record<PixelPlatform, string>>;

export interface Catalog {
  version: number;
  categories: Category[];
  products: Product[];
  pixels: PublicPixels;
  turnstile?: string;
}

interface DayStats {
  orders: number;
  amount: number;
  delivered: number;
  deliveredAmount: number;
}

export interface OverviewStats {
  days: Record<string, DayStats>;
  allTime?: DayStats;
  byStatus: Partial<Record<OrderStatus, number>>;
}

export interface Overview {
  stats: OverviewStats;
  toCall: Order[];
  latest: Order[];
}
