import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { api, formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import { Plus, Trash2, Cake, Calendar, Filter } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Events() {
  const [params, setParams] = useSearchParams();
  const groupParam = params.get("group") || "";
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [events, setEvents] = useState([]);
  const [filterGroupId, setFilterGroupId] = useState(groupParam || "all");
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ group_id: groupParam, title: "", event_date: "", kind: "birthday", description: "", person_name: "" });

  const load = async () => {
    const [g, e] = await Promise.all([api.get("/groups"), api.get("/events")]);
    setGroups(g.data);
    setEvents(e.data);
    if (g.data.length && !form.group_id) setForm((f) => ({ ...f, group_id: g.data[0].id }));
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  useEffect(() => {
    setFilterGroupId(groupParam || "all");
  }, [groupParam]);

  const selectFilter = (gid) => {
    setFilterGroupId(gid);
    if (gid === "all") params.delete("group");
    else params.set("group", gid);
    setParams(params, { replace: true });
  };

  const groupById = useMemo(() => Object.fromEntries(groups.map((g) => [g.id, g])), [groups]);
  const filteredEvents = useMemo(
    () => (filterGroupId === "all" ? events : events.filter((e) => e.group_id === filterGroupId)),
    [events, filterGroupId]
  );
  const sortedFiltered = useMemo(
    () => [...filteredEvents].sort((a, b) => a.event_date.slice(5).localeCompare(b.event_date.slice(5))),
    [filteredEvents]
  );
  const grouped = useMemo(() => {
    const map = new Map();
    sortedFiltered.forEach((e) => {
      if (!map.has(e.group_id)) map.set(e.group_id, []);
      map.get(e.group_id).push(e);
    });
    return Array.from(map.entries());
  }, [sortedFiltered]);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/events", { ...form, recurring_yearly: form.kind === "birthday" });
      toast.success("Saved!");
      setShowNew(false);
      setForm({ group_id: form.group_id, title: "", event_date: "", kind: "birthday", description: "", person_name: "" });
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this event?")) return;
    await api.delete(`/events/${id}`);
    toast.success("Deleted");
    load();
  };

  const sorted = [...events].sort((a, b) => a.event_date.slice(5).localeCompare(b.event_date.slice(5)));

  const renderEventCard = (e) => {
    const isBday = e.kind === "birthday";
    const d = new Date(e.event_date + "T00:00:00");
    return (
      <div key={e.id} className={`brutal-card p-5 ${isBday ? "bg-[#FCE4EC]" : "bg-[#E3F2FD]"}`} data-testid={`event-card-${e.id}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {isBday ? <Cake size={18} strokeWidth={2.5} /> : <Calendar size={18} strokeWidth={2.5} />}
              <div className="font-heading font-bold text-lg truncate">{e.title}</div>
            </div>
            <div className="text-sm text-[#4B5563] mt-1">
              {d.toLocaleDateString(undefined, { weekday: "short", month: "long", day: "numeric", year: e.recurring_yearly ? undefined : "numeric" })}
              {e.recurring_yearly ? " · yearly" : ""}
            </div>
            {e.description && <div className="text-sm mt-2">{e.description}</div>}
          </div>
          {e.created_by === user.id && (
            <button onClick={() => remove(e.id)} className="brutal-btn bg-white text-sm" data-testid={`delete-event-${e.id}`}>
              <Trash2 size={14} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6" data-testid="events-page">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-heading text-3xl font-bold">Birthdays & events</h1>
          <p className="text-[#4B5563]">Never miss the important days.</p>
        </div>
        <button className="brutal-btn bg-[#FF6B6B] text-white" onClick={() => setShowNew((v) => !v)} data-testid="toggle-new-event">
          <Plus size={16} strokeWidth={2.5} /> Add
        </button>
      </div>

      {showNew && (
        <form onSubmit={create} className="brutal-card p-6 space-y-4" data-testid="new-event-form">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold block mb-1.5">Group</label>
              <select className="brutal-input" value={form.group_id} onChange={(e) => setForm({ ...form, group_id: e.target.value })} data-testid="event-group-select">
                <option value="">Pick a group…</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-semibold block mb-1.5">Type</label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setForm({ ...form, kind: "birthday" })} className={`brutal-btn ${form.kind === "birthday" ? "bg-[#FCE4EC]" : "bg-white"}`} data-testid="kind-birthday">🎂 Birthday</button>
                <button type="button" onClick={() => setForm({ ...form, kind: "event" })} className={`brutal-btn ${form.kind === "event" ? "bg-[#E3F2FD]" : "bg-white"}`} data-testid="kind-event">📅 Event</button>
              </div>
            </div>
          </div>
          <div>
            <label className="text-sm font-semibold block mb-1.5">Title</label>
            <input className="brutal-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="event-title-input" />
          </div>
          <div>
            <label className="text-sm font-semibold block mb-1.5">Date</label>
            <input type="date" className="brutal-input" required value={form.event_date} onChange={(e) => setForm({ ...form, event_date: e.target.value })} data-testid="event-date-input" />
          </div>
          <div>
            <label className="text-sm font-semibold block mb-1.5">Notes</label>
            <input className="brutal-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="event-description-input" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="brutal-btn bg-[#6BCB77] text-white" data-testid="submit-event">Save</button>
            <button type="button" className="brutal-btn bg-white" onClick={() => setShowNew(false)}>Cancel</button>
          </div>
        </form>
      )}

      {groups.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap" data-testid="event-filter-bar">
          <span className="brutal-pill bg-white"><Filter size={12} strokeWidth={2.5} /> Filter</span>
          <FilterChip active={filterGroupId === "all"} onClick={() => selectFilter("all")} testid="filter-events-all">
            All groups · {events.length}
          </FilterChip>
          {groups.map((g) => {
            const count = events.filter((e) => e.group_id === g.id).length;
            return (
              <FilterChip
                key={g.id}
                active={filterGroupId === g.id}
                onClick={() => selectFilter(g.id)}
                testid={`filter-events-${g.id}`}
              >
                {g.emoji || "🎉"} {g.name} · {count}
              </FilterChip>
            );
          })}
        </div>
      )}

      {sortedFiltered.length === 0 ? (
        <div className="brutal-card p-10 text-center">
          <Cake size={40} strokeWidth={2.5} className="mx-auto mb-3" />
          <div className="font-heading font-bold text-xl">
            {filterGroupId === "all" ? "Nothing saved yet" : "No events in this group"}
          </div>
          <div className="text-sm text-[#4B5563] mt-1">Add birthdays and events so no one forgets.</div>
        </div>
      ) : filterGroupId === "all" ? (
        <div className="space-y-8">
          {grouped.map(([gid, items]) => {
            const g = groupById[gid];
            return (
              <section key={gid} data-testid={`events-section-${gid}`}>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-heading text-xl font-bold flex items-center gap-2">
                    <span>{g?.emoji || "🎉"}</span>
                    <span>{g?.name || "Group"}</span>
                    <span className="brutal-pill bg-[#E3F2FD]">{items.length}</span>
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {items.map(renderEventCard)}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {sortedFiltered.map(renderEventCard)}
        </div>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, children, testid }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testid}
      className={`brutal-pill transition-all ${
        active
          ? "bg-[#FFD93D] shadow-[2px_2px_0_0_rgba(31,41,55,1)]"
          : "bg-white hover:bg-[#FFF3C7]"
      }`}
    >
      {children}
    </button>
  );
}
