-- ============================================================================
-- RentDesk — Sample Seed Data (10+ rows in EVERY table)
-- ============================================================================

-- Temporarily pause lease trigger while loading historical leases
ALTER TABLE leases DISABLE TRIGGER trg_lease_apartment_status;

INSERT INTO owners (owner_id, full_name, email, phone) VALUES
  (1, 'Kemal Aydın', 'kemal@rentdesk.test', '+90 532 101 1101'),
  (2, 'Nihal Demir', 'nihal@rentdesk.test', '+90 532 101 1102'),
  (3, 'Sarp Kaya', 'sarp@rentdesk.test', '+90 532 101 1103'),
  (4, 'Deniz Yılmaz', 'deniz@rentdesk.test', '+90 532 101 1104'),
  (5, 'Ozan Arslan', 'ozan@rentdesk.test', '+90 532 101 1105'),
  (6, 'İpek Çetin', 'ipek@rentdesk.test', '+90 532 101 1106'),
  (7, 'Mert Şahin', 'mert@rentdesk.test', '+90 532 101 1107'),
  (8, 'Bora Kurt', 'bora@rentdesk.test', '+90 532 101 1108'),
  (9, 'Ece Koç', 'ece@rentdesk.test', '+90 532 101 1109'),
  (10, 'Hakan Aksoy', 'hakan@rentdesk.test', '+90 532 101 1110');

INSERT INTO apartments
  (apartment_id, owner_id, building_name, unit_code, district, full_address, floor, rooms, area_sqm, monthly_rent, status)
VALUES
  (1, 1, 'Moda Terrace', 'MD-101', 'Kadıköy', 'Caferağa Mah. Moda Cad. No:42 D:1, Kadıköy/İstanbul', 2, 3, 105, 38000, 'OCCUPIED'),
  (2, 1, 'Moda Terrace', 'MD-204', 'Kadıköy', 'Caferağa Mah. Moda Cad. No:42 D:4, Kadıköy/İstanbul', 4, 2, 82, 29500, 'AVAILABLE'),
  (3, 2, 'Akaretler Block', 'AK-03', 'Beşiktaş', 'Sinanpaşa Mah. Şair Nedim Cad. No:18 D:3, Beşiktaş/İstanbul', 1, 2, 78, 44000, 'OCCUPIED'),
  (4, 3, 'Ihlamur Court', 'IH-12', 'Beşiktaş', 'Türkali Mah. Ihlamurdere Cad. No:84 D:12, Beşiktaş/İstanbul', 5, 4, 140, 62000, 'AVAILABLE'),
  (5, 4, 'Nişantaşı House', 'NS-07', 'Şişli', 'Teşvikiye Mah. Vali Konağı Cad. No:61 D:7, Şişli/İstanbul', 3, 3, 118, 51000, 'OCCUPIED'),
  (6, 5, 'Bomonti Loft', 'BM-09', 'Şişli', 'Cumhuriyet Mah. Silahşör Cad. No:30 D:9, Şişli/İstanbul', 8, 1, 58, 26500, 'OCCUPIED'),
  (7, 6, 'Çengelköy Pine', 'CK-02', 'Üsküdar', 'Çengelköy Mah. Kuleli Cad. No:15 D:2, Üsküdar/İstanbul', 1, 3, 110, 32000, 'OCCUPIED'),
  (8, 7, 'Kuzguncuk Row', 'KZ-05', 'Üsküdar', 'Kuzguncuk Mah. İcadiye Cad. No:27 D:5, Üsküdar/İstanbul', 2, 2, 74, 27000, 'MAINTENANCE'),
  (9, 8, 'Cihangir Studio', 'CH-14', 'Beyoğlu', 'Kılıçali Paşa Mah. Sıraselviler Cad. No:95 D:14, Beyoğlu/İstanbul', 4, 2, 70, 35500, 'OCCUPIED'),
  (10, 9, 'Suadiye Park', 'SD-08', 'Kadıköy', 'Suadiye Mah. Bağdat Cad. No:312 D:8, Kadıköy/İstanbul', 6, 4, 150, 54000, 'OCCUPIED'),
  (11, 10, 'Tarabya Residence', 'TB-11', 'Sarıyer', 'Tarabya Mah. Haydar Aliyev Cad. No:108 D:11, Sarıyer/İstanbul', 3, 3, 126, 59000, 'AVAILABLE'),
  (12, 2, 'Ataşehir Line', 'AT-22', 'Ataşehir', 'Atatürk Mah. Ataşehir Bulvarı No:54 D:22, Ataşehir/İstanbul', 10, 2, 88, 31000, 'OCCUPIED');

INSERT INTO tenants (tenant_id, full_name, email, phone, national_id_mask) VALUES
  (1, 'Selin Karahan', 'selin@mail.test', '+90 541 200 1001', '••• ••• 4812'),
  (2, 'Caner Özkan', 'caner@mail.test', '+90 541 200 1002', '••• ••• 9021'),
  (3, 'Zeynep Erdem', 'zeynep@mail.test', '+90 541 200 1003', '••• ••• 3174'),
  (4, 'Kaan Bulut', 'kaan@mail.test', '+90 541 200 1004', '••• ••• 6519'),
  (5, 'Duru Yalçın', 'duru@mail.test', '+90 541 200 1005', '••• ••• 7740'),
  (6, 'Emre Taş', 'emre@mail.test', '+90 541 200 1006', '••• ••• 1208'),
  (7, 'Aslı Polat', 'asli@mail.test', '+90 541 200 1007', '••• ••• 5523'),
  (8, 'Tuna Gür', 'tuna@mail.test', '+90 541 200 1008', '••• ••• 8405'),
  (9, 'Melis Uçar', 'melis@mail.test', '+90 541 200 1009', '••• ••• 2399'),
  (10, 'Arda Doğan', 'arda@mail.test', '+90 541 200 1010', '••• ••• 6188');

INSERT INTO leases
  (lease_id, lease_code, apartment_id, tenant_id, start_date, end_date, monthly_rent, deposit_amount, is_active)
VALUES
  (1, 'RD-2026-0001', 1, 1, '2026-01-01', '2026-12-31', 38000, 76000, TRUE),
  (2, 'RD-2026-0002', 3, 2, '2026-02-01', '2027-01-31', 44000, 88000, TRUE),
  (3, 'RD-2026-0003', 5, 3, '2026-03-01', '2027-02-28', 51000, 102000, TRUE),
  (4, 'RD-2026-0004', 6, 4, '2026-03-15', '2027-03-14', 26500, 53000, TRUE),
  (5, 'RD-2026-0005', 7, 5, '2026-04-01', '2027-03-31', 32000, 64000, TRUE),
  (6, 'RD-2026-0006', 9, 6, '2026-05-01', '2027-04-30', 35500, 71000, TRUE),
  (7, 'RD-2026-0007', 10, 7, '2026-05-15', '2027-05-14', 54000, 108000, TRUE),
  (8, 'RD-2026-0008', 12, 8, '2026-06-01', '2027-05-31', 31000, 62000, TRUE),
  (10, 'RD-2025-0010', 4, 10, '2025-02-01', '2026-01-31', 52000, 104000, FALSE),
  (11, 'RD-2025-0011', 8, 9, '2025-06-01', '2026-05-31', 22500, 45000, FALSE);

INSERT INTO payments (payment_id, lease_id, due_date, paid_date, amount, status) VALUES
  (1, 1, '2026-11-01', '2026-10-30', 38000, 'PAID'),
  (2, 1, '2026-12-01', '2026-12-01', 38000, 'PAID'),
  (3, 2, '2026-11-01', NULL, 44000, 'OVERDUE'),
  (4, 2, '2026-12-01', NULL, 44000, 'OVERDUE'),
  (5, 3, '2026-12-01', '2026-12-02', 51000, 'PAID'),
  (6, 4, '2026-12-01', NULL, 26500, 'OVERDUE'),
  (7, 5, '2026-12-01', '2026-12-01', 32000, 'PAID'),
  (8, 6, '2026-12-01', NULL, 35500, 'PENDING'),
  (9, 7, '2026-12-01', '2026-12-01', 54000, 'PAID'),
  (10, 8, '2026-11-01', NULL, 31000, 'OVERDUE'),
  (11, 8, '2026-12-01', NULL, 31000, 'PENDING'),
  (12, 3, '2026-11-01', '2026-11-01', 51000, 'PAID'),
  (13, 5, '2026-11-01', '2026-11-02', 32000, 'PAID'),
  (14, 7, '2026-11-01', '2026-11-01', 54000, 'PAID');

INSERT INTO payment_alerts (alert_id, payment_id, message) VALUES
  (1, 3, 'Initial reminder sent for payment #3 (RD-2026-0002).'),
  (2, 3, 'Escalated notice: payment #3 overdue by 15 days.'),
  (3, 3, 'Final warning: payment #3 overdue by 30 days.'),
  (4, 4, 'Initial reminder sent for payment #4 (RD-2026-0002).'),
  (5, 4, 'SMS reminder dispatched for payment #4 (RD-2026-0002).'),
  (6, 6, 'Initial reminder sent for payment #6 (RD-2026-0004).'),
  (7, 6, 'Phone follow-up logged for payment #6 (RD-2026-0004).'),
  (8, 10, 'Initial reminder sent for payment #10 (RD-2026-0008).'),
  (9, 10, 'Escalated notice: payment #10 overdue by 20 days.'),
  (10, 11, 'Upcoming due-date alert generated for payment #11 (RD-2026-0008).');

-- Hashes are set automatically by backend script (npm run init-users)
INSERT INTO app_users (user_id, username, full_name, role, password_hash) VALUES
  (1, 'admin', 'RentDesk Administrator', 'admin', 'PENDING_HASH'),
  (2, 'user', 'Standard Viewer', 'user', 'PENDING_HASH'),
  (3, 'selin', 'Selin Karahan', 'user', 'PENDING_HASH'),
  (4, 'caner', 'Caner Özkan', 'user', 'PENDING_HASH'),
  (5, 'zeynep', 'Zeynep Erdem', 'user', 'PENDING_HASH'),
  (6, 'kaan', 'Kaan Bulut', 'user', 'PENDING_HASH'),
  (7, 'duru', 'Duru Yalçın', 'user', 'PENDING_HASH'),
  (8, 'emre', 'Emre Taş', 'user', 'PENDING_HASH'),
  (9, 'asli', 'Aslı Polat', 'user', 'PENDING_HASH'),
  (10, 'manager', 'Property Manager', 'admin', 'PENDING_HASH');

-- Re-enable lease trigger and align all SERIAL + custom sequences
ALTER TABLE leases ENABLE TRIGGER trg_lease_apartment_status;

SELECT setval(pg_get_serial_sequence('owners', 'owner_id'), (SELECT MAX(owner_id) FROM owners));
SELECT setval(pg_get_serial_sequence('apartments', 'apartment_id'), (SELECT MAX(apartment_id) FROM apartments));
SELECT setval(pg_get_serial_sequence('tenants', 'tenant_id'), (SELECT MAX(tenant_id) FROM tenants));
SELECT setval(pg_get_serial_sequence('leases', 'lease_id'), (SELECT MAX(lease_id) FROM leases));
SELECT setval(pg_get_serial_sequence('payments', 'payment_id'), (SELECT MAX(payment_id) FROM payments));
SELECT setval(pg_get_serial_sequence('payment_alerts', 'alert_id'), (SELECT MAX(alert_id) FROM payment_alerts));
SELECT setval(pg_get_serial_sequence('app_users', 'user_id'), (SELECT MAX(user_id) FROM app_users));
ALTER SEQUENCE seq_lease_code RESTART WITH 13;