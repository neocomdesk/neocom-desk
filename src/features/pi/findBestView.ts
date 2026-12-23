import { securityBand } from '@/engine/securityStatus';

export function defaultHighsecOnly(originSecurity: number | null | undefined): boolean {
  return originSecurity != null && securityBand(originSecurity) === 'highsec';
}

export function needsSkyhookNote(security: number | null | undefined): boolean {
  return security != null && securityBand(security) === 'nullsec';
}
