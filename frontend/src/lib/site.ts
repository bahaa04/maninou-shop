type Address = Pick<Location, 'protocol' | 'hostname' | 'pathname' | 'search' | 'hash'>;

export function redirectTarget(here: Address, site: string): string | null {
  const main = new URL(site);
  const ours =
    here.hostname === main.hostname ||
    here.hostname === `www.${main.hostname}` ||
    here.hostname.endsWith('.workers.dev') ||
    here.hostname.endsWith('.vercel.app');
  if (!ours || (here.hostname === main.hostname && here.protocol === main.protocol)) return null;
  return `${main.origin}${here.pathname}${here.search}${here.hash}`;
}
