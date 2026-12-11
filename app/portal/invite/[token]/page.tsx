import Link from "next/link";
import { AlertTriangle, KeyRound } from "lucide-react";
import { hashToken } from "@/lib/portal/auth";
import { getClientByInviteTokenHash } from "@/lib/portal/db";
import InviteAcceptForm from "./InviteAcceptForm";

export default async function PortalInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const client =
    token && token.length >= 16
      ? await getClientByInviteTokenHash(hashToken(token))
      : null;

  if (!client) {
    return (
      <div className="max-w-md mx-auto py-8 md:py-16">
        <div className="panel brackets rounded-md p-6 md:p-8 space-y-5 text-center">
          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/10 text-amber-300">
            <AlertTriangle size={20} />
          </div>
          <h1 className="text-xl md:text-2xl text-slate-100">Invite Link Expired</h1>
          <p className="text-sm text-slate-400">
            This invite link is no longer valid or has already been used. Ask Riley for a fresh portal invite, or sign in if you already set a password.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link href="/portal/login" className="btn btn-primary">
              Go to Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-8 md:py-16">
      <div className="panel brackets rounded-md p-6 md:p-8 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-cyan-300">
            <KeyRound size={14} />
            <span>Portal Setup</span>
          </div>
          <h1 className="text-2xl md:text-3xl text-slate-100">
            Welcome, {client.businessName}
          </h1>
          <p className="text-sm text-slate-400">
            Choose a password to activate your private Rogue Salad client workspace.
          </p>
        </div>

        <div className="codec-line" />

        <InviteAcceptForm token={token} email={client.email} />
      </div>
    </div>
  );
}
