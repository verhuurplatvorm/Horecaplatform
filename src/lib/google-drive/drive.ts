/**
 * Minimale Google Drive-koppeling (zonder extra pakketten) voor het
 * wegzetten van back-ups. Scope "drive.file": Culilogic ziet en beheert
 * alleen de bestanden en mappen die het zelf heeft aangemaakt — niets
 * anders uit je Drive.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const DRIVE_FOLDER_NAME = "Culilogic back-ups";
/** Zoveel back-ups in Drive bewaren (±1 jaar wekelijks). */
export const DRIVE_KEEP = 52;

export function isDriveConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function driveRedirectUri(origin: string): string {
  return `${origin}/api/google-drive/callback`;
}

export function buildAuthUrl(origin: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: driveRedirectUri(origin),
    response_type: "code",
    scope: `openid email ${DRIVE_SCOPE}`,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      ...body,
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(`Google weigert de aanmelding: ${json.error_description ?? json.error ?? res.status}`);
  }
  return json as { access_token: string; refresh_token?: string; id_token?: string };
}

export async function exchangeCode(code: string, origin: string) {
  const tokens = await tokenRequest({
    code,
    grant_type: "authorization_code",
    redirect_uri: driveRedirectUri(origin),
  });
  let email: string | null = null;
  if (tokens.id_token) {
    try {
      const payload = JSON.parse(Buffer.from(tokens.id_token.split(".")[1], "base64url").toString());
      email = payload.email ?? null;
    } catch {
      email = null;
    }
  }
  return { ...tokens, email };
}

export async function getAccessToken(refreshToken: string): Promise<string> {
  const t = await tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" });
  return t.access_token;
}

async function driveFetch(accessToken: string, url: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, ...(init.headers ?? {}) },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google Drive-fout (${res.status}): ${text.slice(0, 200)}`);
  }
  return res;
}

/** Geeft de back-upmap terug; maakt hem (opnieuw) aan als hij ontbreekt of in de prullenbak ligt. */
export async function ensureFolder(accessToken: string, folderId: string | null): Promise<string> {
  if (folderId) {
    try {
      const res = await driveFetch(
        accessToken,
        `https://www.googleapis.com/drive/v3/files/${folderId}?fields=id,trashed`
      );
      const f = await res.json();
      if (!f.trashed) return folderId;
    } catch {
      // map weg: hieronder opnieuw aanmaken
    }
  }
  const res = await driveFetch(accessToken, "https://www.googleapis.com/drive/v3/files?fields=id", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: DRIVE_FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  return (await res.json()).id as string;
}

/** Uploadt een bestand (resumable upload, ook geschikt voor grotere back-ups). */
export async function uploadFile(
  accessToken: string,
  folderId: string,
  name: string,
  content: Buffer,
  mimeType: string
): Promise<string> {
  const init = await driveFetch(
    accessToken,
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": mimeType,
        "X-Upload-Content-Length": String(content.length),
      },
      body: JSON.stringify({ name, parents: [folderId] }),
    }
  );
  const location = init.headers.get("location");
  if (!location) throw new Error("Google Drive gaf geen uploadadres terug.");
  const put = await fetch(location, {
    method: "PUT",
    headers: { "Content-Type": mimeType, "Content-Length": String(content.length) },
    body: new Uint8Array(content),
  });
  if (!put.ok) throw new Error(`Uploaden naar Google Drive mislukt (${put.status}).`);
  return (await put.json()).id as string;
}

/** Ruimt oude back-ups in de map op (alleen bestanden die Culilogic zelf maakte). */
export async function pruneFolder(accessToken: string, folderId: string, keep: number) {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false and name contains 'culilogic-backup-'`);
  const res = await driveFetch(
    accessToken,
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=name desc&pageSize=500&fields=files(id,name)`
  );
  const files = ((await res.json()).files ?? []) as { id: string }[];
  for (const f of files.slice(keep)) {
    await driveFetch(accessToken, `https://www.googleapis.com/drive/v3/files/${f.id}`, { method: "DELETE" });
  }
}

/**
 * Zet een back-up in Google Drive voor elke gekoppelde groep. Fouten worden
 * vastgelegd (zichtbaar op Beheer → Back-ups) maar breken de back-up niet af.
 */
export async function uploadBackupToDrive(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: SupabaseClient<any>,
  name: string,
  content: Buffer
): Promise<{ uploaded: number; errors: string[] }> {
  if (!isDriveConfigured()) return { uploaded: 0, errors: [] };
  const { data: connections } = await admin.from("google_drive_connections").select("*");
  let uploaded = 0;
  const errors: string[] = [];
  for (const c of connections ?? []) {
    try {
      const token = await getAccessToken(c.refresh_token);
      const folderId = await ensureFolder(token, c.folder_id);
      await uploadFile(token, folderId, name, content, "application/gzip");
      await pruneFolder(token, folderId, DRIVE_KEEP);
      await admin
        .from("google_drive_connections")
        .update({ folder_id: folderId, last_upload_at: new Date().toISOString(), last_upload_name: name, last_error: null })
        .eq("group_id", c.group_id);
      uploaded++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(msg);
      await admin.from("google_drive_connections").update({ last_error: msg }).eq("group_id", c.group_id);
    }
  }
  return { uploaded, errors };
}
