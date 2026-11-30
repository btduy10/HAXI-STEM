import { CheckIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, CSSProperties } from "react";
import { AddSessionButton } from "@/components/manual-scheduler";
import { Badge } from "@/components/ui/badge";
import { type ShiftTone, shiftTone } from "@/domain/time-slots";
import { WEEKDAY_LABELS, WEEKDAY_SHORT, addDays, eachDay, endOfMonth, isoWeekday, startOfMonth, startOfWeek } from "@/lib/dates";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export type TimetableSession = {
  id: string;
  classCode: string;
  className: string;
  date: string;
  originalDate: string | null;
  startTime: string;
  endTime: string;
  timeSlotId: string | null;
  roomName: string | null;
  /** Giáo viên chính và giáo viên dạy thay: dùng để tô màu ô theo người thực dạy. */
  teacherId?: string | null;
  substituteTeacherId?: string | null;
  teacherName: string | null;
  substituteName: string | null;
  assistantName: string | null;
  /** Tên viết tắt của giáo viên (menu Giáo viên); có thì Thời khóa biểu hiện tên này thay họ tên cho gọn. */
  teacherShortName?: string | null;
  substituteShortName?: string | null;
  assistantShortName?: string | null;
  kind: "regular" | "makeup";
  status: "planned" | "done" | "cancelled";
  attendanceCount: number;
  /** Buổi của lớp chỉ hiển thị trên Thời khóa biểu (vd. cho mượn phòng): không điểm danh, không tính quá hạn. */
  timetableOnly?: boolean;
};

/** Không trả địa chỉ thì ô chỉ để xem, không bấm vào được. */
type HrefOf = (session: TimetableSession) => string | undefined;
/** Màu nền của một buổi (theo giáo viên thực dạy). Không có thì ô giữ nền trắng. */
type ShadeOf = (session: TimetableSession) => string | undefined;

/** Người thực dạy của buổi: giáo viên dạy thay nếu có, không thì giáo viên chính. */
export const leadTeacherId = (s: TimetableSession) => s.substituteTeacherId ?? s.teacherId ?? null;

// Ô có màu: đặt màu vào mặt kính và giảm lớp bóng sáng để độ đậm của màu không bị phai.
const shadeStyle = (shade: string | undefined, sheen: number): CSSProperties | undefined =>
  shade ? ({ "--glass-bg": shade, "--glass-sheen": sheen } as CSSProperties) : undefined;

/** Dấu tick "đã điểm danh" ở góc ô buổi học (nền ô đã dành cho màu của giáo viên). */
function DoneTick({ className }: { className?: string }) {
  return (
    <span className={cn("flex size-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white", className)}>
      <CheckIcon aria-hidden className="size-2.5" strokeWidth={3.5} />
      <span className="sr-only">Đã điểm danh</span>
    </span>
  );
}

export const TIMETABLE_ONLY_LABEL = "Chỉ xem lịch";

/** Ô buổi học: là liên kết khi có địa chỉ, không thì chỉ để xem. */
function Tile({ href, ...rest }: { href?: string } & Omit<ComponentProps<"a">, "href">) {
  return href ? <Link href={href} {...rest} /> : <div {...(rest as ComponentProps<"div">)} />;
}

/** Chú giải màu: mỗi giáo viên một màu. */
export function TeacherLegend({ entries }: { entries: { id: string; name: string; shade: string }[] }) {
  if (entries.length === 0) return null;
  const swatch = "size-3.5 shrink-0 rounded-full border border-foreground/25";
  return (
    <ul aria-label="Chú giải màu theo giáo viên" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      {entries.map((entry) => (
        <li key={entry.id} data-legend={entry.id} className="flex items-center gap-1.5">
          <span aria-hidden className={swatch} style={{ backgroundColor: entry.shade }} />
          {entry.name}
        </li>
      ))}
    </ul>
  );
}

const STATUS_LABEL = { planned: "Chưa điểm danh", done: "Đã điểm danh", cancelled: "Đã hủy" } as const;
const statusLabel = (s: TimetableSession) => (s.timetableOnly && s.status !== "cancelled" ? TIMETABLE_ONLY_LABEL : STATUS_LABEL[s.status]);

// Tên giáo viên hiển thị trên Thời khóa biểu: tên viết tắt nếu có, không thì họ tên.
const teacherOf = (s: TimetableSession) => s.teacherShortName || s.teacherName;
const substituteOf = (s: TimetableSession) => s.substituteShortName || s.substituteName;
const assistantOf = (s: TimetableSession) => s.assistantShortName || s.assistantName;

// Nền theo ca (Sáng → Chiều → Tối đậm dần) của các hàng trong lưới tuần.
const TONE_ROW = ["bg-shift-1", "bg-shift-2", "bg-shift-3"] as const;

export function SessionBadges({ session, today }: { session: TimetableSession; today: string }) {
  return (
    <>
      {session.timetableOnly && <Badge variant="outline">{TIMETABLE_ONLY_LABEL}</Badge>}
      {session.kind === "makeup" && <Badge variant="outline">Học bù</Badge>}
      {session.substituteName && <Badge variant="outline">Dạy thay</Badge>}
      {session.originalDate && <Badge variant="outline">Dời từ {formatDate(session.originalDate).slice(0, 5)}</Badge>}
      {session.status === "cancelled" && <Badge variant="destructive">Đã hủy</Badge>}
      {session.status === "done" && <Badge variant="secondary">Đã điểm danh</Badge>}
      {session.status === "planned" && session.date < today && !session.timetableOnly && <Badge variant="destructive">Quá hạn</Badge>}
    </>
  );
}

/** Thẻ buổi học đầy đủ, dùng cho danh sách theo ngày (di động) và các bảng tổng hợp. */
export function SessionCard({
  session,
  href,
  today,
  tone,
  shade,
}: {
  session: TimetableSession;
  href?: string;
  today: string;
  /** Bậc theo ca của buổi (Thời khóa biểu theo ngày), ghi vào data-tone. */
  tone?: ShiftTone;
  /** Màu nền theo giáo viên; bỏ trống thì thẻ giữ nền sáng. */
  shade?: string;
}) {
  return (
    <Tile
      href={href}
      data-tone={tone}
      data-teacher={leadTeacherId(session) ?? undefined}
      data-timetable-only={session.timetableOnly || undefined}
      // Buổi đã hủy để phẳng, không màu, không bóng, cho lùi về sau.
      style={session.status === "cancelled" ? undefined : shadeStyle(shade, 0.3)}
      className={cn(
        "block rounded-lg border p-3 text-sm",
        session.status === "cancelled" ? "opacity-60 hover:bg-muted" : "glass-chip glass-lift",
        shade && session.status !== "cancelled" && "[&_p]:text-foreground/80",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold tabular-nums">
          {formatTime(session.startTime)}–{formatTime(session.endTime)}
        </span>
        <span className={cn("font-medium", session.status === "cancelled" && "line-through")}>{session.classCode}</span>
        <SessionBadges session={session} today={today} />
      </div>
      <p className="mt-1 text-muted-foreground">
        {session.className}
        {session.roomName && ` · ${session.roomName}`}
      </p>
      <p className="text-muted-foreground">
        GV: {session.substituteName ? `${substituteOf(session)} (thay ${teacherOf(session) ?? "?"})` : (teacherOf(session) ?? "Chưa phân công")}
        {session.assistantName && ` · Trợ giảng: ${assistantOf(session)}`}
      </p>
    </Tile>
  );
}

function SessionChip({ session, href, shade }: { session: TimetableSession; href?: string; shade?: string }) {
  return (
    <Tile
      href={href}
      title={`${session.className} · ${statusLabel(session)}`}
      data-teacher={leadTeacherId(session) ?? undefined}
      data-timetable-only={session.timetableOnly || undefined}
      style={session.status === "cancelled" ? undefined : shadeStyle(shade, 0.3)}
      className={cn(
        "relative block min-w-0 overflow-hidden rounded-md border px-[0.5em] py-[0.3em] leading-tight",
        session.status === "cancelled" ? "text-muted-foreground line-through hover:bg-muted" : "glass-chip glass-lift",
        session.kind === "makeup" && "border-dashed",
      )}
    >
      {session.status === "done" && <DoneTick className="absolute top-0.5 right-0.5 size-[1.15em]" />}
      <span className={cn("block truncate", session.status === "done" && "pr-[1.3em]")}>
        <span className="font-medium tabular-nums">{formatTime(session.startTime)}</span> {session.classCode}
      </span>
      <span className={cn("block truncate", shade && session.status !== "cancelled" ? "text-foreground/80" : "text-muted-foreground")}>
        {substituteOf(session) ?? teacherOf(session) ?? "—"}
        {session.assistantName && ` + ${assistantOf(session)}`}
        {session.roomName && ` · ${session.roomName}`}
      </span>
    </Tile>
  );
}

// Chiều cao (em) của các phần trong lưới, dùng để tính cỡ chữ cho lưới vừa màn hình (utility timetable-fit).
const FIT = { head: 2.7, row: 3.6, chip: 3.4, gap: 0.3, cell: 0.6 };
/** Chiều cao một hàng của lưới tuần theo số buổi ở ô đông nhất. */
const rowUnits = (chips: number) => Math.max(FIT.row, chips * (FIT.chip + FIT.gap) + FIT.cell);

/** Tuần: di động hiển thị theo ngày; màn hình rộng hiển thị lưới thứ × ca. */
export function WeekView({
  sessions,
  date,
  slots,
  hrefOf,
  today,
  shadeOf = () => undefined,
}: {
  sessions: TimetableSession[];
  date: string;
  slots: { id: string; name: string; defaultStart: string; defaultEnd: string }[];
  hrefOf: HrefOf;
  today: string;
  shadeOf?: ShadeOf;
}) {
  const weekStart = startOfWeek(date);
  const days = [...eachDay(weekStart, addDays(weekStart, 6))];
  const toneBySlot = new Map(slots.map((s) => [s.id, shiftTone(s.name)]));
  // Buổi không gắn ca (học bù giờ tự do) nằm ở hàng "Khác".
  const rows = [
    ...slots.map((s) => ({
      key: s.id,
      label: s.name,
      hint: `${formatTime(s.defaultStart)}–${formatTime(s.defaultEnd)}`,
      tone: shiftTone(s.name),
    })),
    { key: "other", label: "Khác", hint: "", tone: shiftTone(null) },
  ];
  const rowOf = (s: TimetableSession) => (s.timeSlotId && toneBySlot.has(s.timeSlotId) ? s.timeSlotId : "other");
  const toneOf = (s: TimetableSession) => toneBySlot.get(s.timeSlotId ?? "") ?? shiftTone(null);
  const hasOther = sessions.some((s) => rowOf(s) === "other");
  const shownRows = rows.filter((r) => r.key !== "other" || hasOther);
  const fitUnits = shownRows.reduce(
    (sum, row) => sum + rowUnits(Math.max(...days.map((day) => sessions.filter((s) => s.date === day && rowOf(s) === row.key).length))),
    FIT.head,
  );

  return (
    <>
      <div className="grid gap-3 md:hidden">
        {days.map((day) => {
          const items = sessions.filter((s) => s.date === day);
          return (
            <section key={day} className="grid gap-2">
              <h3 className={cn("text-sm font-medium", day === today && "text-primary underline underline-offset-4")}>
                {WEEKDAY_LABELS[isoWeekday(day)]}, {formatDate(day)}
              </h3>
              {items.length === 0 ? (
                <p className="text-sm text-muted-foreground">Không có buổi học.</p>
              ) : (
                items.map((s) => <SessionCard key={s.id} session={s} href={hrefOf(s)} today={today} tone={toneOf(s)} shade={shadeOf(s)} />)
              )}
              <AddSessionButton date={day} label={`Xếp buổi học ngày ${formatDate(day)}`} className="min-h-10 w-full" />
            </section>
          );
        })}
      </div>

      <div data-timetable-grid className="glass-panel timetable-fit hidden overflow-x-auto rounded-xl border md:block" style={{ "--fit-units": fitUnits } as CSSProperties}>
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className="bg-linear-to-b from-white/80 to-muted">
              <th className="w-24 lg:w-26 border-b p-2 text-center text-[1.15em] leading-tight font-medium lg:p-[0.4em]">Ca</th>
              {days.map((day) => (
                <th key={day} className={cn("border-b border-l p-2 text-center text-[1.15em] leading-tight font-medium lg:p-[0.4em]", day === today && "bg-primary/10")}>
                  {WEEKDAY_SHORT[isoWeekday(day)]} <span className="font-normal text-muted-foreground">{formatDate(day).slice(0, 5)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shownRows.map((row) => (
              <tr key={row.key} className="align-top">
                <th data-tone={row.tone} className={cn("border-b p-2 text-left leading-tight font-medium lg:px-2 lg:py-[0.3em]", TONE_ROW[row.tone])}>
                  <span title={row.label} className="block text-[1.15em] lg:truncate">
                    {row.label}
                  </span>
                  <span className="block font-normal text-muted-foreground lg:truncate">{row.hint}</span>
                </th>
                {days.map((day) => {
                  const items = sessions.filter((s) => s.date === day && rowOf(s) === row.key);
                  return (
                    <td
                      key={day}
                      // Cột hôm nay phủ sắc xanh ngọc lên trên nền của ca nên vẫn nhận ra ca.
                      className={cn("border-b border-l p-1 lg:p-[0.3em]", TONE_ROW[row.tone], day === today && "bg-linear-to-b from-primary/8 to-primary/8")}
                    >
                      {/* Từ 1024px dấu + của ô có buổi nằm bên phải, không chiếm chiều cao của hàng. */}
                      <div className="grid grid-cols-1 gap-1 lg:flex lg:gap-[0.3em]">
                        {items.length > 0 && (
                          <div className="grid min-w-0 grid-cols-1 gap-1 lg:flex-1 lg:gap-[0.3em]">
                            {items.map((s) => (
                              <SessionChip key={s.id} session={s} href={hrefOf(s)} shade={shadeOf(s)} />
                            ))}
                          </div>
                        )}
                        {row.key !== "other" && (
                          <AddSessionButton
                            date={day}
                            slotId={row.key}
                            label={`Xếp buổi học ${WEEKDAY_SHORT[isoWeekday(day)]} ${formatDate(day).slice(0, 5)}, ${row.label}`}
                            className={cn(
                              "min-h-7 w-full opacity-60 hover:opacity-100 focus-visible:opacity-100 lg:min-h-[2.4em] lg:text-[1em] lg:[&_svg]:size-[1.1em]",
                              items.length > 0 && "lg:w-[1.4em] lg:shrink-0",
                            )}
                          />
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Lịch tháng: mỗi ô là một ngày; bấm vào ngày để mở tuần chứa ngày đó. */
export function MonthView({
  sessions,
  date,
  dayHref,
  today,
  shadeOf = () => undefined,
}: {
  sessions: TimetableSession[];
  date: string;
  dayHref: (day: string) => string;
  today: string;
  shadeOf?: ShadeOf;
}) {
  const first = startOfMonth(date);
  const gridStart = startOfWeek(first);
  const gridEnd = addDays(startOfWeek(endOfMonth(date)), 6);
  const days = [...eachDay(gridStart, gridEnd)];
  const month = date.slice(0, 7);
  const weeks = days.length / 7;
  // Mỗi tuần cao theo ngày đông nhất (dòng ngày, tối đa 3 buổi; "+n buổi" nằm cùng dòng với ngày); cộng hàng tên thứ.
  const busiest = Math.max(...days.map((day) => sessions.filter((s) => s.date === day && s.status !== "cancelled").length));
  const fitUnits = weeks * (2.2 + Math.min(busiest, 3) * 1.8) + 3;

  return (
    <div data-timetable-grid className="glass-panel timetable-fit rounded-xl max-lg:overflow-hidden border" style={{ "--fit-units": fitUnits } as CSSProperties}>
      <div className="lg:flex lg:flex-col">
        <div className="grid grid-cols-7 bg-linear-to-b from-white/80 to-muted text-center font-medium">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <div key={d} className="p-1.5 lg:p-[0.4em]">
              {WEEKDAY_SHORT[d]}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 lg:flex-1 lg:auto-rows-fr">
          {days.map((day) => {
            const items = sessions.filter((s) => s.date === day && s.status !== "cancelled");
            return (
              <Link
                key={day}
                href={dayHref(day)}
                aria-label={`${formatDate(day)}: ${items.length} buổi học`}
                className={cn(
                  "relative flex min-h-14 flex-col gap-0.5 border-t border-l p-1 first:border-l-0 hover:bg-muted md:min-h-24 lg:min-h-0 lg:gap-[0.15em] lg:px-1 lg:py-[0.2em] lg:leading-[1.35]",
                  !day.startsWith(month) && "bg-muted/30 text-muted-foreground",
                  day === today && "bg-primary/10",
                )}
              >
                <span className={cn("tabular-nums", day === today && "font-bold")}>{Number(day.slice(8))}</span>
                {items.length > 0 && (
                  <span className="w-fit rounded-full bg-primary px-1.5 text-[10px] font-medium text-primary-foreground md:hidden">
                    {items.length}
                  </span>
                )}
                <span className="hidden gap-0.5 md:grid lg:gap-[0.15em]">
                  {items.slice(0, 3).map((s) => {
                    const shade = shadeOf(s);
                    return (
                      <span
                        key={s.id}
                        data-timetable-only={s.timetableOnly || undefined}
                        style={shadeStyle(shade, 0.3)}
                        className="glass-chip flex min-w-0 items-center gap-1 overflow-hidden rounded border px-1"
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {formatTime(s.startTime)} {s.classCode}
                        </span>
                        {s.status === "done" && <DoneTick className="size-3" />}
                      </span>
                    );
                  })}
                  {items.length > 3 && <span className="text-muted-foreground lg:absolute lg:top-[0.2em] lg:right-1">+{items.length - 3} buổi</span>}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
