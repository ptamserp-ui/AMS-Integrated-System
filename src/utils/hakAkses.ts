import type { AksesEfektif, ModuleNavId } from '../types';

export const SEMUA_ID_MODUL: ModuleNavId[] = [
  'overview',
  'website',
  'master-database',
  'qc-inspeksi',
  'gudang-logistik',
  'teknisi-service',
  'produksi-cpakb',
  'purchasing-procurement',
  'product-catalog',
  'sales-marketing',
  'hrd-pelatihan',
  'dokumen-internal',
  'it-traceability'
];

const MODUL_DIARSIPKAN: ReadonlySet<string> = new Set([
  'finance-akuntansi',
  'ra-pjt',
  'qa-mutu',
  'pms-vigilance'
]);

export function isModulDiarsipkan(modulId: string): boolean {
  return MODUL_DIARSIPKAN.has(modulId);
}

export function bolehAksesModul(
  modulId: ModuleNavId,
  akses: Pick<AksesEfektif, 'aksesPenuh' | 'modulDiizinkan'>
): boolean {
  return !isModulDiarsipkan(modulId) && (akses.aksesPenuh || akses.modulDiizinkan.includes(modulId));
}
