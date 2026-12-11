import { notFound, redirect } from "next/navigation";
import { getPortalSession } from "@/lib/portal/auth";
import { getBlobAccessMode, isBlobConfigured } from "@/lib/portal/blob";
import {
  getClientById,
  listClientAssets,
  listClientFolders,
  stripAssetBlobUrl,
} from "@/lib/portal/db";
import AdminClientInspector from "./AdminClientInspector";

export default async function AdminClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getPortalSession();
  if (!session || session.role !== "admin") {
    redirect("/portal/login");
  }

  const { id } = await params;
  const client = await getClientById(id);
  if (!client) {
    notFound();
  }

  const [folders, assetRecords] = await Promise.all([
    listClientFolders(client.id),
    listClientAssets({ clientId: client.id }),
  ]);

  return (
    <AdminClientInspector
      initialClient={client}
      initialFolders={folders}
      initialAssets={assetRecords.map(stripAssetBlobUrl)}
      blobAccess={getBlobAccessMode()}
      blobConfigured={isBlobConfigured()}
    />
  );
}
