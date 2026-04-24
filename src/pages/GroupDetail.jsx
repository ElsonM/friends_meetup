import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api, formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import { Copy, ArrowLeft, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function GroupDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [group, setGroup] = useState(null);

  const load = async () => {
    try {
      const r = await api.get(`/groups/${id}`);
      setGroup(r.data);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };
  useEffect(() => { load(); }, [id]);

  const copyCode = () => {
    navigator.clipboard.writeText(group.invite_code);
    toast.success("Invite code copied");
  };

  const leave = async () => {
    if (!window.confirm("Leave this group?")) return;
    await api.delete(`/groups/${id}/members/${user.id}`);
    toast.success("You left the group");
    window.location.href = "/groups";
  };

  if (!group) return <div className="brutal-card p-6 font-heading">Loading…</div>;

  return (
    <div className="space-y-6" data-testid="group-detail">
      <Link to="/groups" className="inline-flex items-center gap-1 text-sm font-bold underline">
        <ArrowLeft size={14} strokeWidth={2.5} /> Back
      </Link>

      <div className="brutal-card p-6 sm:p-8 bg-[#E3F2FD]">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="text-4xl">{group.emoji || "🎉"}</div>
            <h1 className="font-heading text-3xl font-bold mt-1">{group.name}</h1>
            <p className="text-[#4B5563] mt-1">{group.description}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <button onClick={copyCode} className="brutal-pill bg-[#FFF3C7]" data-testid="group-invite-code">
              <Copy size={12} strokeWidth={2.5} /> {group.invite_code}
            </button>
            <button onClick={leave} className="brutal-btn bg-white text-sm" data-testid="leave-group-btn">
              <LogOut size={14} strokeWidth={2.5} /> Leave group
            </button>
          </div>
        </div>
      </div>

      <section className="brutal-card p-6">
        <h2 className="font-heading text-xl font-bold mb-4">Members</h2>
        <div className="flex flex-wrap gap-3">
          {group.members?.map((m) => (
            <div key={m.id} className="brutal-pill bg-white" data-testid={`member-${m.id}`}>
              {m.name}{m.id === group.owner_id ? " · owner" : ""}
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link to={`/meetups?group=${group.id}`} className="brutal-card brutal-card-hover p-5">
          <div className="font-heading text-lg font-bold">Plan a meetup →</div>
          <div className="text-sm text-[#4B5563]">Pick a time and place, let your crew vote.</div>
        </Link>
        <Link to={`/events?group=${group.id}`} className="brutal-card brutal-card-hover p-5 bg-[#FCE4EC]">
          <div className="font-heading text-lg font-bold">Add a birthday 🎂</div>
          <div className="text-sm text-[#4B5563]">Never forget an important date.</div>
        </Link>
      </div>
    </div>
  );
}
