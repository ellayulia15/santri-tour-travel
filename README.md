# Santri Tour & Travel

Fondasi monorepo untuk website Santri Tour & Travel dengan frontend Next.js
dan backend Express yang dapat dijalankan secara terpisah.

## Struktur

- `client/` — Next.js, TypeScript, App Router, Tailwind CSS, dan ESLint.
- `server/` — Express, TypeScript, dan konfigurasi ES Modules.

## Menjalankan frontend

```bash
cd client
npm run dev
```

Buka `http://localhost:3000`.

Pemeriksaan frontend:

```bash
npm run lint
npx tsc --noEmit
```

## Menjalankan backend

```bash
cd server
npm run dev
```

Server berjalan pada `http://localhost:4000` secara default. Port dapat
diubah dengan variabel lingkungan `PORT`.

Build dan jalankan versi hasil kompilasi:

```bash
npm run build
npm start
```

## Endpoint health

```bash
curl http://localhost:4000/api/health
```

Response dengan HTTP `200`:

```json
{
  "status": "success",
  "message": "Santri Tour & Travel API is running"
}
```

## Database Supabase

Salin `server/.env.example` menjadi `server/.env`, lalu isi `DATABASE_URL`
dengan connection string PostgreSQL dari Supabase. Ganti placeholder password
dan project reference; jangan commit file `.env`. SSL diaktifkan untuk koneksi
database, dan logging SQL dinonaktifkan secara default.

Jalankan backend dari folder `server`:

```bash
npm run dev
```

Uji koneksi database melalui:

```bash
curl http://localhost:4000/api/health/db
```

Endpoint mengembalikan HTTP `200` jika koneksi berhasil atau HTTP `503` dengan
pesan generik jika database tidak tersedia. Detail error koneksi tidak
dikirimkan ke response maupun log aplikasi.

Migration dikelola dengan Sequelize CLI. Setelah `DATABASE_URL` diisi dan
database dapat diakses, jalankan perintah dari folder `server`:

```bash
npm run db:migrate:status
npm run db:migrate
npm run db:migrate:undo
```

Migration dan seeder baru ditempatkan di `server/database/migrations` dan
`server/database/seeders`. Database tidak diubah sampai perintah
`npm run db:migrate` dijalankan secara eksplisit.

Migration master kendaraan pertama mendefinisikan `vehicle_categories`,
`vehicle_types`, `vehicles`, `vehicle_rates`, dan `fuel_prices`; tidak ada
contoh data yang dimasukkan. Migration belum diterapkan otomatis. Periode tarif
menganggap `effective_to` inklusif; database menolak periode aktif yang
bertumpang tindih untuk tipe kendaraan/mode rental maupun jenis BBM yang sama.
Tarif dan harga BBM tidak boleh negatif, dan setiap kendaraan harus mendukung
setidaknya satu mode rental. Migration membutuhkan `btree_gist`; extension
tidak dihapus saat migration di-undo karena dapat dipakai constraint lain.

Model TypeScript master kendaraan berada di
`server/src/models/vehicle-master.models.ts`. `getSequelize()` mendaftarkan
model dan association master kendaraan satu kali pada instance singleton;
schema tetap dikelola oleh migration, bukan `sync`.

### Vehicle API

Vehicle API menggunakan tabel master kendaraan yang sudah ada dan tidak
menjalankan migration maupun membuat data contoh. Endpoint publik:

- `GET /api/vehicles/categories`
- `GET /api/vehicles/types`
- `GET /api/vehicles`

Daftar menerima pagination `page` dan `limit`, pencarian `q`, serta filter yang
relevan seperti `category_id`, `type_id`, rentang `min_seats`/`max_seats`,
`fuel_type`, dan `rental_mode`. Urutan dapat dipilih melalui `sort_by` dan
`sort_order`. Endpoint tipe/kendaraan menerima `effective_on=YYYY-MM-DD`;
default-nya tanggal UTC saat ini. Tarif publik hanya berisi tarif aktif yang
berlaku pada tanggal tersebut. Batas `effective_to` bersifat inklusif dan
`NULL` berarti tidak memiliki tanggal akhir. DTO publik tidak menyertakan
nomor polisi, efisiensi BBM, atau status internal kendaraan.

Semua endpoint pengelolaan berikut memerlukan access JWT admin melalui header
`Authorization: Bearer <access_token>`:

- `POST /api/admin/vehicles/categories`, `PATCH/DELETE /api/admin/vehicles/categories/:id`
- `POST /api/admin/vehicles/types`, `PATCH/DELETE /api/admin/vehicles/types/:id`
- `POST /api/admin/vehicles`, `PATCH/DELETE /api/admin/vehicles/:id`
- `POST /api/admin/vehicle-types/:typeId/rates`
- `PATCH/DELETE /api/admin/vehicle-rates/:rateId`

Contoh membuat kategori:

```bash
curl -X POST http://localhost:4000/api/admin/vehicles/categories \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Minibus","slug":"minibus","description":null}'
```

Operasi `DELETE` mengarsipkan data melalui `is_active=false`; kendaraan juga
diubah ke status `inactive`. Tidak ada hard delete sehingga foreign key dan
riwayat yang merujuk data master tetap terjaga. Periode tarif aktif yang
bertumpang tindih dikembalikan sebagai HTTP `409` berdasarkan exclusion
constraint PostgreSQL; pemeriksaan aplikasi tidak menggantikan constraint
tersebut. Endpoint admin memeriksa autentikasi dan role terbaru dari database:
token yang valid tanpa role admin menerima `403`, sedangkan access token yang
tidak valid menerima `401`.

Migration lokasi, rute, cache routing, dan tol mendefinisikan `locations`,
`routes`, `route_cache`, `toll_routes`, `toll_segments`, dan
`toll_segment_rates`. Migration memakai extension `btree_gist` yang dipasang
oleh migration master kendaraan dan tidak mengubah extension tersebut. Periode
tarif tol menggunakan tanggal akhir inklusif dan tidak boleh overlap untuk
segmen/golongan yang sama. `RouteCache` memakai default scope yang hanya
mengembalikan entri dengan `expires_at` di masa depan; gunakan `unscoped()` bila
perlu mengelola entri kedaluwarsa.

Model TypeScript lokasi/rute/tol berada di
`server/src/models/location-route-toll.models.ts`; `getSequelize()` mendaftarkan
model tersebut setelah user-auth dan Vehicle Master pada singleton Sequelize.
Gunakan `createRouteCacheKey` dari `server/src/utils/route-cache-key.ts` untuk
membuat kunci berdasarkan koordinat, provider, dan profile.

### Location & Route API

Endpoint publik:

- `GET /api/locations` dan `GET /api/locations/:id`
- `GET /api/routes` dan `GET /api/routes/:id`

Daftar lokasi mendukung `page`, `limit`, pencarian nama melalui `q`, dan filter
`province`, `regency`, `district`, serta `village`. Semua data publik hanya
memuat lokasi aktif. DTO lokasi publik hanya berisi ID, nama, dan wilayah
administratif; alamat dan koordinat tetap internal. Rute publik hanya
menampilkan rute aktif yang kedua lokasinya masih aktif. Pagination rute
menerima `origin_location_id`, `destination_location_id`, `sort_by`, dan
`sort_order`. Nilai `distance_km` tetap berupa string DECIMAL dan durasi dapat
bernilai `null`.

Semua endpoint pengelolaan berikut memerlukan access JWT admin melalui header
`Authorization: Bearer <access_token>`:

- `GET/POST /api/admin/locations`, `GET/PATCH/DELETE /api/admin/locations/:id`
- `GET/POST /api/admin/routes`, `GET/PATCH/DELETE /api/admin/routes/:id`
- `GET/POST /api/admin/toll-routes`, `GET/PATCH/DELETE /api/admin/toll-routes/:id`
- `GET/POST /api/admin/toll-routes/:routeId/segments`
- `PATCH /api/admin/toll-segments/:segmentId`
- `POST /api/admin/toll-segments/:segmentId/rates`
- `PATCH /api/admin/toll-segment-rates/:rateId`

DELETE lokasi, rute manual, dan rute tol hanya mengarsipkan melalui
`is_active=false`; tidak ada hard-delete segment atau endpoint penghapusan
tarif. Periode tarif tol bersifat inklusif pada `effective_to`; `null` berarti
tidak berbatas akhir. Exclusion constraint PostgreSQL tetap menjadi otoritas
untuk menolak periode tarif yang bertumpang tindih (HTTP `409`). Belum ada
public Toll API, routing provider eksternal, atau mapping kelas kendaraan ke
kelas tarif tol.

Fondasi internal `RouteResolutionService` memeriksa cache berdasarkan
koordinat lokasi tersimpan, provider, profile, dan cache key. Cache hanya
digunakan bila `expires_at` lebih besar dari waktu acuan; bila tidak ada cache
valid, service mencoba rute manual aktif, lalu mengembalikan
`needs_confirmation` jika jarak/durasi belum tersedia. Service ini belum
memanggil provider routing atau menghitung tarif tol.

Migration biaya operasional mendefinisikan `vehicle_operational_settings`,
`parking_rates`, `crew_types`, `crew_allowance_rates`, dan
`operational_cost_settings`. Migration hanya membuat struktur tanpa tarif atau
nilai konfigurasi contoh. Periode tarif menggunakan tanggal akhir inklusif;
exclusion constraint mencegah periode aktif yang tumpang tindih untuk jenis
kru dan kategori yang sama. Tarif kategori-spesifik diprioritaskan daripada
tarif umum, lalu tarif umum digunakan sebagai fallback. Gunakan
`findApplicableCrewAllowanceRate` dari
`server/src/models/operational-cost.models.ts` untuk menerapkan prioritas itu.
Model operasional didaftarkan setelah model kendaraan dan lokasi melalui
`initializeOperationalCostModels(sequelize)`. Migration menggunakan
`btree_gist` yang sudah tersedia dari migration master kendaraan dan tidak
membuat atau menghapus extension tersebut.

### Operational Cost API

Tidak ada endpoint publik untuk konfigurasi biaya operasional. Calculator
nanti harus memperoleh tarif dan konsumsi BBM dari service internal, bukan
menerima harga dari frontend. Endpoint admin berikut berada di bawah
`/api/admin` dan memerlukan access JWT admin:

- `/vehicle-operational-settings` — `GET`, `POST`, `GET/:id`, `PATCH/:id`, `DELETE/:id`
- `/fuel-prices` — `GET`, `POST`, `GET/:id`, `PATCH/:id`, `DELETE/:id`
- `/parking-rates` — `GET`, `POST`, `GET/:id`, `PATCH/:id`, `DELETE/:id`
- `/crew-types` — `GET`, `POST`, `GET/:id`, `PATCH/:id`, `DELETE/:id`
- `/crew-allowance-rates` — `GET`, `POST`, `GET/:id`, `PATCH/:id`, `DELETE/:id`
- `/operational-cost-settings` — `GET`, `GET/:id`, `PATCH/:id`
- `/vehicle-toll-class-mappings` — `GET`, `POST`, `GET/:id`, `PATCH/:id`, `DELETE/:id`

DELETE hanya mengarsipkan dengan `is_active=false`; tidak tersedia DELETE untuk
pengaturan biaya yang hanya dapat diperbarui, maupun untuk tarif historis yang
dirujuk. Tarif menggunakan batas akhir inklusif dan `effective_to=null` berarti
tanpa batas akhir. Database exclusion constraint mencegah overlap aktif pada
harga BBM, allowance kru, dan lingkup tarif parkir; konflik menjadi HTTP `409`.
Tarif parkir dengan lingkup paling spesifik (lokasi dan kategori) didahulukan,
diikuti lingkup lokasi, kategori, lalu global. Allowance kategori-spesifik
mendahului allowance umum. `operational_cost_settings.value` adalah DECIMAL,
bukan JSONB; API hanya dapat memperbarui nilai/description/status dari key yang
sudah ada tanpa mengganti key atau unit.

Kolom biaya parkir dan allowance lama pada `vehicle_operational_settings`
dipertahankan hanya untuk kompatibilitas data admin dan tidak menjadi fallback
Calculator. Service internal hanya mengambil jenis/konsumsi BBM, buffer,
tarif BBM yang berlaku, tarif parkir/allowance yang berlaku, dan mapping tol
eksplisit. Mapping Vehicle Type ke kelas tol I–V dikelola terpisah; tidak ada
default atau tebakan berdasarkan nama/kapasitas kendaraan. CRUD toll routes,
segments, dan rates tetap berada pada Location & Route API.
`calculateBuffer` menerima komponen `fuelCost`, `tollCost`, `parkingCost`, dan
`crewAllowanceCost` secara eksplisit, serta menolak properti tambahan seperti
harga rental. Helper menjumlahkan komponen tersebut tanpa floating point,
membulatkan half-up ke dua angka desimal, dan membatasi hasil ke DECIMAL(14,2).
Helper belum menghitung komponen biaya tersebut atau mengintegrasikannya ke
Calculator; pemanggil tetap bertanggung jawab memberikan nilai masing-masing
komponen yang sudah dihitung secara independen.

Migration tambahan
`20261229220000-add-parking-rate-overlap-constraints.cjs` menambahkan
exclusion constraint tarif parkir untuk setiap lingkup nullable.
`20261229221000-create-vehicle-toll-class-mappings.cjs` menambahkan tabel
mapping kelas tol dengan keunikan mapping aktif per tipe kendaraan. Migration
tidak dijalankan otomatis. Untuk
menjalankan PostgreSQL integration test pada database khusus yang schema-nya
sudah disiapkan secara terpisah, set `OPERATIONAL_COST_TEST_DATABASE_URL`,
`OPERATIONAL_COST_TEST_PROTECTED_DATABASE_URLS` (JSON berisi koneksi
`development` dan `production`),
`OPERATIONAL_COST_TEST_EXPECTED_SERVER_IDENTIFIER`,
`OPERATIONAL_COST_TEST_PROTECTED_SERVER_IDENTIFIERS` (JSON berisi identifier
PostgreSQL `development` dan `production`), serta
`OPERATIONAL_COST_TEST_DB_CONFIRM=I_UNDERSTAND_THIS_IS_DISPOSABLE`, lalu
jalankan `npm run test:integration:operational-cost` dari folder `server`.
Test membandingkan host/port/database dan identifier cluster sebelum menjalankan
operasi pengujian. Hook `afterConnect` menjalankan satu query verifikasi pada
setiap koneksi fisik baru di pool: `(pg_control_system()).system_identifier`
harus cocok dengan identifier test dan `current_database()` harus cocok dengan
nama database dari URL test khusus. Jika query gagal, hak baca identifier tidak
ada, atau salah satu nilai tidak cocok, hook menolak koneksi dan helper mencoba
menutupnya sebelum koneksi diterima pool. Jika pemanggilan `end()` juga gagal,
error penutupan ikut dilaporkan dan penutupan fisik tidak dapat dijamin; tidak
ada fallback ke database lain. Identifier test harus diperoleh dari sumber
tepercaya untuk cluster database test khusus, dan identifier development serta
production harus diketahui terpisah. Perbandingan URL sendiri tidak membuktikan
identitas server di balik alias DNS atau proxy;
identifier cluster mengatasi alias/proxy yang meneruskan koneksi ke cluster
lain hanya jika nilai pembanding benar. PostgreSQL physical replica/clone dapat berbagi system identifier;
identifier itu tidak membuktikan identitas host tertentu. Test juga tidak dapat
menjamin konfigurasi nilai identifier yang diberikan operator benar atau proxy
tidak mengubah target setelah verifikasi koneksi. Test tidak memuat `.env`,
tidak menjalankan migration, dan menguji constraint lewat transaksi PostgreSQL.
Record fixture memakai UUID acak; transaksi test di-rollback dan test konkurensi
membersihkan hanya ID yang berhasil dibuatnya.

#### Preflight Exclusion Constraint Tarif Parkir

Migration `20261229220000-add-parking-rate-overlap-constraints.cjs` dapat gagal
jika tarif parkir aktif yang sudah ada memiliki periode yang overlap dalam
scope dan `charging_type` yang sama. Pemeriksaan harus mencakup keempat scope
yang dibatasi migration: location dan vehicle category; location saja; vehicle
category saja; serta global (keduanya NULL). Periode menggunakan batas tanggal
inklusif; `effective_to` NULL berarti tidak memiliki batas akhir. Record arsip
tidak termasuk konflik.

Repository ini belum menyimpan query preflight SELECT-only yang dapat
dijalankan. Sebelum migration, operator harus menggunakan query SELECT-only
yang telah ditinjau dan diverifikasi terhadap empat scope serta aturan tanggal
di atas; jangan memakai query yang belum diverifikasi atau melakukan perubahan
data otomatis. Jika ditemukan pasangan konflik, operator harus memeriksa dan
menyelesaikannya berdasarkan keputusan bisnis yang disetujui. Hentikan
perubahan tarif selama pemeriksaan akhir dan sampai migration selesai, lalu
jika perlu ulangi pemeriksaan tepat sebelum menjalankan migration. Migration
menambahkan constraint dalam transaksi dan akan gagal jika konflik masih ada.

### Dampak Rollback Mapping Kelas Tol

Rollback migration `20261229221000-create-vehicle-toll-class-mappings.cjs`
menghapus tabel `vehicle_toll_class_mappings` beserta seluruh isinya, termasuk
mapping aktif dan arsip.

Ekspor atau cadangkan konfigurasi mapping sebelum rollback. Migration tidak
menyimpan atau memulihkan konfigurasi tersebut secara otomatis.

Setelah migration dijalankan kembali, tabel dibuat dalam keadaan kosong dan
seluruh mapping harus dikonfigurasi ulang secara manual.

Tanpa mapping aktif untuk tipe kendaraan, lookup kelas tol akan gagal dengan
HTTP 422. Kalkulasi yang memerlukan kelas tol tidak dapat dilanjutkan. Sistem
tidak menebak kelas kendaraan sebagai fallback.

Migration tarif makan mendefinisikan `meal_types`, `participant_meal_rates`,
dan `crew_meal_rates`; jenis kru memakai FK ke `crew_types` yang sudah ada.
Tidak ada jenis makan atau tarif contoh. Tarif aktif yang tumpang tindih
ditolak per jenis makan untuk peserta, serta per kombinasi jenis makan/jenis
kru untuk kru. Tanggal akhir tarif inklusif dan `effective_to` NULL berarti
tidak berbatas akhir. Gunakan `findApplicableParticipantMealRate` atau
`findApplicableCrewMealRate` pada
`server/src/models/meal-rate.models.ts` dengan tanggal acuan; keduanya hanya
mengembalikan tarif aktif yang berlaku dan menghasilkan `null` bila tidak ada
tarif yang cocok, bukan memakai tarif kedaluwarsa. Panggil
`initializeMealRateModels(sequelize)` setelah initializer model kendaraan,
lokasi, dan operasional. Nilai `default_servings_per_day` yang NULL berarti
belum dikonfigurasi; `getConfiguredDefaultServingsPerDay` mempertahankan
kondisi tersebut sebagai `null`, sehingga backend tidak mengarang jumlah
porsi. Kuantitas dari kalkulator tetap harus divalidasi dan dikalikan di
backend dengan tarif database yang sesuai tanggal acuannya.

Migration penginapan mendefinisikan `lodging_types`, `lodging_room_types`,
`lodging_rates`, dan `lodging_settings`; migration tidak membuat inventaris,
reservasi, tarif, ataupun konfigurasi contoh. Jenis penginapan memakai kode
string yang dapat dikelola admin, dan kode tipe kamar unik dalam kategorinya.
Kapasitas standar harus positif dan kapasitas maksimum tidak boleh lebih
rendah. `calculateMinimumRoomCount` menghitung kebutuhan awal dengan
pembulatan ke atas, sedangkan `validateLodgingCapacity` memeriksa kapasitas
maksimum gabungan tipe kamar yang dipilih; backend tetap menghitung harga dari
tarif database.

Gunakan `findApplicableLodgingRate` pada
`server/src/models/lodging.models.ts` dengan tanggal acuan eksplisit. Helper
hanya memilih tarif aktif yang berlaku, menggunakan tanggal akhir inklusif,
dan mengembalikan `null` bila tarif tidak tersedia—bukan tarif kedaluwarsa;
service kalkulator harus menandai biaya sebagai perlu dikonfirmasi.
`lodging_settings.value` berupa JSONB nullable agar konfigurasi yang belum
diisi tetap dapat direpresentasikan. Validasi nilai harus memakai type guard
service-layer melalui `readLodgingSettingValue`; nilai tidak ada atau NULL
menghasilkan `null`, sedangkan tipe yang salah melempar error. Panggil
`initializeLodgingModels(sequelize)` setelah initializer model yang sudah ada.

#### Schema dan helper database kalkulator

Migration `20261229193000-create-travel-calculator-data.cjs` mendefinisikan
`calculator_settings`, `travel_calculations`, `calculation_vehicles`, dan
`calculation_cost_items`; tabel-tabel ini mendukung estimasi kalkulasi, bukan
booking. Migration tidak memasukkan seed atau nilai konfigurasi bisnis
kalkulator. Beberapa kolom tetap memiliki default schema, misalnya status
`draft`, currency `IDR`, serta flag `is_active` dan `include_in_total`.

`calculator_settings.value` berupa JSONB nullable. Validasi nilai berdasarkan
key dilakukan oleh `validateCalculatorSettingValue`; helper
`readCalculatorSettingValue` memvalidasi saat membaca dan mengembalikan `null`
untuk setting yang tidak ada, tidak aktif, atau bernilai NULL. Batas atas
`max_participants` adalah hard limit 60, walaupun nilai konfigurasi dapat
membatasi jumlah itu lebih rendah. Sebagai aturan desain single source of
truth, `allow_customer_adjust_room_count` dimiliki oleh `lodging_settings` dan
ditolak sebagai key kalkulator. Ini bukan bukti bahwa consumer runtime khusus
untuk key tersebut sudah tersedia; schema lodging settings masih JSONB umum.
Konfigurasi biaya tetap dimiliki `operational_cost_settings`, tetapi service
kalkulator yang mengonsumsinya belum diimplementasikan.

Schema kalkulator menyediakan `input_snapshot`, `result_snapshot`,
`pricing_snapshot`, snapshot tarif pada kendaraan, dan rincian
`calculation_cost_items`; service untuk membangun dan menyimpan snapshot belum
diimplementasikan. `createPricingSnapshot` hanya memvalidasi bahwa input
berupa object JSON dan membuat salinannya dengan `structuredClone`; helper ini
tidak menyusun snapshot dari input kalkulasi atau tarif master. Backend tetap
harus membangun snapshot dari input tervalidasi dan tarif yang sesuai.
`include_in_total` menandai item biaya yang dijumlahkan.
`sumIncludedCalculationCostItems` dan `assertCalculationTotalMatchesItems`
menggunakan integer minor-unit untuk aritmetika DECIMAL tanpa FLOAT.

`generateCalculationReferenceCode` membuat kode acak tanpa data pribadi.
`calculateDurationNights`, validasi jumlah peserta, dan helper kapasitas
memvalidasi tanggal, durasi, serta kapasitas armada. `initializeCalculatorModels`
mendaftarkan model setelah model kendaraan dan lokasi diinisialisasi, tetapi
belum dipanggil oleh `getSequelize`/initializer database saat ini. Belum ada
service atau endpoint kalkulator.

Migration master paket wisata mendefinisikan `packages`, `package_images`,
`package_itineraries`, `package_inclusions`, `package_exclusions`, dan
`package_destinations`. Migration tidak memasukkan paket, harga, itinerary,
atau gambar contoh. Tipe harga (`per_person`, `per_group`, `starting_from`,
`quote_only`) dan status paket (`draft`, `published`, `archived`) memakai
PostgreSQL ENUM karena nilainya merupakan himpunan pilihan tertutup dan
mengikuti pola migration kalkulator; kategori dan destinasi yang dapat
ditambahkan admin tetap memakai kolom string/lokasi, bukan ENUM. Harga dapat
NULL, termasuk untuk paket yang belum ditetapkan harganya.

Slug divalidasi sebagai lowercase kebab-case dan unik; kode paket unik saat
diisi. Constraint menjaga durasi, harga, jumlah peserta (maksimal 60), format
mata uang, dan batas jumlah peserta. Satu paket hanya dapat memiliki satu
gambar utama. Itinerary diurutkan unik per paket/hari, dengan validasi waktu
akhir terhadap waktu mulai. Destinasi wajib merujuk lokasi master atau
menyediakan nama manual. Menghapus paket menghapus data komposisinya, sementara
lokasi yang masih digunakan tidak dapat dihapus. Model berada di
`server/src/models/package.models.ts`; panggil
`initializePackageModels(sequelize)` setelah
`initializeLocationRouteTollModels(sequelize)` mendaftarkan model `Location`.
Terapkan migration secara manual setelah meninjau dengan `npm run db:migrate`
dari folder `server`; pemeriksaan status dapat dilakukan dengan
`npm run db:migrate:status`.

Migration CMS website mendefinisikan `testimonials`, `gallery_categories`,
`galleries`, `faq_categories`, `faqs`, dan `site_settings`, tanpa konten atau
konfigurasi contoh. Status publikasi testimoni, galeri, dan FAQ memakai ENUM
`draft`, `published`, `archived`; `source` testimoni dan grup pengaturan tetap
berupa string agar tidak membatasi nilai yang dapat dikelola admin. Testimoni
tidak menyimpan status verifikasi atau dianggap sebagai review transaksi.
Galeri hanya menyimpan URL dan Cloudinary public ID, bukan binary image.
Penghapusan kategori galeri/FAQ melepaskan relasi dengan mengosongkan foreign
key, tanpa menghapus kontennya.

`site_settings.setting_value` wajib berisi JSONB non-SQL-NULL; tidak ada key
atau nilai bisnis bawaan. `validateSiteSettingValue` pada
`server/src/models/website-cms.models.ts` menerima key, nilai, dan tipe yang
diharapkan agar service dapat memvalidasi tipe tanpa mengarang schema setting.
`is_public` hanya metadata untuk pemilihan konten; endpoint publik tetap harus
menerapkan authorization/filtering di backend. Panggil
`initializeWebsiteCmsModels(sequelize)` untuk mendaftarkan model CMS.

### Urutan file migration

1. `20261229170000-create-vehicle-master-data.cjs`
2. `20261229173000-create-location-route-toll-data.cjs`
3. `20261229180000-create-operational-cost-settings.cjs`
4. `20261229183000-create-meal-rate-data.cjs`
5. `20261229190000-create-lodging-data.cjs`
6. `20261229193000-create-travel-calculator-data.cjs`
7. `20261229200000-create-package-master-data.cjs`
8. `20261229203000-create-website-cms-data.cjs`
9. `20261229210000-create-user-auth-data.cjs`
10. `20261229213000-create-email-verification-password-reset-tokens.cjs`
11. `20261229220000-add-parking-rate-overlap-constraints.cjs`
12. `20261229221000-create-vehicle-toll-class-mappings.cjs`

Jalankan `npm run db:migrate` dari folder `server` hanya setelah meninjau
migration yang masih berstatus `down`. Implementasi API di bawah tidak
menjalankan atau mengubah migration.

Migration akun/auth mendefinisikan `users`, `user_profiles`, dan
`refresh_tokens`. Email memiliki unique index ekspresi pada `LOWER(email)`;
service tetap harus menormalisasi email menjadi lowercase. Role dan status akun
tidak memiliki default agar registrasi publik dan provisioning admin harus
memilihnya secara eksplisit. Registrasi publik wajib menetapkan role
`customer`; akun `admin` hanya dibuat melalui proses provisioning terproteksi.
Tidak ada akun admin, token, ataupun data contoh di migration.

`users.password_hash` dibatasi ke format hash bcrypt; register dan login
menggunakan `bcryptjs`, tidak menyimpan password plaintext. `User` dan
`RefreshToken` mengecualikan `passwordHash` dan `tokenHash` dari scope/query
serta JSON serialization standar. Service/DTO tetap wajib membatasi response,
terutama bila data sensitif diambil memakai query unscoped atau melalui raw
query.

Refresh token disimpan hanya sebagai hash SHA-256 lowercase 64-digit hex,
dengan `family_id` untuk mengelompokkan rotasi. Token harus dirotasi pada
setiap penggunaan; logout mencabut seluruh family sesi saat ini, bukan family
login lain milik user. Jika token yang sudah diganti digunakan kembali, backend
mencabut family terkait.
Login menerbitkan access JWT berumur pendek yang tidak disimpan di database.
Refresh token dikirim melalui cookie HttpOnly, Secure di production, dan
SameSite yang dikonfigurasi; endpoint refresh/logout memeriksa Origin/Referer
untuk proteksi CSRF. Rate limiting, pembatasan percobaan login, dan pemeriksaan
status akun diterapkan pada layer API/service. Middleware otorisasi role belum
termasuk tahap ini. Migration 9 sendiri belum membuat token email verification
atau password reset.

Model berada di `server/src/models/user-auth.models.ts`; model dan relasi
diinisialisasi secara lazy oleh `getSequelize()` saat koneksi database pertama
kali digunakan. `initializeUserAuthModels(sequelize)` tetap tersedia untuk
inisialisasi eksplisit dan pengujian.
Profile dan refresh token terhapus CASCADE saat user dihapus. Relasi token
pengganti menggunakan self-reference SET NULL agar penghapusan token tidak
menghapus rangkaian token lain. Migration ini hanya menyiapkan struktur data;
endpoint autentikasi didokumentasikan terpisah di bawah ini.

Migration 10 menambahkan `email_verification_tokens` dan
`password_reset_tokens`. Keduanya hanya menyimpan hash SHA-256 lowercase 64
karakter hex, bukan token asli; token acak kriptografis hanya dikirim melalui
email. Token wajib kedaluwarsa setelah dibuat, dapat digunakan sekali, dan
penggunaan harus ditandai secara atomik dalam transaction setelah memeriksa
`used_at IS NULL` serta `expires_at` masih berlaku.

Unique partial index per `user_id` untuk baris `used_at IS NULL` membatasi
token belum terpakai per user. Saat mengirim ulang verification atau
menerbitkan reset token baru, service menghapus token lama/expired dalam
transaction sebelum membuat token baru. Saat verification berhasil, service
melakukan transaction yang sama untuk mengisi `users.email_verified_at` dan
menandai token terpakai. Setelah reset password berhasil, service harus dalam
transaction yang sama memperbarui password, menandai token reset terpakai, dan
mencabut semua `refresh_tokens` user. Kedua tabel
token terhapus CASCADE saat user dihapus. Hash token juga dikecualikan dari
default scope dan JSON serialization model; DTO/service tetap wajib mencegah
hash masuk ke response. Migration ini hanya menyediakan schema; endpoint dan
service password reset dijelaskan pada Authentication Phase 5.

### Authentication Phase 1: register dan verifikasi email

Fase ini menyediakan `POST /api/auth/register`,
`POST /api/auth/verify-email`, dan `POST /api/auth/resend-verification`.
Registrasi publik selalu membuat role `customer` dengan status
`pending_verification`; request yang menyertakan field tambahan seperti `role`
atau `status` ditolak. Password minimal 8 karakter, maksimal 72 byte UTF-8,
dan di-hash memakai `bcryptjs` (default cost 12; konfigurasi menerima 10–15).
Pembuatan user, profile, dan hash token verifikasi berlangsung dalam satu
transaction. Email hanya dikirim setelah transaction commit.

Verifikasi menerima token 64 karakter hex yang dikirim di email; database
hanya menyimpan SHA-256 lowercase hex. Token mempunyai masa berlaku default 24
jam (dapat dikonfigurasi hingga maksimum 168 jam), hanya dapat digunakan
sekali, dan aktivasi user dilakukan atomik bersama penandaan token terpakai.
Resend mengunci user dalam transaction, menghapus token yang belum dipakai,
lalu membuat token pengganti sebelum mencoba mengirim email. Response resend
generik untuk mencegah enumerasi email. Kegagalan pengiriman dicatat tanpa
detail SMTP atau token; akun yang sudah dibuat tidak dihapus. Pada response
registrasi `verification_email_sent` bernilai `true` hanya bila SMTP menerima
pesan dari Nodemailer; itu bukan bukti email sudah masuk ke inbox.

Contoh request Postman:

```http
POST /api/auth/register
Content-Type: application/json

{
  "full_name": "Nama Customer",
  "email": "customer@example.com",
  "password": "password-kuat",
  "confirm_password": "password-kuat"
}
```

```http
POST /api/auth/verify-email
Content-Type: application/json

{ "token": "<token-dari-email>" }
```

```http
POST /api/auth/resend-verification
Content-Type: application/json

{ "email": "customer@example.com" }
```

Verifikasi berhasil merespons `200`; registrasi merespons `201` dengan DTO
customer dan indikator pengiriman email, tanpa hash/password/token. Resend
selalu merespons `202` dengan pesan generik. Token verification yang salah,
kedaluwarsa, atau sudah digunakan ditolak. Endpoint Phase 1 memiliki rate
limit per IP: register 5, verify 10, resend 3 request per 15 menit.

Environment backend (isi `server/.env`, jangan commit secret):

- `DATABASE_URL`: koneksi PostgreSQL yang sudah tersedia.
- `PORT`: port server, default `4000`.
- `TRUST_PROXY_HOPS`: jumlah proxy tepercaya di depan Express, default `0`.
  Isi sesuai infrastruktur hanya jika server tidak dapat diakses langsung dari
  jaringan tidak tepercaya; ini memastikan rate limit memakai IP client yang
  benar.
- `BCRYPT_SALT_ROUNDS`: cost bcrypt, default `12`.
- `LOGIN_MAX_FAILED_ATTEMPTS`: kegagalan per akun sebelum lockout, default `5`,
  rentang `1`–`20`.
- `LOGIN_LOCKOUT_DURATION_MINUTES`: durasi lockout, default `15` menit, rentang
  `1`–`1440`.
- `JWT_ACCESS_EXPIRES_IN`: umur access JWT dalam detik, default `900` (15 menit),
  rentang `60`–`86400`.
- `EMAIL_VERIFICATION_EXPIRES_IN_HOURS`: default `24`, rentang `1`–`168`.
- `FRONTEND_URL`: origin frontend HTTP/HTTPS untuk link
  `/verify-email?token=...`; jika `CORS_ALLOWED_ORIGINS` tidak diset, origin ini
  menjadi satu-satunya origin CORS yang diizinkan.
- `CORS_ALLOWED_ORIGINS`: allowlist origin dipisahkan koma, tanpa wildcard atau
  trailing slash. Credential CORS hanya diaktifkan untuk origin di daftar ini.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`,
  `SMTP_FROM`: seluruh konfigurasi SMTP harus diisi bersama; port default
  `587`. Tanpa konfigurasi SMTP, akun tetap dibuat tetapi response registrasi
  secara eksplisit menandai email belum terkirim.
- `JWT_ACCESS_SECRET`: wajib saat aplikasi menginisialisasi login; secret acak
  minimum 32 byte. Buat nilai baru untuk setiap environment, jangan gunakan
  placeholder dari `.env.example`.
- `JWT_REFRESH_EXPIRES_IN_DAYS`: umur tiap refresh token, default `30`, rentang
  `1`–`365` hari.
- `COOKIE_SECURE`: default aktif di production dan tidak boleh dimatikan di
  production; untuk development lokal HTTP gunakan `false`.
- `COOKIE_SAME_SITE`: `lax` (default), `strict`, atau `none`. `none` mewajibkan
  `COOKIE_SECURE=true`.
- `COOKIE_DOMAIN`: opsional; kosong berarti host-only cookie. Isi hanya jika
  cookie memang perlu dibagikan antar-subdomain.

CORS memakai allowlist origin eksplisit (bukan wildcard) dengan credentials
aktif. Konfigurasikan HTTPS di production pada server/reverse proxy.
Migration tidak dijalankan otomatis.

Menjalankan dan menguji backend dari folder `server`:

```sh
npm install
npm run dev
npm test
npm run build
npx tsc --noEmit
```

Atur SMTP terlebih dahulu untuk pengiriman sungguhan. Unit test menggunakan
fake persistence/transport dan tidak mengirim email. Integration test terpisah
hanya berjalan dengan opt-in eksplisit serta URL database dan inbox test
khusus; test tersebut tidak menjalankan migration atau memakai `server/.env`.

#### Integration test PostgreSQL + SMTP

Jalankan hanya dari `server` setelah menyiapkan **database non-production yang
khusus untuk test**, satu inbox yang Anda kendalikan, dan akun SMTP yang
diizinkan mengirim ke inbox tersebut. Test menolak URL database yang sama
dengan `DATABASE_URL`, memeriksa tabel auth yang sudah ada tanpa menjalankan
migration, dan menolak inbox yang sudah mempunyai akun. Test hanya menghapus
row dengan user ID yang dibuatnya; tidak ada `TRUNCATE`, penghapusan akun yang
telah ada, atau pengubahan schema. Jangan isi `AUTH_TEST_DATABASE_URL` dengan
koneksi production.

Jalankan test dengan environment berikut di shell (test runner tidak memuat
`.env`):

- `AUTH_INTEGRATION_TESTS=true`
- `AUTH_TEST_DATABASE_URL`: URL dedicated test database, berbeda dari
  `DATABASE_URL`.
- `AUTH_TEST_DATABASE_CONFIRMATION=I_CONFIRM_THIS_IS_A_NON_PRODUCTION_TEST_DATABASE`
- `AUTH_TEST_EMAIL`: alamat inbox test milik Anda.
- `AUTH_TEST_EMAIL_CONFIRMATION`: nilai yang sama persis dengan
  `AUTH_TEST_EMAIL` sebagai konfirmasi penerima.
- Konfigurasi `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`,
  `SMTP_PASS`, `SMTP_FROM`, `FRONTEND_URL`, dan `JWT_ACCESS_SECRET` yang valid.

Kemudian jalankan `npm run test:integration`. Tanpa opt-in eksplisit suite
berstatus skipped; opt-in tanpa konfigurasi lengkap akan gagal dengan nama
environment variable yang masih perlu diisi. Integration test mengirim satu
email verifikasi nyata hanya ke `AUTH_TEST_EMAIL`, menguji login serta cookie,
hash dan rotasi refresh token, reuse/expiry, dan mensimulasikan kegagalan mailer
sambil memastikan account test tetap ada. Token mentah hanya disimpan di memori
proses test ketika diperlukan dan token/kredensial SMTP tidak dicetak.
Keberhasilan SMTP berarti server SMTP menerima penerima, bukan jaminan pesan
sudah masuk inbox; periksa inbox/spam secara manual.

Contoh Postman manual (gunakan alamat test yang Anda kendalikan):

1. Pastikan API berjalan dengan `FRONTEND_URL`, SMTP, dan database development
   atau staging non-production yang benar; jangan gunakan database production.
2. Kirim `POST http://localhost:4000/api/auth/register` dengan JSON:
   `{"full_name":"Test Customer","email":"alamat-test-anda","password":"password-test-aman","confirm_password":"password-test-aman"}`.
   Pastikan response `201`, role `customer`, status `pending_verification`,
   dan tidak ada password/hash/token mentah. Jika `verification_email_sent`
   bernilai `false`, SMTP belum menerima pesan; periksa konfigurasi sebelum
   melanjutkan.
3. Periksa inbox dan spam pada alamat test tersebut. Buka link verifikasi dan
   salin nilai `token` dari query string; token tidak diberikan di response API.
4. Kirim `POST http://localhost:4000/api/auth/verify-email` dengan JSON
   `{"token":"<token-dari-link-email>"}`. Harapkan `200`; kirim token yang sama
   sekali lagi dan pastikan ditolak.
5. Periksa database dengan query read-only:

   ```sql
   SELECT id, email, role, status, email_verified_at
   FROM users
   WHERE LOWER(email) = LOWER('alamat-test-anda');

   SELECT user_id, full_name
   FROM user_profiles
   WHERE user_id = '<id-dari-query-users>';

   SELECT user_id,
          length(token_hash) = 64 AND token_hash ~ '^[0-9a-f]{64}$' AS hash_format_ok,
          expires_at,
          used_at
   FROM email_verification_tokens
   WHERE user_id = '<id-dari-query-users>';
   ```

   Sebelum verifikasi, user harus `pending_verification`; setelahnya harus
   `active`, `email_verified_at` dan token `used_at` harus terisi. Pastikan
   `hash_format_ok` benar; jangan menyalin hash/token ke log atau laporan.
6. Untuk login, lihat bagian Authentication Phase 2 di bawah; lakukan hanya
   setelah status user `active`.

Checklist sebelum integration test:

- [ ] Database URL menunjuk ke project/database khusus testing, bukan production;
      tabel `users`, `user_profiles`, `email_verification_tokens`, dan
      `refresh_tokens` sudah ada.
- [ ] `AUTH_TEST_DATABASE_CONFIRMATION` diisi dengan marker yang tepat dan
      `AUTH_TEST_EMAIL_CONFIRMATION` cocok dengan inbox yang Anda kuasai.
- [ ] `JWT_ACCESS_SECRET` berisi secret test acak minimum 32 byte.
- [ ] SMTP host/port/TLS/auth/from sesuai provider dan pengiriman diarahkan
      hanya ke inbox test tersebut.
- [ ] Hasil `npm test`, `npm run build`, dan `npx tsc --noEmit` lulus.
- [ ] `npm run test:integration` dijalankan hanya setelah semua prasyarat di atas
      dipastikan; tidak ada migration yang dijalankan.

### Authentication Phase 2: Login API

Endpoint `POST /api/auth/login` menerima:

```json
{
  "email": "customer@example.com",
  "password": "password-yang-digunakan-saat-register"
}
```

Email di-trim dan dinormalisasi menjadi lowercase; password tidak di-trim.
Hanya akun `active` dengan `email_verified_at` terisi yang dapat login. Email
tidak terdaftar, password salah, akun belum verified, status nonaktif, atau
lockout semuanya menghasilkan HTTP `401` dan pesan identik:

```json
{ "status": "error", "message": "Invalid email or password." }
```

Response sukses `200`:

```json
{
  "status": "success",
  "data": {
    "access_token": "<JWT>",
    "token_type": "Bearer",
    "expires_in": 900,
    "user": {
      "id": "<user-uuid>",
      "email": "customer@example.com",
      "role": "customer",
      "profile": { "full_name": "Nama Customer" }
    }
  }
}
```

Access token memakai HS256 dan payload hanya berisi `sub`, `role`, `iat`, dan
`exp`; token tidak disimpan di database. DTO tidak menyertakan password hash,
refresh token, verification/reset token, atau field lockout. `JWT_ACCESS_SECRET`
wajib dikonfigurasi agar aplikasi menginisialisasi route login; nilainya harus
acak dan minimal 32 byte. `.env.example` sengaja membiarkannya kosong. Buat
secret lokal baru, misalnya dengan:

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Simpan hanya di `server/.env` atau secret manager; jangan commit atau log
secret. `JWT_ACCESS_EXPIRES_IN` adalah durasi dalam detik, default `900` (15
menit), rentang konfigurasi `60`–`86400`.

Lockout akun default setelah 5 percobaan gagal selama 15 menit. Konfigurasi:
`LOGIN_MAX_FAILED_ATTEMPTS` (default 5, rentang 1–20) dan
`LOGIN_LOCKOUT_DURATION_MINUTES` (default 15, rentang 1–1440). Counter
`failed_login_attempts` diperbarui dalam transaction yang mengunci row user,
agar increment dari request bersamaan tidak hilang. Saat lockout expired,
counter direset sebelum percobaan berikutnya; login berhasil mengosongkan
counter/lockout dan mengisi `last_login_at`. Rate limit login terpisah adalah 5
request per IP per 15 menit; store rate limit saat ini per proses, sehingga
deployment multi-instance memerlukan shared store.

`npm test` menjalankan test Phase 1–6. Test memakai fake persistence untuk
service, JWT, cookie, lockout, rotasi/reuse concurrency, autentikasi, role,
CSRF, CORS, password reset/change password, dan rate limiting; ini bukan bukti transaksi
PostgreSQL nyata.
Integration test tetap opt-in seperti di atas dan memerlukan database khusus
serta inbox test.

### Authentication Phase 3: Refresh token rotation dan logout

`POST /api/auth/login` tetap mengembalikan access JWT dan DTO user aman, serta
sekarang mengirim refresh token hanya melalui cookie `santri_refresh`. Nilai
mentah dibuat dengan `crypto.randomBytes(32)` dan hanya hash SHA-256 lowercase
64 karakter yang disimpan di `refresh_tokens`. Setiap login membuat `family_id`
baru. Masa berlaku tiap refresh token default 30 hari, dikonfigurasi dengan
`JWT_REFRESH_EXPIRES_IN_DAYS` (`1`–`365`).

Cookie bersifat `HttpOnly`, `Secure` di production, `SameSite=Lax` secara
default, dan `Path=/api/auth` agar tersedia untuk endpoint refresh dan logout.
`COOKIE_DOMAIN` sengaja tidak diatur secara default sehingga cookie host-only.
Jika frontend dan API berada pada site berbeda, konfigurasi keduanya ke HTTPS
serta gunakan `COOKIE_SAME_SITE=none` dan `COOKIE_SECURE=true`; browser dapat
tetap menerapkan kebijakan third-party-cookie tambahan. `SameSite` bukan
pengganti pemeriksaan CSRF.

Endpoint:

- `POST /api/auth/refresh`: hanya membaca cookie, tidak membaca token dari body
  atau query. Refresh valid mencabut token lama, menyimpan token pengganti dalam
  family yang sama, menetapkan `replaced_by_token_id`, mengirim cookie baru,
  dan mengembalikan access JWT baru. Token refresh tidak ada di JSON.
- `POST /api/auth/logout`: membatalkan seluruh token dalam **family sesi saat
  ini** (bukan family login lain milik user), menghapus cookie, dan merespons
  `204`. Token invalid atau tidak dikenal tetap menghasilkan logout aman.

Rotasi dan deteksi reuse dilakukan dalam transaksi yang mengunci row user lalu
row token; lock user menyerialisasi refresh/logout dalam sesi-sesi user itu
agar request paralel menggunakan token sama tidak membuat dua keturunan aktif.
Pemakaian ulang token yang hash-nya tercatat tetapi sudah revoked membatalkan
semua token aktif dalam family terkait dan menghapus cookie dengan respons
`401` generik. Token random yang hash-nya tidak ditemukan hanya ditolak dan
tidak mencabut family mana pun. Riwayat token lama tidak dihapus oleh rotasi
karena diperlukan untuk deteksi reuse. Family lain—termasuk sesi login lain
milik user—tidak ikut dicabut.

CSRF: refresh dan logout mewajibkan `Origin` yang tepat sama dengan salah satu
origin `CORS_ALLOWED_ORIGINS`; `Referer` hanya dipakai jika `Origin` tidak ada,
dan bila keduanya ada harus konsisten. Request tanpa origin/referer atau origin
di luar allowlist ditolak `403`. CORS menggunakan allowlist yang sama dengan
`credentials: true`, bukan wildcard. Browser mengirim `Origin` otomatis pada
POST; frontend tidak perlu dan tidak boleh menyimpan refresh token atau
membaca cookie HttpOnly melalui JavaScript.

Contoh penggunaan frontend nantinya:

```js
const login = await fetch(`${API_URL}/api/auth/login`, {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, password }),
});
const { data } = await login.json();
let accessToken = data.access_token; // Simpan di memori aplikasi saja.

const refreshed = await fetch(`${API_URL}/api/auth/refresh`, {
  method: "POST",
  credentials: "include",
});
```

Kirim access JWT sebagai `Authorization: Bearer ...` ke endpoint yang
memerlukannya. Logout mencabut refresh family, tetapi access JWT stateless yang
sudah diterbitkan tetap berlaku sampai expiry pendeknya. Jika respons
menyatakan access token expired, lakukan satu
request refresh dengan `credentials: "include"` lalu ulangi request awal
sekali. Jika refresh gagal `401`, buang access token dari memori dan minta user
login lagi. Logout menggunakan `POST /api/auth/logout` dengan
`credentials: "include"`; setelah berhasil hapus access token dari memori.
Jangan simpan access atau refresh token di `localStorage`. Untuk menguji melalui
Postman, simpan cookie dari response login, lalu kirim `Origin` yang sama
dengan salah satu `CORS_ALLOWED_ORIGINS` pada request refresh/logout; browser
akan mengirim `Origin` secara otomatis.

Refresh dibatasi 30 request per IP per 15 menit; logout dibatasi 30 request
per IP per 15 menit. Rate limiter saat ini menggunakan memory store per proses;
deployment multi-instance memerlukan shared store. Test unit menggunakan fake
persistence dan menguji cookie, CORS, CSRF, rotasi, reuse, serta race request;
itu bukan bukti integrasi PostgreSQL/Supabase nyata. Tidak ada perubahan schema
atau migration pada fase ini.

### Authentication Phase 4: Middleware, current user, dan role authorization

Route terlindungi membaca access JWT dari header:

```http
Authorization: Bearer <access_token>
```

`authenticate` memverifikasi signature HS256 dan claims (`sub` UUID, `role`,
`iat`, `exp`), lalu membaca user serta profil dari database pada setiap request.
User harus masih ada, berstatus `active`, dan memiliki `email_verified_at`.
Role yang digunakan request adalah role terkini dari database; role claim JWT
tetap divalidasi sebagai role yang dikenal tetapi tidak menentukan otorisasi.
Perubahan role berlaku pada request berikutnya tanpa menunggu JWT kedaluwarsa.
User suspended/disabled atau belum terverifikasi langsung ditolak walau access
token masih valid.

`GET /api/auth/me` menggunakan middleware tersebut dan mengembalikan DTO aman:

```json
{
  "status": "success",
  "data": {
    "id": "<user-uuid>",
    "full_name": "Nama Customer",
    "email": "customer@example.com",
    "role": "customer",
    "status": "active",
    "email_verified_at": "2026-12-29T10:00:00.000Z"
  }
}
```

Endpoint ini hanya membaca data. Response tidak memuat password/token hash,
refresh token, counter login gagal, atau waktu lockout.

Perbedaan error:

- `401 Unauthorized`: Bearer token tidak ada/salah/expired, signature atau
  claims tidak valid, atau sesi tidak lagi diizinkan karena user hilang,
  nonaktif, atau belum terverifikasi.
- `403 Forbidden`: autentikasi berhasil, tetapi role database saat ini tidak
  termasuk role yang diizinkan route.

Gunakan middleware reusable berurutan: `authenticate` lebih dahulu, lalu
`authorize("customer")` atau `authorize("admin")` sesuai kebijakan route.
`authorize` melakukan pencocokan eksplisit; admin tidak otomatis memperoleh
akses route customer. Route pengelolaan Vehicle API menggunakan
`authenticate` dan `authorize("admin")`; endpoint publik tidak memerlukan
autentikasi. Tidak ada endpoint provisioning admin, dan public registration
tetap hanya menghasilkan role customer.

Access JWT stateless tidak dicabut oleh logout dan tetap berlaku hingga expiry
pendeknya, tetapi pemeriksaan user/status/role database tetap dilakukan setiap
request terlindungi. Jika database tidak tersedia, request terlindungi gagal
secara eksplisit dan tidak melanjutkan ke handler.

### Authentication Phase 5: Password reset

Password reset self-service menyediakan dua endpoint:

```http
POST /api/auth/forgot-password
Content-Type: application/json

{ "email": "customer@example.com" }
```

`forgot-password` menormalisasi email, lalu hanya menerbitkan token untuk user
berstatus `active` dan sudah terverifikasi. Response `202` selalu generik untuk
alamat terdaftar/tidak terdaftar. Jika memenuhi kebijakan, API menghasilkan
token acak 256-bit, menyimpan hanya hash SHA-256, menghapus token reset lama
yang belum dipakai dalam transaction, lalu mengirim email setelah commit.
Token mentah hanya terdapat pada link email dan tidak dikirim ke response atau
log. Jika pengiriman gagal, endpoint tetap menggunakan response generik agar
tidak mengungkap keberadaan akun; server mencatat kegagalan dengan pesan aman.

Email mengarah ke
`FRONTEND_URL/reset-password?token=<token>` dan berisi versi HTML serta text.
Frontend nantinya harus mengambil token dari URL dan mengirim:

```http
POST /api/auth/reset-password
Content-Type: application/json

{
  "token": "<token-dari-link-email>",
  "password": "<password-baru>",
  "confirm_password": "<password-baru>"
}
```

Password harus minimal 8 karakter, maksimal 72 byte UTF-8, dan cocok dengan
`confirm_password`. Token reset sekali pakai; request token tidak dikenal,
expired, sudah dipakai, atau akun yang tidak lagi memenuhi kebijakan reset
ditolak secara generik. Reset password, penandaan token terpakai, dan pencabutan
semua refresh token aktif milik user dilakukan dalam satu transaction yang
mengunci row user dan token. Request bersamaan tidak dapat memakai token yang
sama dua kali. Reset tidak mengubah email/role, tidak mengaktifkan akun, tidak
menerbitkan JWT, dan tidak otomatis login.

`PASSWORD_RESET_EXPIRES_IN_MINUTES` mengatur masa berlaku token (default 30
menit, rentang 1–1440). `forgot-password` dibatasi 5 request per IP per 15 menit
dan `reset-password` 10 request per IP per 15 menit; limiter memakai memory
store per proses, sehingga deployment multi-instance memerlukan shared store.
Kedua endpoint tidak menggunakan cookie, dan token reset dikirim melalui body
atas HTTPS pada production. Jangan mencatat link/token atau password.

Semua refresh token yang aktif dicabut setelah reset. Access JWT yang sudah
diterbitkan tidak dapat dicabut dengan desain saat ini dan tetap berlaku sampai
expiry pendeknya; klien perlu membuang access token yang disimpan di memori
setelah reset. Tidak ada endpoint reset yang diprakarsai admin. Tidak ada
migration atau perubahan schema pada fase ini.

`npm test` mencakup validasi, hash-only persistence, email/reset flow,
enumeration-safe response, expiry, user eligibility, one-time/concurrent use,
rollback behavior, refresh revocation, rate limiting, dan race antara login
serta reset. Fake persistence tidak membuktikan transaksi PostgreSQL nyata;
`npm run test:integration` tetap opt-in dan konfigurasi suite yang ada menguji
alur Phase 1, bukan real SMTP/database password reset.

### Authentication Phase 6: Change password

`PATCH /api/auth/change-password` mewajibkan access JWT:

```http
Authorization: Bearer <access_token>
Content-Type: application/json

{
  "current_password": "<password-saat-ini>",
  "new_password": "<password-baru>",
  "confirm_password": "<password-baru>"
}
```

ID user hanya diambil dari context middleware `authenticate`, tidak dari body.
Password baru harus minimal 8 karakter, maksimal 72 byte UTF-8, dan cocok
dengan konfirmasi. Password baru yang sama dengan password saat ini ditolak.
Password lama diverifikasi dengan `bcryptjs`; password salah tidak mengubah
password, timestamp, atau refresh token.

Perubahan dan pencabutan seluruh refresh token aktif milik user dilakukan
dalam satu transaction yang mengunci row user. Hash password yang dibaca untuk
verifikasi diperiksa kembali setelah lock didapat, sehingga reset password atau
change password bersamaan tidak dapat menimpa update dengan hash stale. Jika
password berubah lebih dahulu, request change yang memakai hash lama ditolak;
request reset/change yang terserialisasi tetap melakukan update secara atomik.
Password, `password_changed_at`, role, email, status, profil, dan token tidak
dikirim dalam response. Endpoint tidak menerbitkan access JWT atau mengirim
email; response sukses meminta user login kembali untuk membuat sesi baru.

Refresh token yang dicabut tidak dapat dipakai untuk membuat sesi baru. Access
JWT bersifat stateless dan tidak dicabut oleh change password; access JWT yang
sudah diterbitkan tetap diterima sampai expiry pendeknya. Klien sebaiknya
membuang access token dari memori dan login kembali. Error validasi serta
password saat ini yang salah menghasilkan `400`, access token tidak valid
menghasilkan `401`, dan konflik perubahan password bersamaan menghasilkan
`409`. Fase ini tidak mengubah schema atau migration dan tidak memerlukan
environment variable baru.

Test change-password mencakup validasi, autentikasi, bcrypt, refresh-token
revocation, respons aman, request bersamaan, dan interaksi reset/change.
Seperti test Phase 1–5, unit test memakai fake persistence dan bukan bukti
transaksi database PostgreSQL nyata.
