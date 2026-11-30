import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { ExportLinks } from "@/components/class-report";
import { selectClass } from "@/components/form-dialog";
import { GenerateSessionsButton } from "@/components/generate-sessions-button";
import { ManualScheduler } from "@/components/manual-scheduler";
import { MonthView, TIMETABLE_ONLY_LABEL, TeacherLegend, type TimetableSession, WeekView, leadTeacherId } from "@/components/timetable";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/link-button";
import { TIMETABLE_ONLY_SHADE, teacherShade } from "@/domain/timetable-colors";
import { addDays, addMonths, endOfMonth, startOfMonth, startOfWeek } from "@/lib/dates";
import { formatDate, todayIso } from "@/lib/format";
import { paramDate, paramId, paramText } from "@/lib/search-params";
import type { Actor } from "@/server/guard";
import { listRooms, listTeachers, listTimeSlotsForGrid } from "@/server/services/catalog";
import { listClasses } from "@/server/services/classes";
import { listSessions } from "@/server/services/sessions";

type Params = Record<string, string | string[] | undefined>;

/**
 * Thời khóa biểu dùng chung. `manage` = trang quản lý (có bộ lọc GV/lớp/phòng); không thì là lịch cá nhân.
 * Phạm vi buổi học do service `listSessions` quyết định, không phụ thuộc tham số trên URL.
 */
export async function TimetablePage({
  actor,
  params,
  basePath,
  title,
  sessionHref,
  manage = false,
  canAdd = false,
}: {
  /** Trang quản lý Thời khóa biểu (menu được phân quyền), có bộ lọc. */
  manage?: boolean;
  /** Được xếp tay buổi học (quyền Thêm của menu Thời khóa biểu). */
  canAdd?: boolean;
  actor: Actor;
  params: Params;
  basePath: string;
  title: string;
  sessionHref: (session: TimetableSession) => string | undefined;
}) {
  const admin = manage;
  const today = todayIso();
  const view = paramText(params.view) === "month" ? "month" : "week";
  const date = paramDate(params.date, today);
  const filters = admin
    ? { teacherId: paramId(params.teacherId) ?? "", classId: paramId(params.classId) ?? "", roomId: paramId(params.roomId) ?? "" }
    : { teacherId: "", classId: "", roomId: "" };

  const range =
    view === "week"
      ? { from: startOfWeek(date), to: addDays(startOfWeek(date), 6) }
      : { from: startOfWeek(startOfMonth(date)), to: addDays(startOfWeek(endOfMonth(date)), 6) };

  const [sessions, slots, teacherList, options] = await Promise.all([
    // Thời khóa biểu là nơi duy nhất hiện lớp "chỉ hiển thị trên Thời khóa biểu" (vd. cho mượn phòng).
    listSessions(actor, { ...range, ...filters, personal: !admin, includeTimetableOnly: true }),
    listTimeSlotsForGrid(),
    listTeachers(actor),
    admin ? Promise.all([listClasses(actor, { includeTimetableOnly: true }), listRooms(actor)]) : null,
  ]);

  // Màu theo giáo viên: giáo viên đang dạy xếp theo mã, mỗi người một màu (ba tông thương hiệu, quay vòng thì đậm dần).
  const activeTeachers = teacherList.filter((t) => t.status === "active");
  const shadeByTeacher = new Map(activeTeachers.map((t, index) => [t.id, teacherShade(index, activeTeachers.length)]));
  // Lớp chỉ xem lịch có màu xám riêng, không dùng màu của giáo viên.
  const shadeOf = (s: TimetableSession) => (s.timetableOnly ? TIMETABLE_ONLY_SHADE : shadeByTeacher.get(leadTeacherId(s) ?? ""));
  const shown = sessions.filter((s) => s.status !== "cancelled");
  const shownTeachers = new Set(shown.filter((s) => !s.timetableOnly).map(leadTeacherId));
  const legend = [
    ...activeTeachers
      .filter((t) => shownTeachers.has(t.id))
      .map((t) => ({ id: t.id, name: t.shortName || t.fullName, shade: shadeByTeacher.get(t.id)! })),
    ...(shown.some((s) => s.timetableOnly) ? [{ id: "timetable-only", name: TIMETABLE_ONLY_LABEL, shade: TIMETABLE_ONLY_SHADE }] : []),
  ];
  const href = (next: { view?: string; date?: string }) => {
    const query = new URLSearchParams({ view: next.view ?? view, date: next.date ?? date });
    for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
    return `${basePath}?${query}`;
  };
  const step = (dir: 1 | -1) => (view === "week" ? addDays(date, 7 * dir) : addMonths(date, dir));
  const heading =
    view === "week"
      ? `${formatDate(range.from)} – ${formatDate(addDays(range.from, 6))}`
      : `Tháng ${Number(date.slice(5, 7))}/${date.slice(0, 4)}`;

  return (
    <div className="timetable-page">
      {/* Từ 1024px phần đầu gom còn hai hàng để cả lưới vừa một màn hình (xem utility timetable-page). */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-4 lg:flex lg:gap-3">
        <h1 className="text-xl font-semibold sm:text-2xl lg:-order-2 lg:mr-auto lg:shrink-0 lg:text-xl">{title}</h1>
        <div className="flex glass-solid rounded-full border p-1 text-sm">
          {(["week", "month"] as const).map((v) => (
            <Link
              key={v}
              href={href({ view: v })}
              aria-current={view === v ? "page" : undefined}
              className={`rounded-full px-4 py-1.5 transition-colors ${view === v ? "bg-brand-teal font-semibold text-foreground shadow-sm" : "hover:bg-muted"}`}
            >
              {v === "week" ? "Tuần" : "Tháng"}
            </Link>
          ))}
        </div>

        {options && (
          <form className="col-span-2 grid gap-2 sm:grid-cols-4 lg:-order-1 lg:min-w-0 lg:flex-1 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
            <input type="hidden" name="view" value={view} />
            <input type="hidden" name="date" value={date} />
            <select name="teacherId" defaultValue={filters.teacherId} aria-label="Lọc theo giáo viên" className={selectClass}>
              <option value="">Tất cả giáo viên</option>
              {teacherList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </select>
            <select name="classId" defaultValue={filters.classId} aria-label="Lọc theo lớp" className={selectClass}>
              <option value="">Tất cả lớp</option>
              {options[0].map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} – {c.name}
                </option>
              ))}
            </select>
            <select name="roomId" defaultValue={filters.roomId} aria-label="Lọc theo phòng" className={selectClass}>
              <option value="">Tất cả phòng</option>
              {options[1].map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <Button type="submit" variant="outline" className="h-11 lg:px-6">
              Lọc
            </Button>
          </form>
        )}
      </div>

      <div className="grid gap-4 lg:flex lg:items-center lg:gap-x-4">
        <div className="flex items-center justify-between gap-2 lg:shrink-0">
          <LinkButton variant="outline" size="icon-lg" aria-label="Trước" href={href({ date: step(-1) })}>
            <ChevronLeftIcon />
          </LinkButton>
          <div className="flex min-w-0 flex-col items-center text-sm">
            <span className="font-medium">{heading}</span>
            <Link href={href({ date: today })} className="text-muted-foreground underline-offset-2 hover:underline">
              Hôm nay
            </Link>
          </div>
          <LinkButton variant="outline" size="icon-lg" aria-label="Sau" href={href({ date: step(1) })}>
            <ChevronRightIcon />
          </LinkButton>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 lg:order-1 lg:ml-auto lg:shrink-0">
          <ExportLinks
            label="Xuất khoảng đang xem"
            baseHref={`/api/export/timetable?${new URLSearchParams({ from: range.from, to: range.to, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) })}`}
          />
          {/* Buổi học sinh theo từng tuần: bổ sung buổi tuần sau cho mọi lớp đang mở theo lịch mẫu, rồi mở tuần đó. */}
          {options && canAdd && <GenerateSessionsButton />}
        </div>

        <TeacherLegend entries={legend} />
      </div>

      {view === "week" ? (
        options && canAdd ? (
          <ManualScheduler
            defaults={filters}
            options={{
              slots: slots.map((s) => ({ value: s.id, label: `${s.name} (${s.defaultStart.slice(0, 5)}–${s.defaultEnd.slice(0, 5)})` })),
              classes: options[0].filter((c) => c.status === "open").map((c) => ({ value: c.id, label: `${c.code} – ${c.name}` })),
              teachers: activeTeachers.map((t) => ({ value: t.id, label: `${t.code} – ${t.fullName}` })),
              rooms: options[1].map((r) => ({ value: r.id, label: `${r.name} (${r.capacity} chỗ)` })),
            }}
          >
            <p className="text-sm text-muted-foreground lg:hidden">Bấm dấu + ở một ô để xếp tay một buổi học vào ngày và ca đó.</p>
            <WeekView sessions={sessions} date={date} slots={slots} hrefOf={sessionHref} today={today} shadeOf={shadeOf} />
          </ManualScheduler>
        ) : (
          <WeekView sessions={sessions} date={date} slots={slots} hrefOf={sessionHref} today={today} shadeOf={shadeOf} />
        )
      ) : (
        <MonthView sessions={sessions} date={date} dayHref={(day) => href({ view: "week", date: day })} today={today} shadeOf={shadeOf} />
      )}
    </div>
  );
}
