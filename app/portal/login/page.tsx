import { redirect } from "next/navigation";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getPortalSession } from "@/lib/portal/auth";
import LoginForm from "./LoginForm";

export default async function PortalLoginPage() {
  const session = await getPortalSession();
  if (session?.role === "admin") {
    redirect("/portal/admin");
  }
  if (session?.role === "client") {
    redirect("/portal");
  }

  return (
    <div className="max-w-md mx-auto py-8 md:py-16">
      <div className="panel brackets rounded-md p-6 md:p-8 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-cyan-300">
            <ShieldCheck size={14} />
            <span>Client Portal</span>
          </div>
          <h1 className="text-2xl md:text-3xl text-slate-100">Sign In</h1>
          <p className="text-sm text-slate-400">
            Access your private workspace to update business details and upload project photos.
          </p>
        </div>

        <div className="codec-line" />

        <LoginForm />

        <p className="text-xs text-slate-400 text-center pt-2">
          Need portal access or a password reset?{" "}
          <Link href="/contact" className="text-cyan-300 hover:underline">
            Message Riley
          </Link>
        </p>
      </div>
    </div>
  );
}
