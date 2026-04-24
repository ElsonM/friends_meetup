import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { api, API, formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import {
  ArrowLeft, MapPin, Trash2, Check, X, HelpCircle, Pencil, Lock, Download, MessageCircle, Package, Send, User as UserIcon,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function MeetupDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [meetup, setMeetup] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ title: "", place: "", description: "", scheduled_at: "" });
  const [commentText, setCommentText] = useState("");
  const [bringName, setBringName] = useState("");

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

  const isCreator = meetup.created_by === user.id;
  const pollClosed = !!meetup.poll_closed;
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
    if (pollClosed) return;
    const next = myVotes.includes(optId) ? myVotes.filter((x) => x !== optId) : [...myVotes, optId];
    try {
      await api.post(`/meetups/${id}/date-votes`, { option_ids: next });
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };

  const finalize = async (optId) => {
    if (!window.confirm("Lock in this date as the winner? Members will be notified.")) return;
    try {
      await api.post(`/meetups/${id}/finalize`, { option_id: optId });
      toast.success("Locked in!");
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };

  const remove = async () => {
    if (!window.confirm("Delete this meetup?")) return;
    await api.delete(`/meetups/${id}`);
    toast.success("Deleted");
    navigate("/meetups");
  };

  const openEdit = () => {
    setEditForm({
      title: meetup.title,
      place: meetup.place,
      description: meetup.description || "",
      scheduled_at: meetup.scheduled_at ? new Date(meetup.scheduled_at).toISOString().slice(0, 16) : "",
    });
    setEditOpen(true);
  };
  const saveEdit = async (e) => {
    e.preventDefault();
    const payload = { title: editForm.title, place: editForm.place, description: editForm.description };
    if (editForm.scheduled_at) payload.scheduled_at = new Date(editForm.scheduled_at).toISOString();
    try {
      await api.patch(`/meetups/${id}`, payload);
      toast.success("Updated");
      setEditOpen(false);
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };

  const addComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      await api.post(`/meetups/${id}/comments`, { text: commentText });
      setCommentText("");
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };
  const deleteComment = async (cid) => {
    await api.delete(`/meetups/${id}/comments/${cid}`);
    load();
  };

  const addBring = async (e) => {
    e.preventDefault();
    if (!bringName.trim()) return;
    try {
      await api.post(`/meetups/${id}/bring-items`, { name: bringName });
      setBringName("");
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };
  const claimBring = async (itemId) => {
    await api.post(`/meetups/${id}/bring-items/${itemId}/claim`);
    load();
  };
  const deleteBring = async (itemId) => {
    await api.delete(`/meetups/${id}/bring-items/${itemId}`);
    load();
  };

  const downloadIcs = async () => {
    try {
      const res = await fetch(`${API}/meetups/${id}/ics`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${meetup.title.replace(/\s+/g, "_")}.ics`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (_) {
      toast.error("Needs a scheduled date first.");
    }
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
            <div className="flex items-center gap-2 flex-wrap">
              <div className="brutal-pill bg-[#FFF3C7]">{meetup.group?.emoji} {meetup.group?.name}</div>
              {pollClosed && <div className="brutal-pill bg-[#6BCB77] text-white"><Lock size={12} strokeWidth={2.5} /> Locked in</div>}
            </div>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold mt-2">{meetup.title}</h1>
            <div className="mt-2 flex flex-wrap gap-3 text-[#4B5563]">
              <span className="flex items-center gap-1"><MapPin size={16} strokeWidth={2.5} /> {meetup.place}</span>
              {meetup.scheduled_at && (
                <span>{new Date(meetup.scheduled_at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
              )}
            </div>
            {meetup.description && <p className="text-[#4B5563] mt-3">{meetup.description}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {meetup.scheduled_at && (
              <button onClick={downloadIcs} className="brutal-btn bg-white text-sm" data-testid="download-ics-btn">
                <Download size={14} strokeWidth={2.5} /> Add to calendar
              </button>
            )}
            {isCreator && (
              <>
                <button onClick={openEdit} className="brutal-btn bg-[#FFD93D] text-sm" data-testid="edit-meetup-btn">
                  <Pencil size={14} strokeWidth={2.5} /> Edit
                </button>
                <button onClick={remove} className="brutal-btn bg-white text-sm" data-testid="delete-meetup-btn">
                  <Trash2 size={14} strokeWidth={2.5} /> Delete
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Edit modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setEditOpen(false)}>
          <form
            onSubmit={saveEdit}
            onClick={(e) => e.stopPropagation()}
            className="brutal-card p-6 w-full max-w-lg space-y-3"
            data-testid="edit-meetup-form"
          >
            <h3 className="font-heading text-xl font-bold">Edit meetup</h3>
            <div>
              <label className="text-sm font-semibold block mb-1.5">Title</label>
              <input className="brutal-input" required value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} data-testid="edit-title-input" />
            </div>
            <div>
              <label className="text-sm font-semibold block mb-1.5">Place</label>
              <input className="brutal-input" required value={editForm.place} onChange={(e) => setEditForm({ ...editForm, place: e.target.value })} data-testid="edit-place-input" />
            </div>
            <div>
              <label className="text-sm font-semibold block mb-1.5">Description</label>
              <input className="brutal-input" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} data-testid="edit-description-input" />
            </div>
            <div>
              <label className="text-sm font-semibold block mb-1.5">Date & time</label>
              <input type="datetime-local" className="brutal-input" value={editForm.scheduled_at} onChange={(e) => setEditForm({ ...editForm, scheduled_at: e.target.value })} data-testid="edit-datetime-input" />
            </div>
            <div className="flex gap-2 pt-2">
              <button type="submit" className="brutal-btn bg-[#6BCB77] text-white" data-testid="save-edit-btn">Save</button>
              <button type="button" onClick={() => setEditOpen(false)} className="brutal-btn bg-white">Cancel</button>
            </div>
          </form>
        </div>
      )}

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
            {meetup.availability.length === 0 && <span className="text-sm text-[#9CA3AF]">No votes yet.</span>}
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
          <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
            <h2 className="font-heading text-xl font-bold">{pollClosed ? "Poll results" : "Pick the dates that work"}</h2>
            {pollClosed && <div className="brutal-pill bg-[#6BCB77] text-white"><Lock size={12} strokeWidth={2.5} /> Closed</div>}
          </div>
          <p className="text-sm text-[#4B5563] mb-4">
            {pollClosed ? "The host picked the winning date." : "Tap all that work for you. The host will lock in the winner."}
          </p>
          <ul className="space-y-3">
            {meetup.date_options.map((o) => {
              const votes = meetup.date_votes.filter((v) => v.option_ids.includes(o.id));
              const mine = myVotes.includes(o.id);
              const pct = Math.round((votes.length / totalMembers) * 100);
              const isWinner = meetup.winning_option_id === o.id;
              return (
                <li key={o.id}>
                  <div className={`brutal-card p-4 transition-all ${isWinner ? "bg-[#6BCB77]" : mine && !pollClosed ? "bg-[#FFD93D]" : "bg-white"}`}>
                    <button
                      type="button"
                      onClick={() => toggleOption(o.id)}
                      disabled={pollClosed}
                      className="w-full text-left"
                      data-testid={`date-option-${o.id}`}
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className={`font-heading font-bold ${isWinner ? "text-white" : ""}`}>
                          {isWinner && "🏆 "}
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
                    {isCreator && !pollClosed && (
                      <button
                        onClick={() => finalize(o.id)}
                        className="brutal-btn bg-[#1F2937] text-white text-xs mt-3"
                        data-testid={`finalize-option-${o.id}`}
                      >
                        <Lock size={12} strokeWidth={2.5} /> Pick this date
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Bring items */}
      <section className="brutal-card p-6 bg-[#FFF3C7]" data-testid="bring-section">
        <h2 className="font-heading text-xl font-bold mb-4 flex items-center gap-2">
          <Package size={18} strokeWidth={2.5} /> What to bring
        </h2>
        <form onSubmit={addBring} className="flex gap-2 mb-4">
          <input
            className="brutal-input"
            placeholder="e.g. Bluetooth speaker"
            value={bringName}
            onChange={(e) => setBringName(e.target.value)}
            data-testid="bring-name-input"
          />
          <button type="submit" className="brutal-btn bg-[#FF6B6B] text-white" data-testid="add-bring-btn">Add</button>
        </form>
        {meetup.bring_items.length === 0 ? (
          <div className="text-sm text-[#4B5563] italic">No items yet — be the first to suggest something.</div>
        ) : (
          <ul className="space-y-2">
            {meetup.bring_items.map((it) => {
              const claimer = memberById[it.claimed_by];
              const mine = it.claimed_by === user.id;
              return (
                <li key={it.id} className="flex items-center gap-2 flex-wrap brutal-card p-3 bg-white" data-testid={`bring-item-${it.id}`}>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold">{it.name}</div>
                    {claimer && (
                      <div className="text-xs text-[#4B5563] mt-0.5">
                        {mine ? "You've got it 👍" : `${claimer.name} is bringing this`}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => claimBring(it.id)}
                    className={`brutal-btn text-xs ${mine ? "bg-[#6BCB77] text-white" : claimer ? "bg-white" : "bg-[#FFD93D]"}`}
                    data-testid={`claim-bring-${it.id}`}
                  >
                    {mine ? "Release" : claimer ? "Swap" : "I'll bring it"}
                  </button>
                  {it.created_by === user.id && (
                    <button onClick={() => deleteBring(it.id)} className="brutal-btn bg-white text-xs" data-testid={`delete-bring-${it.id}`}>
                      <Trash2 size={12} strokeWidth={2.5} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Comments */}
      <section className="brutal-card p-6" data-testid="comments-section">
        <h2 className="font-heading text-xl font-bold mb-4 flex items-center gap-2">
          <MessageCircle size={18} strokeWidth={2.5} /> Chat
        </h2>
        <div className="space-y-3 mb-4">
          {meetup.comments.length === 0 && <div className="text-sm text-[#4B5563] italic">No messages yet — say hi 👋</div>}
          {meetup.comments.map((c) => {
            const author = memberById[c.user_id];
            const mine = c.user_id === user.id;
            return (
              <div key={c.id} className={`flex gap-3 ${mine ? "flex-row-reverse" : ""}`} data-testid={`comment-${c.id}`}>
                <div className="w-8 h-8 rounded-full border-2 border-[#1F2937] bg-[#FFF3C7] flex items-center justify-center flex-shrink-0">
                  <UserIcon size={16} strokeWidth={2.5} />
                </div>
                <div className={`brutal-card p-3 max-w-[75%] ${mine ? "bg-[#E3F2FD]" : "bg-white"}`}>
                  <div className="text-xs font-bold text-[#4B5563] mb-1 flex items-center gap-2">
                    <span>{author?.name || c.user_name || "Someone"}</span>
                    <span className="text-[#9CA3AF] font-normal">{new Date(c.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                    {mine && (
                      <button onClick={() => deleteComment(c.id)} className="text-[#9CA3AF] hover:text-[#FF6B6B]" data-testid={`delete-comment-${c.id}`}>
                        <Trash2 size={12} strokeWidth={2.5} />
                      </button>
                    )}
                  </div>
                  <div className="text-sm whitespace-pre-wrap break-words">{c.text}</div>
                </div>
              </div>
            );
          })}
        </div>
        <form onSubmit={addComment} className="flex gap-2">
          <input
            className="brutal-input"
            placeholder="Say something…"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            data-testid="comment-input"
          />
          <button type="submit" className="brutal-btn bg-[#FF6B6B] text-white" data-testid="submit-comment-btn">
            <Send size={14} strokeWidth={2.5} />
          </button>
        </form>
      </section>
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
