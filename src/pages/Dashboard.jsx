import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { Cake, PartyPopper, MapPin, Calendar, Users } from "lucide-react";

function daysLabel(n) {
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  return `in ${n} days`;
}

export default function Dashboard() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get("/dashboard/summary").then((r) => setData(r.data)).catch(() => setData({ groups: [], upcoming_meetups: [], upcoming_events: [] }));
  }, []);

  if (!data) return <div className="brutal-card p-6 font-heading">Loading…</div>;

  const { groups = [], upcoming_meetups = [], upcoming_events = [], user } = data;

  return (
    <div className="space-y-6" data-testid="dashboard">
      <div className="brutal-card p-6 sm:p-8 bg-[#FFF3C7]">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-[#4B5563]">Hey {user?.name}</div>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold mt-1">Your next hangouts</h1>
            <p className="text-[#4B5563] mt-2">All your groups, meetups, and birthdays — in one place.</p>
          </div>
          <Link to="/meetups?new=1" className="brutal-btn bg-[#FF6B6B] text-white" data-testid="quick-create-meetup">
            <PartyPopper size={16} strokeWidth={2.5} />
            Plan a meetup
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 brutal-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading text-xl font-bold flex items-center gap-2">
              <Calendar size={18} strokeWidth={2.5} /> Upcoming meetups
            </h2>
            <Link to="/meetups" className="text-sm font-bold underline" data-testid="view-all-meetups">View all</Link>
          </div>
          {upcoming_meetups.length === 0 ? (
            <EmptyState label="No meetups yet. Plan one!" />
          ) : (
            <ul className="space-y-3">
              {upcoming_meetups.map((m) => (
                <li key={m.id}>
                  <Link
                    to={`/meetups/${m.id}`}
                    className="block brutal-card brutal-card-hover p-4"
                    data-testid={`dashboard-meetup-${m.id}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-heading text-lg font-bold">{m.title}</div>
                        <div className="text-sm text-[#4B5563] flex items-center gap-1 mt-1">
                          <MapPin size={14} strokeWidth={2.5} /> {m.place}
                        </div>
                      </div>
                      <div className="brutal-pill bg-[#E3F2FD]">
                        {m.scheduled_at ? new Date(m.scheduled_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "Poll"}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="brutal-card p-6 bg-[#FCE4EC]">
          <h2 className="font-heading text-xl font-bold flex items-center gap-2 mb-4">
            <Cake size={18} strokeWidth={2.5} /> Birthdays & events
          </h2>
          {upcoming_events.length === 0 ? (
            <EmptyState label="Nothing on the horizon yet." />
          ) : (
            <ul className="space-y-3">
              {upcoming_events.map((e) => (
                <li key={e.id} className="brutal-card p-3 bg-white" data-testid={`dashboard-event-${e.id}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-heading font-bold truncate">
                        {e.kind === "birthday" ? "🎂" : "📅"} {e.title}
                      </div>
                      <div className="text-xs text-[#4B5563] mt-0.5">
                        {new Date(e.next_date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                      </div>
                    </div>
                    <div className="brutal-pill bg-[#FFD93D] whitespace-nowrap">{daysLabel(e.days_until)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="brutal-card p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-heading text-xl font-bold flex items-center gap-2">
            <Users size={18} strokeWidth={2.5} /> Your groups
          </h2>
          <Link to="/groups" className="text-sm font-bold underline" data-testid="view-all-groups">Manage groups</Link>
        </div>
        {groups.length === 0 ? (
          <EmptyState label="Create your first group to invite friends." />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {groups.map((g) => (
              <Link key={g.id} to={`/groups/${g.id}`} className="brutal-card brutal-card-hover p-4" data-testid={`dashboard-group-${g.id}`}>
                <div className="text-2xl">{g.emoji || "🎉"}</div>
                <div className="font-heading font-bold text-lg mt-1">{g.name}</div>
                <div className="text-xs text-[#4B5563]">{g.member_ids?.length || 0} members</div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function EmptyState({ label }) {
  return (
    <div className="text-sm text-[#4B5563] italic py-4 text-center">{label}</div>
  );
}
