import type { AksesEfektif, ModuleNavId } from '../types';

export const SEMUA_ID_MODUL: ModuleNavId[] = [
  'overview',
  'website',
  'ra-pjt',
  'qa-mutu',
  'qc-inspeksi',
  'pms-vigilance',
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

const MODUL_DIARSIPKAN: ReadonlySet<ModuleNavId> = new Set(['finance-akuntansi']);

export function bolehAksesModul(
  modulId: ModuleNavId,
  akses: Pick<AksesEfektif, 'aksesPenuh' | 'modulDiizinkan'>
): boolean {
  return !MODUL_DIARSIPKAN.has(modulId) && (akses.aksesPenuh || akses.modulDiizinkan.includes(modulId));
}
