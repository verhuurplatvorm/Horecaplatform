/**
 * Controleert of een cron-aanroep echt van Vercel komt. Is CRON_SECRET
 * ingesteld (aanbevolen, Vercel stuurt die dan mee als Bearer-token), dan
 * moet die kloppen. Zonder CRON_SECRET accepteren we alleen de Vercel-cron
 * user-agent; de cron-taken zijn onschadelijk (alleen herpogen/back-up).
 */
export function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (secret) return request.headers.get("authorization") === `Bearer ${secret}`;
  return (request.headers.get("user-agent") ?? "").startsWith("vercel-cron/");
}
