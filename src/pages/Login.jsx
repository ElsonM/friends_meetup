import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const r = await login(email, password);
    setLoading(false);
    if (r.ok) {
      toast.success("Welcome back!");
      navigate("/");
    } else {
      toast.error(r.error);
    }
  };

  return (
    <div className="min-h-screen grid md:grid-cols-2">
      <div
        className="hidden md:block bg-cover bg-center border-r-2 border-[#1F2937]"
        style={{
          backgroundImage:
            "url('https://images.unsplash.com/photo-1642775073532-65020022b8d0?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2NzV8MHwxfHNlYXJjaHw0fHxncm91cCUyMG9mJTIwZnJpZW5kcyUyMGxhdWdoaW5nfGVufDB8fHx8MTc3Njk1MjQ2MHww&ixlib=rb-4.1.0&q=85')",
        }}
      >
        <div className="h-full w-full bg-[#1F2937]/20 flex items-end p-10">
          <div className="brutal-card p-5 bg-white max-w-sm">
            <div className="font-heading text-xl font-bold">Plan hangouts. Remember birthdays.</div>
            <div className="text-sm text-[#4B5563] mt-1">The cozy way to keep your crew together.</div>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center p-6 sm:p-10 bg-[#FDFBF7]">
        <form onSubmit={submit} className="w-full max-w-md brutal-card p-8 fade-up" data-testid="login-form">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-3xl">🎉</span>
            <h1 className="font-heading text-3xl font-bold">Hangout</h1>
          </div>
          <p className="text-sm text-[#4B5563] mb-6">Sign in to jump back in.</p>

          <label className="text-sm font-semibold block mb-1.5">Email</label>
          <input
            className="brutal-input mb-4"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            data-testid="login-email-input"
          />

          <label className="text-sm font-semibold block mb-1.5">Password</label>
          <input
            className="brutal-input mb-6"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            data-testid="login-password-input"
          />

          <button
            type="submit"
            disabled={loading}
            className="brutal-btn bg-[#FF6B6B] text-white w-full"
            data-testid="login-submit-button"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>

          <div className="text-sm text-center mt-6 text-[#4B5563]">
            No account yet?{" "}
            <Link to="/register" className="font-bold underline" data-testid="go-to-register">
              Create one
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
