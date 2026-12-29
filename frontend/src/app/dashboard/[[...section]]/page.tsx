import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import AdminHome from "../../../features/AdminHome";
import Dashboard from "../../../features/Dashboard";
import { modules, dashboard } from "../../../lib/data";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Member workspace",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const path =
    "/dashboard" + ((await params).section || []).map((s) => "/" + s).join("");
  if(path==="/dashboard/muscle-anatomy")redirect(dashboard(5));
  const i = modules.findIndex((_, n) => dashboard(n) === path);
  const admin = path === "/dashboard/admin";
  const business=path==="/dashboard/business";
  const billing=path==="/dashboard/billing";
  if (i < 0 && !admin && !business && !billing) notFound();
  const token = (await cookies()).get("fitai_session")?.value;
  const apiBase = process.env.VERCEL ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL : "http://127.0.0.1:8110";
  const valid =
    token &&
    /^[a-zA-Z0-9_-]{43}$/.test(token) &&
    (await fetch(apiBase + "/api/v1/me", {
      headers: { cookie: "fitai_session=" + token },
      cache: "no-store",
      signal: AbortSignal.timeout(18000),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => false));
  if (!valid) redirect("/login?next=" + encodeURIComponent(path));
  if (admin && valid.role === "user") redirect("/dashboard");
  if(valid.role!=="user"){if(!admin)redirect("/dashboard/admin");return <AdminHome name={valid.name} role={valid.role}/>;}
  return <Dashboard i={business?modules.length+1:billing?modules.length+2:i} />;
}
