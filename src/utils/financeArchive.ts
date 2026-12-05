export function isFinanceSyncKey(key: string): boolean {
  return key === 'transaksi' || key === 'transaksi_keuangan' || key.startsWith('keuangan_');
}
