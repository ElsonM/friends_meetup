import { useEffect, useState, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import { Plus, MapPin, X, Filter } from "lucide-react";

export default function Meetups() {
  const [params, setParams] = useSearchParams();
  const groupParam = params.get("group") || "";
  const shouldOpen = params.get("new") === "1";
  const [meetups, setMeetups] = useState([]);
  const [groups, setGroups] = useState([]);
  const [filterGroupId, setFilterGroupId] = useState(groupParam || "all");
  const [showNew, setShowNew] = useState(shouldOpen);
  const [form, setForm] = useState({
    group_id: groupParam,
    title: "",
    place: "",
    description: "",
    mode: "single", // "single" | "poll"
    scheduled_at: "",
    date_options: [""],
  });

  const load = async () => {
    const [g, m] = await Promise.all([api.get("/groups"), api.get("/meetups")]);
    setGroups(g.data);
    setMeetups(m.data);
    if (g.data.length && !form.group_id) setForm((f) => ({ ...f, group_id: g.data[0].id }));
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  // keep filter in sync with URL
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
  const filteredMeetups = useMemo(
    () => (filterGroupId === "all" ? meetups : meetups.filter((m) => m.group_id === filterGroupId)),
    [meetups, filterGroupId]
  );
  const grouped = useMemo(() => {
    const map = new Map();
    filteredMeetups.forEach((m) => {
      if (!map.has(m.group_id)) map.set(m.group_id, []);
      map.get(m.group_id).push(m);
    });
    return Array.from(map.entries());
  }, [filteredMeetups]);

  const create = async (e) => {
    e.preventDefault();
    if (!form.group_id) return toast.error("Please select a group");
    const payload = {
      group_id: form.group_id,
      title: form.title,
      place: form.place,
      description: form.description,
    };
    if (form.mode === "single") {
      if (!form.scheduled_at) return toast.error("Pick a date/time");
      payload.scheduled_at = new Date(form.scheduled_at).toISOString();
    } else {
      const opts = form.date_options.filter(Boolean);
      if (opts.length < 2) return toast.error("Add at least 2 date options");
      payload.date_options = opts.map((v) => new Date(v).toISOString());
    }
    try {
      await api.post("/meetups", payload);
      toast.success("Meetup created!");
      setShowNew(false);
      setForm({ group_id: form.group_id, title: "", place: "", description: "", mode: "single", scheduled_at: "", date_options: [""] });
      params.delete("new");
      setParams(params);
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };

  const addOption = () => setForm({ ...form, date_options: [...form.date_options, ""] });
  const updOption = (i, v) => {
    const arr = [...form.date_options];
    arr[i] = v;
    setForm({ ...form, date_options: arr });
  };
  const removeOption = (i) => {
    const arr = form.date_options.filter((_, idx) => idx !== i);
    setForm({ ...form, date_options: arr.length ? arr : [""] });
  };

  return (
    <div className="space-y-6" data-testid="meetups-page">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-heading text-3xl font-bold">Meetups</h1>
          <p className="text-[#4B5563]">Plans, polls, and votes — all in one place.</p>
        </div>
        <button className="brutal-btn bg-[#FF6B6B] text-white" onClick={() => setShowNew((v) => !v)} data-testid="toggle-new-meetup">
          <Plus size={16} strokeWidth={2.5} /> New meetup
        </button>
      </div>

      {showNew && (
        <form onSubmit={create} className="brutal-card p-6 space-y-4" data-testid="new-meetup-form">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-semibold block mb-1.5">Group</label>
              <select className="brutal-input" value={form.group_id} onChange={(e) => setForm({ ...form, group_id: e.target.value })} data-testid="meetup-group-select">
                <option value="">Pick a group…</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-semibold block mb-1.5">Title</label>
              <input className="brutal-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="meetup-title-input" />
            </div>
          </div>
          <div>
            <label className="text-sm font-semibold block mb-1.5">Place</label>
            <input className="brutal-input" required value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} data-testid="meetup-place-input" />
          </div>
          <div>
            <label className="text-sm font-semibold block mb-1.5">Description</label>
            <input className="brutal-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="meetup-description-input" />
          </div>

          <div className="flex gap-2">
            <button type="button" onClick={() => setForm({ ...form, mode: "single" })} className={`brutal-btn ${form.mode === "single" ? "bg-[#FFD93D]" : "bg-white"}`} data-testid="mode-single">
              Single date
            </button>
            <button type="button" onClick={() => setForm({ ...form, mode: "poll" })} className={`brutal-btn ${form.mode === "poll" ? "bg-[#FFD93D]" : "bg-white"}`} data-testid="mode-poll">
              Date poll
            </button>
          </div>

          {form.mode === "single" ? (
            <div>
              <label className="text-sm font-semibold block mb-1.5">Date & time</label>
              <input type="datetime-local" className="brutal-input" required value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} data-testid="meetup-datetime-input" />
            </div>
          ) : (
            <div className="space-y-2">
              <label className="text-sm font-semibold block">Proposed dates</label>
              {form.date_options.map((opt, i) => (
                <div key={i} className="flex gap-2">
                  <input type="datetime-local" className="brutal-input" value={opt} onChange={(e) => updOption(i, e.target.value)} data-testid={`meetup-option-input-${i}`} />
                  <button type="button" onClick={() => removeOption(i)} className="brutal-btn bg-white"><X size={16} strokeWidth={2.5} /></button>
                </div>
              ))}
              <button type="button" onClick={addOption} className="brutal-btn bg-[#E3F2FD]" data-testid="add-option-btn">
                <Plus size={14} strokeWidth={2.5} /> Add option
              </button>
            </div>
          )}

          <div className="flex gap-2">
            <button type="submit" className="brutal-btn bg-[#6BCB77] text-white" data-testid="submit-meetup">Create meetup</button>
            <button type="button" className="brutal-btn bg-white" onClick={() => setShowNew(false)}>Cancel</button>
          </div>
        </form>
      )}

      {groups.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap" data-testid="meetup-filter-bar">
          <span className="brutal-pill bg-white"><Filter size={12} strokeWidth={2.5} /> Filter</span>
          <FilterChip active={filterGroupId === "all"} onClick={() => selectFilter("all")} testid="filter-meetups-all">
            All groups · {meetups.length}
          </FilterChip>
          {groups.map((g) => {
            const count = meetups.filter((m) => m.group_id === g.id).length;
            return (
              <FilterChip
                key={g.id}
                active={filterGroupId === g.id}
                onClick={() => selectFilter(g.id)}
                testid={`filter-meetups-${g.id}`}
              >
                {g.emoji || "🎉"} {g.name} · {count}
              </FilterChip>
            );
          })}
        </div>
      )}

      {filteredMeetups.length === 0 ? (
        <div className="brutal-card p-10 text-center">
          <div className="font-heading font-bold text-xl">
            {filterGroupId === "all" ? "No meetups yet" : "No meetups in this group"}
          </div>
          <div className="text-sm text-[#4B5563] mt-1">Plan one to get the crew together.</div>
        </div>
      ) : filterGroupId === "all" ? (
        <div className="space-y-8">
          {grouped.map(([gid, items]) => {
            const g = groupById[gid];
            return (
              <section key={gid} data-testid={`meetups-section-${gid}`}>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-heading text-xl font-bold flex items-center gap-2">
                    <span>{g?.emoji || "🎉"}</span>
                    <span>{g?.name || "Group"}</span>
                    <span className="brutal-pill bg-[#E3F2FD]">{items.length}</span>
                  </h2>
                  <Link to={`/meetups?group=${gid}`} className="text-sm font-bold underline" data-testid={`meetups-view-group-${gid}`}>View only</Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {items.map((m) => <MeetupCard key={m.id} m={m} />)}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredMeetups.map((m) => <MeetupCard key={m.id} m={m} />)}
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

function MeetupCard({ m }) {
  return (
    <Link to={`/meetups/${m.id}`} className="brutal-card brutal-card-hover p-5" data-testid={`meetup-card-${m.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-heading font-bold text-xl">{m.title}</div>
          <div className="text-sm text-[#4B5563] flex items-center gap-1 mt-1">
            <MapPin size={14} strokeWidth={2.5} /> {m.place}
          </div>
        </div>
        <div className="brutal-pill bg-[#E3F2FD] whitespace-nowrap">
          {m.scheduled_at ? new Date(m.scheduled_at).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : `Poll · ${m.date_options?.length || 0}`}
        </div>
      </div>
      {m.description && <div className="text-sm mt-2 text-[#4B5563]">{m.description}</div>}
    </Link>
  );
}
