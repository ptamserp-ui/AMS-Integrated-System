import { afterEach, describe, expect, it, vi } from 'vitest';
import { bacaKeranjangToko, simpanKeranjangToko, validasiKeranjangToko } from '../../src/services/commerceCart';

const item = { productId: 'p', variantId: 'v', quantity: 2 };
const line = { ...item, name: 'Produk', sku: 'SKU', priceIdr: 10000, lineTotalIdr: 20000 };

afterEach(() => vi.unstubAllGlobals());

describe('penyimpanan dan validasi keranjang guest', () => {
  it('menyimpan pilihan tanpa harga dan menolak data perangkat yang rusak atau duplikat', () => {
    let value: string | null = null;
    vi.stubGlobal('localStorage', {
      getItem: () => value,
      setItem: (_key: string, next: string) => { value = next; }
    });
    expect(bacaKeranjangToko()).toEqual([]);
    simpanKeranjangToko([item]);
    expect(bacaKeranjangToko()).toEqual([item]);
    value = JSON.stringify([item, item]);
    expect(() => bacaKeranjangToko()).toThrow('ganda');
    value = '';
    expect(() => bacaKeranjangToko()).toThrow();
    value = JSON.stringify([{ ...item, priceIdr: 1 }]);
    expect(() => bacaKeranjangToko()).toThrow('tidak valid');
  });

  it('menerima total server yang sesuai dan menolak jawaban yang tidak cocok', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        items: [line], subtotalIdr: 20000, discountIdr: 0, totalIdr: 20000, reserved: false
      })))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        items: [{ ...line, quantity: 1 }], subtotalIdr: 20000, discountIdr: 0, totalIdr: 20000, reserved: false
      })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ pesan: 'Stok berubah.' }), { status: 409 })));
    expect(await validasiKeranjangToko([item])).toMatchObject({ subtotalIdr: 20000, reserved: false });
    await expect(validasiKeranjangToko([item])).rejects.toThrow('tidak sesuai');
    await expect(validasiKeranjangToko([item])).rejects.toThrow('Stok berubah.');
  });

  it('menolak perubahan yang didasarkan pada keranjang perangkat lama', () => {
    let value = JSON.stringify([item]);
    vi.stubGlobal('localStorage', {
      getItem: () => value,
      setItem: (_key: string, next: string) => { value = next; }
    });
    const expected = bacaKeranjangToko();
    value = JSON.stringify([{ ...item, quantity: 3 }]);
    expect(() => simpanKeranjangToko([{ ...item, quantity: 4 }], expected)).toThrow('tab lain');
    expect(JSON.parse(value)).toEqual([{ ...item, quantity: 3 }]);
  });
});
