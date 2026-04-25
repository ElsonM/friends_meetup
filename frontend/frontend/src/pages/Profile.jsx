import { useAuth } from "../context/AuthContext";
import { UserCircle2, Mail, Cake as CakeIcon } from "lucide-react";

export default function Profile() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="space-y-6" data-testid="profile-page">
      <h1 className="font-heading text-3xl font-bold">Your profile</h1>
      <div className="brutal-card p-6 bg-[#FFF3C7]">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full border-2 border-[#1F2937] bg-white flex items-center justify-center">
            <UserCircle2 size={40} strokeWidth={2} />
          </div>
          <div>
            <div className="font-heading text-2xl font-bold">{user.name}</div>
            <div className="text-sm text-[#4B5563] flex items-center gap-1"><Mail size={14} strokeWidth={2.5} />{user.email}</div>
            {user.birthday && (
              <div className="text-sm text-[#4B5563] flex items-center gap-1 mt-0.5">
                <CakeIcon size={14} strokeWidth={2.5} /> {new Date(user.birthday + "T00:00:00").toLocaleDateString(undefined, { month: "long", day: "numeric" })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
