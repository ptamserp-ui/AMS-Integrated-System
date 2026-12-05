import { useState } from 'react';
import { db } from '../../../services/pocketbase';
import { useDbTick } from '../../../hooks/useDbSync';
import type { PengajuanPurchaseOrder, PurchaseOrderAlkes } from '../../../types';
import { bacaSesi, punyaIzin } from '../../../utils/autentikasi';
import { produkKatalogUntukPenjualan } from '../../../utils/productCatalog';
import { Modal, inputClass, labelClass, tombolPrimer, tombolSekunder } from '../../ui';

interface Props {
  sumber: PengajuanPurchaseOrder['sumber'];
  produk?: string;
  kodeSKU?: string;
  jumlah?: number;
  pemasokNama?: string;
  leadTimeHari?: number;
  onClose: () => void;
  onSaved: (po: PurchaseOrderAlkes) => void;
}

function skuUntukPO(item: { kodeSKU?: string; sumberId?: string }): string {
  const sku = item.kodeSKU?.trim() ?? '';
  return item.sumberId?.startsWith('daftar-harga-ams-v6:') && /^REF-DH-V6-\d+$/i.test(sku) ? '' : sku;
}

export default function PengajuanPOModal({ sumber, produk = '', kodeSKU, jumlah = 1, pemasokNama, leadTimeHari = 21, onClose, onSaved }: Props) {
  useDbTick(['product_catalog']);
  const sesi = bacaSesi();
  const bolehLihatKatalog = Boolean(sesi?.isHiddenDeveloper || punyaIzin(sesi, 'product-catalog', 'view'));
  const pilihanProduk = bolehLihatKatalog && db.hasProdukKatalogTersimpan()
    ? produkKatalogUntukPenjualan(db.getProdukKatalog())
    : [];
  const pemasok = db.getPemasok().filter((item) => item.statusAuditMutu === 'Terkualifikasi');
  const today = new Date();
  const estimasi = new Date(today.getTime() + leadTimeHari * 86_400_000);
  const [id] = useState(() => `PO-${crypto.randomUUID()}`);
  const [pemasokId, setPemasokId] = useState(() => pemasok.find((item) => item.namaPemasok === pemasokNama)?.id ?? '');
  const [tanggalPO, setTanggalPO] = useState(today.toISOString().slice(0, 10));
  const [estimasiTiba, setEstimasiTiba] = useState(estimasi.toISOString().slice(0, 10));
  const [qty, setQty] = useState(Math.max(1, jumlah));
  const [harga, setHarga] = useState(0);
  const [sku, setSku] = useState(kodeSKU ?? '');
  const [catatan, setCatatan] = useState(produk);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!pemasokId || !Number.isSafeInteger(qty) || qty < 1 || !Number.isSafeInteger(harga) || harga < 1 ||
        !Number.isSafeInteger(qty * harga) || !catatan.trim() || !sku.trim()) {
      setError('Pilih pemasok dan isi SKU, jumlah, harga satuan, serta keterangan produk yang valid.');
      return;
    }
    setSending(true);
    setError('');
    try {
      const po = await db.ajukanPurchaseOrder({
        id, sumber, pemasokId, tanggalPO, estimasiTiba, totalNilai: qty * harga,
        namaProduk: catatan.trim(), kodeSKU: sku.trim(), jumlahUnit: qty, hargaSatuan: harga,
        catatanPJT: `${qty} unit × Rp ${harga} — ${catatan.trim()}`
      });
      onSaved(po);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Pengajuan PO gagal; periksa daftar sebelum mencoba lagi.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal judul="Ajukan Purchase Order" keterangan="Pengajuan dicatat di Purchasing setelah server mengonfirmasi penyimpanan. Pilih pemasok yang sudah tersinkron." onClose={() => { if (!sending) onClose(); }}>
      <form onSubmit={submit} className="space-y-3 text-xs">
        {error && <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-rose-800">{error}</div>}
        <div>
          <label className={labelClass} htmlFor="po-pemasok">Pemasok terkualifikasi</label>
          <select id="po-pemasok" required value={pemasokId} onChange={(e) => setPemasokId(e.target.value)} className={inputClass}>
            <option value="">Pilih pemasok</option>
            {pemasok.map((item) => <option key={item.id} value={item.id}>{item.namaPemasok}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={labelClass} htmlFor="po-tanggal">Tanggal PO</label><input id="po-tanggal" type="date" required value={tanggalPO} onChange={(e) => setTanggalPO(e.target.value)} className={inputClass} /></div>
          <div><label className={labelClass} htmlFor="po-tiba">Estimasi tiba</label><input id="po-tiba" type="date" required min={tanggalPO} value={estimasiTiba} onChange={(e) => setEstimasiTiba(e.target.value)} className={inputClass} /></div>
          <div><label className={labelClass} htmlFor="po-jumlah">Jumlah unit</label><input id="po-jumlah" type="number" min="1" step="1" required value={qty} onChange={(e) => setQty(Number(e.target.value))} className={inputClass} /></div>
          <div><label className={labelClass} htmlFor="po-harga">Harga satuan (Rp)</label><input id="po-harga" type="number" min="1" step="1" required value={harga} onChange={(e) => setHarga(Number(e.target.value))} className={inputClass} /></div>
        </div>
        <div>
          <label className={labelClass} htmlFor="po-produk-katalog">Pilih produk dari Product Catalog</label>
          <select id="po-produk-katalog" value="" onChange={(e) => {
            if (e.target.value === '') return;
            const pilihan = pilihanProduk[Number(e.target.value)];
            if (!pilihan) return;
            setSku(skuUntukPO(pilihan));
            setCatatan((sekarang) => sekarang.trim() ? sekarang : pilihan.nama);
          }} className={inputClass}>
            <option value="">{!bolehLihatKatalog ? 'Akses Product Catalog diperlukan' : pilihanProduk.length ? 'Pilih produk' : 'Belum ada produk tersimpan'}</option>
            {pilihanProduk.map((item, index) => <option key={`${item.id}-${index}`} value={index}>{item.nama} — {skuUntukPO(item) || 'SKU perlu diisi'}</option>)}
          </select>
          <p className="mt-1 text-slate-500">Periksa SKU dan keterangan produk; harga dan jumlah tetap diisi terpisah.</p>
        </div>
        <div><label className={labelClass} htmlFor="po-sku">Kode SKU</label><input id="po-sku" required maxLength={100} value={sku} onChange={(e) => setSku(e.target.value)} className={inputClass} /></div>
        <div><label className={labelClass} htmlFor="po-catatan">Produk dan catatan</label><textarea id="po-catatan" required maxLength={1900} value={catatan} onChange={(e) => setCatatan(e.target.value)} className={inputClass} /></div>
        <p>Perkiraan total: Rp {(qty * harga).toLocaleString('id-ID')}.</p>
        <div className="flex justify-end gap-2">
          <button type="button" disabled={sending} onClick={onClose} className={tombolSekunder}>Batal</button>
          <button type="submit" disabled={sending} className={tombolPrimer}>{sending ? 'Mengirim…' : 'Ajukan PO'}</button>
        </div>
      </form>
    </Modal>
  );
}
