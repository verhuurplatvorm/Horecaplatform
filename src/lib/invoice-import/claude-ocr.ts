import type { ParsedInvoice } from "./parse-ubl";

const EXTRACTION_PROMPT = `Je krijgt een foto of PDF van een inkoopfactuur van een horecaleverancier. Lees de factuur en geef ALLEEN geldige JSON terug, exact in dit schema, zonder uitleg, zonder markdown-codeblok:

{
  "header": {
    "invoiceNumber": string of null,
    "invoiceDate": string (YYYY-MM-DD) of null,
    "dueDate": string (YYYY-MM-DD) of null,
    "supplierName": string of null,
    "supplierVatNumber": string of null,
    "supplierKvkNumber": string of null,
    "supplierIban": string of null,
    "currency": "EUR",
    "subtotalExclVat": number of null,
    "totalInclVat": number of null
  },
  "lines": [
    {
      "lineNumber": number,
      "eanCode": string of null,
      "articleNumber": string of null,
      "description": string of null,
      "brand": string of null,
      "packagingDescription": string of null,
      "quantity": number of null,
      "unit": string of null,
      "unitPrice": number of null,
      "lineTotalExclVat": number of null,
      "vatRate": number of null,
      "qualityMark": string of null,
      "deliveryDate": string (YYYY-MM-DD) of null,
      "deliveryNote": string of null,
      "itemCategory": "food" | "verpakking" | "schoonmaak" | "keukenmateriaal" | "overig" | "onbekend"
    }
  ]
}

Belangrijk:
- Als een veld niet leesbaar of niet aanwezig is, gebruik null — verzin nooit een waarde.
- "packagingDescription" is de INHOUD van één verpakking (bv. "2 kg", "1 liter", "6 x 330ml") — let op: leveranciers zetten dit vaak IN de artikelnaam zelf, bijvoorbeeld "MOSSELEN SUPER SELECT 2 KG" betekent dat één verpakking 2 kg bevat. Haal dit er dan uit, ook al staat het niet in een aparte kolom.
- "quantity" is het AANTAL bestelde verpakkingen (bv. 10 zakken van 2 kg), NIET de inhoud per verpakking — verwar deze twee niet met elkaar.
- Sommige (met name vis-)leveranciers gebruiken één kolom "Aantal kg/st" voor zowel stuks als gewicht: een waarde met een "S" erachter (bv. "18 S") betekent stuks/verpakkingen; een kale decimale waarde zonder letter (bv. "29,808") betekent kilogram. Neem in dat laatste geval "quantity" = dat getal en "unit" = "kg" — verzin geen stuks-aantal.
- "unitPrice" is de prijs per de vermelde eenheid: bij stuks-regels (S) is dat de prijs per verpakking; bij kilo-regels is dat de prijs per kilogram (niet de totale regelprijs).
- Sommige facturen hebben GEEN aparte eenheidskolom (alleen "Aantal"). Gebruik dan deze vuistregel: een DECIMAAL aantal (bv. "3,6" of "37,3") kan vrijwel nooit stuks zijn — dat is bijna altijd een gewicht in kilogram. Een HEEL getal (bv. "30" of "80") duidt meestal op stuks, tenzij de artikelnaam of context iets anders aangeeft (bv. expliciet "kg" in de naam). Vul in dat geval zelf "unit" in op basis van deze vuistregel, ook al staat er geen aparte eenheidskolom.
- Eén factuur kan meerdere leveringen/pakbonnen bevatten (bv. "Volgens pakbon nr. van ... 27-07-2026"). Behandel al deze regels gewoon als aparte factuurregels van dezelfde factuur — maak er geen aparte facturen van en sla de pakbon-kopregels zelf niet op als los item.
- Negeer eventuele losse letters/codes aan het einde van een regel die alleen een btw-categorie aangeven (bv. een losse "L" of "H"), dat is geen onderdeel van de prijs of omschrijving.
- Gebruik een punt als decimaalteken, ongeacht hoe het op de factuur staat (een factuur gebruikt vaak een komma).
- "brand" is het merk als de factuur daar een aparte kolom voor heeft (bv. HEINZ, BETRA, TOPCLASS). Staat er geen merkkolom, gebruik dan null — haal het merk niet uit de omschrijving.
- "vatRate" is het btw-PERCENTAGE van die regel (bv. 9 of 21). Sommige facturen gebruiken in plaats daarvan een lettercode in een BTW-kolom (bv. "L" voor laag en "H" voor hoog); vertaal die dan naar het percentage dat onderaan de factuur bij die categorie hoort.
- "qualityMark" is een keurmerk of herkomstaanduiding als de factuur daar een kolom voor heeft (bv. MSC, ASC, NEW WAVE, MEROMAR).
- "deliveryDate" en "deliveryNote" horen bij de kopregel waaronder een regel staat, bv. "Volgens pakbon nr. van 212942 07-09-2026" of "Levering 252 6, op 08-09-26". Neem die datum en dat nummer over op ELKE regel die eronder valt, tot de volgende kopregel.
- "itemCategory" bepaalt wat voor soort artikel het is. Niet elke factuurregel is voedsel: handdoekrollen, werkdoekjes, sponzen, folie, afvalzakken en bakjes zijn geen ingrediënt. Gebruik "food" alleen als je zeker weet dat het eten of drinken is, "verpakking"/"schoonmaak"/"keukenmateriaal" voor het duidelijke non-food, en "onbekend" bij twijfel — dan wordt het door een mens gecontroleerd in plaats van automatisch als ingrediënt aangemaakt.
- Geef uitsluitend het JSON-object terug, niets ervoor of erna.`;

/**
 * Leest een factuur (PDF of foto) uit via de Claude API (vision) — de
 * gebruiker levert hiervoor zijn eigen ANTHROPIC_API_KEY aan (apart van
 * een claude.ai-abonnement; te verkrijgen via console.anthropic.com).
 * Geeft hetzelfde vormschema terug als de UBL-parser, zodat het resultaat
 * door precies dezelfde matching/review-flow kan lopen.
 */
/**
 * Claude is tijdelijk niet bereikbaar (storing, overbelast, rate limit,
 * netwerkfout). Dit is GEEN probleem met de factuur zelf: de factuur moet
 * bewaard blijven en later automatisch opnieuw geprobeerd worden.
 */
export class ClaudeUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClaudeUnavailableError";
  }
}

/** HTTP-statussen van de Claude API die op een tijdelijke storing wijzen. */
const TRANSIENT_STATUSES = new Set([408, 409, 425, 429, 500, 502, 503, 504, 529]);

export async function extractInvoiceWithClaude(
  buffer: Buffer,
  mimeType: string,
  supplierHint?: { supplierName: string; fieldNotes: string } | null
): Promise<ParsedInvoice> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("[invoice-import] ANTHROPIC_API_KEY ontbreekt.");
    throw new Error(
      "ANTHROPIC_API_KEY ontbreekt. Voeg 'm toe aan .env.local (lokaal) en aan de Vercel-projectinstellingen (Environment Variables) — een eigen API-sleutel is te verkrijgen via console.anthropic.com (los van een claude.ai-abonnement)."
    );
  }

  console.log(
    `[invoice-import] Claude OCR gestart — ${buffer.length} bytes, type ${mimeType}${
      supplierHint ? ` — bekende leverancier: ${supplierHint.supplierName}` : ""
    }`
  );

  const base64 = buffer.toString("base64");
  const isPdf = mimeType === "application/pdf";

  const promptText =
    supplierHint && supplierHint.fieldNotes.trim()
      ? `${EXTRACTION_PROMPT}\n\nExtra aanwijzingen speciaal voor deze leverancier (${supplierHint.supplierName}), gebaseerd op eerder gecorrigeerde facturen — houd hier nadrukkelijk rekening mee:\n${supplierHint.fieldNotes.trim()}`
      : EXTRACTION_PROMPT;

  const content = [
    isPdf
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } }
      : { type: "image", source: { type: "base64", media_type: mimeType, data: base64 } },
    { type: "text", text: promptText },
  ];

  let response: Response;
  try {
    response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-5",
      // Ruim bemeten: met het uitgebreide schema (merk, btw, keurmerk,
      // leverdatum, pakbon, categorie per regel) kapte 4096 tokens het
      // antwoord bij langere facturen (60+ regels) middenin de JSON af,
      // waardoor er 0 regels overbleven i.p.v. een foutmelding.
      max_tokens: 16000,
      messages: [{ role: "user", content }],
    }),
  });
  } catch (err) {
    // Netwerkfout / time-out: Claude niet bereikbaar.
    throw new ClaudeUnavailableError(
      `Claude is niet bereikbaar: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  console.log(`[invoice-import] Claude API-antwoord: HTTP ${response.status}`);

  if (!response.ok) {
    const errText = await response.text();
    console.error(`[invoice-import] Claude API-fout ${response.status}: ${errText.slice(0, 500)}`);
    if (TRANSIENT_STATUSES.has(response.status)) {
      throw new ClaudeUnavailableError(
        `Claude is tijdelijk niet beschikbaar (HTTP ${response.status}).`
      );
    }
    throw new Error(`Claude API-fout (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = await response.json();
  const textBlock = data.content?.find((b: { type: string }) => b.type === "text");
  if (!textBlock?.text) {
    console.error("[invoice-import] Claude gaf geen tekstblok terug:", JSON.stringify(data).slice(0, 500));
    throw new Error("Claude gaf geen leesbaar antwoord terug.");
  }

  const cleaned = textBlock.text.replace(/```json|```/g, "").trim();
  let parsed: ParsedInvoice;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Antwoord kan halverwege afgekapt zijn (max_tokens bereikt bij een
    // lange factuur). Val terug op de volledige regels die er wél staan,
    // in plaats van de hele uitlezing weg te gooien.
    const repaired = repairTruncatedJson(cleaned);
    if (!repaired) {
      console.error(
        "[invoice-import] Kan Claude-antwoord niet als JSON parsen, ook niet na herstelpoging. Eerste 500 tekens:",
        cleaned.slice(0, 500)
      );
      throw new Error("Kan het antwoord van Claude niet als JSON lezen. Controleer handmatig.");
    }
    parsed = repaired;
    console.warn(
      `[invoice-import] Antwoord was afgekapt; ${parsed.lines.length} volledige regel(s) hersteld. Controleer of alle regels van de factuur aanwezig zijn.`
    );
  }

  if (!parsed.header || !Array.isArray(parsed.lines)) {
    console.error("[invoice-import] Onverwacht antwoordformaat:", JSON.stringify(parsed).slice(0, 500));
    throw new Error("Onverwacht antwoordformaat van Claude.");
  }

  console.log(
    `[invoice-import] Claude OCR gelukt — leverancier "${parsed.header.supplierName}", ${parsed.lines.length} regels herkend`
  );

  return parsed;
}

/** Bestandstypen die via Claude-vision gelezen kunnen worden. */
export function isClaudeOcrSupported(mimeType: string, filename: string): boolean {
  const name = filename.toLowerCase();
  return (
    mimeType === "application/pdf" ||
    name.endsWith(".pdf") ||
    mimeType.startsWith("image/") ||
    /\.(jpg|jpeg|png|webp)$/.test(name)
  );
}

/**
 * Probeert een antwoord te redden dat is afgekapt doordat max_tokens
 * bereikt werd middenin de "lines"-array. Knipt het laatst begonnen,
 * onvolledige regel-object weg en sluit de array en het object netjes
 * af, zodat de volledige regels die er wél staan niet verloren gaan.
 * Geeft null terug als er niets bruikbaars te redden valt.
 */
function repairTruncatedJson(text: string): ParsedInvoice | null {
  const linesStart = text.indexOf('"lines"');
  if (linesStart < 0) return null;
  const arrayStart = text.indexOf("[", linesStart);
  if (arrayStart < 0) return null;

  // Laatste volledige "}" vóór het afbreekpunt zoeken, op het niveau van
  // een los regel-object (dus buiten geneste accolades).
  let depth = 0;
  let lastCompleteEnd = -1;
  for (let i = arrayStart + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) lastCompleteEnd = i;
    }
  }
  if (lastCompleteEnd < 0) return null;

  const repaired =
    text.slice(0, lastCompleteEnd + 1) + "]}"; // array en buitenste object sluiten
  try {
    const candidate = JSON.parse(repaired) as ParsedInvoice;
    if (candidate.header && Array.isArray(candidate.lines)) return candidate;
    return null;
  } catch {
    return null;
  }
}
