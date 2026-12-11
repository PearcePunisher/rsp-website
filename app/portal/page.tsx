import { redirect } from "next/navigation";
import { getPortalSession } from "@/lib/portal/auth";
import { getBlobAccessMode, isBlobConfigured } from "@/lib/portal/blob";
import {
  getClientById,
  listClientAssets,
  listClientFolders,
  stripAssetBlobUrl,
} from "@/lib/portal/db";
import ClientPortalWorkspace from "./components/ClientPortalWorkspace";

export default async function ClientPortalPage() {
  const session = await getPortalSession();
  if (!session) {
    redirect("/portal/login");
  }
  if (session.role === "admin") {
    redirect("/portal/admin");
  }

  const client = await getClientById(session.clientId!);
  if (!client || !client.isActive) {
    redirect("/portal/login");
  }

  const [folders, assetRecords] = await Promise.all([
    listClientFolders(client.id),
    listClientAssets({ clientId: client.id }),
  ]);

  return (
    <ClientPortalWorkspace
      initialClient={client}
      initialFolders={folders}
      initialAssets={assetRecords.map(stripAssetBlobUrl)}
      blobAccess={getBlobAccessMode()}
      blobConfigured={isBlobConfigured()}
    />
  );
}
