// Uji lokal tanpa Cloudflare (SQLite tiruan D1). Jalankan: node uji.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import api from "./index.js";
const buat = (nama) => {
  const s = new DatabaseSync(":memory:"); s.exec("PRAGMA foreign_keys=ON"); s.exec(readFileSync(`sql/${nama}.sql`, "utf8"));
  const d1 = { s, prepare(sql) { let a = []; const o = { bind: (...v) => (a = v, o),
    all: async () => ({ results: s.prepare(sql).all(...a) }), first: async () => s.prepare(sql).get(...a) ?? null,
    run: async () => { const r = s.prepare(sql).run(...a); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }; } }; return o; } };
  return d1;
};
const env = { JWT_SECRET: "x".repeat(40), DB_SSO: buat("sso"), DB_AKADEMI: buat("akademi"), DB_NIAGA: buat("niaga") };
execFileSync("node", ["alat/admin.mjs", "admin@contoh.id", "sandi-admin"]);
for (const [d, n] of [["sso", "DB_SSO"], ["akademi", "DB_AKADEMI"], ["niaga", "DB_NIAGA"]]) { env[n].s.exec(readFileSync(`admin-${d}.sql`, "utf8")); unlinkSync(`admin-${d}.sql`); }
const panggil = async (path, data, token, method = data ? "POST" : "GET") => {
  const r = await api.fetch(new Request("http://x" + path, { method, headers: token ? { Authorization: "Bearer " + token } : {}, body: data ? JSON.stringify({ data }) : undefined }), env);
  return { kode: r.status, ...(await r.json()) };
};
let gagal = 0;
const uji = async (label, mau, ...x) => { const r = await panggil(...x); if (r.kode !== mau) { gagal++; console.log("GAGAL", label, r.kode, r.msg); } else console.log("OK   ", label, r.kode); return r; };
const masuk = async (email, password) => (await uji("login " + email, 200, "/sso/auth/login", { email, password })).data[0].token;
const A = await masuk("admin@contoh.id", "sandi-admin");

// setiap permintaan di koleksi Postman, berurutan
const col = JSON.parse(readFileSync("postman.json", "utf8")); const v = {};
for (const f of col.item.slice(1)) for (const i of f.item) {
  const path = i.request.url.replace("{{base}}", "").replace(/\{\{(\w+)\}\}/g, (_, k) => v[k]);
  const r = await panggil(path, i.request.body && JSON.parse(i.request.body.raw).data, A, i.request.method);
  if (!r.status) { gagal++; console.log("GAGAL", i.name, r.kode, r.msg); }
  if (path.endsWith("/create")) v["id_" + f.name] = r.data[0]?.id;
}
console.log("koleksi Postman selesai");

const u = await uji("buat mahasiswa", 201, "/sso/pengguna/create", { email: "Mhs@Contoh.id", nama: "Mhs", password: "sandi-mhs-1" }, A);
const ak = await uji("beri akses", 201, "/sso/akses/create", { pengguna_id: u.data[0].id, aplikasi_id: 2, status: "Aktif" }, A);
const M = await masuk("mhs@contoh.id", "sandi-mhs-1");
await uji("belum ada profil", 403, "/akademi/kursus/table", null, M);
const p1 = await panggil("/akademi/pengguna/create", { nama: "Mhs", email: "mhs@contoh.id", peran: "mahasiswa" }, A);
const p2 = await panggil("/akademi/pengguna/create", { nama: "Lain" }, A);
const k = await panggil("/akademi/kursus/create", { nama: "Web" }, A);
await panggil("/akademi/soal/create", { nama: "1+1", kursus_id: k.data[0].id, kunci: "A" }, A);
await panggil("/akademi/peserta/create", { pengguna_id: p1.data[0].id, kursus_id: k.data[0].id }, A);
const lain = await panggil("/akademi/peserta/create", { pengguna_id: p2.data[0].id, kursus_id: k.data[0].id }, A);
const soal = await uji("soal", 200, "/akademi/soal/table", null, M);
const milik = await uji("peserta milik sendiri", 200, "/akademi/peserta/table", null, M);
if ("kunci" in soal.data[0]) { gagal++; console.log("GAGAL kunci jawaban terlihat"); }
if (milik.data.length !== 1) { gagal++; console.log("GAGAL baris orang lain terlihat"); }
await uji("baca baris orang lain", 404, `/akademi/peserta/read/${lain.data[0].id}`, null, M);
await uji("mahasiswa ubah nilai", 403, "/akademi/peserta/update/1", { nilai: 100 }, M);
await uji("tanpa akses niaga", 403, "/niaga/produk/table", null, M);
const diri = await uji("sso: hanya profil sendiri", 200, "/sso/pengguna/table", null, M);
if (diri.data.length !== 1) { gagal++; console.log("GAGAL akun lain terlihat"); }
const daftar = await panggil("/sso/pengguna/table", null, A);
if (daftar.data.some((x) => "password" in x)) { gagal++; console.log("GAGAL password terkirim"); }

// operator dengan delegasi
const o = await panggil("/sso/pengguna/create", { email: "op@contoh.id", nama: "Op", peran: "operator", password: "sandi-op-12" }, A);
const O = await masuk("op@contoh.id", "sandi-op-12");
const baru = { email: "b@contoh.id", nama: "B", password: "sandi-baru-1" };
await uji("operator tanpa delegasi", 403, "/sso/pengguna/create", baru, O);
await panggil("/sso/delegasi/create", { pengguna_id: o.data[0].id, izin: "Pengguna" }, A);
await uji("operator dengan delegasi", 201, "/sso/pengguna/create", baru, O);
await uji("operator ubah admin", 403, "/sso/pengguna/update/1", { password: "diambil-alih" }, O);
await uji("operator angkat admin", 403, "/sso/pengguna/create", { ...baru, email: "c@contoh.id", peran: "admin" }, O);
await uji("pengguna hanya lihat diri", 404, "/sso/pengguna/read/1", null, M);
await panggil(`/sso/akses/update/${ak.data[0].id}`, { status: "Dicabut" }, A);
await uji("akses dicabut", 403, "/akademi/kursus/table", null, M);
await uji("tanpa token", 401, "/akademi/peserta/table");
await uji("kolom asing", 400, "/akademi/kursus/create", { nama: "x", "a\"b": 1 }, A);
await uji("login di niaga", 404, "/niaga/auth/login", { email: "a", password: "b" });
for (let i = 0; i < 5; i++) await panggil("/sso/auth/login", { email: "admin@contoh.id", password: "salah" });
await uji("login dibatasi", 429, "/sso/auth/login", { email: "admin@contoh.id", password: "salah" });
// alur SSO: otorisasi di portal, tukar di aplikasi klien
const kirim = async (path, data, token, asal) => {
  const r = await api.fetch(new Request("http://x" + path, { method: "POST", headers: { ...(token && { Authorization: "Bearer " + token }), ...(asal && { Origin: asal }) }, body: JSON.stringify({ data }) }), env);
  return { kode: r.status, ...(await r.json()) };
};
const cek = (label, mau, r) => { if (r.kode !== mau) { gagal++; console.log("GAGAL", label, r.kode, r.msg); } else console.log("OK   ", label, r.kode); return r; };
env.DB_SSO.s.exec("DELETE FROM percobaan");
const state = "a".repeat(32), asalN = "https://niaga.piawai.id";
const red = cek("otorisasi", 200, await kirim("/sso/auth/otorisasi", { klien: "niaga", state }, A)).data[0].redirect;
const kode = /#sso=([^&]+)&state=/.exec(red)[1];
cek("kode bukan token", 401, await panggil("/niaga/produk/table", null, kode));
cek("tukar asal lain", 403, await kirim("/sso/auth/tukar", { klien: "niaga", kode }, null, "https://akademi.piawai.id"));
cek("tukar aplikasi lain", 401, await kirim("/sso/auth/tukar", { klien: "akademi", kode }));
const T = cek("tukar", 200, await kirim("/sso/auth/tukar", { klien: "niaga", kode }, null, asalN)).data[0].token;
cek("kode sekali pakai", 401, await kirim("/sso/auth/tukar", { klien: "niaga", kode }, null, asalN));
cek("saya", 200, await kirim("/sso/auth/saya", { klien: "niaga" }, T));
cek("otorisasi tanpa akses", 403, await kirim("/sso/auth/otorisasi", { klien: "niaga", state }, O));
cek("klien tak dikenal", 400, await kirim("/sso/auth/otorisasi", { klien: "sso", state }, A));
cek("sandi lama salah", 400, await kirim("/sso/auth/sandi", { lama: "x", baru: "sandi-baru-9" }, O));
cek("ganti sandi", 200, await kirim("/sso/auth/sandi", { lama: "sandi-op-12", baru: "sandi-op-99" }, O));
cek("login sandi baru", 200, await kirim("/sso/auth/login", { email: "op@contoh.id", password: "sandi-op-99" }));
console.log(gagal ? `${gagal} GAGAL` : "SEMUA LOLOS");
