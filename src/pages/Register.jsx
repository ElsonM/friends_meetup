import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";

export default function Register() {
  const [form, setForm] = useState({ name: "", email: "", password: "", birthday: "" });
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const upd = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const payload = { ...form };
    if (!payload.birthday) delete payload.birthday;
    const r = await register(payload);
    setLoading(false);
    if (r.ok) {
      toast.success("Welcome to Hangout!");
      navigate("/");
    } else {
      toast.error(r.error);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#FDFBF7]">
      <form onSubmit={submit} className="w-full max-w-md brutal-card p-8 fade-up" data-testid="register-form">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-3xl">🎉</span>
          <h1 className="font-heading text-3xl font-bold">Create your account</h1>
        </div>
        <p className="text-sm text-[#4B5563] mb-6">Start planning hangouts with your friends.</p>

        <label className="text-sm font-semibold block mb-1.5">Name</label>
        <input
          className="brutal-input mb-4"
          value={form.name}
          onChange={upd("name")}
          required
          data-testid="register-name-input"
        />

        <label className="text-sm font-semibold block mb-1.5">Email</label>
        <input
          className="brutal-input mb-4"
          type="email"
          value={form.email}
          onChange={upd("email")}
          required
          data-testid="register-email-input"
        />

        <label className="text-sm font-semibold block mb-1.5">Password</label>
        <input
          className="brutal-input mb-4"
          type="password"
          value={form.password}
          onChange={upd("password")}
          required
          minLength={6}
          data-testid="register-password-input"
        />

        <label className="text-sm font-semibold block mb-1.5">Birthday <span className="text-[#9CA3AF] font-normal">(optional)</span></label>
        <input
          className="brutal-input mb-6"
          type="date"
          value={form.birthday}
          onChange={upd("birthday")}
          data-testid="register-birthday-input"
        />

        <button
          type="submit"
          disabled={loading}
          className="brutal-btn bg-[#FF6B6B] text-white w-full"
          data-testid="register-submit-button"
        >
          {loading ? "Creating…" : "Create account"}
        </button>

        <div className="text-sm text-center mt-6 text-[#4B5563]">
          Already have an account?{" "}
          <Link to="/login" className="font-bold underline" data-testid="go-to-login">
            Sign in
          </Link>
        </div>
      </form>
    </div>
  );
}
