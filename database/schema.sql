-- ============================================================================
-- RentDesk — Veritabanı Lab 2627 (PostgreSQL Schema)
-- ============================================================================

DROP TABLE IF EXISTS payment_alerts CASCADE;
DROP TABLE IF EXISTS payments CASCADE;
DROP TABLE IF EXISTS leases CASCADE;
DROP TABLE IF EXISTS apartments CASCADE;
DROP TABLE IF EXISTS tenants CASCADE;
DROP TABLE IF EXISTS owners CASCADE;
DROP TABLE IF EXISTS app_users CASCADE;

DROP VIEW IF EXISTS v_active_lease_overview;
DROP SEQUENCE IF EXISTS seq_lease_code;

-- ============================================================================
-- REQ #8: SEQUENCE (Auto-assigns lease_code like RD-2026-0013 on INSERT)
-- ============================================================================
CREATE SEQUENCE seq_lease_code START WITH 13 INCREMENT BY 1;

-- ============================================================================
-- REQ #1, #2, #3: TABLES, PK/FK, DELETE CONSTRAINTS & CHECK CONSTRAINTS
-- ============================================================================
CREATE TABLE owners (
  owner_id SERIAL PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(120) UNIQUE NOT NULL,
  phone VARCHAR(30) NOT NULL
);

CREATE TABLE apartments (
  apartment_id SERIAL PRIMARY KEY,
  owner_id INT NOT NULL REFERENCES owners(owner_id) ON DELETE RESTRICT,
  building_name VARCHAR(100) NOT NULL,
  unit_code VARCHAR(20) UNIQUE NOT NULL,
  district VARCHAR(50) NOT NULL,
  full_address TEXT NOT NULL DEFAULT 'Adres belirtilmedi',
  floor INT NOT NULL,
  rooms INT NOT NULL,
  area_sqm INT NOT NULL,
  monthly_rent NUMERIC(10, 2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE',
  CONSTRAINT chk_floor CHECK (floor >= 0 AND floor <= 80),
  CONSTRAINT chk_rooms CHECK (rooms >= 1 AND rooms <= 12),
  CONSTRAINT chk_area CHECK (area_sqm > 0),
  CONSTRAINT chk_positive_rent CHECK (monthly_rent > 0),
  CONSTRAINT chk_apartment_status CHECK (status IN ('AVAILABLE', 'OCCUPIED', 'MAINTENANCE'))
);

CREATE TABLE tenants (
  tenant_id SERIAL PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(120) UNIQUE NOT NULL,
  phone VARCHAR(30) NOT NULL,
  national_id_mask VARCHAR(20) NOT NULL
);

CREATE TABLE leases (
  lease_id SERIAL PRIMARY KEY,
  lease_code VARCHAR(20) UNIQUE NOT NULL
    DEFAULT ('RD-2026-' || LPAD(nextval('seq_lease_code')::TEXT, 4, '0')),
  apartment_id INT NOT NULL REFERENCES apartments(apartment_id) ON DELETE RESTRICT,
  tenant_id INT NOT NULL REFERENCES tenants(tenant_id) ON DELETE RESTRICT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  monthly_rent NUMERIC(10, 2) NOT NULL,
  deposit_amount NUMERIC(10, 2) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT chk_lease_rent CHECK (monthly_rent > 0),
  CONSTRAINT chk_lease_deposit CHECK (deposit_amount >= 0),
  CONSTRAINT chk_lease_dates CHECK (end_date > start_date)
);

CREATE TABLE payments (
  payment_id SERIAL PRIMARY KEY,
  lease_id INT NOT NULL REFERENCES leases(lease_id) ON DELETE CASCADE,
  due_date DATE NOT NULL,
  paid_date DATE,
  amount NUMERIC(10, 2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  CONSTRAINT chk_payment_amount CHECK (amount > 0),
  CONSTRAINT chk_payment_status CHECK (status IN ('PAID', 'PENDING', 'OVERDUE'))
);

CREATE TABLE payment_alerts (
  alert_id SERIAL PRIMARY KEY,
  payment_id INT NOT NULL REFERENCES payments(payment_id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- REQ #13: Roles table (admin / user)
CREATE TABLE app_users (
  user_id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  full_name VARCHAR(100) NOT NULL,
  role VARCHAR(10) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  CONSTRAINT chk_user_role CHECK (role IN ('admin', 'user'))
);

-- ============================================================================
-- REQ #7: INDEX (Used by district + rent range search from the React UI)
-- ============================================================================
CREATE INDEX idx_apartments_district_rent
  ON apartments (district, monthly_rent);

-- ============================================================================
-- REQ #6: VIEW (Displayed on SQL Lab tab)
-- ============================================================================
CREATE VIEW v_active_lease_overview AS
SELECT
  l.lease_code,
  a.unit_code,
  a.district,
  t.full_name AS tenant_name,
  l.monthly_rent,
  l.end_date,
  COUNT(p.payment_id) FILTER (WHERE p.status = 'OVERDUE')::INT AS overdue_count
FROM leases l
JOIN apartments a ON a.apartment_id = l.apartment_id
JOIN tenants t ON t.tenant_id = l.tenant_id
LEFT JOIN payments p ON p.lease_id = l.lease_id
WHERE l.is_active = TRUE
GROUP BY l.lease_code, a.unit_code, a.district, t.full_name, l.monthly_rent, l.end_date
ORDER BY l.lease_code;

-- ============================================================================
-- REQ #11: 3 SQL FUNCTIONS (Function 1 uses RECORD + CURSOR!)
-- ============================================================================

-- Function 1: RECORD + CURSOR overdue balance & late fee calculator
CREATE OR REPLACE FUNCTION fn_calculate_overdue_summary(
  p_late_fee_rate NUMERIC DEFAULT 8
)
RETURNS TABLE (
  tenant_name VARCHAR,
  unit_code VARCHAR,
  overdue_payments INT,
  total_owed NUMERIC,
  late_fee NUMERIC
)
LANGUAGE plpgsql
AS $$
DECLARE
  rec RECORD;
  cur_overdue CURSOR FOR
    SELECT
      t.full_name,
      a.unit_code,
      COUNT(p.payment_id)::INT AS overdue_cnt,
      COALESCE(SUM(p.amount), 0) AS owed_sum
    FROM payments p
    JOIN leases l ON l.lease_id = p.lease_id
    JOIN apartments a ON a.apartment_id = l.apartment_id
    JOIN tenants t ON t.tenant_id = l.tenant_id
    WHERE p.status = 'OVERDUE'
    GROUP BY t.full_name, a.unit_code
    ORDER BY owed_sum DESC;
  v_count INT := 0;
BEGIN
  OPEN cur_overdue;
  LOOP
    FETCH cur_overdue INTO rec;
    EXIT WHEN NOT FOUND;

    tenant_name := rec.full_name;
    unit_code := rec.unit_code;
    overdue_payments := rec.overdue_cnt;
    total_owed := rec.owed_sum;
    late_fee := ROUND(rec.owed_sum * (p_late_fee_rate / 100.0), 2);

    v_count := v_count + 1;
    RETURN NEXT;
  END LOOP;
  CLOSE cur_overdue;

  RAISE NOTICE 'Cursor scanned % overdue lease(s) at % percent fee rate.',
    v_count, p_late_fee_rate;
END;
$$;

-- Function 2: Search apartments by district and max monthly budget
DROP FUNCTION IF EXISTS fn_search_apartments_by_budget(VARCHAR, NUMERIC);
  CREATE OR REPLACE FUNCTION fn_search_apartments_by_budget(
    p_district VARCHAR,
    p_max_budget NUMERIC
  )
  RETURNS TABLE (
    apartment_id INT,
    owner_id INT,
    building_name VARCHAR,
    unit_code VARCHAR,
    district VARCHAR,
    full_address TEXT,
    floor INT,
    rooms INT,
    area_sqm INT,
    monthly_rent NUMERIC,
    status VARCHAR
  )
  LANGUAGE plpgsql
  AS $$
  BEGIN
    RETURN QUERY
    SELECT
      a.apartment_id, a.owner_id, a.building_name, a.unit_code,
      a.district, a.full_address, a.floor, a.rooms, a.area_sqm,
      a.monthly_rent, a.status
    FROM apartments a
    WHERE a.monthly_rent <= p_max_budget
      AND (p_district = 'ALL' OR a.district = p_district)
    ORDER BY a.monthly_rent ASC;
  END;
  $$;

-- Function 3: Tenant reliability score (0–100) + tier
CREATE OR REPLACE FUNCTION fn_tenant_payment_score(p_tenant_id INT)
RETURNS TABLE (
  tenant_name VARCHAR,
  paid_count INT,
  overdue_count INT,
  score INT,
  tier VARCHAR
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_name VARCHAR;
  v_paid INT := 0;
  v_overdue INT := 0;
  v_score INT;
BEGIN
  SELECT t.full_name INTO v_name
  FROM tenants t
  WHERE t.tenant_id = p_tenant_id;

  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Tenant with id % not found.', p_tenant_id;
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE p.status = 'PAID')::INT,
    COUNT(*) FILTER (WHERE p.status = 'OVERDUE')::INT
  INTO v_paid, v_overdue
  FROM leases l
  LEFT JOIN payments p ON p.lease_id = l.lease_id
  WHERE l.tenant_id = p_tenant_id;

  v_score := GREATEST(0, LEAST(100, 82 + (v_paid * 6) - (v_overdue * 22)));

  tenant_name := v_name;
  paid_count := v_paid;
  overdue_count := v_overdue;
  score := v_score;
  tier := (
    CASE
      WHEN v_score >= 85 THEN 'EXCELLENT'
      WHEN v_score >= 60 THEN 'GOOD'
      ELSE 'WATCH'
    END
  )::VARCHAR;

  RETURN NEXT;
END;
$$;

-- ============================================================================
-- REQ #12: 2 TRIGGERS (RAISE NOTICE returned to React UI!)
-- ============================================================================

-- Trigger 1: Sync apartment status + auto-create initial payment on lease changes
CREATE OR REPLACE FUNCTION fn_trg_lease_apartment_status()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_unit_code VARCHAR;
BEGIN
  SELECT unit_code INTO v_unit_code
  FROM apartments
  WHERE apartment_id = NEW.apartment_id;

  IF TG_OP = 'INSERT' AND NEW.is_active = TRUE THEN
    UPDATE apartments
    SET status = 'OCCUPIED'
    WHERE apartment_id = NEW.apartment_id;

    INSERT INTO payments (lease_id, due_date, paid_date, amount, status)
    VALUES (NEW.lease_id, NEW.start_date, NULL, NEW.monthly_rent, 'PENDING');

    RAISE NOTICE 'Lease % assigned by sequence. Unit % status set to OCCUPIED and initial payment created.',
      NEW.lease_code, v_unit_code;

  ELSIF TG_OP = 'UPDATE' AND OLD.is_active = TRUE AND NEW.is_active = FALSE THEN
    UPDATE apartments
    SET status = 'AVAILABLE'
    WHERE apartment_id = NEW.apartment_id;

    RAISE NOTICE 'Lease % closed. Unit % status set to AVAILABLE.',
      NEW.lease_code, v_unit_code;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_lease_apartment_status
AFTER INSERT OR UPDATE OF is_active ON leases
FOR EACH ROW
EXECUTE FUNCTION fn_trg_lease_apartment_status();

-- Trigger 2: Log alert on OVERDUE payment & notify UI on status changes
CREATE OR REPLACE FUNCTION fn_trg_payment_overdue_alert()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_lease_code VARCHAR;
  v_msg TEXT;
BEGIN
  SELECT lease_code INTO v_lease_code
  FROM leases
  WHERE lease_id = NEW.lease_id;

  IF NEW.status = 'OVERDUE' AND OLD.status IS DISTINCT FROM 'OVERDUE' THEN
    v_msg := format(
      'Alert logged! Payment #%s (%s) marked OVERDUE for %s TL.',
      NEW.payment_id, v_lease_code, NEW.amount
    );
    INSERT INTO payment_alerts (payment_id, message)
    VALUES (NEW.payment_id, v_msg);

    RAISE NOTICE '%', v_msg;

  ELSIF NEW.status = 'PAID' AND OLD.status IS DISTINCT FROM 'PAID' THEN
    RAISE NOTICE 'Payment #% (%) marked PAID on %.',
      NEW.payment_id, v_lease_code, COALESCE(NEW.paid_date::TEXT, CURRENT_DATE::TEXT);
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_payment_overdue_alert
AFTER UPDATE OF status ON payments
FOR EACH ROW
EXECUTE FUNCTION fn_trg_payment_overdue_alert();