# RentDesk — Kiralık Daire ve Kiracı Yönetim Sistemi

**Veritabanı Lab 2627** dönem projesi kapsamında **PostgreSQL + Spring Boot + React (Vite + TypeScript + Tailwind v4)** ile geliştirilmiş, mobil uyumlu ve rol tabanlı kiralık daire yönetim uygulaması.

## Özellikler
- **Daire Yönetimi:** Tam adres, oda, kat, m², kira ve **Müsait / Dolu / Bakımda** durum geçişi, indeksli ilçe/kira filtreleme ve etkileşimli **Kat × Alan × Oda** mimari diyagramı.
- **Sözleşme Yönetimi:** PostgreSQL `SEQUENCE` ile otomatik sözleşme kodu (`RD-2026-0013`…), başlangıç/bitiş tarihi, depozito hesaplaması ve `TRIGGER` ile otomatik daire durumu + ilk ödeme oluşturma.
- **Ödeme & Uyarı Defteri:** Geciken ödeme işaretleme, canlı `RAISE NOTICE` bildirimi ve `payment_alerts` kalıcı kayıt tablosu.
- **Kişi Yönetimi:** Ev sahibi (`owners`) ve kiracı (`tenants`) ekleme/silme (`ON DELETE RESTRICT` korumalı).
- **SQL Lab:** `VIEW`, `UNION / INTERSECT / EXCEPT`, `GROUP BY ... HAVING` ve `RECORD + CURSOR` dahil 3 SQL fonksiyonu.
- **Kimlik Doğrulama:** `app_users` tablosu üzerinden Spring Security, bcrypt ve JWT ile `admin` ve `user` rol tabanlı erişim kontrolü.

## Proje Gereksinimleri Kontrol Listesi (13/13)
| # | Gereksinim | RentDesk Karşılığı |
|---|-----------|--------------------|
| 1 | En az 4 tablo, her tabloda ≥ 10 kayıt | 7 tablo (`owners`: 10, `apartments`: 12, `tenants`: 10, `leases`: 10, `payments`: 14, `payment_alerts`: 10, `app_users`: 10) |
| 2 | Primary Key ve Foreign Key | Tüm ilişkili tablolarda tanımlı |
| 3 | Silme ve sayı (`CHECK`) kısıtı | `ON DELETE RESTRICT` / `CASCADE` ve `CHECK` kısıtları |
| 4 | Arayüzden `INSERT`, `UPDATE`, `DELETE` | Daire, kişi, sözleşme ve ödeme ekranları |
| 5 | Parametreli sorgu | İlçe + min/maks kira arama paneli |
| 6 | En az 1 `VIEW` | `v_active_lease_overview` |
| 7 | `INDEX` üzerinden arama | `idx_apartments_district_rent` |
| 8 | En az 1 `SEQUENCE` | `seq_lease_code` |
| 9 | `UNION` / `INTERSECT` / `EXCEPT` | SQL Lab küme operatörleri |
| 10 | Aggregate + `HAVING` | İlçe bazlı ortalama/toplam kira analizi |
| 11 | 3 SQL fonksiyonu (`RECORD` + `CURSOR` dahil) | `fn_calculate_overdue_summary`, `fn_search_apartments_by_budget`, `fn_tenant_payment_score` |
| 12 | 2 Trigger + arayüz bildirimi | `trg_lease_apartment_status`, `trg_payment_overdue_alert` (`RAISE NOTICE` + `payment_alerts`) |
| 13 | En az 2 kullanıcı rolü | `admin` / `user` (`app_users` + JWT) |

## Klasör Yapısı
```text
RentDesk/
├── database/
│   ├── schema.sql      # Tablolar, kısıtlar, sequence, index, view, fonksiyonlar, triggerlar
│   └── seed.sql        # Her tabloda en az 10 örnek kayıt
├── backend/            # Spring Boot REST API (JdbcTemplate, RAISE NOTICE yakalayıcı, JWT)
└── rentdesk-ui/        # React + Vite + TypeScript + Tailwind v4 arayüzü
```

## Kurulum ve Çalıştırma

### 1. Veritabanı (PostgreSQL)
`rentdesk` adlı boş bir veritabanı oluşturun ve `database/schema.sql` ile `database/seed.sql` dosyalarını çalıştırın:
```bash
createdb -U postgres rentdesk
psql -U postgres -d rentdesk -f database/schema.sql
psql -U postgres -d rentdesk -f database/seed.sql
```

### 2. Backend (`backend/`)
JDK 21 veya üstü gerekir. Maven kurmaya gerek yoktur, `mvnw` ilk çalıştırmada indirir.
```bash
cd backend
copy .env.example .env   # DB_PASSWORD ve JWT_SECRET değerlerini doldurun
mvnw.cmd spring-boot:run # http://localhost:4000  (Linux/macOS: ./mvnw spring-boot:run)
```
Demo kullanıcılarının parolaları ilk açılışta otomatik hashlenir. Testler: `mvnw.cmd test`
(çalışan veritabanı ister, eklediği satırları geri alır).

### 3. Frontend (`rentdesk-ui/`)
```bash
cd rentdesk-ui
npm install
npm run dev              # http://localhost:5173
```

### Tek adımda (Windows)
`backend/.env` hazırsa `start-rentdesk.bat` arayüzü derler ve her şeyi http://localhost:4000 adresinden açar.

## Demo Hesapları
| Rol | Kullanıcı Adı | Şifre | Yetki |
|-----|--------------|-------|-------|
| `admin` | `admin` | `admin123` | Tüm CRUD, sözleşme, ödeme ve durum değişiklikleri |
| `user` | `user` | `user123` | Salt okunur görüntüleme, arama ve SQL Lab sorguları |

## İndeks Doğrulama (`EXPLAIN`)
```sql
SET enable_seqscan = off;
EXPLAIN SELECT * FROM apartments
WHERE district = 'Kadıköy' AND monthly_rent BETWEEN 25000 AND 55000;
```

## Teslim Bilgileri
- **Son Teslim Tarihi:** 03.01.2027 Pazar 21:00
- **Sunum:** 4–5 Ocak 2027 (Zoom, 15 dk)