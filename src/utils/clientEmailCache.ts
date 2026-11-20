const CLIENT_EMAILS_CACHE_KEY = 'colmado_clientes_emails_v1';

export function esEmailValido(email?: string | null): boolean {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function getCachedClientEmailsMap(): Record<string, string> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(CLIENT_EMAILS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function setCachedClientEmail(
  identificadores: { uuid?: string; telefono?: string; id?: number },
  email: string
) {
  try {
    if (typeof localStorage === 'undefined') return;
    const map = getCachedClientEmailsMap();
    const limpio = email.trim().toLowerCase();
    const tel = (identificadores.telefono || '').replace(/[^0-9]/g, '');

    if (identificadores.uuid) {
      if (limpio) map[`uuid:${identificadores.uuid}`] = limpio;
      else delete map[`uuid:${identificadores.uuid}`];
    }
    if (tel) {
      if (limpio) map[`tel:${tel}`] = limpio;
      else delete map[`tel:${tel}`];
    }
    if (identificadores.id) {
      if (limpio) map[`id:${identificadores.id}`] = limpio;
      else delete map[`id:${identificadores.id}`];
    }
    localStorage.setItem(CLIENT_EMAILS_CACHE_KEY, JSON.stringify(map));
  } catch {}
}

export function resolveCachedClientEmail(identificadores: {
  uuid?: string;
  telefono?: string;
  id?: number;
}): string | undefined {
  const map = getCachedClientEmailsMap();
  const tel = (identificadores.telefono || '').replace(/[^0-9]/g, '');
  if (identificadores.uuid && map[`uuid:${identificadores.uuid}`]) {
    return map[`uuid:${identificadores.uuid}`];
  }
  if (tel && map[`tel:${tel}`]) {
    return map[`tel:${tel}`];
  }
  if (identificadores.id && map[`id:${identificadores.id}`]) {
    return map[`id:${identificadores.id}`];
  }
  return undefined;
}
