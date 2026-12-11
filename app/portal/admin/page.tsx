import { redirect } from "next/navigation";
import { getPortalSession } from "@/lib/portal/auth";
import { getBlobAccessMode, isBlobConfigured } from "@/lib/portal/blob";
import { listClientsWithStats } from "@/lib/portal/db";
import AdminDashboardClient from "./AdminDashboardClient";

export default async function PortalAdminPage() {
  const session = await getPortalSession();
  if (!session || session.role !== "admin") {
    redirect("/portal/login");
  }

  const clients = await listClientsWithStats();

  return (
    <AdminDashboardClient
      adminEmail={session.email}
      initialClients={clients}
      blobConfigured={isBlobConfigured()}
      blobAccess={getBlobAccessMode()}
    />
  );
}
