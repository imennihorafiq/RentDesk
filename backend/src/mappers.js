export const mapOwner = (r) => ({
  ownerId: Number(r.owner_id),
  fullName: r.full_name,
  email: r.email,
  phone: r.phone,
});

export const mapApartment = (r) => ({
  apartmentId: Number(r.apartment_id),
  ownerId: Number(r.owner_id),
  buildingName: r.building_name,
  unitCode: r.unit_code,
  district: r.district,
  fullAddress: r.full_address ?? "",
  floor: Number(r.floor),
  rooms: Number(r.rooms),
  areaSqm: Number(r.area_sqm),
  monthlyRent: Number(r.monthly_rent),
  status: r.status,
});

export const mapTenant = (r) => ({
  tenantId: Number(r.tenant_id),
  fullName: r.full_name,
  email: r.email,
  phone: r.phone,
  nationalIdMask: r.national_id_mask,
});

export const mapLease = (r) => ({
  leaseId: Number(r.lease_id),
  leaseCode: r.lease_code,
  apartmentId: Number(r.apartment_id),
  tenantId: Number(r.tenant_id),
  startDate: r.start_date,
  endDate: r.end_date,
  monthlyRent: Number(r.monthly_rent),
  depositAmount: Number(r.deposit_amount),
  isActive: Boolean(r.is_active),
});

export const mapPayment = (r) => ({
  paymentId: Number(r.payment_id),
  leaseId: Number(r.lease_id),
  dueDate: r.due_date,
  paidDate: r.paid_date ?? null,
  amount: Number(r.amount),
  status: r.status,
});

export const mapAlert = (r) => ({
  alertId: Number(r.alert_id),
  paymentId: Number(r.payment_id),
  message: r.message,
  createdAt: r.created_at,
});

export const mapActiveLeaseView = (r) => ({
  leaseCode: r.lease_code,
  unitCode: r.unit_code,
  district: r.district,
  tenantName: r.tenant_name,
  monthlyRent: Number(r.monthly_rent),
  endDate: r.end_date,
  overdueCount: Number(r.overdue_count),
});

export const mapDistrictHaving = (r) => ({
  district: r.district,
  unitCount: Number(r.unit_count),
  avgRent: Number(r.avg_rent),
  totalPotentialRent: Number(r.total_potential_rent),
});

export const mapOverdueSummary = (r) => ({
  tenantName: r.tenant_name,
  unitCode: r.unit_code,
  overduePayments: Number(r.overdue_payments),
  totalOwed: Number(r.total_owed),
  lateFee: Number(r.late_fee),
});

export const mapTenantScore = (r) => ({
  tenantName: r.tenant_name,
  paidCount: Number(r.paid_count),
  overdueCount: Number(r.overdue_count),
  score: Number(r.score),
  tier: r.tier,
});