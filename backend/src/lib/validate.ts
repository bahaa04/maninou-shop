import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max);
const localized = (max: number) => z.object({ fr: text(max), en: text(max).default(''), ar: text(max).default('') });
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const mediaRef = z.string().regex(/^(products\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.(webp|jpe?g|png|avif|mp4|webm|mov)|\/[A-Za-z0-9/_.-]+)$/);
const size = z
  .string()
  .trim()
  .min(1)
  .max(12)
  .refine((s) => !(s in Object.prototype), { message: 'size' });
const careValues = ['wash30', 'handwash', 'nowash', 'dryclean', 'notumble', 'iron', 'noiron'] as const;

const phone = z
  .string()
  .transform((s) => s.replace(/[\s.-]/g, '').replace(/^\+213/, '0').replace(/^00213/, '0'))
  .pipe(z.string().regex(/^0[567]\d{8}$/, 'phone'));

const MAX_ORDER_PIECES = 30;

const orderId = z.string().regex(/^[A-Za-z0-9_-]{20,64}$/);

export const newOrderSchema = z.object({
  id: orderId,
  customer: z.object({
    fullName: text(80).min(3),
    phone,
    phone2: z.union([phone, z.literal('')]).optional(),
  }),
  delivery: z
    .object({
      wilaya: z.number().int().min(1).max(69),
      mode: z.enum(['home', 'desk']),
      communeId: z.number().int().positive().optional(),
      officeId: z.number().int().positive().optional(),
      address: text(200).optional(),
    })
    .refine((d) => (d.mode === 'desk' ? d.officeId !== undefined : d.communeId !== undefined), { message: 'commune', path: ['communeId'] })
    .refine((d) => d.mode === 'desk' || (d.address ?? '').length >= 4, { message: 'address', path: ['address'] }),
  note: text(500).optional(),
  lines: z
    .array(z.object({ productId: id, colorId: id, size, qty: z.number().int().min(1).max(10) }))
    .min(1)
    .max(20)
    .refine((lines) => lines.reduce((a, l) => a + l.qty, 0) <= MAX_ORDER_PIECES, { message: 'too-many-pieces' }),
  lang: z.enum(['fr', 'en', 'ar']),
  website: z.string().max(200).optional(),
  startedAt: z.number().optional(),
  turnstile: z.string().max(2048).optional(),
  tracking: z
    .object({
      fbp: text(200).optional(),
      fbc: text(300).optional(),
      ttp: text(200).optional(),
      ttclid: text(300).optional(),
      url: text(500).optional(),
    })
    .optional(),
});

export const productSchema = z.object({
  id,
  slug: z.string().trim().max(80).default(''),
  name: localized(120).refine((n) => n.fr.length > 0, { message: 'name.fr' }),
  description: localized(2000),
  material: localized(300),
  categoryId: id,
  price: z.number().int().min(0).max(10_000_000),
  oldPrice: z.number().int().min(0).max(10_000_000).optional(),
  colors: z
    .array(
      z.object({
        id,
        name: localized(60).refine((n) => n.fr.length > 0, { message: 'color.name.fr' }),
        hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        images: z.array(mediaRef).max(12),
        stock: z.record(size, z.number().int().min(0).max(100_000)),
      }),
    )
    .min(1)
    .max(20),
  care: z.array(z.enum(careValues)).max(careValues.length).default([]),
  onRail: z.boolean(),
  visible: z.boolean(),
  video: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('file'), src: mediaRef }),
      z.object({ kind: z.literal('link'), url: z.url({ protocol: /^https$/ }).max(500) }),
    ])
    .optional(),
  createdAt: z.string().optional(),
});

export const categorySchema = z.object({
  id,
  slug: z.string().trim().max(80).default(''),
  name: localized(80).refine((n) => n.fr.length > 0, { message: 'name.fr' }),
  sizes: z
    .array(size)
    .min(1)
    .max(30)
    .refine((s) => new Set(s).size === s.length, { message: 'duplicate-size' }),
  position: z.number().int().min(0).default(0),
});

const pixel = z.object({
  id: z.string().trim().max(40).regex(/^[A-Za-z0-9_-]*$/),
  enabled: z.boolean(),
  testCode: z.string().trim().max(40).optional(),
});

export const pixelsSchema = z.object({ meta: pixel, tiktok: pixel, snapchat: pixel, google: pixel });

export const orderPatchSchema = z.object({
  status: z.enum(['new', 'noanswer', 'confirmed', 'shipped', 'delivered', 'returned', 'cancelled']).optional(),
  adminNote: text(1000).optional(),
  tracking: text(80).optional(),
});
