import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { ChevronLeft, ChevronRight, Cake, PartyPopper } from "lucide-react";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAYS = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

function startOfMonth(y, m) { return new Date(y, m, 1); }
function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }

export default function Calendar() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth()); // 0-indexed
  const [events, setEvents] = useState([]);
  const [meetups, setMeetups] = useState([]);

  useEffect(() => {
    Promise.all([api.get("/events"), api.get("/meetups")]).then(([e, m]) => {
      setEvents(e.data);
      setMeetups(m.data);
    });
  }, []);

  const cells = useMemo(() => {
    const first = startOfMonth(year, month);
    // Monday = 0, Sunday = 6
    const firstDay = (first.getDay() + 6) % 7;
    const numDays = daysInMonth(year, month);
    const totalCells = Math.ceil((firstDay + numDays) / 7) * 7;
    const out = [];
    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - firstDay + 1;
      if (dayNum < 1 || dayNum > numDays) {
        out.push(null);
      } else {
        out.push(new Date(year, month, dayNum));
      }
    }
    return out;
  }, [year, month]);

  // For each date, compute items
  const itemsByDay = useMemo(() => {
    const map = new Map();
    const addItem = (d, item) => {
      const k = d.toISOString().slice(0, 10);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(item);
    };
    events.forEach((e) => {
      const [y, m, d] = e.event_date.split("-").map(Number);
      const targetYear = e.recurring_yearly ? year : y;
      if (!e.recurring_yearly && y !== year) return;
      if (m - 1 !== month) return;
      addItem(new Date(targetYear, m - 1, d), { type: e.kind === "birthday" ? "birthday" : "event", title: e.title, id: `e-${e.id}`, meetupId: null });
    });
    meetups.forEach((mm) => {
      if (!mm.scheduled_at) return;
      const d = new Date(mm.scheduled_at);
      if (d.getFullYear() !== year || d.getMonth() !== month) return;
      addItem(d, { type: "meetup", title: mm.title, id: `m-${mm.id}`, meetupId: mm.id });
    });
    return map;
  }, [events, meetups, year, month]);

  const shift = (delta) => {
    let m = month + delta;
    let y = year;
    while (m < 0) { m += 12; y -= 1; }
    while (m > 11) { m -= 12; y += 1; }
    setMonth(m);
    setYear(y);
  };
  const goToday = () => { setYear(today.getFullYear()); setMonth(today.getMonth()); };

  const isToday = (d) =>
    d && d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();

  return (
    <div className="space-y-6" data-testid="calendar-page">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-heading text-3xl font-bold">Calendar</h1>
          <p className="text-[#4B5563]">All meetups, birthdays, and events in one view.</p>
        </div>
        <div className="flex gap-2 items-center">
          <button onClick={() => shift(-1)} className="brutal-btn bg-white" data-testid="calendar-prev"><ChevronLeft size={16} strokeWidth={2.5} /></button>
          <div className="brutal-pill bg-[#FFD93D] font-heading text-base" data-testid="calendar-month-label">{MONTHS[month]} {year}</div>
          <button onClick={() => shift(1)} className="brutal-btn bg-white" data-testid="calendar-next"><ChevronRight size={16} strokeWidth={2.5} /></button>
          <button onClick={goToday} className="brutal-btn bg-[#E3F2FD] text-sm" data-testid="calendar-today">Today</button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex gap-2 flex-wrap text-xs">
        <span className="brutal-pill bg-[#FCE4EC]"><Cake size={12} strokeWidth={2.5} /> Birthday</span>
        <span className="brutal-pill bg-[#E3F2FD]"><PartyPopper size={12} strokeWidth={2.5} /> Meetup</span>
        <span className="brutal-pill bg-[#FFF3C7]">📅 Event</span>
      </div>

      <div className="brutal-card p-3 sm:p-4 overflow-x-auto">
        <div className="grid grid-cols-7 gap-1 sm:gap-2 min-w-[640px]">
          {DAYS.map((d) => (
            <div key={d} className="text-xs font-bold uppercase tracking-widest text-[#4B5563] text-center py-2">{d}</div>
          ))}
          {cells.map((d, idx) => {
            const key = d?.toISOString().slice(0, 10);
            const items = key ? (itemsByDay.get(key) || []) : [];
            return (
              <div
                key={idx}
                className={`min-h-[90px] sm:min-h-[110px] rounded-xl border-2 p-1.5 sm:p-2 ${
                  d ? (isToday(d) ? "bg-[#FFD93D] border-[#1F2937]" : "bg-white border-[#1F2937]") : "bg-transparent border-transparent"
                }`}
                data-testid={d ? `day-${key}` : `empty-${idx}`}
              >
                {d && (
                  <>
                    <div className="text-xs font-bold mb-1">{d.getDate()}</div>
                    <div className="space-y-1">
                      {items.slice(0, 3).map((it) => {
                        const bg = it.type === "birthday" ? "#FCE4EC" : it.type === "meetup" ? "#E3F2FD" : "#FFF3C7";
                        const content = (
                          <div
                            className="text-[11px] leading-tight px-1.5 py-1 rounded-md border-2 border-[#1F2937] truncate"
                            style={{ background: bg }}
                          >
                            {it.type === "birthday" ? "🎂 " : it.type === "meetup" ? "🎉 " : "📅 "}
                            {it.title}
                          </div>
                        );
                        return it.meetupId ? (
                          <Link key={it.id} to={`/meetups/${it.meetupId}`} data-testid={`cal-item-${it.id}`}>{content}</Link>
                        ) : (
                          <div key={it.id} data-testid={`cal-item-${it.id}`}>{content}</div>
                        );
                      })}
                      {items.length > 3 && (
                        <div className="text-[10px] text-[#4B5563] font-bold">+{items.length - 3} more</div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
