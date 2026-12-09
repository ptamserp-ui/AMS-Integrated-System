import type { PesananEcommerceWebsite } from '../types';
import { formatRupiah } from './payroll';

function esc(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function bangunHtmlInvoicePesanan(
  order: PesananEcommerceWebsite,
  penjualNama = 'PT Anugrahmitra Selaras (REMEDI)'
): string {
  const nomorInvoice = order.invoice?.nomor || order.nomorPesanan.replace(/^ORD-/, 'INV-');
  const statusInvoice = order.invoice?.status || (order.statusPembayaran === 'Terverifikasi' ? 'Lunas' : order.status === 'Dibatalkan' ? 'Dibatalkan' : 'Belum Lunas');
  const tanggal = new Date(order.invoice?.diterbitkanPada || order.createdAt).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  const rows = order.items
    .map(
      (item, idx) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:center;">${idx + 1}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;">
          <div style="font-weight:700;color:#0f172a;">${esc(item.nama)}</div>
          <div style="font-size:11px;color:#64748b;font-family:monospace;">SKU: ${esc(item.sku)}</div>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">${item.quantity} ${esc(item.satuan)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">${esc(formatRupiah(item.hargaIdr))}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${esc(formatRupiah(item.lineTotalIdr))}</td>
      </tr>`
    )
    .join('');

  const diskonRow =
    typeof order.diskonIdr === 'number' && order.diskonIdr > 0
      ? `<tr><td style="padding:4px 0;color:#059669;">Diskon Promo${order.kodeKupon ? ` (${esc(order.kodeKupon)})` : ''}</td><td style="padding:4px 0;text-align:right;color:#059669;font-weight:600;">-${esc(formatRupiah(order.diskonIdr))}</td></tr>`
      : '';

  const pajakRow =
    typeof order.pajakIdr === 'number' && order.pajakIdr > 0
      ? `<tr><td style="padding:4px 0;color:#475569;">PPN (${esc(order.pajakPersen ?? 0)}%)</td><td style="padding:4px 0;text-align:right;font-weight:600;">${esc(formatRupiah(order.pajakIdr))}</td></tr>`
      : '';

  const bankInfo =
    order.metodePembayaran === 'transfer_bank' && order.rekeningTujuan
      ? `<p style="margin:4px 0 0;">Transfer Bank <strong>${esc(order.rekeningTujuan.namaBank)}</strong> · ${esc(order.rekeningTujuan.nomorRekening)} a.n. ${esc(order.rekeningTujuan.atasNama)}</p>`
      : `<p style="margin:4px 0 0;">QRIS · ${esc(order.qrisMerchantNama || penjualNama)}</p>`;

  const badgeBg = statusInvoice === 'Lunas' ? '#dcfce7' : statusInvoice === 'Dibatalkan' ? '#fee2e2' : '#fef3c7';
  const badgeColor = statusInvoice === 'Lunas' ? '#166534' : statusInvoice === 'Dibatalkan' ? '#991b1b' : '#92400e';

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Invoice ${esc(nomorInvoice)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; margin: 0; padding: 32px; background: #fff; }
    .sheet { max-width: 820px; margin: 0 auto; }
    @media print { body { padding: 12px; } .no-print { display: none !important; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="no-print" style="display:flex;justify-content:flex-end;margin-bottom:16px;">
      <button onclick="window.print()" style="padding:8px 16px;border-radius:8px;border:none;background:#0f172a;color:#fff;font-weight:700;cursor:pointer;">Cetak / Simpan PDF</button>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:16px;">
      <div>
        <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">${esc(penjualNama)}</div>
        <div style="font-size:12px;color:#475569;margin-top:4px;">Invoice Penjualan Langsung E-Commerce</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:18px;font-weight:800;font-family:monospace;">${esc(nomorInvoice)}</div>
        <div style="font-size:12px;color:#475569;margin-top:2px;">Pesanan: <strong style="font-family:monospace;">${esc(order.nomorPesanan)}</strong></div>
        <div style="font-size:12px;color:#475569;">Tanggal: ${esc(tanggal)}</div>
        <span style="display:inline-block;margin-top:6px;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;background:${badgeBg};color:${badgeColor};">${esc(statusInvoice)}</span>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:20px;font-size:12px;">
      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b;">Ditagihkan &amp; Dikirim Kepada</div>
        <div style="font-weight:700;font-size:13px;margin-top:4px;">${esc(order.pembeli.nama)}${order.pembeli.instansi ? ` (${esc(order.pembeli.instansi)})` : ''}</div>
        <div style="color:#475569;margin-top:4px;">${esc(order.pembeli.alamat)}<br/>${esc(order.pembeli.kota)}, ${esc(order.pembeli.provinsi)} ${esc(order.pembeli.kodePos || '')}</div>
        <div style="color:#475569;margin-top:4px;">Telp: ${esc(order.pembeli.telepon)} · Email: ${esc(order.pembeli.email)}</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#64748b;">Pembayaran &amp; Pengiriman</div>
        ${bankInfo}
        ${order.referensiPembayaran ? `<p style="margin:4px 0 0;">Referensi: <strong style="font-family:monospace;">${esc(order.referensiPembayaran)}</strong></p>` : ''}
        <p style="margin:6px 0 0;">Pengiriman: <strong>${esc(order.pengiriman.namaOpsi)}</strong>${order.pengiriman.nomorResi ? ` · Resi: <strong style="font-family:monospace;">${esc(order.pengiriman.nomorResi)}</strong>` : ''}</p>
      </div>
    </div>

    <table style="width:100%;border-collapse:collapse;margin-top:20px;font-size:12px;">
      <thead>
        <tr style="background:#f8fafc;border-top:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;color:#475569;font-size:11px;text-transform:uppercase;">
          <th style="padding:10px 8px;width:36px;">No</th>
          <th style="padding:10px 8px;text-align:left;">Produk</th>
          <th style="padding:10px 8px;text-align:right;">Qty</th>
          <th style="padding:10px 8px;text-align:right;">Harga Satuan</th>
          <th style="padding:10px 8px;text-align:right;">Subtotal</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>

    <div style="display:flex;justify-content:flex-end;margin-top:16px;">
      <table style="width:300px;font-size:12px;border-collapse:collapse;">
        <tr><td style="padding:4px 0;color:#475569;">Subtotal Produk</td><td style="padding:4px 0;text-align:right;font-weight:600;">${esc(formatRupiah(order.subtotalIdr))}</td></tr>
        ${diskonRow}
        ${pajakRow}
        <tr><td style="padding:4px 0;color:#475569;">Biaya Pengiriman</td><td style="padding:4px 0;text-align:right;font-weight:600;">${esc(formatRupiah(order.biayaPengirimanIdr))}</td></tr>
        <tr style="border-top:2px solid #0f172a;font-size:14px;">
          <td style="padding:8px 0;font-weight:800;">Total Tagihan</td>
          <td style="padding:8px 0;text-align:right;font-weight:800;">${esc(formatRupiah(order.totalIdr))}</td>
        </tr>
      </table>
    </div>

    <p style="margin-top:28px;font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:10px;">
      Dokumen ini diterbitkan secara elektronik oleh sistem e-commerce ${esc(penjualNama)}. Status pesanan terkini: <strong>${esc(order.status)}</strong>.
    </p>
  </div>
</body>
</html>`;
}

export function cetakInvoicePesanan(order: PesananEcommerceWebsite, penjualNama?: string): void {
  const html = bangunHtmlInvoicePesanan(order, penjualNama);
  const win = window.open('', '_blank', 'noopener,noreferrer,width=900,height=720');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
