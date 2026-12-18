import { Topbar } from "@/components/layout/topbar";
import { RestoreBackupForm } from "@/components/backups/restore-backup-form";

export default async function RestoreBackupPage({
  searchParams,
}: {
  searchParams: Promise<{ bestand?: string }>;
}) {
  const { bestand } = await searchParams;
  return (
    <>
      <Topbar title="Back-up terugzetten" />
      <main className="space-y-4 p-6">
        <RestoreBackupForm name={bestand ?? ""} />
      </main>
    </>
  );
}
