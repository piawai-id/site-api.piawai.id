/* Hak akses per database. Data saja.
   akses : peran -> huruf c r u d
   milik : peran -> kolom pemilik; peran itu hanya MEMBACA baris miliknya ("id" hanya untuk tabel pengguna)
   sembunyi : peran -> kolom yang tidak dikirim
   Tabel atau peran yang tidak tertulis = ditolak. */
const A = "crud";
const admin = { akses: { admin: A } };
const master = { akses: { admin: A, petugas: "r" } };
const transaksi = { akses: { admin: A, petugas: "cru" } };
const katalog = { akses: { admin: A, petugas: "r", pelanggan: "r" } };
const ajar = { akses: { admin: A, dosen: A, mahasiswa: "r" } };
const pesanku = ["pengirim_id", "penerima_id"];

export default {
  // sso: peran = kolom peran di sso.pengguna. operator mengelola tabel sesuai delegasi.
  sso: {
    binding: "DB_SSO", asal: ["https://sso.piawai.id"],
    tabel: {
      pengguna: { akses: { admin: A, operator: "r", pengguna: "r" }, milik: { operator: ["id"], pengguna: ["id"] }, delegasi: "Pengguna", password: true },
      aplikasi: { akses: { admin: A, operator: "r", pengguna: "r" }, delegasi: "Aplikasi" },
      akses: { akses: { admin: A, operator: "r", pengguna: "r" }, milik: { operator: ["pengguna_id"], pengguna: ["pengguna_id"] }, delegasi: "Akses" },
      log: { akses: { admin: "r", operator: "r", pengguna: "r" }, milik: { operator: ["pengguna_id"], pengguna: ["pengguna_id"] } },
      pesan: { akses: { admin: A, operator: "r", pengguna: "r" }, milik: { operator: pesanku, pengguna: pesanku } },
      delegasi: { akses: { admin: A, operator: "r" }, milik: { operator: ["pengguna_id"] } }
    }
  },
  akademi: {
    binding: "DB_AKADEMI", asal: ["https://akademi.piawai.id"],
    tabel: {
      pengguna: { akses: { admin: A, dosen: "r", mahasiswa: "r" }, milik: { mahasiswa: ["id"] },
        publik: { kolom: ["nama"], saring: "id IN (SELECT pengguna_id FROM kursus WHERE status = 'Terbit')" } },
      kursus: { ...ajar,
        publik: { kolom: ["kode", "nama", "slug", "pengguna_id", "deskripsi", "periode", "lulus", "durasi", "status"], saring: "status = 'Terbit'" } },
      materi: { ...ajar,
        publik: { kolom: ["kursus_id", "nama", "urut"], saring: "kursus_id IN (SELECT id FROM kursus WHERE status = 'Terbit')" } },
      soal: { ...ajar, sembunyi: { mahasiswa: ["kunci"] } },
      peserta: { akses: { admin: A, dosen: "cru", mahasiswa: "r" }, milik: { mahasiswa: ["pengguna_id"] } },
      sertifikat: { akses: { admin: A, dosen: "r", mahasiswa: "r" }, milik: { mahasiswa: ["pengguna_id"] } },
      pesan: { akses: { admin: A, dosen: "r", mahasiswa: "r" }, milik: { dosen: pesanku, mahasiswa: pesanku } },
      delegasi: { akses: { admin: A, dosen: "r" }, milik: { dosen: ["pengguna_id"] } },
      unduhan: { akses: { admin: A, dosen: "r", mahasiswa: "r" },
        publik: { kolom: ["nama", "jenis", "berkas", "keterangan"] } }
    }
  },
  niaga: {
    binding: "DB_NIAGA", asal: ["https://niaga.piawai.id"],
    tabel: {
      pengguna: { akses: { admin: A, petugas: "r", pelanggan: "r" }, milik: { pelanggan: ["id"] } },
      jenis_diskon: master, kontak: transaksi, kategori: katalog, produk: katalog, produk_detail: master,
      gudang: master, toko: katalog, armada: master, akun: admin,
      stok_gudang: transaksi, stok_toko: transaksi,
      penjualan: transaksi, penjualan_item: transaksi, pembayaran: transaksi, diskon_jual: transaksi,
      kasir: transaksi, kasir_item: transaksi,
      pembelian: transaksi, pembelian_item: transaksi, pelunasan: transaksi, diskon_beli: transaksi,
      pengiriman: transaksi, pengiriman_item: transaksi, penerimaan: transaksi, penerimaan_item: transaksi,
      retur: transaksi, retur_item: transaksi, mutasi: transaksi, mutasi_item: transaksi,
      jurnal: admin, jurnal_item: admin, unduhan: katalog,
      pesan: { akses: { admin: A, petugas: "r", pelanggan: "r" }, milik: { petugas: pesanku, pelanggan: pesanku } }
    }
  }
};
