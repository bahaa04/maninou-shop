import { WILAYAS } from '../data/wilayas';
import { COMMUNES, OFFICES, YALIDINE_WILAYAS, type YalidineCommune, type YalidineOffice } from '../data/yalidine';
import type { DeliveryMode } from '../data/types';

export const courierWilaya = (code: number) => WILAYAS.find((w) => w.code === code)?.yalidine ?? code;
export const courierWilayaName = (id: number) => YALIDINE_WILAYAS[id] ?? '';

const communeIndex = new Map(COMMUNES.map((c) => [c.id, c]));
const officeIndex = new Map(OFFICES.map((o) => [o.id, o]));

export const communeById = (id: number | undefined) => (id === undefined ? undefined : communeIndex.get(id));
export const officeById = (id: number | undefined) => (id === undefined ? undefined : officeIndex.get(id));
export const officeName = (o: YalidineOffice) => o.name.replace(/\s*\[[^\]]*\]\s*$/, '').trim();

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, 'fr');

export const communesOf = (wilaya: number) => COMMUNES.filter((c) => c.wilaya === courierWilaya(wilaya)).sort(byName);
export const officesOf = (wilaya: number) =>
  OFFICES.filter((o) => o.wilaya === courierWilaya(wilaya)).sort((a, b) => officeName(a).localeCompare(officeName(b), 'fr'));

export const deskFee = (o: YalidineOffice) => communeById(o.commune)?.desk ?? 0;

export interface DeliveryChoice {
  wilaya: number;
  mode: DeliveryMode;
  communeId?: number;
  officeId?: number;
}

export interface DeliveryQuote {
  fee: number;
  commune: YalidineCommune;
  office?: YalidineOffice;
}

export function quoteDelivery(d: DeliveryChoice): DeliveryQuote | null {
  const wilaya = courierWilaya(d.wilaya);
  if (d.mode === 'desk') {
    const office = officeById(d.officeId);
    const commune = communeById(office?.commune);
    if (!office || !commune || office.wilaya !== wilaya) return null;
    return { fee: commune.desk, commune, office };
  }
  const commune = communeById(d.communeId);
  if (!commune || commune.wilaya !== wilaya || !commune.served) return null;
  return { fee: commune.home, commune };
}
