import type {
  ActiveLeaseViewRow,
  Apartment,
  ApiResponse,
  DistrictHavingRow,
  Lease,
  OverdueSummaryRow,
  Owner,
  Payment,
  PaymentStatus,
  Tenant,
  TenantScoreResult,
  UserRole,
  ApartmentStatus,
  PaymentAlert,
} from "@/types/rentdesk";

export const API_BASE_URL =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.PROD ? "/api" : "http://localhost:4000/api");
const TOKEN_KEY = "rentdesk_auth_token";

export interface AuthUser {
  userId: number;
  username: string;
  fullName: string;
  role: UserRole;
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

async function fetchJson<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiResponse<T>> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    },
  });

  const body = await res.json();
  if (!res.ok) {
    throw new Error(body.error ?? `API hatası (${res.status})`);
  }
  return body as ApiResponse<T>;
}

export const rentdeskApi = {
  async login(
    username: string,
    password: string,
  ): Promise<ApiResponse<{ token: string; user: AuthUser }>> {
    const res = await fetchJson<{ token: string; user: AuthUser }>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ username, password }),
      },
    );
    localStorage.setItem(TOKEN_KEY, res.data.token);
    return res;
  },

  logout() {
    clearStoredToken();
  },

  async getMe(): Promise<ApiResponse<AuthUser>> {
    return fetchJson<AuthUser>("/auth/me");
  },

  async listApartments(filters?: {
    district?: string;
    minRent?: number;
    maxRent?: number;
  }): Promise<ApiResponse<Apartment[]>> {
    const params = new URLSearchParams();
    if (filters?.district) params.set("district", filters.district);
    if (filters?.minRent !== undefined) params.set("minRent", String(filters.minRent));
    if (filters?.maxRent !== undefined) params.set("maxRent", String(filters.maxRent));
    return fetchJson<Apartment[]>(`/apartments?${params.toString()}`);
  },

  async listBootstrap() {
    return fetchJson<{
      owners: Owner[];
      tenants: Tenant[];
      leases: Lease[];
      payments: Payment[];
    }>("/bootstrap");
  },

  async createApartment(input: Omit<Apartment, "apartmentId">) {
    return fetchJson<Apartment>("/apartments", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async updateApartment(
    apartmentId: number,
    patch: { monthlyRent?: number; status?: ApartmentStatus; fullAddress?: string },
  ) {
    return fetchJson<Apartment>(`/apartments/${apartmentId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
  },

  async createOwner(input: Omit<Owner, "ownerId">) {
    return fetchJson<Owner>("/owners", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async deleteOwner(ownerId: number) {
    return fetchJson<{ deletedId: number }>(`/owners/${ownerId}`, {
      method: "DELETE",
    });
  },

  async createTenant(input: Omit<Tenant, "tenantId">) {
    return fetchJson<Tenant>("/tenants", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async deleteTenant(tenantId: number) {
    return fetchJson<{ deletedId: number }>(`/tenants/${tenantId}`, {
      method: "DELETE",
    });
  },

  async getAlerts() {
    return fetchJson<PaymentAlert[]>("/alerts");
  },

  async deleteApartment(apartmentId: number) {
    return fetchJson<{ deletedId: number }>(`/apartments/${apartmentId}`, {
      method: "DELETE",
    });
  },

  async createLease(input: {
    apartmentId: number;
    tenantId: number;
    startDate: string;
    endDate: string;
    monthlyRent: number;
    depositAmount: number;
  }) {
    return fetchJson<Lease>("/leases", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  async terminateLease(leaseId: number) {
    return fetchJson<Lease>(`/leases/${leaseId}/terminate`, {
      method: "POST",
    });
  },

  async updatePaymentStatus(paymentId: number, status: PaymentStatus) {
    return fetchJson<Payment>(`/payments/${paymentId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  },

  async getActiveLeaseView() {
    return fetchJson<ActiveLeaseViewRow[]>("/views/active-leases");
  },

  async runSetOperator(mode: "UNION" | "INTERSECT" | "EXCEPT") {
    return fetchJson<Array<{ label: string; detail: string }>>(
      `/reports/set-operator?mode=${mode}`,
    );
  },

  async getDistrictHaving(minUnits: number) {
    return fetchJson<DistrictHavingRow[]>(
      `/reports/district-having?minUnits=${minUnits}`,
    );
  },

  async fnOverdueSummary(lateFeeRatePct: number) {
    return fetchJson<OverdueSummaryRow[]>(
      `/functions/overdue-summary?rate=${lateFeeRatePct}`,
    );
  },

  async fnBudgetSearch(maxBudget: number, district: string) {
    return fetchJson<Apartment[]>(
      `/functions/budget-search?maxBudget=${maxBudget}&district=${encodeURIComponent(district)}`,
    );
  },

  async fnTenantPaymentScore(tenantId: number) {
    return fetchJson<TenantScoreResult>(`/functions/tenant-score/${tenantId}`);
  },
};