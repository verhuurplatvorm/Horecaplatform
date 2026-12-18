import { Topbar } from "@/components/layout/topbar";
import { Card, CardContent } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BACKUP_BUCKET, BACKUP_KEEP, isGroupAdmin } from "@/lib/backup/create-backup";
import { CreateBackupButton } from "@/components/backups/create-backup-button";
import { DisconnectDriveButton } from "@/components/backups/disconnect-drive-button";
import { getCurrentGroupId } from "@/lib/supabase/current-group";
import { DRIVE_FOLDER_NAME, isDriveConfigured } from "@/lib/google-drive/drive";

const DRIVE_MESSAGES: Record<string, { text: string; ok: boolean }> = {
  gekoppeld: { text: "Google Drive is gekoppeld. De back-ups komen voortaan ook in je Drive.", ok: true },
  geannuleerd: { text: "Koppelen geannuleerd.", ok: false },
  ongeldig: { text: "Koppelen mislukt (verlopen of ongeldige aanvraag). Probeer het opnieuw.", ok: false },
  geen_token: { text: "Google gaf geen blijvende toegang terug. Probeer opnieuw te koppelen.", ok: false },
  geen_rechten: { text: "Alleen beheerders kunnen Google Drive koppelen.", ok: false },
  niet_ingesteld: { text: "De Google-koppeling is nog niet ingesteld in Vercel (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).", ok: false },
  fout: { text: "Koppelen mislukt. Controleer of de Google Drive API aan staat en probeer opnieuw.", ok: false },
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam", dateStyle: "medium", timeStyle: "short" });
}

export const dynamic = "force-dynamic";

function formatSize(bytes: number): string {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} kB`;
}

/** Server-side: is de datum ouder dan zoveel dagen (of ontbreekt hij)? */
function isOlderThanDays(date: Date | null, days: number): boolean {
  return !date || Date.now() - date.getTime() > days * 24 * 3600 * 1000;
}

export default async function BackupsPage({
  searchParams,
}: {
  searchParams: Promise<{ drive?: string }>;
}) {
  const { drive: driveStatus } = await searchParams;
  const driveMessage = driveStatus ? DRIVE_MESSAGES[driveStatus] : undefined;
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

  const adminClient = createAdminClient();
  const groupId = await getCurrentGroupId(supabase);
  const { data: driveConn } = groupId
    ? await adminClient
        .from("google_drive_connections")
        .select("google_email, folder_id, last_upload_at, last_error")
        .eq("group_id", groupId)
        .maybeSingle()
    : { data: null };
  const driveConfigured = isDriveConfigured();

  const { data: files } = await adminClient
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

        {driveMessage && (
          <div
            className={`rounded-lg border p-3 text-sm ${
              driveMessage.ok ? "border-teal/40 bg-teal/5" : "border-danger/40 bg-danger/5"
            }`}
          >
            {driveMessage.text}
          </div>
        )}

        <Card>
          <CardContent className="space-y-2 p-5">
            <h2 className="font-medium">Google Drive</h2>
            {!driveConfigured ? (
              <p className="text-sm text-muted">
                Nog niet ingesteld: voeg in Vercel de omgevingsvariabelen GOOGLE_CLIENT_ID en GOOGLE_CLIENT_SECRET
                toe (zie het stappenplan), daarna verschijnt hier de knop om te koppelen.
              </p>
            ) : driveConn ? (
              <>
                <p className="text-sm">
                  Gekoppeld met <span className="font-medium">{driveConn.google_email ?? "Google-account"}</span>. Elke
                  back-up komt ook in de map{" "}
                  {driveConn.folder_id ? (
                    <a
                      href={`https://drive.google.com/drive/folders/${driveConn.folder_id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-teal underline"
                    >
                      {DRIVE_FOLDER_NAME}
                    </a>
                  ) : (
                    DRIVE_FOLDER_NAME
                  )}
                  .
                </p>
                <p className="text-sm text-muted">
                  {driveConn.last_upload_at
                    ? `Laatst naar Drive gezet: ${formatDateTime(driveConn.last_upload_at)}.`
                    : "Nog geen back-up naar Drive gezet — klik op “Nu back-up maken” om te testen."}
                </p>
                {driveConn.last_error && (
                  <p className="text-sm text-danger">Laatste poging mislukt: {driveConn.last_error}</p>
                )}
                <DisconnectDriveButton />
              </>
            ) : (
              <>
                <p className="text-sm text-muted">
                  Koppel een Google-account, dan wordt elke back-up ook automatisch in Google Drive gezet — een
                  kopie buiten Supabase. Culilogic krijgt alleen toegang tot de map die het zelf aanmaakt, niet tot
                  de rest van je Drive.
                </p>
                <a
                  href="/api/google-drive/connect"
                  className="inline-flex items-center rounded-md bg-teal px-4 py-2 text-sm font-medium text-white"
                >
                  Google Drive koppelen
                </a>
              </>
            )}
          </CardContent>
        </Card>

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
<div className="flex justify-end gap-4">
                        {f.name.includes("voor-terugzetten") && (
                          <span className="text-xs text-muted self-center">veiligheidsback-up</span>
                        )}
                        <a
                          href={`/api/backups/download?bestand=${encodeURIComponent(f.name)}`}
                          className="text-teal underline"
                        >
                          Downloaden
                        </a>
                        <a
                          href={`/beheer/backups/terugzetten?bestand=${encodeURIComponent(f.name)}`}
                          className="text-danger underline"
                        >
                          Terugzetten
                        </a>
                      </div>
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
