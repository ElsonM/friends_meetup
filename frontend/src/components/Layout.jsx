import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { CalendarHeart, Users, PartyPopper, Cake, LayoutDashboard, LogOut, UserCircle2, CalendarDays, Images } from "lucide-react";

const NavItem = ({ to, icon: Icon, label, testid }) => (
  <NavLink
    to={to}
    data-testid={testid}
    className={({ isActive }) =>
      `flex items-center gap-3 px-4 py-2.5 rounded-xl font-semibold text-sm transition-all ${
        isActive
          ? "bg-[#FFD93D] border-2 border-[#1F2937] shadow-[3px_3px_0_0_rgba(31,41,55,1)]"
          : "hover:bg-black/5 border-2 border-transparent"
      }`
    }
  >
    <Icon size={18} strokeWidth={2.5} />
    <span>{label}</span>
  </NavLink>
);

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-[#FDFBF7]">
      <header className="sticky top-0 z-40 bg-[#FDFBF7]/90 backdrop-blur-md border-b-2 border-[#1F2937] px-4 sm:px-8 py-3 flex items-center justify-between">
        <NavLink to="/" className="font-heading text-2xl font-bold flex items-center gap-2" data-testid="brand-logo">
          <span className="text-3xl">🎉</span>
          <span>Hangout</span>
        </NavLink>
        <div className="flex items-center gap-3">
          <NavLink
            to="/profile"
            className="brutal-pill bg-[#E3F2FD]"
            data-testid="nav-profile-link"
          >
            <UserCircle2 size={14} strokeWidth={2.5} />
            {user?.name || "You"}
          </NavLink>
          <button
            onClick={handleLogout}
            className="brutal-btn bg-white text-[#1F2937]"
            data-testid="logout-button"
          >
            <LogOut size={16} strokeWidth={2.5} />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-8">
        <aside className="hidden md:flex flex-col gap-2">
          <NavItem to="/" icon={LayoutDashboard} label="Dashboard" testid="nav-dashboard-link" />
          <NavItem to="/calendar" icon={CalendarDays} label="Calendar" testid="nav-calendar-link" />
          <NavItem to="/groups" icon={Users} label="Groups" testid="nav-groups-link" />
          <NavItem to="/meetups" icon={PartyPopper} label="Meetups" testid="nav-meetups-link" />
          <NavItem to="/events" icon={Cake} label="Birthdays & Events" testid="nav-events-link" />
          <div className="mt-6 brutal-card p-4 bg-[#FFF3C7]">
            <div className="font-heading font-bold text-sm mb-1 flex items-center gap-1">
              <CalendarHeart size={16} strokeWidth={2.5} /> Tip
            </div>
            <div className="text-xs text-[#4B5563] leading-relaxed">
              Share your group's invite code so friends can join and vote on the next hangout.
            </div>
          </div>
        </aside>

        {/* Mobile nav */}
        <div className="md:hidden flex gap-2 overflow-x-auto -mx-2 px-2 pb-2">
          <NavItem to="/" icon={LayoutDashboard} label="Home" testid="nav-dashboard-link-m" />
          <NavItem to="/calendar" icon={CalendarDays} label="Calendar" testid="nav-calendar-link-m" />
          <NavItem to="/groups" icon={Users} label="Groups" testid="nav-groups-link-m" />
          <NavItem to="/meetups" icon={PartyPopper} label="Meetups" testid="nav-meetups-link-m" />
          <NavItem to="/events" icon={Cake} label="Events" testid="nav-events-link-m" />
          <NavItem to="/memories" icon={Images} label="Memories" testid="nav-memories-link-m" />
        </div>

        <main className="fade-up min-w-0">{children}</main>
      </div>
    </div>
  );
}
