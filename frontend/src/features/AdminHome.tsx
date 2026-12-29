"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { LogOut, ShieldCheck } from "lucide-react";
const Admin = dynamic(() => import("./Admin"), {
  ssr: false,
  loading: () => <p>Loading admin tools…</p>,
});
export default function AdminHome({
  name,
  role,
}: {
  name: string;
  role: string;
}) {
  const [error, set] = useState("");
  useEffect(() => {
    const verify = async () => {
      try {
        const r = await fetch("/api/v1/me", { cache: "no-store" });
        if (r.status === 401) location.replace("/login");
        else if (r.ok && (await r.json()).role !== role) location.reload();
      } catch {}
    };
    const timer = setInterval(verify, 60000);
    window.addEventListener("focus", verify);
    window.addEventListener("pageshow", verify);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", verify);
      window.removeEventListener("pageshow", verify);
    };
  }, [role]);
  async function logout() {
    const r = await fetch("/api/v1/logout", { method: "POST" }).catch(
      () => null,
    );
    if (!r?.ok) {
      set("Sign out failed. Try again.");
      return;
    }
    sessionStorage.removeItem("fitai-plan-v1");
    location.replace("/login");
  }
  return (
    <div className="adminHome">
      <div className="staffTop">
        <a href="/">
          <img src="/fitai.svg" alt="FitAI Pro" width="166" />
        </a>
        <span>
          <ShieldCheck size={18} />
          {name}
        </span>
        <button className="chip" onClick={logout}>
          <LogOut size={16} />
          Sign out
        </button>
      </div>
      <main>
        {error && <p role="alert">{error}</p>}
        <div className="eyebrow">Platform management</div>
        <h1>
          {role === "admin" ? "Super Admin" : "Staff"} <em>Dashboard</em>
        </h1>
        <Admin />
      </main>
    </div>
  );
}
