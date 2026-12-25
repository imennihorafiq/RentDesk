import { BlueprintIcon, ChartBarIcon } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { cn } from "@/helpers/classname-helper";
import type { Apartment } from "@/types/rentdesk";

type DiagramMode = "blueprint" | "rooms";

const STATUS_META: Record<
  Apartment["status"],
  { color: string; label: string }
> = {
  AVAILABLE: { color: "#eb4f17", label: "Müsait" },
  OCCUPIED: { color: "#24844f", label: "Dolu" },
  MAINTENANCE: { color: "#c07410", label: "Bakımda" },
};

// Draws miniature architectural room partitions inside each block
function RoomCells({
  x,
  y,
  w,
  h,
  rooms,
  color,
  selected,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  rooms: number;
  color: string;
  selected: boolean;
}) {
  const clampedRooms = Math.max(1, Math.min(6, rooms));
  const cols = clampedRooms <= 2 ? clampedRooms : clampedRooms <= 4 ? 2 : 3;
  const rows = Math.ceil(clampedRooms / cols);
  const gap = 2;
  const cellW = (w - gap * (cols + 1)) / cols;
  const cellH = (h - gap * (rows + 1)) / rows;

  const cells = [];
  for (let i = 0; i < clampedRooms; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    cells.push(
      <rect
        fill={selected ? "rgb(255 255 255 / 88%)" : `${color}28`}
        height={Math.max(2, cellH)}
        key={i}
        rx={1.5}
        width={Math.max(2, cellW)}
        x={x + gap + col * (cellW + gap)}
        y={y + gap + row * (cellH + gap)}
      />,
    );
  }
  return <>{cells}</>;
}

export function PropertyDiagram({
  apartments,
  selectedUnitId,
  onSelectUnit,
}: {
  apartments: Apartment[];
  selectedUnitId: number | null;
  onSelectUnit: (apartmentId: number) => void;
}) {
  const [mode, setMode] = useState<DiagramMode>("blueprint");

  const stats = useMemo(() => {
    if (apartments.length === 0) {
      return { minArea: 40, maxArea: 160, minFloor: 0, maxFloor: 10 };
    }
    const areas = apartments.map((a) => a.areaSqm);
    const floors = apartments.map((a) => a.floor);
    const rawMinArea = Math.min(...areas);
    const rawMaxArea = Math.max(...areas);
    const rawMinFloor = Math.min(...floors);
    const rawMaxFloor = Math.max(...floors);

    return {
      minArea: Math.max(0, Math.floor((rawMinArea - 15) / 10) * 10),
      maxArea: Math.ceil((rawMaxArea + 15) / 10) * 10,
      minFloor: Math.max(0, rawMinFloor - 1),
      maxFloor: rawMaxFloor + 1,
    };
  }, [apartments]);

  const roomGroups = useMemo(() => {
    const map = new Map<number, Apartment[]>();
    for (const apt of apartments) {
      const list = map.get(apt.rooms) ?? [];
      list.push(apt);
      map.set(apt.rooms, list);
    }
    return [...map.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([rooms, list]) => {
        const avgArea = Math.round(
          list.reduce((s, x) => s + x.areaSqm, 0) / list.length,
        );
        const minFl = Math.min(...list.map((x) => x.floor));
        const maxFl = Math.max(...list.map((x) => x.floor));
        return { rooms, list, avgArea, minFl, maxFl };
      });
  }, [apartments]);

  const selectedApt = useMemo(
    () => apartments.find((a) => a.apartmentId === selectedUnitId) ?? apartments[0] ?? null,
    [apartments, selectedUnitId],
  );

  // Blueprint SVG layout constants
  const W = 680;
  const H = 300;
  const pad = { top: 26, right: 32, bottom: 42, left: 54 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const areaSpan = Math.max(10, stats.maxArea - stats.minArea);
  const floorSpan = Math.max(2, stats.maxFloor - stats.minFloor);

  const scaleX = (area: number) =>
    pad.left + ((area - stats.minArea) / areaSpan) * plotW;
  const scaleY = (floor: number) =>
    pad.top + plotH - ((floor - stats.minFloor) / floorSpan) * plotH;

  const xTicks = 5;
  const yTickStep = Math.max(1, Math.ceil(floorSpan / 5));
  const yTicks: number[] = [];
  for (let f = stats.minFloor; f <= stats.maxFloor; f += yTickStep) {
    yTicks.push(f);
  }
  if (yTicks[yTicks.length - 1] !== stats.maxFloor) {
    yTicks.push(stats.maxFloor);
  }

  // Render selected unit last so its highlight & label always sit cleanly on top
  const orderedUnits = useMemo(() => {
    const others = apartments.filter((a) => a.apartmentId !== selectedApt?.apartmentId);
    return selectedApt ? [...others, selectedApt] : others;
  }, [apartments, selectedApt]);

  const maxRoomGroupCount = Math.max(1, ...roomGroups.map((g) => g.list.length));

  return (
    <div className="hardware-panel rounded-[18px] p-4 sm:p-6">
      {/* Header + Mode Switch */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] text-[#eb4f17] uppercase tracking-[0.14em]">
            Mimari Dağılım Diyagramı
          </p>
          <h3 className="mt-0.5 font-semibold text-base tracking-[-0.02em]">
            Kat, Alan (m²) ve Oda Sayısı
          </h3>
        </div>

        <div className="flex items-center gap-1 rounded-[11px] border border-[#d5d2c9] bg-[#e9e7e0] p-1">
          <button
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] px-2.5 font-medium text-xs transition-all",
              mode === "blueprint"
                ? "bg-white text-[#181816] shadow-xs"
                : "text-[#68665f] hover:text-[#181816]",
            )}
            onClick={() => setMode("blueprint")}
            type="button"
          >
            <BlueprintIcon size={14} weight={mode === "blueprint" ? "fill" : "regular"} />
            Bina Kesiti
          </button>
          <button
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] px-2.5 font-medium text-xs transition-all",
              mode === "rooms"
                ? "bg-white text-[#181816] shadow-xs"
                : "text-[#68665f] hover:text-[#181816]",
            )}
            onClick={() => setMode("rooms")}
            type="button"
          >
            <ChartBarIcon size={14} weight={mode === "rooms" ? "fill" : "regular"} />
            Oda Dağılımı
          </button>
        </div>
      </div>

      {apartments.length === 0 ? (
        <div className="hardware-recess rounded-[12px] p-8 text-center font-mono text-xs text-[#68665f]">
          Diyagram için görüntülenecek daire bulunamadı.
        </div>
      ) : mode === "blueprint" ? (
        <>
          <div className="hardware-recess overflow-x-auto rounded-[14px] p-2 sm:p-3">
            <svg
              aria-label="Dairelerin kat, alan ve oda sayısına göre dağılım diyagramı"
              className="h-auto w-full min-w-[520px] select-none"
              viewBox={`0 0 ${W} ${H}`}
            >
              {/* Subtle drafting grid */}
              {yTicks.map((f) => {
                const y = scaleY(f);
                return (
                  <g key={`y-${f}`}>
                    <line
                      stroke="#d0cfc6"
                      strokeDasharray="3 4"
                      strokeWidth="1"
                      x1={pad.left}
                      x2={W - pad.right}
                      y1={y}
                      y2={y}
                    />
                    <text
                      fill="#68665f"
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize="10"
                      textAnchor="end"
                      x={pad.left - 10}
                      y={y + 3.5}
                    >
                      {f}.K
                    </text>
                  </g>
                );
              })}

              {Array.from({ length: xTicks + 1 }, (_, i) => {
                const val = Math.round(stats.minArea + (areaSpan / xTicks) * i);
                const x = scaleX(val);
                return (
                  <g key={`x-${val}`}>
                    <line
                      stroke="#d8d7cf"
                      strokeDasharray="2 5"
                      strokeWidth="1"
                      x1={x}
                      x2={x}
                      y1={pad.top}
                      y2={H - pad.bottom}
                    />
                    <text
                      fill="#68665f"
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize="10"
                      textAnchor="middle"
                      x={x}
                      y={H - pad.bottom + 18}
                    >
                      {val} m²
                    </text>
                  </g>
                );
              })}

              {/* Axes */}
              <line
                stroke="#9e9b90"
                strokeWidth="1.2"
                x1={pad.left}
                x2={pad.left}
                y1={pad.top}
                y2={H - pad.bottom}
              />
              <line
                stroke="#9e9b90"
                strokeWidth="1.2"
                x1={pad.left}
                x2={W - pad.right}
                y1={H - pad.bottom}
                y2={H - pad.bottom}
              />

              {/* Axis captions */}
              <text
                fill="#55534d"
                fontFamily="IBM Plex Mono, monospace"
                fontSize="9.5"
                textAnchor="middle"
                x={pad.left + plotW / 2}
                y={H - 6}
              >
                DAİRE ALANI (m²)
              </text>
              <text
                fill="#55534d"
                fontFamily="IBM Plex Mono, monospace"
                fontSize="9.5"
                textAnchor="middle"
                transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
                x={14}
                y={pad.top + plotH / 2}
              >
                KAT SEVİYESİ
              </text>

              {/* Crosshair drafting lines for the selected unit */}
              {selectedApt ? (
                <g pointerEvents="none">
                  <line
                    stroke="#eb4f17"
                    strokeDasharray="4 3"
                    strokeOpacity="0.55"
                    strokeWidth="1"
                    x1={pad.left}
                    x2={scaleX(selectedApt.areaSqm)}
                    y1={scaleY(selectedApt.floor)}
                    y2={scaleY(selectedApt.floor)}
                  />
                  <line
                    stroke="#eb4f17"
                    strokeDasharray="4 3"
                    strokeOpacity="0.55"
                    strokeWidth="1"
                    x1={scaleX(selectedApt.areaSqm)}
                    x2={scaleX(selectedApt.areaSqm)}
                    y1={scaleY(selectedApt.floor)}
                    y2={H - pad.bottom}
                  />
                </g>
              ) : null}

              {/* Apartment Blocks */}
              {orderedUnits.map((apt) => {
                const isSelected = apt.apartmentId === selectedApt?.apartmentId;
                const cx = scaleX(apt.areaSqm);
                const cy = scaleY(apt.floor);
                const meta = STATUS_META[apt.status];
                // Block size scales cleanly with room count
                const bw = 20 + Math.min(apt.rooms, 5) * 6;
                const bh = 18 + Math.min(apt.rooms, 5) * 2.5;
                const bx = cx - bw / 2;
                const by = cy - bh / 2;
                const labelY = by < pad.top + 16 ? by + bh + 12 : by - 6;

                return (
                  <g
                    className="cursor-pointer"
                    key={apt.apartmentId}
                    onClick={() => onSelectUnit(apt.apartmentId)}
                  >
                    <title>
                      {`${apt.unitCode} · ${apt.district} · ${apt.rooms} oda · ${apt.areaSqm} m² · ${apt.floor}. kat`}
                    </title>
                    <rect
                      fill={isSelected ? meta.color : "#ffffff"}
                      height={bh}
                      rx={5}
                      stroke={isSelected ? "#181816" : meta.color}
                      strokeWidth={isSelected ? 2 : 1.5}
                      width={bw}
                      x={bx}
                      y={by}
                    />
                    <RoomCells
                      color={meta.color}
                      h={bh - 2}
                      rooms={apt.rooms}
                      selected={isSelected}
                      w={bw - 2}
                      x={bx + 1}
                      y={by + 1}
                    />
                    {isSelected ? (
                      <g pointerEvents="none">
                        <rect
                          fill="#181816"
                          height={15}
                          rx={4}
                          width={52}
                          x={cx - 26}
                          y={labelY - 11}
                        />
                        <text
                          fill="#ffffff"
                          fontFamily="IBM Plex Mono, monospace"
                          fontSize="9.5"
                          fontWeight="600"
                          textAnchor="middle"
                          x={cx}
                          y={labelY}
                        >
                          {apt.unitCode}
                        </text>
                      </g>
                    ) : null}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Legend + Active Readout */}
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-[#68665f]">
              {(["AVAILABLE", "OCCUPIED", "MAINTENANCE"] as const).map((st) => (
                <span className="inline-flex items-center gap-1.5" key={st}>
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: STATUS_META[st].color }}
                  />
                  {STATUS_META[st].label}
                </span>
              ))}
              <span className="opacity-50">|</span>
              <span>Blok bölmesi = Oda sayısı</span>
            </div>

            {selectedApt ? (
              <div className="rounded-[9px] border border-[#dddbd3] bg-[#faf9f6] px-3 py-1.5 font-mono text-[11px] tabular-nums">
                <strong>{selectedApt.unitCode}</strong> · {selectedApt.rooms} oda ·{" "}
                {selectedApt.areaSqm} m² · {selectedApt.floor}. kat
              </div>
            ) : null}
          </div>
        </>
      ) : (
        /* Room Count Breakdown View */
        <div className="space-y-3">
          {roomGroups.map((group) => {
            const pct = Math.round((group.list.length / maxRoomGroupCount) * 100);
            return (
              <div
                className="rounded-[13px] border border-[#e7e4dc] bg-[#fcfbf8] p-3.5"
                key={group.rooms}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="rounded-[7px] bg-[#181816] px-2 py-0.5 font-mono font-semibold text-[11px] text-white">
                      {group.rooms} Oda
                    </span>
                    <span className="font-mono text-[#68665f] tabular-nums">
                      {group.list.length} daire · ort. {group.avgArea} m² ·{" "}
                      {group.minFl === group.maxFl
                        ? `${group.minFl}. kat`
                        : `${group.minFl}–${group.maxFl}. kat`}
                    </span>
                  </div>
                </div>

                {/* Recessed analog meter bar */}
                <div className="hardware-recess mt-2.5 h-3 w-full overflow-hidden rounded-full">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#eb4f17] to-[#ff723a] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Clickable unit chips */}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {group.list.map((u) => {
                    const active = u.apartmentId === selectedApt?.apartmentId;
                    return (
                      <button
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border px-2 py-1 font-mono text-[10px] transition-colors",
                          active
                            ? "border-[#181816] bg-[#181816] text-white"
                            : "border-[#d8d5cc] bg-white text-[#181816] hover:border-[#eb4f17]",
                        )}
                        key={u.apartmentId}
                        onClick={() => onSelectUnit(u.apartmentId)}
                        type="button"
                      >
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: STATUS_META[u.status].color }}
                        />
                        {u.unitCode} · {u.areaSqm}m² · {u.floor}.K
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}