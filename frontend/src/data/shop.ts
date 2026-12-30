import { DELIVERY_RANGE } from './deliveryRange';

export const SHOP = {
  site: 'https://maninoushop.com',
  instagram: 'https://www.instagram.com/maninou_shop34000/',
  facebook: 'https://www.facebook.com/p/Maninou-Shop-61552658020914/',
  whatsapp: '213799225958',
  mapUrl: 'https://maps.app.goo.gl/n695QfgBQacH9xPU6',

  phone: '',
  hours: { fr: '', en: '', ar: '' },

  delivery: DELIVERY_RANGE,
} as const;

export const LOW_STOCK = 2;
export const NEW_DAYS = 30;
