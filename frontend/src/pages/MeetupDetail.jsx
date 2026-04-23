import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { api, formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import { ArrowLeft, MapPin, Trash2, Check, X, HelpCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function MeetupDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [meetup, setMeetup] = useState(null);

  const load = async () => {
    try {
      const r = await api.get(`/meetups/${id}`);
      setMeetup(r.data);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };
  useEffect(() => { load(); }, [id]);

  if (!meetup) return <div className="brutal-card p-6 font-heading">Loading…</div>;

  const myAvail = meetup.availability.find((a) => a.user_id === user.id)?.status;
  const myVotes = meetup.date_votes.find((v) => v.user_id === user.id)?.option_ids || [];
  const memberById = Object.fromEntries(meetup.members.map((m) => [m.id, m]));

  const vote = async (status) => {
    try {
      await api.post(`/meetups/${id}/availability`, { status });
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };

  const toggleOption = async (optId) => {
    const next = myVotes.includes(optId) ? myVotes.filter((x) => x !== optId) : [...myVotes, optId];
    try {
      await api.post(`/meetups/${id}/date-votes`, { option_ids: next });
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };

  const remove = async () => {
    if (!window.confirm("Delete this meetup?")) return;
    await api.delete(`/meetups/${id}`);
    toast.success("Deleted");
    navigate("/meetups");
  };

  const counts = { yes: 0, no: 0, maybe: 0 };
  meetup.availability.forEach((a) => { counts[a.status] = (counts[a.status] || 0) + 1; });
  const totalMembers = meetup.members.length || 1;

  return (
    <div className="space-y-6" data-testid="meetup-detail">
      <Link to="/meetups" className="inline-flex items-center gap-1 text-sm font-bold underline">
        <ArrowLeft size={14} strokeWidth={2.5} /> Back
      </Link>

      <div className="brutal-card p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <div className="brutal-pill bg-[#FFF3C7]">{meetup.group?.emoji} {meetup.group?.name}</div>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold mt-2">{meetup.title}</h1>
            <div className="mt-2 flex flex-wrap gap-3 text-[#4B5563]">
              <span className="flex items-center gap-1"><MapPin size={16} strokeWidth={2.5} /> {meetup.place}</span>
              {meetup.scheduled_at && (
                <span>{new Date(meetup.scheduled_at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
              )}
            </div>
            {meetup.description && <p className="text-[#4B5563] mt-3">{meetup.description}</p>}
          </div>
          {meetup.created_by === user.id && (
            <button onClick={remove} className="brutal-btn bg-white" data-testid="delete-meetup-btn">
              <Trash2 size={14} strokeWidth={2.5} /> Delete
            </button>
          )}
        </div>
      </div>

      {/* Availability voting */}
      <section className="brutal-card p-6">
        <h2 className="font-heading text-xl font-bold mb-4">Are you in?</h2>
        <div className="flex gap-2 flex-wrap">
          <VoteBtn active={myAvail === "yes"} bg="#6BCB77" color="#FFFFFF" icon={Check} label={`Yes (${counts.yes})`} onClick={() => vote("yes")} testid="vote-yes-button" />
          <VoteBtn active={myAvail === "maybe"} bg="#FFD93D" color="#1F2937" icon={HelpCircle} label={`Maybe (${counts.maybe})`} onClick={() => vote("maybe")} testid="vote-maybe-button" />
          <VoteBtn active={myAvail === "no"} bg="#FF6B6B" color="#FFFFFF" icon={X} label={`No (${counts.no})`} onClick={() => vote("no")} testid="vote-no-button" />
        </div>

        <div className="mt-6 space-y-2">
          <VoteBar label="Yes" count={counts.yes} total={totalMembers} color="#6BCB77" />
          <VoteBar label="Maybe" count={counts.maybe} total={totalMembers} color="#FFD93D" />
          <VoteBar label="No" count={counts.no} total={totalMembers} color="#FF6B6B" />
        </div>

        <div className="mt-6">
          <div className="text-xs font-bold uppercase tracking-widest text-[#4B5563] mb-2">Who voted</div>
          <div className="flex flex-wrap gap-2">
            {meetup.availability.length === 0 && (
              <span className="text-sm text-[#9CA3AF]">No votes yet.</span>
            )}
            {meetup.availability.map((a) => (
              <span key={a.user_id} className="brutal-pill" style={{ background: a.status === "yes" ? "#6BCB7733" : a.status === "no" ? "#FF6B6B33" : "#FFD93D33" }}>
                {memberById[a.user_id]?.name || "Someone"} · {a.status}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Date poll */}
      {meetup.date_options?.length > 0 && (
        <section className="brutal-card p-6 bg-[#E3F2FD]">
          <h2 className="font-heading text-xl font-bold mb-1">Pick the dates that work</h2>
          <p className="text-sm text-[#4B5563] mb-4">Tap all that work for you. Change anytime.</p>
          <ul className="space-y-3">
            {meetup.date_options.map((o) => {
              const votes = meetup.date_votes.filter((v) => v.option_ids.includes(o.id));
              const mine = myVotes.includes(o.id);
              const pct = Math.round((votes.length / totalMembers) * 100);
              return (
                <li key={o.id}>
                  <button onClick={() => toggleOption(o.id)} className={`w-full text-left brutal-card p-4 transition-all ${mine ? "bg-[#FFD93D]" : "bg-white"}`} data-testid={`date-option-${o.id}`}>
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="font-heading font-bold">
                        {new Date(o.datetime).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                      </div>
                      <div className="brutal-pill bg-white">{votes.length} vote{votes.length === 1 ? "" : "s"} · {pct}%</div>
                    </div>
                    {votes.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {votes.map((v) => (
                          <span key={v.user_id} className="text-xs px-2 py-0.5 rounded-full bg-[#FFF3C7] border-2 border-[#1F2937]">
                            {memberById[v.user_id]?.name || "Someone"}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function VoteBtn({ active, bg, color, icon: Icon, label, onClick, testid }) {
  return (
    <button
      onClick={onClick}
      className="brutal-btn"
      style={{ background: active ? bg : "#FFFFFF", color: active ? color : "#1F2937" }}
      data-testid={testid}
    >
      <Icon size={16} strokeWidth={2.5} />
      {label}
    </button>
  );
}

function VoteBar({ label, count, total, color }) {
  const pct = Math.round((count / total) * 100);
  return (
    <div>
      <div className="flex items-center justify-between text-xs font-bold mb-1">
        <span>{label}</span>
        <span>{count}/{total}</span>
      </div>
      <div className="h-3 rounded-full border-2 border-[#1F2937] bg-white overflow-hidden">
        <div style={{ width: `${pct}%`, background: color }} className="h-full"></div>
      </div>
    </div>
  );
}
