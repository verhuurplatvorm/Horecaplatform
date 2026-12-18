import { Topbar } from "@/components/layout/topbar";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BACKUP_BUCKET, BACKUP_KEEP, isGroupAdmin } from "@/lib/backup/create-backup";
import { CreateBackupButton } from "@/components/backups/create-backup-button";

export const dynamic = "force-dynamic";

function formatSize(bytes: number): string {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} kB`;
}

/** Server-side: is de datum ouder dan zoveel dagen (of ontbreekt hij)? */
function isOlderThanDays(date: Date | null, days: number): boolean {
  return !date || Date.now() - date.getTime() > days * 24 * 3600 * 1000;
}

export default async function BackupsPage() {
  const supabase = await createClient();
  const admin = await isGroupAdmin(supabase);

  if (!admin) {
    return (
      <>
        <Topbar title="Back-ups" />
        <main className="p-6">
          <p className="text-sm text-muted">Alleen beheerders kunnen back-ups bekijken.</p>
        </main>
      </>
    );
  }

  const { data: files } = await createAdminClient()
    .storage.from(BACKUP_BUCKET)
    .list("", { limit: 100, sortBy: { column: "name", order: "desc" } });
  const backups = (files ?? []).filter((f) => f.name.endsWith(".json.gz"));
  const latest = backups[0];
  const latestDate = latest?.created_at ? new Date(latest.created_at) : null;
  const tooOld = isOlderThanDays(latestDate, 8);

  return (
    <>
      <Topbar title="Back-ups" />
      <main className="space-y-4 p-6">
        <p className="text-sm text-muted">
          Elke maandagnacht wordt automatisch een volledige back-up gemaakt van alle gegevens
          (ingrediënten, prijzen, recepten, menukaarten, HACCP, stickers, enz.). De laatste {BACKUP_KEEP} worden
          bewaard. Download er af en toe één en zet die in Google Drive of op je pc — dan staat er ook een kopie
          buiten Supabase.
        </p>

        {tooOld && (
          <div className="rounded-lg border border-copper/40 bg-copper/5 p-3 text-sm">
            {latestDate
              ? "De laatste back-up is ouder dan een week — controleer of de automatische back-up nog draait."
              : "Er is nog geen back-up. Maak hieronder de eerste."}
          </div>
        )}

        <CreateBackupButton />

        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-5 py-3 font-medium">Gemaakt op</th>
                  <th className="px-5 py-3 font-medium">Grootte</th>
                  <th className="px-5 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {backups.map((f) => (
                  <tr key={f.name} className="border-t border-border">
                    <td className="px-5 py-3">
                      {f.created_at
                        ? new Date(f.created_at).toLocaleString("nl-NL", {
                            timeZone: "Europe/Amsterdam",
                            dateStyle: "medium",
                            timeStyle: "short",
                          })
                        : f.name}
                    </td>
                    <td className="px-5 py-3 tabular text-muted">
                      {typeof f.metadata?.size === "number" ? formatSize(f.metadata.size) : "—"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <a
                        href={`/api/backups/download?bestand=${encodeURIComponent(f.name)}`}
                        className="text-teal underline"
                      >
                        Downloaden
                      </a>
                    </td>
                  </tr>
                ))}
                {backups.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-5 py-8 text-center text-muted">
                      Nog geen back-ups.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
