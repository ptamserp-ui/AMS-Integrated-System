import { useMemo, useState } from 'react';
import { useDbTick } from '../../../../hooks/useDbSync';
import { db } from '../../../../services/pocketbase';
import {
  IzinEdarAlkes,
  StokGudang,
  TerimaBarang,
  UserRole
} from '../../../../types';
import { kodeBinDariLokasi, statusUnitStok, tentukanTempatSimpan } from '../../../../utils/gudang';
import {
  BadgeCheck,
  CheckCircle2,
  ClipboardCheck,
  PackageCheck,
  Plus,
  Printer,
  ShieldAlert,
  Tag
} from 'lucide-react';
import { Badge, Modal, Panel, Stat, chipFilter, inputClass, labelClass, tombolPrimerGudang, tombolSekunder, type Tone } from '../../../ui';
import { bolehAksiGudang, identitasPeranGudang, waktuMutasiMonoton } from './ui';

interface Props {
  currentRole: UserRole;
  dariAcuan: Date;
  onOpenPrintModal?: () => void;
  onPerubahanData: () => void;
}

const toneMatching = (st: TerimaBarang['statusMatching']): Tone => {
  if (st === 'Cocok') return 'emerald';
  if (st === 'Belum Dicocokkan') return 'slate';
  if (st === 'Ditolak Penerimaan') return 'rose';
  return 'amber';
};

const toneQc = (st: TerimaBarang['hasilQCMasuk']): Tone => {
  if (st === 'Lolos (Released)') return 'emerald';
  if (st === 'Karantina (Hold)') return 'amber';
  return 'rose';
};

const formatIDR = (nilai: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(nilai);

export default function PenerimaanInboundTab({
  currentRole,
  dariAcuan,
  onOpenPrintModal,
  onPerubahanData
}: Props) {
  const dbTick = useDbTick([
    'gudang_penerimaan',
    'purchase_order',
    'gudang_bin',
    'gudang_unit',
    'gudang_aturan_simpan',
    'stok_gudang'
  ]);
  const terimaList = useMemo<TerimaBarang[]>(() => {
    void dbTick;
    return db.getTerimaBarang();
  }, [dbTick]);
  const poList = useMemo(() => {
    void dbTick;
    return db.getPurchaseOrder();
  }, [dbTick]);
  const binList = useMemo(() => {
    void dbTick;
    return db.getLokasiBin();
  }, [dbTick]);
  const gudangList = useMemo(() => {
    void dbTick;
    return db.getGudangFisik();
  }, [dbTick]);
  const aturanList = useMemo(() => {
    void dbTick;
    return db.getAturanSimpan();
  }, [dbTick]);
  const stokList = useMemo(() => {
    void dbTick;
    return db.getStokGudang();
  }, [dbTick]);
  const stokKarantina = useMemo(
    () => stokList.filter((s) => statusUnitStok(s) === 'QUARANTINE'),
    [stokList]
  );

  const [filterPosting, setFilterPosting] = useState<'Semua' | 'Antre' | 'Sudah Posting'>('Semua');
  const [pesan, setPesan] = useState<{ tipe: 'sukses' | 'tolak'; teks: string } | null>(null);
  const [modalBaru, setModalBaru] = useState(false);
  const [targetQc, setTargetQc] = useState<TerimaBarang | null>(null);

  // Form Penerimaan Baru
  const [formBaru, setFormBaru] = useState({
    purchaseOrderId: '',
    kodeSKU: '',
    namaAlkes: '',
    kategoriProduk: 'Elektromedik Non Radiasi' as IzinEdarAlkes['kategori'],
    zonaSuhu: 'Ruang Sejuk AC (15°C - 25°C)' as StokGudang['zonaSuhu'],
    nomorBatch: '',
    tanggalKedaluwarsa: '',
    qtyDipesan: 0,
    qtyDiterima: 0,
    qtyDitolak: 0,
    hargaBeliUnitIDR: 0,
    biayaPengirimanIDR: 0,
    satuan: 'Unit',
    butuhUjiFungsi: true,
    hasilUjiFungsi: 'Belum Diuji' as TerimaBarang['hasilUjiFungsi'],
    hasilQCMasuk: 'Karantina (Hold)' as TerimaBarang['hasilQCMasuk'],
    nomorLaporanQC: 'QC/INB/2024/019',
    binManual: '',
    alasanManual: '',
    tanggalProduksi: '',
    coaUrl: '',
    daftarSerial: ''
  });

  // Form Evaluasi QC & Uji Fungsi
  const [formQc, setFormQc] = useState({
    statusMatching: 'Cocok' as TerimaBarang['statusMatching'],
    hasilQCMasuk: 'Lolos (Released)' as TerimaBarang['hasilQCMasuk'],
    hasilUjiFungsi: 'Lolos Parameter Klinis' as TerimaBarang['hasilUjiFungsi'],
    nomorLaporanQC: '',
    catatan: ''
  });

  const identitas = identitasPeranGudang(currentRole);
  const bolehCatatPenerimaan = bolehAksiGudang(currentRole, 'catat-penerimaan');
  const bolehInputQc = bolehAksiGudang(currentRole, 'input-qc');
  const bolehPostingInbound = bolehAksiGudang(currentRole, 'posting-inbound');
  const bolehPutusKarantina = bolehAksiGudang(currentRole, 'rilis-karantina');

  const segarkan = () => {
    onPerubahanData();
  };

  const rekomendasiPutAway = useMemo(
    () =>
      tentukanTempatSimpan({
        daftarAturan: aturanList,
        daftarGudang: gudangList,
        daftarBin: binList,
        kategoriProduk: formBaru.kategoriProduk,
        zonaSuhuDibutuhkan: formBaru.zonaSuhu,
        butuhUjiFungsi: formBaru.butuhUjiFungsi,
        jumlah: Math.max(1, formBaru.qtyDiterima),
        satuan: formBaru.satuan,
        binTujuanManual: formBaru.binManual || undefined,
        alasanManual: formBaru.alasanManual || undefined
      }),
    [aturanList, gudangList, binList, formBaru]
  );

  const daftarTampil = useMemo(() => {
    if (filterPosting === 'Antre') return terimaList.filter((t) => !t.sudahDipostingKeStok);
    if (filterPosting === 'Sudah Posting') return terimaList.filter((t) => !!t.sudahDipostingKeStok);
    return terimaList;
  }, [terimaList, filterPosting]);

  const simpanDokumenInbound = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bolehCatatPenerimaan) {
      setPesan({ tipe: 'tolak', teks: 'Hanya Kepala Gudang yang dapat mencatat penerimaan barang.' });
      return;
    }
    if (
      Number(formBaru.qtyDiterima) > 0 &&
      (!Number.isFinite(formBaru.hargaBeliUnitIDR) || formBaru.hargaBeliUnitIDR <= 0)
    ) {
      setPesan({ tipe: 'tolak', teks: 'Masukkan harga beli aktual per unit dalam IDR untuk menghitung moving weighted average.' });
      return;
    }
    if (!Number.isFinite(formBaru.biayaPengirimanIDR) || formBaru.biayaPengirimanIDR < 0) {
      setPesan({ tipe: 'tolak', teks: 'Biaya pengiriman harus berupa angka IDR yang valid dan tidak negatif.' });
      return;
    }
    if (rekomendasiPutAway.penolakan || !rekomendasiPutAway.bin) {
      setPesan({
        tipe: 'tolak',
        teks: `Directed Put-Away menolak dokumen masuk: ${rekomendasiPutAway.penolakan ?? 'bin tujuan belum tervalidasi'}.`
      });
      return;
    }

    const po = poList.find((p) => p.id === formBaru.purchaseOrderId);
    if (!po || po.status === 'Diajukan') {
      setPesan({ tipe: 'tolak', teks: 'Pilih PO yang sudah disetujui di Purchasing sebelum mencatat penerimaan.' });
      return;
    }
    if (po.kodeSKU && po.kodeSKU !== formBaru.kodeSKU.trim()) {
      setPesan({ tipe: 'tolak', teks: 'SKU penerimaan tidak sesuai dengan PO yang dipilih.' });
      return;
    }
    const qtyDipesan = po.jumlahUnit ?? Number(formBaru.qtyDipesan);
    const selisih = Number(formBaru.qtyDiterima) !== qtyDipesan;
    const statusMatching: TerimaBarang['statusMatching'] =
      Number(formBaru.qtyDiterima) === 0 && Number(formBaru.qtyDitolak) > 0
        ? 'Ditolak Penerimaan'
        : selisih
          ? 'Selisih Jumlah'
          : 'Cocok';

    const urut = terimaList.reduce((m, t) => Math.max(m, Number(t.id.replace(/\D/g, '')) || 0), 0) + 1;
    const nomorTerima = `GRN/CDAKB/${dariAcuan.getFullYear()}/${String(urut).padStart(3, '0')}`;

    const baru: TerimaBarang = {
      id: `TRM-${String(urut).padStart(3, '0')}`,
      nomorTerima,
      tanggalTerima: dariAcuan.toISOString().split('T')[0],
      purchaseOrderId: po.id,
      nomorPurchaseOrder: po.nomorPO,
      namaPemasok: po.namaPemasok,
      biayaPengirimanIDR: formBaru.biayaPengirimanIDR,
      statusMatching,
      baris: [
        {
          kodeSKU: formBaru.kodeSKU.trim(),
          namaAlkes: formBaru.namaAlkes.trim(),
          nomorBatch: formBaru.nomorBatch.trim().toUpperCase(),
          tanggalKedaluwarsa: formBaru.tanggalKedaluwarsa,
          qtyDipesan,
          qtyDiterima: Number(formBaru.qtyDiterima),
          qtyDitolak: Number(formBaru.qtyDitolak),
          hargaBeliUnitIDR: formBaru.hargaBeliUnitIDR,
          satuan: formBaru.satuan,
          binTujuanId: rekomendasiPutAway.bin.id,
          tanggalProduksi: formBaru.tanggalProduksi || undefined,
          coaUrl: formBaru.coaUrl.trim() || undefined,
          daftarSerial: formBaru.daftarSerial.split(',').map((s) => s.trim()).filter(Boolean),
          alasanPenolakan: Number(formBaru.qtyDitolak) > 0 ? 'Kemasan penyok saat inspeksi dock' : ''
        }
      ],
      hasilQCMasuk: formBaru.hasilQCMasuk,
      butuhUjiFungsi: formBaru.butuhUjiFungsi,
      hasilUjiFungsi: formBaru.butuhUjiFungsi ? formBaru.hasilUjiFungsi : 'Lolos Parameter Klinis',
      nomorLaporanQC: formBaru.nomorLaporanQC.trim(),
      labelDicetak: false,
      rfidDitempel: false,
      sudahDipostingKeStok: false,
      petugas: identitas.pengguna,
      catatan: rekomendasiPutAway.keterangan
    };

    db.addTerimaBarang(baru);
    setModalBaru(false);
    setPesan({
      tipe: selisih ? 'tolak' : 'sukses',
      teks: selisih
        ? `Dokumen ${nomorTerima} dicatat dengan status "Selisih Jumlah" (diterima ${baru.baris[0].qtyDiterima} vs PO ${baru.baris[0].qtyDipesan}) — pelepasan ke rak ditahan sampai rekonsiliasi PO selesai.`
        : `Dokumen ${nomorTerima} berhasil dicatat dengan arah rak ${kodeBinDariLokasi(rekomendasiPutAway.bin)}.`
    });
    segarkan();
  };

  const simpanEvaluasiQc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bolehInputQc) {
      setPesan({ tipe: 'tolak', teks: 'Hanya QC Officer yang dapat mencatat hasil QC incoming.' });
      return;
    }
    if (!targetQc) return;
    db.ubahTerimaBarang(
      targetQc.id,
      {
        statusMatching: formQc.statusMatching,
        hasilQCMasuk: formQc.hasilQCMasuk,
        hasilUjiFungsi: targetQc.butuhUjiFungsi ? formQc.hasilUjiFungsi : 'Lolos Parameter Klinis',
        nomorLaporanQC: formQc.nomorLaporanQC.trim(),
        catatan: formQc.catatan.trim()
      },
      `Pembaruan QC incoming & uji fungsi pada ${targetQc.nomorTerima}`
    );
    setTargetQc(null);
    setPesan({ tipe: 'sukses', teks: `Hasil QC incoming ${targetQc.nomorTerima} berhasil diperbarui.` });
    segarkan();
  };

  const rilisKeStok = (dok: TerimaBarang) => {
    if (!bolehPostingInbound) {
      setPesan({ tipe: 'tolak', teks: 'Hanya Kepala Gudang yang dapat memposting penerimaan ke kartu stok.' });
      return;
    }
    // Penjaga §1 Tab 6: Jumlah diterima ≠ jumlah PO → status "Selisih Jumlah" tidak bisa release
    if (dok.statusMatching !== 'Cocok') {
      setPesan({
        tipe: 'tolak',
        teks: `Penjaga Inbound menolak release ${dok.nomorTerima}: status pencocokan PO masih "${dok.statusMatching}". Rekonsiliasi selisih dengan Purchasing/QC terlebih dahulu.`
      });
      return;
    }

    // Penjaga §1 Tab 6: Alat berat wajib lolos uji fungsi sebelum menjadi AVAILABLE (bila belum lolos dan QC mencoba Lolos Released, tahan!)
    if (dok.butuhUjiFungsi && dok.hasilUjiFungsi !== 'Lolos Parameter Klinis' && dok.hasilQCMasuk === 'Lolos (Released)') {
      setPesan({
        tipe: 'tolak',
        teks: `Penjaga Uji Fungsi menolak rilis AVAILABLE pada ${dok.nomorTerima}: alat elektromedik membutuhkan uji fungsi klinis (saat ini "${dok.hasilUjiFungsi}"). Selesaikan uji fungsi atau ubah QC ke Karantina (Hold) untuk isolasi rak karantina.`
      });
      return;
    }

    const waktu = waktuMutasiMonoton(dariAcuan, db.getJejakPergerakan());
    const hasil = db.releasePenerimaanKeStok(
      dok.id,
      { pengguna: identitas.pengguna, peran: identitas.peran },
      waktu
    );
    setPesan({
      tipe: hasil.boleh ? 'sukses' : 'tolak',
      teks: `${dok.nomorTerima}: ${hasil.keterangan}`
    });
    segarkan();
  };

  const putusPjt = (stok: StokGudang, putusan: 'RELEASE' | 'REJECT') => {
    if (!bolehPutusKarantina) {
      setPesan({ tipe: 'tolak', teks: 'Hanya PJT atau QA Manager yang dapat memutuskan rilis karantina.' });
      return;
    }
    const hasil = db.putusanPjtKarantina(
      stok.id,
      putusan,
      { pengguna: identitas.pengguna, peran: identitas.peran },
      dariAcuan
    );
    setPesan({ tipe: hasil.boleh ? 'sukses' : 'tolak', teks: hasil.keterangan });
    segarkan();
  };

  const cetakLabelDokumen = (dok: TerimaBarang) => {
    if (!bolehCatatPenerimaan) {
      setPesan({ tipe: 'tolak', teks: 'Hanya Kepala Gudang yang dapat mencetak label penerimaan.' });
      return;
    }
    db.ubahTerimaBarang(
      dok.id,
      { labelDicetak: true, rfidDitempel: true },
      `Pencetakan label batch/ED & penempelan tag RFID untuk ${dok.nomorTerima}`
    );
    segarkan();
    if (onOpenPrintModal) {
      onOpenPrintModal();
    } else {
      setPesan({ tipe: 'sukses', teks: `Antrean label barcode/RFID ${dok.nomorTerima} ditandai tercetak.` });
    }
  };

  return (
    <div className="space-y-5">
      {pesan && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-start justify-between gap-3 ${
            pesan.tipe === 'tolak'
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {pesan.tipe === 'tolak' ? (
              <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            )}
            <span>{pesan.teks}</span>
          </div>
          <button type="button" onClick={() => setPesan(null)} className="text-2xs font-bold hover:underline cursor-pointer">
            Tutup
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Stat
          label="Dokumen Penerimaan (GRN)"
          value={terimaList.length}
          hint="Terhubung ke Purchase Order pengadaan"
          tone="amber"
        />
        <Stat
          label="Selisih PO / Tertahan QC"
          value={terimaList.filter((t) => t.statusMatching !== 'Cocok' || t.hasilQCMasuk !== 'Lolos (Released)').length}
          hint="Diblokir dari rak jual sampai verifikasi selesai"
          tone="rose"
        />
        <Stat
          label="Antrean Cetak Label & RFID"
          value={terimaList.filter((t) => !t.labelDicetak || !t.rfidDitempel).length}
          hint="SKU, nomor batch, ED & kode bin tujuan"
          tone="blue"
        />
        <Stat
          label="Sudah Diposting ke Kartu Stok"
          value={terimaList.filter((t) => !!t.sudahDipostingKeStok).length}
          hint="Posting idempoten sekali-jalan dengan rantai hash"
          tone="emerald"
        />
        <Stat
          label="QUARANTINE Menunggu PJT"
          value={stokKarantina.length}
          hint="Kartu stok tertahan gerbang Approve & Release"
          tone={stokKarantina.length > 0 ? 'amber' : 'emerald'}
        />
      </div>

      <Panel
        judul="Penerimaan Barang Masuk (PO Matching · QC Incoming · Directed Put-Away)"
        keterangan="Penjaga inbound menahan dokumen berselisih jumlah dari rilis stok, mewajibkan uji fungsi pada alat berat sebelum berstatus AVAILABLE, dan mencegah posting ganda atas nomor terima yang sama."
        aksi={
          <>
            <div className="flex items-center gap-1 flex-wrap">
              {(['Semua', 'Antre', 'Sudah Posting'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilterPosting(f)}
                  className={chipFilter(filterPosting === f)}
                >
                  {f}
                </button>
              ))}
            </div>
            {bolehCatatPenerimaan && (
              <button type="button" onClick={() => setModalBaru(true)} className={tombolPrimerGudang}>
                <Plus className="w-4 h-4" />
                Catat Penerimaan PO
              </button>
            )}
          </>
        }
      >
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <th className="py-3 px-4">Nomor Terima & PO</th>
                <th className="py-3 px-4">Baris Barang, Batch & Bin Tujuan</th>
                <th className="py-3 px-4">Pencocokan PO</th>
                <th className="py-3 px-4">QC Masuk & Uji Fungsi</th>
                <th className="py-3 px-4">Label & Posting</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {daftarTampil.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50 align-top">
                  <td className="py-3 px-4">
                    <div className="font-mono font-bold text-amber-900">{t.nomorTerima}</div>
                    <div className="text-2xs font-mono text-slate-600">{t.nomorPurchaseOrder}</div>
                    <div className="text-2xs text-slate-500">{t.namaPemasok} · {t.tanggalTerima}</div>
                    <div className="text-2xs text-slate-500">
                      Ongkir (terpisah dari nilai stok): {t.biayaPengirimanIDR === undefined ? 'Belum dicatat' : formatIDR(t.biayaPengirimanIDR)}
                    </div>
                  </td>
                  <td className="py-3 px-4 space-y-1.5">
                    {t.baris.map((b) => (
                      <div key={`${t.id}-${b.nomorBatch}`} className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1.5">
                        <div className="font-semibold text-slate-900">{b.namaAlkes}</div>
                        <div className="text-2xs font-mono text-slate-600 tabular-nums">
                          {b.nomorBatch} · ED {b.tanggalKedaluwarsa} · Bin {b.binTujuanId}
                        </div>
                        <div className="text-2xs text-slate-700 tabular-nums">
                          PO: <strong>{b.qtyDipesan}</strong> · Diterima: <strong>{b.qtyDiterima}</strong> · Ditolak: <strong className={b.qtyDitolak > 0 ? 'text-rose-700' : ''}>{b.qtyDitolak}</strong> {b.satuan}
                        </div>
                        <div className="text-2xs text-slate-600 tabular-nums">
                          Harga beli/unit: {b.hargaBeliUnitIDR ? formatIDR(b.hargaBeliUnitIDR) : 'Belum tercatat'}
                        </div>
                        {(b.tanggalProduksi || b.coaUrl || (b.daftarSerial?.length ?? 0) > 0) && (
                          <div className="text-2xs text-slate-500 font-mono">
                            {b.tanggalProduksi ? `Produksi ${b.tanggalProduksi}` : ''}
                            {b.coaUrl ? ` · CoA ${b.coaUrl}` : ''}
                            {b.daftarSerial?.length ? ` · ${b.daftarSerial.length} serial` : ''}
                          </div>
                        )}
                      </div>
                    ))}
                  </td>
                  <td className="py-3 px-4">
                    <Badge tone={toneMatching(t.statusMatching)}>{t.statusMatching}</Badge>
                  </td>
                  <td className="py-3 px-4 space-y-1">
                    <div>
                      <Badge tone={toneQc(t.hasilQCMasuk)}>{t.hasilQCMasuk}</Badge>
                    </div>
                    {t.butuhUjiFungsi && (
                      <div className="text-2xs text-slate-600">
                        Uji Fungsi: <strong className={t.hasilUjiFungsi === 'Lolos Parameter Klinis' ? 'text-emerald-800' : 'text-rose-800'}>{t.hasilUjiFungsi}</strong>
                      </div>
                    )}
                    <div className="text-2xs font-mono text-slate-500">{t.nomorLaporanQC || '-'}</div>
                  </td>
                  <td className="py-3 px-4 space-y-1">
                    <div className="flex items-center gap-1 flex-wrap">
                      <Badge tone={t.labelDicetak ? 'emerald' : 'amber'}>
                        <Tag className="w-3 h-3" />
                        {t.labelDicetak ? 'Label OK' : 'Belum Cetak'}
                      </Badge>
                      <Badge tone={t.sudahDipostingKeStok ? 'blue' : 'slate'}>
                        {t.sudahDipostingKeStok ? 'Terposting' : 'Belum Posting'}
                      </Badge>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                      {bolehInputQc && (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetQc(t);
                            setFormQc({
                              statusMatching: t.statusMatching,
                              hasilQCMasuk: t.hasilQCMasuk,
                              hasilUjiFungsi: t.hasilUjiFungsi,
                              nomorLaporanQC: t.nomorLaporanQC,
                              catatan: t.catatan
                            });
                          }}
                          className={tombolSekunder}
                        >
                          <span className="inline-flex items-center gap-1">
                            <ClipboardCheck className="w-3 h-3" />
                            QC
                          </span>
                        </button>
                      )}
                      {bolehCatatPenerimaan && (
                        <button
                          type="button"
                          onClick={() => cetakLabelDokumen(t)}
                          className={tombolSekunder}
                          title="Cetak Label Barcode/QR & Tandai RFID"
                        >
                          <span className="inline-flex items-center gap-1">
                            <Printer className="w-3 h-3" />
                            Label
                          </span>
                        </button>
                      )}
                      {!t.sudahDipostingKeStok && bolehPostingInbound && (
                        <button
                          type="button"
                          onClick={() => rilisKeStok(t)}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          Release Stok
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Tahap 1 — Gerbang Karantina: hanya PJT yang boleh Approve & Release ke zona RELEASED */}
      <Panel
        judul="Gerbang Karantina CDAKB — Putusan PJT (Approve & Release)"
        keterangan="Setiap barang masuk otomatis ditahan pada zona QUARANTINE dan tidak terlihat Sales. Hanya Penanggung Jawab Teknis (PJT) yang dapat meluluskan batch ke zona RELEASED atau menolaknya ke bad stock; keputusan tercatat pada rantai hash pergerakan (QC_RELEASE / QC_REJECT)."
      >
        {stokKarantina.length === 0 ? (
          <p className="text-xs text-slate-600">Tidak ada stok berstatus QUARANTINE — seluruh batch telah diputus PJT.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th className="py-2.5 px-4">SKU / Batch</th>
                  <th className="py-2.5 px-4">Qty & Bin</th>
                  <th className="py-2.5 px-4">Alasan Penahanan</th>
                  <th className="py-2.5 px-4 text-right">Putusan PJT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stokKarantina.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{s.namaAlkes}</div>
                      <div className="text-2xs font-mono text-slate-600">{s.kodeSKU} · {s.nomorBatch} · ED {s.tanggalKedaluwarsa}</div>
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-slate-800">
                      {s.jumlahStok} {s.satuan}
                      <div className="text-2xs font-mono text-slate-500">{s.binId ?? '-'}</div>
                    </td>
                    <td className="py-2.5 px-4 text-2xs text-slate-600">
                      {s.alasanKunci ?? 'Menunggu verifikasi dokumen CoA/NIE oleh PJT'}
                      {s.tanggalDikunci && <div className="font-mono text-slate-500">Dikunci {s.tanggalDikunci}</div>}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {identitas.bolehVerifikasiPjt ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button type="button" onClick={() => putusPjt(s, 'RELEASE')} className={tombolPrimerGudang}>
                            <BadgeCheck className="w-3.5 h-3.5" />
                            Approve & Release
                          </button>
                          <button type="button" onClick={() => putusPjt(s, 'REJECT')} className={tombolSekunder}>
                            Reject
                          </button>
                        </div>
                      ) : (
                        <Badge tone="amber">Menunggu PJT</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!identitas.bolehVerifikasiPjt && stokKarantina.length > 0 && (
          <p className="text-2xs text-slate-500 mt-2">
            Peran {identitas.peran} tidak memiliki hak approve. Notifikasi putusan otomatis dikirim ke PJT; tombol Approve &amp; Release hanya aktif untuk peran PJT / QA Manager.
          </p>
        )}
      </Panel>

      {/* Modal Catat Penerimaan Baru */}
      {modalBaru && (
        <Modal
          judul="Catat Penerimaan Barang Masuk (Inbound GRN)"
          keterangan="PO baru menyediakan jumlah untuk pencocokan; PO lama tanpa jumlah memerlukan verifikasi manual. Barang masuk ditahan dalam karantina sampai disetujui."
          onClose={() => setModalBaru(false)}
        >
          <form onSubmit={simpanDokumenInbound} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Rujukan Purchase Order (PO)</label>
                <select
                  value={formBaru.purchaseOrderId}
                  onChange={(e) => {
                    const po = poList.find((item) => item.id === e.target.value);
                    setFormBaru({
                      ...formBaru, purchaseOrderId: e.target.value,
                      qtyDipesan: po?.jumlahUnit ?? 0,
                      namaAlkes: po?.namaProduk ?? '',
                      kodeSKU: po?.kodeSKU ?? ''
                    });
                  }}
                  required
                  className={inputClass}
                >
                  <option value="">Pilih PO yang disetujui</option>
                  {poList.filter((p) => p.status !== 'Diajukan').map((p) => (
                    <option key={p.id} value={p.id}>{p.nomorPO} — {p.namaPemasok}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Kategori Katalog</label>
                <select
                  value={formBaru.kategoriProduk}
                  onChange={(e) => setFormBaru({ ...formBaru, kategoriProduk: e.target.value as IzinEdarAlkes['kategori'] })}
                  className={inputClass}
                >
                  <option value="Elektromedik Non Radiasi">Elektromedik Non Radiasi</option>
                  <option value="Elektromedik Radiasi">Elektromedik Radiasi</option>
                  <option value="Non Elektromedik Steril">Non Elektromedik Steril</option>
                  <option value="Non Elektromedik Non Steril">Non Elektromedik Non Steril</option>
                  <option value="Diagnostik In Vitro">Diagnostik In Vitro</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className={labelClass}>Nama Alkes</label>
                <input
                  type="text"
                  required
                  value={formBaru.namaAlkes}
                  onChange={(e) => setFormBaru({ ...formBaru, namaAlkes: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Kode SKU</label>
                <input
                  type="text"
                  required
                  value={formBaru.kodeSKU}
                  onChange={(e) => setFormBaru({ ...formBaru, kodeSKU: e.target.value })}
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>Nomor Batch</label>
                <input
                  type="text"
                  required
                  value={formBaru.nomorBatch}
                  onChange={(e) => setFormBaru({ ...formBaru, nomorBatch: e.target.value })}
                  className={`${inputClass} font-mono uppercase`}
                />
              </div>
              <div>
                <label className={labelClass}>Tanggal ED</label>
                <input
                  type="date"
                  required
                  value={formBaru.tanggalKedaluwarsa}
                  onChange={(e) => setFormBaru({ ...formBaru, tanggalKedaluwarsa: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Zona Suhu</label>
                <select
                  value={formBaru.zonaSuhu}
                  onChange={(e) => setFormBaru({ ...formBaru, zonaSuhu: e.target.value as StokGudang['zonaSuhu'] })}
                  className={inputClass}
                >
                  <option value="Ruang Sejuk AC (15°C - 25°C)">Ruang Sejuk AC (15°C - 25°C)</option>
                  <option value="Cold Chain (2°C - 8°C)">Cold Chain (2°C - 8°C)</option>
                  <option value="Suhu Kamar (< 30°C)">Suhu Kamar (&lt; 30°C)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>Tanggal Produksi (Batch)</label>
                <input
                  type="date"
                  value={formBaru.tanggalProduksi}
                  onChange={(e) => setFormBaru({ ...formBaru, tanggalProduksi: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Tautan Dokumen CoA</label>
                <input
                  type="text"
                  value={formBaru.coaUrl}
                  onChange={(e) => setFormBaru({ ...formBaru, coaUrl: e.target.value })}
                  placeholder="/docs/coa/LOT-....pdf"
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className={labelClass}>Nomor Serial (Produk SERIAL_NUMBER)</label>
                <input
                  type="text"
                  value={formBaru.daftarSerial}
                  onChange={(e) => setFormBaru({ ...formBaru, daftarSerial: e.target.value })}
                  placeholder="SN-001, SN-002, ..."
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className={labelClass}>Qty PO</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={formBaru.qtyDipesan}
                  readOnly={poList.find((po) => po.id === formBaru.purchaseOrderId)?.jumlahUnit !== undefined}
                  onChange={(e) => setFormBaru({ ...formBaru, qtyDipesan: Number(e.target.value) })}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Qty Diterima</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formBaru.qtyDiterima}
                  onChange={(e) => setFormBaru({ ...formBaru, qtyDiterima: Number(e.target.value) })}
                  className={`${inputClass} tabular-nums font-bold`}
                />
              </div>
              <div>
                <label className={labelClass}>Qty Ditolak</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formBaru.qtyDitolak}
                  onChange={(e) => setFormBaru({ ...formBaru, qtyDitolak: Number(e.target.value) })}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Satuan</label>
                <select
                  value={formBaru.satuan}
                  onChange={(e) => setFormBaru({ ...formBaru, satuan: e.target.value })}
                  className={inputClass}
                >
                  <option value="Unit">Unit</option>
                  <option value="Box">Box</option>
                  <option value="Kit">Kit</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Harga Beli Aktual per Unit (IDR)</label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required={formBaru.qtyDiterima > 0}
                  value={formBaru.hargaBeliUnitIDR}
                  onChange={(e) => setFormBaru({ ...formBaru, hargaBeliUnitIDR: Number(e.target.value) })}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Biaya Pengiriman (IDR, dicatat terpisah)</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={formBaru.biayaPengirimanIDR}
                  onChange={(e) => setFormBaru({ ...formBaru, biayaPengirimanIDR: Number(e.target.value) })}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>
            <p className="text-2xs text-slate-500">
              Nilai persediaan memakai harga beli aktual; ongkir hanya dicatat sebagai biaya pengiriman dan tidak dikapitalisasi.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Hasil QC Incoming Awal</label>
                <select
                  value={formBaru.hasilQCMasuk}
                  onChange={(e) => setFormBaru({ ...formBaru, hasilQCMasuk: e.target.value as TerimaBarang['hasilQCMasuk'] })}
                  className={inputClass}
                >
                  <option value="Lolos (Released)">Lolos (Released)</option>
                  <option value="Karantina (Hold)">Karantina (Hold)</option>
                  <option value="Tolak (Rejected)">Tolak (Rejected)</option>
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                  <input
                    type="checkbox"
                    checked={formBaru.butuhUjiFungsi}
                    onChange={(e) => setFormBaru({ ...formBaru, butuhUjiFungsi: e.target.checked })}
                  />
                  <span>Wajib Uji Fungsi Elektromedik</span>
                </label>
                {formBaru.butuhUjiFungsi && (
                  <select
                    value={formBaru.hasilUjiFungsi}
                    onChange={(e) => setFormBaru({ ...formBaru, hasilUjiFungsi: e.target.value as TerimaBarang['hasilUjiFungsi'] })}
                    className={inputClass}
                  >
                    <option value="Belum Diuji">Belum Diuji</option>
                    <option value="Lolos Parameter Klinis">Lolos Parameter Klinis</option>
                    <option value="Perlu Penyetelan">Perlu Penyetelan</option>
                    <option value="Tidak Layak Pakai">Tidak Layak Pakai</option>
                  </select>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
              <div className="font-bold text-amber-950">
                Rekomendasi Directed Put-Away: {rekomendasiPutAway.bin ? `${kodeBinDariLokasi(rekomendasiPutAway.bin)} (${rekomendasiPutAway.bin.id})` : 'Membutuhkan Override'}
              </div>
              <p className="text-2xs text-amber-900">{rekomendasiPutAway.penolakan ?? rekomendasiPutAway.keterangan}</p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={formBaru.binManual}
                  onChange={(e) => setFormBaru({ ...formBaru, binManual: e.target.value })}
                  className={inputClass}
                >
                  <option value="">— Gunakan Bin Rekomendasi —</option>
                  {binList.map((b) => (
                    <option key={b.id} value={b.id}>{b.id} ({kodeBinDariLokasi(b)})</option>
                  ))}
                </select>
                {formBaru.binManual && (
                  <input
                    type="text"
                    value={formBaru.alasanManual}
                    onChange={(e) => setFormBaru({ ...formBaru, alasanManual: e.target.value })}
                    placeholder="Alasan penempatan manual..."
                    className={inputClass}
                  />
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setModalBaru(false)} className={tombolSekunder}>Batal</button>
              <button type="submit" className={tombolPrimerGudang}>Simpan Dokumen Terima</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal Evaluasi QC & Uji Fungsi */}
      {targetQc && (
        <Modal
          judul={`Evaluasi QC Incoming — ${targetQc.nomorTerima}`}
          keterangan={`${targetQc.namaPemasok} · PO ${targetQc.nomorPurchaseOrder}`}
          onClose={() => setTargetQc(null)}
        >
          <form onSubmit={simpanEvaluasiQc} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Status Pencocokan PO</label>
                <select
                  value={formQc.statusMatching}
                  onChange={(e) => setFormQc({ ...formQc, statusMatching: e.target.value as TerimaBarang['statusMatching'] })}
                  className={inputClass}
                >
                  <option value="Cocok">Cocok</option>
                  <option value="Selisih Jumlah">Selisih Jumlah</option>
                  <option value="Batch Tidak Sesuai PO">Batch Tidak Sesuai PO</option>
                  <option value="Ditolak Penerimaan">Ditolak Penerimaan</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Keputusan QC Masuk</label>
                <select
                  value={formQc.hasilQCMasuk}
                  onChange={(e) => setFormQc({ ...formQc, hasilQCMasuk: e.target.value as TerimaBarang['hasilQCMasuk'] })}
                  className={inputClass}
                >
                  <option value="Lolos (Released)">Lolos (Released)</option>
                  <option value="Karantina (Hold)">Karantina (Hold)</option>
                  <option value="Tolak (Rejected)">Tolak (Rejected)</option>
                </select>
              </div>
            </div>

            {targetQc.butuhUjiFungsi && (
              <div>
                <label className={labelClass}>Hasil Uji Fungsi & Kalibrasi Elektromedik</label>
                <select
                  value={formQc.hasilUjiFungsi}
                  onChange={(e) => setFormQc({ ...formQc, hasilUjiFungsi: e.target.value as TerimaBarang['hasilUjiFungsi'] })}
                  className={inputClass}
                >
                  <option value="Belum Diuji">Belum Diuji</option>
                  <option value="Lolos Parameter Klinis">Lolos Parameter Klinis</option>
                  <option value="Perlu Penyetelan">Perlu Penyetelan</option>
                  <option value="Tidak Layak Pakai">Tidak Layak Pakai</option>
                </select>
              </div>
            )}

            <div>
              <label className={labelClass}>Nomor Laporan Inspeksi QC</label>
              <input
                type="text"
                value={formQc.nomorLaporanQC}
                onChange={(e) => setFormQc({ ...formQc, nomorLaporanQC: e.target.value })}
                className={`${inputClass} font-mono`}
              />
            </div>

            <div>
              <label className={labelClass}>Catatan Rekonsiliasi / PJT</label>
              <textarea
                rows={2}
                value={formQc.catatan}
                onChange={(e) => setFormQc({ ...formQc, catatan: e.target.value })}
                className={inputClass}
              />
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setTargetQc(null)} className={tombolSekunder}>Batal</button>
              <button type="submit" className={tombolPrimerGudang}>Simpan Keputusan QC</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
