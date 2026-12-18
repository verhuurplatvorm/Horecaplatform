export const metadata = { title: "Privacybeleid – Culilogic" };

/** Openbaar privacybeleid (o.a. vereist voor de Google Drive-koppeling). */
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-8 text-sm leading-relaxed">
      <h1 className="text-2xl font-semibold">Privacybeleid Culilogic</h1>
      <p>
        Culilogic is een intern keuken- en inkoopsysteem voor de eigen horecabedrijven van de groep (o.a. Het
        Strand en Zomers Beachclub in Katwijk aan Zee). Het systeem is alleen toegankelijk voor medewerkers met
        een account.
      </p>
      <h2 className="text-lg font-semibold">Welke gegevens</h2>
      <p>
        Culilogic verwerkt bedrijfsgegevens zoals ingrediënten, recepten, leveranciers, inkoopfacturen en
        HACCP-registraties, en van medewerkers alleen naam en e-mailadres voor het inloggen en registreren.
      </p>
      <h2 className="text-lg font-semibold">Google Drive</h2>
      <p>
        Als een beheerder Google Drive koppelt, gebruikt Culilogic die koppeling uitsluitend om back-ups van de
        eigen bedrijfsgegevens in een eigen map (&quot;Culilogic back-ups&quot;) te zetten en oude back-ups daaruit op
        te ruimen. Culilogic heeft alleen toegang tot bestanden die het zelf heeft aangemaakt en leest of deelt
        geen andere bestanden uit je Drive. Gegevens uit Google worden niet aan derden verstrekt. De koppeling is
        op elk moment te verbreken via Beheer → Back-ups of via je Google-account.
      </p>
      <h2 className="text-lg font-semibold">Bewaren en delen</h2>
      <p>
        Gegevens worden opgeslagen bij Supabase (EU) en de applicatie draait op Vercel. Gegevens worden niet
        verkocht of gedeeld voor andere doeleinden dan het gebruik van Culilogic zelf.
      </p>
      <h2 className="text-lg font-semibold">Contact</h2>
      <p>Vragen over privacy: hstkat@gmail.com</p>
    </main>
  );
}
