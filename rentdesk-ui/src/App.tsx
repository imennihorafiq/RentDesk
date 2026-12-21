import {
  ArrowCounterClockwiseIcon,
  BellIcon,
  BuildingsIcon,
  CheckIcon,
  CreditCardIcon,
  DatabaseIcon,
  FileTextIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusIcon,
  ShieldCheckIcon,
  TerminalWindowIcon,
  TrashIcon,
  UserIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DynamicButton } from "@/components/DynamicButton";
import { HoldToConfirmButton } from "@/components/HoldToConfirmButton";
import { KeycardObject } from "@/components/KeycardObject";
import { LogoTraceLoader } from "@/components/LogoTraceLoader";
import { ScrollFadeList } from "@/components/ScrollFadeList";
import { TactileButton } from "@/components/TactileButton";
import { cn } from "@/helpers/classname-helper";
import { rentdeskApi } from "@/services/rentdeskApi";
import type {
  ActiveLeaseViewRow,
  Apartment,
  DistrictHavingRow,
  Lease,
  OverdueSummaryRow,
  Owner,
  Payment,
  Tenant,
  TenantScoreResult,
  TriggerNotice,
  UserRole,
} from "@/types/rentdesk";

type TabId = "units" | "leases" | "payments" | "lab";

const TABS: Array<{ id: TabId; label: string; icon: typeof BuildingsIcon }> = [
  { id: "units", label: "Units", icon: BuildingsIcon },
  { id: "leases", label: "Leases", icon: FileTextIcon },
  { id: "payments", label: "Payments", icon: CreditCardIcon },
  { id: "lab", label: "SQL Lab", icon: TerminalWindowIcon },
];

export default function App() {
  const [bootDone, setBootDone] = useState(false);
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<UserRole>("admin");
  const [activeTab, setActiveTab] = useState<TabId>("units");

  const [apartments, setApartments] = useState<Apartment[]>([]);
  const [owners, setOwners] = useState<Owner[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [leases, setLeases] = useState<Lease[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [selectedUnitId, setSelectedUnitId] = useState<number>(1);
  const [districtFilter, setDistrictFilter] = useState("ALL");
  const [minRent, setMinRent] = useState("");
  const [maxRent, setMaxRent] = useState("");
  const [searchMeta, setSearchMeta] = useState("INDEX SCAN · idx_apartments_district_rent");

  const [notices, setNotices] = useState<TriggerNotice[]>([]);
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [showAddLease, setShowAddLease] = useState(false);
  const [editRentValue, setEditRentValue] = useState("");
  const [editingUnitId, setEditingUnitId] = useState<number | null>(null);

  // Add Unit Form
  const [unitForm, setUnitForm] = useState({
    buildingName: "",
    unitCode: "",
    district: "Kadıköy",
    floor: "2",
    rooms: "2",
    areaSqm: "85",
    monthlyRent: "34000",
    ownerId: "1",
  });

  // Add Lease Form
  const [leaseForm, setLeaseForm] = useState({
    apartmentId: "",
    tenantId: "1",
    startDate: "2026-12-21",
    endDate: "2027-12-20",
    depositMonths: "2",
  });

  // SQL Lab States
  const [viewRows, setViewRows] = useState<ActiveLeaseViewRow[]>([]);
  const [setOpMode, setSetOpMode] = useState<"UNION" | "INTERSECT" | "EXCEPT">("EXCEPT");
  const [setOpRows, setSetOpRows] = useState<Array<{ label: string; detail: string }>>([]);
  const [setOpSql, setSetOpSql] = useState("");
  const [minUnitsHaving, setMinUnitsHaving] = useState(2);
  const [havingRows, setHavingRows] = useState<DistrictHavingRow[]>([]);
  const [lateFeeRate, setLateFeeRate] = useState(8);
  const [overdueRows, setOverdueRows] = useState<OverdueSummaryRow[]>([]);
  const [budgetMax, setBudgetMax] = useState(40000);
  const [budgetDistrict, setBudgetDistrict] = useState("ALL");
  const [budgetRows, setBudgetRows] = useState<Apartment[]>([]);
  const [scoreTenantId, setScoreTenantId] = useState(2);
  const [scoreResult, setScoreResult] = useState<TenantScoreResult | null>(null);

  const pushNotices = useCallback((incoming: TriggerNotice[]) => {
    if (incoming.length === 0) return;
    setNotices((prev) => [...incoming, ...prev].slice(0, 4));
  }, []);

  const pushError = useCallback((message: string) => {
    setNotices((prev) =>
      [
        {
          id: `${Date.now()}`,
          triggerName: "PG CONSTRAINT",
          severity: "error" as const,
          message,
          timestamp: new Date().toLocaleTimeString("en-GB", { hour12: false }),
        },
        ...prev,
      ].slice(0, 4),
    );
  }, []);

  const reloadAll = useCallback(
    async (overrideFilters?: { district?: string; min?: string; max?: string }) => {
      const d = overrideFilters?.district ?? districtFilter;
      const mn = overrideFilters?.min ?? minRent;
      const mx = overrideFilters?.max ?? maxRent;

      const [aptRes, bootRes, viewRes] = await Promise.all([
        rentdeskApi.listApartments({
          district: d,
          minRent: mn ? Number(mn) : undefined,
          maxRent: mx ? Number(mx) : undefined,
        }),
        rentdeskApi.listBootstrap(),
        rentdeskApi.getActiveLeaseView(),
      ]);

      setApartments(aptRes.data);
      if (aptRes.meta) {
        setSearchMeta(`${aptRes.meta.scanMode ?? "SCAN"} · ${aptRes.meta.sqlRef}`);
      }
      setOwners(bootRes.data.owners);
      setTenants(bootRes.data.tenants);
      setLeases(bootRes.data.leases);
      setPayments(bootRes.data.payments);
      setViewRows(viewRes.data);
    },
    [districtFilter, maxRent, minRent],
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      await reloadAll({ district: "ALL", min: "", max: "" });
      const [sRes, hRes, oRes, bRes, tRes] = await Promise.all([
        rentdeskApi.runSetOperator("EXCEPT"),
        rentdeskApi.getDistrictHaving(2),
        rentdeskApi.fnOverdueSummary(8),
        rentdeskApi.fnBudgetSearch(40000, "ALL"),
        rentdeskApi.fnTenantPaymentScore(2),
      ]);
      if (!mounted) return;
      setSetOpRows(sRes.data);
      setSetOpSql(sRes.meta?.sqlRef ?? "");
      setHavingRows(hRes.data);
      setOverdueRows(oRes.data);
      setBudgetRows(bRes.data);
      setScoreResult(tRes.data);
      setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, [reloadAll]);

  const districts = useMemo(
    () => ["ALL", "Kadıköy", "Beşiktaş", "Şişli", "Üsküdar", "Beyoğlu", "Sarıyer", "Ataşehir"],
    [],
  );

  const selectedUnit = useMemo(
    () => apartments.find((a) => a.apartmentId === selectedUnitId) ?? apartments[0] ?? null,
    [apartments, selectedUnitId],
  );

  const selectedLease = useMemo(
    () =>
      selectedUnit
        ? leases.find((l) => l.apartmentId === selectedUnit.apartmentId && l.isActive) ?? null
        : null,
    [leases, selectedUnit],
  );

  const selectedTenantName = useMemo(
    () =>
      selectedLease
        ? tenants.find((t) => t.tenantId === selectedLease.tenantId)?.fullName ?? null
        : null,
    [selectedLease, tenants],
  );

  const overduePayments = useMemo(
    () => payments.filter((p) => p.status === "OVERDUE"),
    [payments],
  );

  const availableUnits = useMemo(
    () => apartments.filter((a) => a.status === "AVAILABLE"),
    [apartments],
  );

  const isAdmin = role === "admin";

  async function handleSearchUnits(e: React.FormEvent) {
    e.preventDefault();
    await reloadAll();
  }

  async function handleResetFilters() {
    setDistrictFilter("ALL");
    setMinRent("");
    setMaxRent("");
    await reloadAll({ district: "ALL", min: "", max: "" });
  }

  async function handleCreateUnit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await rentdeskApi.createApartment({
        ownerId: Number(unitForm.ownerId),
        buildingName: unitForm.buildingName.trim() || "New Residence",
        unitCode: unitForm.unitCode.trim() || `RD-${Math.floor(100 + Math.random() * 899)}`,
        district: unitForm.district,
        floor: Number(unitForm.floor),
        rooms: Number(unitForm.rooms),
        areaSqm: Number(unitForm.areaSqm),
        monthlyRent: Number(unitForm.monthlyRent),
        status: "AVAILABLE",
      });
      pushNotices(res.notices);
      setShowAddUnit(false);
      setSelectedUnitId(res.data.apartmentId);
      setUnitForm({ ...unitForm, buildingName: "", unitCode: "" });
      await reloadAll();
    } catch (err) {
      pushError(err instanceof Error ? err.message : "Failed to insert unit.");
    }
  }

  async function handleSaveRent(apartmentId: number) {
    try {
      const res = await rentdeskApi.updateApartmentRent(apartmentId, Number(editRentValue));
      pushNotices(res.notices);
      setEditingUnitId(null);
      await reloadAll();
    } catch (err) {
      pushError(err instanceof Error ? err.message : "Failed to update rent.");
    }
  }

  async function handleDeleteUnit(apartmentId: number) {
    try {
      const res = await rentdeskApi.deleteApartment(apartmentId);
      pushNotices(res.notices);
      await reloadAll();
    } catch (err) {
      pushError(err instanceof Error ? err.message : "Delete restricted.");
    }
  }

  async function handleCreateLease(e: React.FormEvent) {
    e.preventDefault();
    try {
      const aptId = Number(leaseForm.apartmentId || availableUnits[0]?.apartmentId);
      const apt = apartments.find((a) => a.apartmentId === aptId);
      if (!apt) throw new Error("Select an available unit.");
      const res = await rentdeskApi.createLease({
        apartmentId: aptId,
        tenantId: Number(leaseForm.tenantId),
        startDate: leaseForm.startDate,
        endDate: leaseForm.endDate,
        monthlyRent: apt.monthlyRent,
        depositAmount: apt.monthlyRent * Number(leaseForm.depositMonths),
      });
      pushNotices(res.notices);
      setShowAddLease(false);
      await reloadAll();
    } catch (err) {
      pushError(err instanceof Error ? err.message : "Could not create lease.");
    }
  }

  async function handleTerminateLease(leaseId: number) {
    try {
      const res = await rentdeskApi.terminateLease(leaseId);
      pushNotices(res.notices);
      await reloadAll();
    } catch (err) {
      pushError(err instanceof Error ? err.message : "Could not terminate lease.");
    }
  }

  async function handlePaymentToggle(paymentId: number, status: Payment["status"]) {
    try {
      const res = await rentdeskApi.updatePaymentStatus(paymentId, status);
      pushNotices(res.notices);
      await reloadAll();
    } catch (err) {
      pushError(err instanceof Error ? err.message : "Payment update failed.");
    }
  }

  if (!bootDone) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#f3f2ee] px-6 text-[#181816]">
        <LogoTraceLoader
          isComplete={ready}
          loading={!ready}
          onDone={() => setBootDone(true)}
          size={62}
          strokeWidth={3}
        />
        <p className="mt-5 font-mono text-[11px] text-[#68665f] uppercase tracking-[0.2em]">
          RentDesk · Initializing Console
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-dvh pb-24 md:pb-14">
      {/* Top Industrial Header Bar */}
      <header className="sticky top-0 z-30 border-[#dddbd3] border-b bg-[#f3f2ee]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-[11px] border border-[#d4d1c8] bg-white shadow-[inset_0_1px_0_#fff,0_1px_3px_rgb(24_24_22/6%)]">
              <LogoTraceLoader isComplete loading={false} size={24} strokeWidth={2.5} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[15px] tracking-[-0.025em]">
                  RentDesk
                </span>
                <span className="hidden rounded-md border border-[#dddbd3] bg-white px-1.5 py-0.5 font-mono text-[9px] text-[#68665f] uppercase sm:inline">
                  Mock · PG Ready
                </span>
              </div>
              <p className="font-mono text-[10px] text-[#68665f] uppercase tracking-[0.12em]">
                Unit &amp; Lease Control
              </p>
            </div>
          </div>

          {/* Desktop Tab Switcher */}
          <nav className="hidden items-center gap-1 rounded-[12px] border border-[#d5d2c9] bg-[#e9e7e0] p-1 md:flex">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] px-3 font-medium text-xs transition-all",
                    active
                      ? "bg-white text-[#181816] shadow-[0_1px_2px_rgb(24_24_22/10%)]"
                      : "text-[#68665f] hover:text-[#181816]",
                  )}
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  type="button"
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full transition-colors",
                      active ? "bg-[#eb4f17]" : "bg-transparent",
                    )}
                  />
                  <Icon size={14} weight={active ? "fill" : "regular"} />
                  {t.label}
                </button>
              );
            })}
          </nav>

          {/* Role Switcher (Req #13: admin vs user) */}
          <DynamicButton
            icon={
              isAdmin ? (
                <ShieldCheckIcon size={14} weight="bold" />
              ) : (
                <UserIcon size={14} weight="bold" />
              )
            }
            onClick={() => setRole((r) => (r === "admin" ? "user" : "admin"))}
            stateKey={role}
            variant={isAdmin ? "primary" : "secondary"}
          >
            {isAdmin ? "Admin Mode" : "User Mode"}
          </DynamicButton>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-6 sm:px-6 sm:pt-8">
        {/* Live Thermal-Paper Trigger Notice Feed (Req #12) */}
        {notices.length > 0 ? (
          <div className="space-y-2">
            {notices.map((n) => (
              <div
                className={cn(
                  "flex items-start justify-between gap-3 rounded-[12px] border px-4 py-3 font-mono text-xs shadow-sm",
                  n.severity === "error" && "border-[#e2b4b0] bg-[#fcf2f1] text-[#8f211b]",
                  n.severity === "warning" && "border-[#e6cda2] bg-[#fdf7ec] text-[#7e4b08]",
                  n.severity === "success" && "border-[#b5dac5] bg-[#f1faf4] text-[#185d37]",
                  n.severity === "info" && "border-[#d3d1c8] bg-white text-[#181816]",
                )}
                key={n.id}
                role="status"
              >
                <div className="flex items-start gap-2.5">
                  <BellIcon className="mt-0.5 shrink-0" size={15} weight="fill" />
                  <div>
                    <span className="font-semibold uppercase tracking-[0.06em]">
                      {n.triggerName}
                    </span>
                    <span className="mx-2 opacity-40">·</span>
                    <span>{n.message}</span>
                  </div>
                </div>
                <button
                  aria-label="Dismiss notice"
                  className="shrink-0 cursor-pointer opacity-60 hover:opacity-100"
                  onClick={() => setNotices((prev) => prev.filter((x) => x.id !== n.id))}
                  type="button"
                >
                  <XIcon size={14} weight="bold" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {/* Minimal Hardware LCD Telemetry Strip */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "Total Units", value: String(apartments.length).padStart(2, "0"), accent: false },
            { label: "Available", value: String(availableUnits.length).padStart(2, "0"), accent: false },
            { label: "Active Leases", value: String(leases.filter((l) => l.isActive).length).padStart(2, "0"), accent: false },
            { label: "Overdue Alerts", value: String(overduePayments.length).padStart(2, "0"), accent: overduePayments.length > 0 },
          ].map((stat) => (
            <div className="hardware-panel rounded-[16px] p-4 sm:p-5" key={stat.label}>
              <p className="font-mono text-[10px] text-[#68665f] uppercase tracking-[0.14em]">
                {stat.label}
              </p>
              <div className="hardware-recess mt-2.5 flex items-baseline justify-between rounded-[10px] px-3 py-2">
                <span
                  className={cn(
                    "font-mono font-semibold text-2xl tabular-nums tracking-[-0.03em]",
                    stat.accent && "text-[#c43028]",
                  )}
                >
                  {stat.value}
                </span>
                <span
                  className={cn(
                    "size-2 rounded-full",
                    stat.accent ? "bg-[#c43028]" : "bg-[#24844f]/70",
                  )}
                />
              </div>
            </div>
          ))}
        </section>

        {/* ================= UNITS TAB ================= */}
        {activeTab === "units" ? (
          <section className="space-y-6">
            {/* Search & Filter Console (Req #5 + #7 INDEX) */}
            <form
              className="hardware-panel rounded-[18px] p-4 sm:p-6"
              onSubmit={handleSearchUnits}
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-base tracking-[-0.02em]">
                    Directory &amp; Index Search
                  </h2>
                  <p className="mt-0.5 font-mono text-[10px] text-[#68665f] uppercase tracking-[0.1em]">
                    {searchMeta}
                  </p>
                </div>
                {isAdmin ? (
                  <TactileButton
                    onClick={() => setShowAddUnit((s) => !s)}
                    size="sm"
                    variant="accent"
                  >
                    <PlusIcon size={14} weight="bold" />
                    Add Unit
                  </TactileButton>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <label className="block">
                  <span className="mb-1 block font-mono text-[10px] text-[#68665f] uppercase tracking-[0.1em]">
                    District
                  </span>
                  <select
                    className="h-10 w-full rounded-[10px] border border-[#d4d1c8] bg-[#faf9f6] px-3 text-sm outline-none focus:border-[#181816]"
                    onChange={(e) => setDistrictFilter(e.target.value)}
                    value={districtFilter}
                  >
                    {districts.map((d) => (
                      <option key={d} value={d}>
                        {d === "ALL" ? "All Districts" : d}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block font-mono text-[10px] text-[#68665f] uppercase tracking-[0.1em]">
                    Min Rent (₺)
                  </span>
                  <input
                    className="h-10 w-full rounded-[10px] border border-[#d4d1c8] bg-[#faf9f6] px-3 font-mono text-sm tabular-nums outline-none focus:border-[#181816]"
                    inputMode="numeric"
                    onChange={(e) => setMinRent(e.target.value)}
                    placeholder="20000"
                    type="number"
                    value={minRent}
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block font-mono text-[10px] text-[#68665f] uppercase tracking-[0.1em]">
                    Max Rent (₺)
                  </span>
                  <input
                    className="h-10 w-full rounded-[10px] border border-[#d4d1c8] bg-[#faf9f6] px-3 font-mono text-sm tabular-nums outline-none focus:border-[#181816]"
                    inputMode="numeric"
                    onChange={(e) => setMaxRent(e.target.value)}
                    placeholder="65000"
                    type="number"
                    value={maxRent}
                  />
                </label>

                <div className="flex items-end gap-2">
                  <TactileButton className="flex-1" size="sm" type="submit" variant="dark">
                    <MagnifyingGlassIcon size={14} weight="bold" />
                    Search
                  </TactileButton>
                  <TactileButton
                    aria-label="Reset filters"
                    onClick={handleResetFilters}
                    size="sm"
                    variant="surface"
                  >
                    <ArrowCounterClockwiseIcon size={14} weight="bold" />
                  </TactileButton>
                </div>
              </div>

              {/* Inline Insert Form (Req #4 INSERT) */}
              {showAddUnit && isAdmin ? (
                <div className="mt-5 grid grid-cols-1 gap-3 border-[#e7e4dc] border-t pt-5 sm:grid-cols-4">
                  <input
                    className="h-10 rounded-[10px] border border-[#d4d1c8] bg-white px-3 text-sm"
                    onChange={(e) => setUnitForm({ ...unitForm, buildingName: e.target.value })}
                    placeholder="Building name"
                    value={unitForm.buildingName}
                  />
                  <input
                    className="h-10 rounded-[10px] border border-[#d4d1c8] bg-white px-3 font-mono text-sm"
                    onChange={(e) => setUnitForm({ ...unitForm, unitCode: e.target.value })}
                    placeholder="Unit code (e.g. MD-302)"
                    value={unitForm.unitCode}
                  />
                  <select
                    className="h-10 rounded-[10px] border border-[#d4d1c8] bg-white px-3 text-sm"
                    onChange={(e) => setUnitForm({ ...unitForm, district: e.target.value })}
                    value={unitForm.district}
                  >
                    {districts
                      .filter((d) => d !== "ALL")
                      .map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                  </select>
                  <input
                    className="h-10 rounded-[10px] border border-[#d4d1c8] bg-white px-3 font-mono text-sm"
                    onChange={(e) => setUnitForm({ ...unitForm, monthlyRent: e.target.value })}
                    placeholder="Rent ₺ (try -5 for CHECK)"
                    type="number"
                    value={unitForm.monthlyRent}
                  />
                  <select
                    className="h-10 rounded-[10px] border border-[#d4d1c8] bg-white px-3 text-sm"
                    onChange={(e) => setUnitForm({ ...unitForm, ownerId: e.target.value })}
                    value={unitForm.ownerId}
                  >
                    {owners.map((o) => (
                      <option key={o.ownerId} value={o.ownerId}>
                        Owner: {o.fullName}
                      </option>
                    ))}
                  </select>
                  <input
                    className="h-10 rounded-[10px] border border-[#d4d1c8] bg-white px-3 font-mono text-sm"
                    onChange={(e) => setUnitForm({ ...unitForm, rooms: e.target.value })}
                    placeholder="Rooms"
                    type="number"
                    value={unitForm.rooms}
                  />
                  <input
                    className="h-10 rounded-[10px] border border-[#d4d1c8] bg-white px-3 font-mono text-sm"
                    onChange={(e) => setUnitForm({ ...unitForm, areaSqm: e.target.value })}
                    placeholder="Area m²"
                    type="number"
                    value={unitForm.areaSqm}
                  />
                  <TactileButton onClick={handleCreateUnit} size="sm" variant="accent">
                    <CheckIcon size={14} weight="bold" />
                    Save Unit
                  </TactileButton>
                </div>
              ) : null}
            </form>

            {/* Split Workspace: Scrollable Inventory + Realistic Iridescent Keycard */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <p className="mb-2.5 px-1 font-mono text-[10px] text-[#68665f] uppercase tracking-[0.14em]">
                  Units ({apartments.length}) — tap to inspect
                </p>
                <ScrollFadeList
                  getKey={(a) => String(a.apartmentId)}
                  items={apartments}
                  renderItem={(a) => {
                    const active = selectedUnit?.apartmentId === a.apartmentId;
                    return (
                      <button
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors",
                          active ? "bg-[#f3f2ee]" : "hover:bg-[#f8f7f3]",
                        )}
                        onClick={() => setSelectedUnitId(a.apartmentId)}
                        type="button"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "size-2 shrink-0 rounded-full",
                                a.status === "OCCUPIED"
                                  ? "bg-[#24844f]"
                                  : a.status === "MAINTENANCE"
                                    ? "bg-[#c07410]"
                                    : "bg-[#eb4f17]",
                              )}
                            />
                            <span className="font-semibold text-sm">{a.unitCode}</span>
                            <span className="truncate text-[#68665f] text-xs">
                              {a.district}
                            </span>
                          </div>
                          <p className="mt-0.5 pl-4 text-[#68665f] text-xs">
                            {a.buildingName} · {a.rooms}R · {a.areaSqm} m²
                          </p>
                        </div>
                        <span className="shrink-0 font-mono font-medium text-xs tabular-nums">
                          ₺{a.monthlyRent.toLocaleString("tr-TR")}
                        </span>
                      </button>
                    );
                  }}
                />
              </div>

              <div className="space-y-4 lg:col-span-7">
                <p className="px-1 font-mono text-[10px] text-[#68665f] uppercase tracking-[0.14em]">
                  Physical Unit Keycard
                </p>
                {selectedUnit ? (
                  <>
                    <KeycardObject
                      activeLease={selectedLease}
                      apartment={selectedUnit}
                      tenantName={selectedTenantName}
                    />

                    {/* Admin Controls: UPDATE & HoldToConfirm DELETE (Req #3 & #4) */}
                    {isAdmin ? (
                      <div className="hardware-panel flex flex-col gap-3 rounded-[16px] p-4 sm:flex-row sm:items-center sm:justify-between">
                        {editingUnitId === selectedUnit.apartmentId ? (
                          <div className="flex flex-1 items-center gap-2">
                            <input
                              className="h-10 w-36 rounded-[10px] border border-[#d4d1c8] px-3 font-mono text-sm tabular-nums"
                              onChange={(e) => setEditRentValue(e.target.value)}
                              type="number"
                              value={editRentValue}
                            />
                            <TactileButton
                              onClick={() => handleSaveRent(selectedUnit.apartmentId)}
                              size="sm"
                              variant="dark"
                            >
                              Save
                            </TactileButton>
                            <TactileButton
                              onClick={() => setEditingUnitId(null)}
                              size="sm"
                              variant="surface"
                            >
                              Cancel
                            </TactileButton>
                          </div>
                        ) : (
                          <TactileButton
                            onClick={() => {
                              setEditingUnitId(selectedUnit.apartmentId);
                              setEditRentValue(String(selectedUnit.monthlyRent));
                            }}
                            size="sm"
                            variant="surface"
                          >
                            <PencilSimpleIcon size={14} weight="bold" />
                            Update Rent
                          </TactileButton>
                        )}

                        <HoldToConfirmButton
                          duration={1100}
                          onConfirm={() => handleDeleteUnit(selectedUnit.apartmentId)}
                        >
                          <TrashIcon size={14} weight="bold" />
                          Hold to delete
                        </HoldToConfirmButton>
                      </div>
                    ) : (
                      <div className="hardware-recess rounded-[12px] px-4 py-3 font-mono text-[11px] text-[#68665f]">
                        Read-only in User Mode. Switch to Admin Mode to insert, update, or delete units.
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {/* ================= LEASES TAB ================= */}
        {activeTab === "leases" ? (
          <section className="space-y-6">
            <div className="hardware-panel rounded-[18px] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-base tracking-[-0.02em]">
                    Lease Contracts
                  </h2>
                  <p className="mt-0.5 font-mono text-[10px] text-[#68665f] uppercase tracking-[0.1em]">
                    SEQUENCE nextval(&apos;seq_lease_code&apos;) · TRIGGER trg_lease_apartment_status
                  </p>
                </div>
                {isAdmin ? (
                  <TactileButton
                    disabled={availableUnits.length === 0}
                    onClick={() => setShowAddLease((s) => !s)}
                    size="sm"
                    variant="accent"
                  >
                    <PlusIcon size={14} weight="bold" />
                    New Lease
                  </TactileButton>
                ) : null}
              </div>

              {showAddLease && isAdmin ? (
                <form
                  className="mt-5 grid grid-cols-1 gap-3 border-[#e7e4dc] border-t pt-5 sm:grid-cols-3"
                  onSubmit={handleCreateLease}
                >
                  <select
                    className="h-10 rounded-[10px] border border-[#d4d1c8] bg-white px-3 text-sm"
                    onChange={(e) => setLeaseForm({ ...leaseForm, apartmentId: e.target.value })}
                    value={leaseForm.apartmentId || String(availableUnits[0]?.apartmentId ?? "")}
                  >
                    {availableUnits.map((u) => (
                      <option key={u.apartmentId} value={u.apartmentId}>
                        {u.unitCode} — {u.district} (₺{u.monthlyRent.toLocaleString("tr-TR")})
                      </option>
                    ))}
                  </select>
                  <select
                    className="h-10 rounded-[10px] border border-[#d4d1c8] bg-white px-3 text-sm"
                    onChange={(e) => setLeaseForm({ ...leaseForm, tenantId: e.target.value })}
                    value={leaseForm.tenantId}
                  >
                    {tenants.map((t) => (
                      <option key={t.tenantId} value={t.tenantId}>
                        {t.fullName}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      className="h-10 flex-1 rounded-[10px] border border-[#d4d1c8] bg-white px-3 font-mono text-xs"
                      onChange={(e) => setLeaseForm({ ...leaseForm, startDate: e.target.value })}
                      type="date"
                      value={leaseForm.startDate}
                    />
                    <TactileButton size="sm" type="submit" variant="dark">
                      Issue
                    </TactileButton>
                  </div>
                </form>
              ) : null}

              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-[#e7e4dc] border-b font-mono text-[10px] text-[#68665f] uppercase tracking-[0.12em]">
                      <th className="py-2.5 pr-3">Code</th>
                      <th className="py-2.5 pr-3">Unit</th>
                      <th className="py-2.5 pr-3">Tenant</th>
                      <th className="py-2.5 pr-3">Term</th>
                      <th className="py-2.5 pr-3 text-right">Rent</th>
                      <th className="py-2.5 text-right">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0eee8]">
                    {leases.map((l) => {
                      const apt = apartments.find((a) => a.apartmentId === l.apartmentId);
                      const tenant = tenants.find((t) => t.tenantId === l.tenantId);
                      return (
                        <tr key={l.leaseId}>
                          <td className="py-3 pr-3 font-mono font-medium text-xs">
                            {l.leaseCode}
                          </td>
                          <td className="py-3 pr-3 font-medium">
                            {apt?.unitCode ?? `#${l.apartmentId}`}
                          </td>
                          <td className="py-3 pr-3 text-[#4d4b45]">{tenant?.fullName ?? "-"}</td>
                          <td className="py-3 pr-3 font-mono text-xs text-[#68665f] tabular-nums">
                            {l.startDate} → {l.endDate}
                          </td>
                          <td className="py-3 pr-3 text-right font-mono text-xs tabular-nums">
                            ₺{l.monthlyRent.toLocaleString("tr-TR")}
                          </td>
                          <td className="py-3 text-right">
                            {l.isActive && isAdmin ? (
                              <TactileButton
                                onClick={() => handleTerminateLease(l.leaseId)}
                                size="sm"
                                variant="surface"
                              >
                                Close Lease
                              </TactileButton>
                            ) : (
                              <span
                                className={cn(
                                  "rounded-full px-2.5 py-1 font-mono text-[10px] uppercase",
                                  l.isActive
                                    ? "bg-[#e9f5ee] text-[#1f7545]"
                                    : "bg-[#f1efe9] text-[#68665f]",
                                )}
                              >
                                {l.isActive ? "Active" : "Closed"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        ) : null}

        {/* ================= PAYMENTS TAB ================= */}
        {activeTab === "payments" ? (
          <section className="hardware-panel rounded-[18px] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold text-base tracking-[-0.02em]">
                  Rent Payment Ledger
                </h2>
                <p className="mt-0.5 font-mono text-[10px] text-[#68665f] uppercase tracking-[0.1em]">
                  TRIGGER trg_payment_overdue_alert fires when marked OVERDUE
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#faeae8] px-3 py-1 font-mono text-[11px] text-[#9e221b]">
                <WarningCircleIcon size={14} weight="fill" />
                {overduePayments.length} Overdue
              </span>
            </div>

            <div className="mt-5 space-y-2.5">
              {payments.map((p) => {
                const lease = leases.find((l) => l.leaseId === p.leaseId);
                const tenant = tenants.find((t) => t.tenantId === lease?.tenantId);
                return (
                  <div
                    className="flex flex-col gap-3 rounded-[13px] border border-[#e7e4dc] bg-[#fcfbf8] p-4 sm:flex-row sm:items-center sm:justify-between"
                    key={p.paymentId}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-xs">
                          #{String(p.paymentId).padStart(2, "0")} · {lease?.leaseCode ?? "-"}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 font-mono text-[10px] uppercase",
                            p.status === "PAID" && "bg-[#e9f5ee] text-[#1f7545]",
                            p.status === "PENDING" && "bg-[#f2ede2] text-[#7a6128]",
                            p.status === "OVERDUE" && "bg-[#faeae8] text-[#9e221b]",
                          )}
                        >
                          {p.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#68665f]">
                        {tenant?.fullName ?? "-"} · Due {p.dueDate}
                        {p.paidDate ? ` · Paid ${p.paidDate}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono font-semibold text-sm tabular-nums">
                        ₺{p.amount.toLocaleString("tr-TR")}
                      </span>
                      {isAdmin ? (
                        <>
                          {p.status !== "PAID" ? (
                            <TactileButton
                              onClick={() => handlePaymentToggle(p.paymentId, "PAID")}
                              size="sm"
                              variant="dark"
                            >
                              Mark Paid
                            </TactileButton>
                          ) : null}
                          {p.status !== "OVERDUE" ? (
                            <TactileButton
                              onClick={() => handlePaymentToggle(p.paymentId, "OVERDUE")}
                              size="sm"
                              variant="surface"
                            >
                              Flag Overdue
                            </TactileButton>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* ================= SQL LAB TAB (Reqs #6, #9, #10, #11) ================= */}
        {activeTab === "lab" ? (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Req #6: VIEW */}
            <div className="hardware-panel rounded-[18px] p-5 sm:p-6 lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <span className="font-mono text-[10px] text-[#eb4f17] uppercase tracking-[0.12em]">
                    Req #6 · SQL VIEW
                  </span>
                  <h3 className="font-semibold text-base">v_active_lease_overview</h3>
                </div>
                <DatabaseIcon className="text-[#68665f]" size={18} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead>
                    <tr className="border-[#e7e4dc] border-b font-mono text-[10px] text-[#68665f] uppercase">
                      <th className="py-2 pr-3">Lease</th>
                      <th className="py-2 pr-3">Unit</th>
                      <th className="py-2 pr-3">District</th>
                      <th className="py-2 pr-3">Tenant</th>
                      <th className="py-2 pr-3 text-right">Rent</th>
                      <th className="py-2 text-right">Overdue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0eee8] font-mono tabular-nums">
                    {viewRows.map((r) => (
                      <tr key={r.leaseCode}>
                        <td className="py-2 pr-3">{r.leaseCode}</td>
                        <td className="py-2 pr-3">{r.unitCode}</td>
                        <td className="py-2 pr-3 font-sans">{r.district}</td>
                        <td className="py-2 pr-3 font-sans">{r.tenantName}</td>
                        <td className="py-2 pr-3 text-right">₺{r.monthlyRent.toLocaleString("tr-TR")}</td>
                        <td className={cn("py-2 text-right", r.overdueCount > 0 && "text-[#c43028] font-semibold")}>
                          {r.overdueCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Req #9: UNION / INTERSECT / EXCEPT */}
            <div className="hardware-panel rounded-[18px] p-5 sm:p-6">
              <span className="font-mono text-[10px] text-[#eb4f17] uppercase tracking-[0.12em]">
                Req #9 · Set Operators
              </span>
              <div className="mt-2 flex gap-2">
                {(["UNION", "INTERSECT", "EXCEPT"] as const).map((m) => (
                  <TactileButton
                    key={m}
                    onClick={async () => {
                      setSetOpMode(m);
                      const res = await rentdeskApi.runSetOperator(m);
                      setSetOpRows(res.data);
                      setSetOpSql(res.meta?.sqlRef ?? "");
                    }}
                    size="sm"
                    variant={setOpMode === m ? "dark" : "surface"}
                  >
                    {m}
                  </TactileButton>
                ))}
              </div>
              <p className="mt-3 font-mono text-[10px] text-[#68665f]">{setOpSql}</p>
              <div className="mt-3 space-y-1.5">
                {setOpRows.map((r, i) => (
                  <div
                    className="flex items-center justify-between rounded-[9px] bg-[#f8f7f3] px-3 py-2 text-xs"
                    key={`${r.label}-${i}`}
                  >
                    <span className="font-medium">{r.label}</span>
                    <span className="font-mono text-[10px] text-[#68665f]">{r.detail}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Req #10: Aggregate + HAVING */}
            <div className="hardware-panel rounded-[18px] p-5 sm:p-6">
              <span className="font-mono text-[10px] text-[#eb4f17] uppercase tracking-[0.12em]">
                Req #10 · Aggregate + HAVING
              </span>
              <div className="mt-2 flex items-center gap-3">
                <label className="font-mono text-xs text-[#68665f]">
                  HAVING COUNT(*) &gt;=
                </label>
                <input
                  className="h-9 w-16 rounded-[9px] border border-[#d4d1c8] px-2 font-mono text-xs tabular-nums"
                  min={1}
                  onChange={(e) => setMinUnitsHaving(Number(e.target.value))}
                  type="number"
                  value={minUnitsHaving}
                />
                <TactileButton
                  onClick={async () => {
                    const res = await rentdeskApi.getDistrictHaving(minUnitsHaving);
                    setHavingRows(res.data);
                  }}
                  size="sm"
                  variant="dark"
                >
                  Run
                </TactileButton>
              </div>
              <div className="mt-4 space-y-2">
                {havingRows.map((r) => (
                  <div
                    className="flex items-center justify-between rounded-[10px] bg-[#f8f7f3] px-3 py-2.5 font-mono text-xs tabular-nums"
                    key={r.district}
                  >
                    <span className="font-sans font-medium">{r.district}</span>
                    <span>{r.unitCount} units</span>
                    <span>avg ₺{r.avgRent.toLocaleString("tr-TR")}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Req #11 Fn 1: RECORD + CURSOR */}
            <div className="hardware-panel rounded-[18px] p-5 sm:p-6 lg:col-span-2">
              <span className="font-mono text-[10px] text-[#eb4f17] uppercase tracking-[0.12em]">
                Req #11 · Function 1 (RECORD + CURSOR)
              </span>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <span className="font-semibold text-sm">fn_calculate_overdue_summary</span>
                <input
                  className="h-9 w-20 rounded-[9px] border border-[#d4d1c8] px-2 font-mono text-xs tabular-nums"
                  onChange={(e) => setLateFeeRate(Number(e.target.value))}
                  type="number"
                  value={lateFeeRate}
                />
                <span className="font-mono text-xs text-[#68665f]">% late fee</span>
                <TactileButton
                  onClick={async () => {
                    const res = await rentdeskApi.fnOverdueSummary(lateFeeRate);
                    setOverdueRows(res.data);
                    pushNotices(res.notices);
                  }}
                  size="sm"
                  variant="accent"
                >
                  Execute Cursor
                </TactileButton>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {overdueRows.map((r) => (
                  <div className="hardware-recess rounded-[12px] p-3.5" key={r.unitCode}>
                    <p className="font-semibold text-sm">{r.tenantName}</p>
                    <p className="font-mono text-[11px] text-[#68665f]">
                      {r.unitCode} · {r.overduePayments} overdue
                    </p>
                    <p className="mt-2 font-mono font-semibold text-sm tabular-nums">
                      ₺{r.totalOwed.toLocaleString("tr-TR")}
                      <span className="ml-2 text-[#c43028] text-xs">
                        +₺{r.lateFee.toLocaleString("tr-TR")} fee
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Req #11 Fn 2: Budget Search */}
            <div className="hardware-panel rounded-[18px] p-5 sm:p-6">
              <span className="font-mono text-[10px] text-[#eb4f17] uppercase tracking-[0.12em]">
                Req #11 · Function 2
              </span>
              <h3 className="mt-1 font-semibold text-sm">fn_search_apartments_by_budget</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                <select
                  className="h-9 rounded-[9px] border border-[#d4d1c8] px-2.5 text-xs"
                  onChange={(e) => setBudgetDistrict(e.target.value)}
                  value={budgetDistrict}
                >
                  {districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  className="h-9 w-28 rounded-[9px] border border-[#d4d1c8] px-2.5 font-mono text-xs tabular-nums"
                  onChange={(e) => setBudgetMax(Number(e.target.value))}
                  type="number"
                  value={budgetMax}
                />
                <TactileButton
                  onClick={async () => {
                    const res = await rentdeskApi.fnBudgetSearch(budgetMax, budgetDistrict);
                    setBudgetRows(res.data);
                  }}
                  size="sm"
                  variant="dark"
                >
                  Query
                </TactileButton>
              </div>
              <div className="mt-3 space-y-1.5">
                {budgetRows.map((u) => (
                  <div
                    className="flex justify-between rounded-[9px] bg-[#f8f7f3] px-3 py-2 text-xs"
                    key={u.apartmentId}
                  >
                    <span>
                      <strong>{u.unitCode}</strong> · {u.district}
                    </span>
                    <span className="font-mono tabular-nums">
                      ₺{u.monthlyRent.toLocaleString("tr-TR")}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Req #11 Fn 3: Tenant Score */}
            <div className="hardware-panel rounded-[18px] p-5 sm:p-6">
              <span className="font-mono text-[10px] text-[#eb4f17] uppercase tracking-[0.12em]">
                Req #11 · Function 3
              </span>
              <h3 className="mt-1 font-semibold text-sm">fn_tenant_payment_score</h3>
              <div className="mt-3 flex gap-2">
                <select
                  className="h-9 flex-1 rounded-[9px] border border-[#d4d1c8] px-2.5 text-xs"
                  onChange={(e) => setScoreTenantId(Number(e.target.value))}
                  value={scoreTenantId}
                >
                  {tenants.map((t) => (
                    <option key={t.tenantId} value={t.tenantId}>
                      {t.fullName}
                    </option>
                  ))}
                </select>
                <TactileButton
                  onClick={async () => {
                    const res = await rentdeskApi.fnTenantPaymentScore(scoreTenantId);
                    setScoreResult(res.data);
                  }}
                  size="sm"
                  variant="dark"
                >
                  Score
                </TactileButton>
              </div>
              {scoreResult ? (
                <div className="hardware-recess mt-4 flex items-center justify-between rounded-[12px] p-4">
                  <div>
                    <p className="font-semibold text-sm">{scoreResult.tenantName}</p>
                    <p className="font-mono text-[11px] text-[#68665f]">
                      {scoreResult.paidCount} paid · {scoreResult.overdueCount} overdue
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-semibold text-2xl tabular-nums">
                      {scoreResult.score}
                    </p>
                    <p className="font-mono text-[10px] text-[#eb4f17] uppercase">
                      {scoreResult.tier}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}
      </main>

      {/* Mobile Bottom Tactile Navigation Dock */}
      <nav className="fixed right-0 bottom-0 left-0 z-30 border-[#d4d1c8] border-t bg-[#f3f2ee]/94 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1.5">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                className={cn(
                  "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[12px] border text-[10px] font-medium transition-all",
                  active
                    ? "border-[#cfccc2] bg-white text-[#181816] shadow-sm"
                    : "border-transparent text-[#68665f]",
                )}
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                type="button"
              >
                <Icon
                  className={active ? "text-[#eb4f17]" : undefined}
                  size={18}
                  weight={active ? "fill" : "regular"}
                />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}