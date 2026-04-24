import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import { Plus, Users, Copy } from "lucide-react";

export default function Groups() {
  const [groups, setGroups] = useState([]);
  const [mode, setMode] = useState(null); // null | "create" | "join"
  const [form, setForm] = useState({ name: "", description: "", emoji: "🎉" });
  const [invite, setInvite] = useState("");

  const load = async () => {
    const r = await api.get("/groups");
    setGroups(r.data);
  };
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/groups", form);
      toast.success("Group created!");
      setMode(null);
      setForm({ name: "", description: "", emoji: "🎉" });
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };
  const join = async (e) => {
    e.preventDefault();
    try {
      await api.post("/groups/join", { invite_code: invite });
      toast.success("Joined group!");
      setMode(null);
      setInvite("");
      load();
    } catch (e) { toast.error(formatApiErrorDetail(e.response?.data?.detail)); }
  };

  const copyCode = (code) => {
    navigator.clipboard.writeText(code);
    toast.success("Invite code copied");
  };

  return (
    <div className="space-y-6" data-testid="groups-page">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-heading text-3xl font-bold">Your groups</h1>
          <p className="text-[#4B5563]">Create a circle or join one with an invite code.</p>
        </div>
        <div className="flex gap-2">
          <button className="brutal-btn bg-[#FFD93D]" onClick={() => setMode("join")} data-testid="open-join-group">
            Join
          </button>
          <button className="brutal-btn bg-[#FF6B6B] text-white" onClick={() => setMode("create")} data-testid="open-create-group">
            <Plus size={16} strokeWidth={2.5} /> Create
          </button>
        </div>
      </div>

      {mode === "create" && (
        <form onSubmit={create} className="brutal-card p-6 grid grid-cols-1 sm:grid-cols-[80px_1fr] gap-4" data-testid="create-group-form">
          <div>
            <label className="text-sm font-semibold block mb-1.5">Emoji</label>
            <input className="brutal-input text-center text-2xl" value={form.emoji} onChange={(e) => setForm({ ...form, emoji: e.target.value })} data-testid="group-emoji-input" />
          </div>
          <div>
            <label className="text-sm font-semibold block mb-1.5">Name</label>
            <input className="brutal-input mb-3" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="group-name-input" />
            <label className="text-sm font-semibold block mb-1.5">Description</label>
            <input className="brutal-input mb-3" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="group-description-input" />
            <div className="flex gap-2">
              <button type="submit" className="brutal-btn bg-[#6BCB77] text-white" data-testid="submit-create-group">Create</button>
              <button type="button" className="brutal-btn bg-white" onClick={() => setMode(null)}>Cancel</button>
            </div>
          </div>
        </form>
      )}

      {mode === "join" && (
        <form onSubmit={join} className="brutal-card p-6" data-testid="join-group-form">
          <label className="text-sm font-semibold block mb-1.5">Invite code</label>
          <div className="flex gap-2">
            <input className="brutal-input uppercase tracking-widest" required value={invite} onChange={(e) => setInvite(e.target.value.toUpperCase())} data-testid="join-code-input" />
            <button type="submit" className="brutal-btn bg-[#6BCB77] text-white" data-testid="submit-join-group">Join</button>
            <button type="button" className="brutal-btn bg-white" onClick={() => setMode(null)}>Cancel</button>
          </div>
        </form>
      )}

      {groups.length === 0 ? (
        <div className="brutal-card p-10 text-center">
          <Users size={40} strokeWidth={2.5} className="mx-auto mb-3" />
          <div className="font-heading font-bold text-xl">No groups yet</div>
          <div className="text-sm text-[#4B5563] mt-1">Create one to start planning with your friends.</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groups.map((g) => (
            <div key={g.id} className="brutal-card brutal-card-hover p-5" data-testid={`group-card-${g.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-3xl">{g.emoji || "🎉"}</div>
                  <div className="font-heading font-bold text-xl mt-1">{g.name}</div>
                  <div className="text-sm text-[#4B5563] mt-0.5">{g.description}</div>
                </div>
                <div className="brutal-pill bg-[#E3F2FD]">{g.member_ids?.length || 0} members</div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2">
                <button onClick={() => copyCode(g.invite_code)} className="brutal-pill bg-[#FFF3C7]" data-testid={`copy-code-${g.id}`}>
                  <Copy size={12} strokeWidth={2.5} /> {g.invite_code}
                </button>
                <Link to={`/groups/${g.id}`} className="brutal-btn bg-[#FFD93D] text-sm" data-testid={`open-group-${g.id}`}>Open</Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
