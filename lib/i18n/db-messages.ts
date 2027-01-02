// Albanian wording for texts the database writes in English: errors raised by functions, notifications and timeline rows.
// The raw text stays English in the database, so rows saved earlier are translated too.

import { formatDate } from "@/features/customers/format";

const STATUS_WORDS: Record<string, string> = {
  approved: "miratuar",
  "changes requested": "kërkohen ndryshime",
  rejected: "refuzuar",
  accepted: "pranuar",
  commented: "u komentua",
  submitted: "dërguar",
  "under review": "në shqyrtim",
  "in progress": "në punë",
  "waiting for client": "pret klientin",
  resolved: "u zgjidh",
  cancelled: "anuluar",
};
const lookup = (map: Record<string, string>, key: string): string | null => (Object.hasOwn(map, key) ? map[key] : null);
const word = (value: string) => lookup(STATUS_WORDS, value) ?? value;

type Rule = [RegExp, (...groups: string[]) => string];

const TEXTS: Record<string, string> = {
  "Project created": "Projekti u krijua",
  "Project shared with the client": "Projekti u nda me klientin",
  "Production started": "Prodhimi filloi",
  "Ready for installation": "Gati për montim",
  "Production completed": "Prodhimi përfundoi",
  "Installation scheduled": "Montimi u caktua",
  "Installation rescheduled": "Montimi u zhvendos",
  "Installation completed": "Montimi përfundoi",
  "Project completed": "Projekti përfundoi",
  "Your furniture is ready for installation": "Mobiliet tuaja janë gati për montim",
  "See the project timeline for details.": "Hapni projektin për më shumë.",
  "You can now follow this project in your client portal.": "Tani mund ta ndiqni projektin në portalin tuaj.",
  "Review the quotation in your client portal.": "Shikoni ofertën në portalin tuaj.",
  "Thank you for working with us.": "Faleminderit që punuat me ne.",
  "No comment.": "Pa koment.",
};

const TEXT_RULES: Rule[] = [
  [/^Design version (\d+) shared for review$/, (n) => `Versioni ${n} i dizajnit u dërgua për miratim`],
  [/^Design version (\d+) is ready for your review and approval\.$/, (n) => `Versioni ${n} i dizajnit është gati për miratimin tuaj.`],
  [/^Design version (\d+): (approved|changes requested|rejected)$/, (n, s) => `Versioni ${n} i dizajnit: ${word(s)}`],
  [/^Design version (\d+) of ([^]+): (approved|changes requested|rejected)$/, (n, name, s) => `Versioni ${n} i dizajnit, ${name}: ${word(s)}`],
  [/^New design version for ([^]+)$/, (name) => `Version i ri i dizajnit për ${name}`],
  [/^Your decision on design version (\d+) was recorded$/, (n) => `Vendimi juaj për versionin ${n} të dizajnit u regjistrua`],
  [/^Quotation (\S+) \(version (\d+)\) shared$/, (q, n) => `Oferta ${q} (versioni ${n}) u nda me klientin`],
  [/^Quotation (\S+) \(version (\d+)\) is available$/, (q, n) => `Oferta ${q} (versioni ${n}) është gati`],
  [/^Quotation (\S+) \(version (\d+)\) (accepted|rejected|commented)$/, (q, n, s) => `Oferta ${q} (versioni ${n}): ${word(s)}`],
  [/^Client commented on quotation (\S+) v(\d+)$/, (q, n) => `Klienti komentoi ofertën ${q} v${n}`],
  [/^Client accepted quotation (\S+) v(\d+)$/, (q, n) => `Klienti pranoi ofertën ${q} v${n}`],
  [/^Client rejected quotation (\S+) v(\d+)$/, (q, n) => `Klienti refuzoi ofertën ${q} v${n}`],
  [/^Change request submitted: ([^]+)$/, (title) => `Kërkesë për ndryshim: ${title}`],
  [/^Change request answered: ([^]+)$/, (title) => `Përgjigje për kërkesën: ${title}`],
  [/^New change request for ([^]+)$/, (name) => `Kërkesë e re për ndryshim: ${name}`],
  [/^Update on your change request: ([^]+)$/, (title) => `Përgjigje për kërkesën tuaj: ${title}`],
  [/^Client updated a change request for ([^]+)$/, (name) => `Klienti përditësoi një kërkesë: ${name}`],
  [/^Project shared with you: ([^]+)$/, (name) => `Projekt i ndarë me ju: ${name}`],
  [/^([^]+) is completed$/, (name) => `${name} përfundoi`],
];

function applyRules(rules: Rule[], text: string): string | null {
  for (const [pattern, translate] of rules) {
    const match = pattern.exec(text);
    if (match) return translate(...match.slice(1));
  }
  return null;
}

/** Title of a notification or timeline row; text the database did not write in English is returned unchanged. */
export function dbTextSq(text: string): string {
  return lookup(TEXTS, text) ?? applyRules(TEXT_RULES, text) ?? text;
}

/** Second line of a notification or timeline row. Only fixed database sentences are translated; most details are typed by people. */
export function dbDetailSq(eventType: string, detail: string): string {
  if (eventType === "change_request_updated") {
    const match = /^(?:([^]+): )?([a-z ]+)$/.exec(detail);
    const status = match && lookup(STATUS_WORDS, match[2]);
    return status ? (match[1] ? `${match[1]}: ${status}` : status) : detail;
  }
  if (eventType === "design_decision") return lookup(STATUS_WORDS, detail) ?? lookup(TEXTS, detail) ?? detail;
  if (eventType === "design_review_published") return dbTextSq(detail);
  if (eventType.startsWith("installation_") && /^\d{4}-\d{2}-\d{2}$/.test(detail)) return formatDate(detail);
  return lookup(TEXTS, detail) ?? detail;
}

const ERRORS: Record<string, string> = {
  "A design change is waiting for the client's approval": "Një ndryshim i dizajnit pret miratimin e klientit.",
  "A newer version of this quotation exists": "Ka një version më të ri të kësaj oferte.",
  "Approve the design to accept this offer": "Këtë ofertë e pranoni duke miratuar dizajnin.",
  "Only an administrator can accept the offer for the client": "Vetëm admini mund ta pranojë ofertën në emër të klientit.",
  "A price list needs between 1 and 5000 items": "Lista e çmimeve duhet të ketë nga 1 deri në 5000 artikuj.",
  "All tasks must be done or cancelled before the order is completed": "Para se të përfundojë porosia, çdo detyrë duhet të jetë e kryer ose e anuluar.",
  "An installation team member is already booked in this time window": "Një anëtar i ekipit të montimit është i zënë në këtë orar.",
  "Archived projects cannot get quotations": "Projektet e arkivuara nuk mund të marrin oferta.",
  "Archived quotations cannot be sent": "Ofertat e arkivuara nuk mund të dërgohen.",
  "Invitations cannot be edited; revoke it and create a new one": "Ftesa nuk mund të ndryshohet. Hiqe dhe krijo një të re.",
  "Item belongs to another quotation": "Rreshti i përket një oferte tjetër.",
  "Layout references another room": "Mobiliet i përkasin një dhome tjetër.",
  "New quotations start as drafts": "Ofertat e reja fillojnë si draft.",
  "Not allowed to change protected profile fields": "Nuk ke leje t’i ndryshosh këto të dhëna të profilit.",
  "Not allowed to change the firm of a user": "Nuk ke leje ta ndryshosh firmën e përdoruesit.",
  "Not allowed to edit this project": "Nuk ke leje ta ndryshosh këtë projekt.",
  "Not allowed to edit this room": "Nuk ke leje ta ndryshosh këtë dhomë.",
  "Obstacle wall must belong to the same room": "Muri i pengesës duhet të jetë në të njëjtën dhomë.",
  "Only admins can activate price lists": "Vetëm administratorët mund t’i aktivizojnë listat e çmimeve.",
  "Only admins can change the customer, code, owner or deletion state of a project": "Vetëm administratorët mund ta ndryshojnë klientin, kodin, pronarin ose arkivimin e projektit.",
  "Only admins can change the customer, code, owner, assignee or deletion state of a project": "Vetëm administratorët mund ta ndryshojnë klientin, kodin, pronarin, përgjegjësin ose arkivimin e projektit.",
  "Only admins can import price lists": "Vetëm administratorët mund të importojnë lista çmimesh.",
  "Only an accepted quotation of the same project can be linked": "Mund të lidhet vetëm një ofertë e pranuar e të njëjtit projekt.",
  "Only draft quotations can be edited; create a new version instead": "Vetëm ofertat draft mund të ndryshohen. Krijo një version të ri.",
  "Only project managers can change this production order": "Vetëm drejtuesit e projektit mund ta ndryshojnë këtë porosi prodhimi.",
  "Only project managers can change this task": "Vetëm drejtuesit e projektit mund ta ndryshojnë këtë detyrë.",
  "Only the client can reply here": "Këtu mund të përgjigjet vetëm klienti.",
  "Only the latest approved version can be restored": "Mund të rikthehet vetëm versioni i fundit i miratuar.",
  "Only the latest quotation of this project that is shared with the client can be attached": "Mund të bashkëngjitet vetëm oferta e fundit e projektit që është ndarë me klientin.",
  "Only the latest version of a quotation can be revised": "Mund të rishikohet vetëm versioni i fundit i ofertës.",
  "Only the workshop can respond to change requests": "Kërkesave për ndryshim u përgjigjet vetëm punëtoria.",
  "Please describe what should change": "Përshkruani çfarë duhet të ndryshojë.",
  "Please write a comment": "Shkruani një koment.",
  "Price list not found": "Lista e çmimeve nuk u gjet.",
  "Production orders need an approved project": "Porosia e prodhimit kërkon një projekt të miratuar.",
  "Production orders start at design approved": "Porosia e prodhimit fillon nga dizajni i miratuar.",
  "Project members must belong to the firm of the project": "Anëtarët duhet t’i përkasin firmës së projektit.",
  "Project members must have the admin or employee role": "Anëtarët e projektit duhet të jenë administratorë ose punëtorë.",
  "Project not found": "Projekti nuk u gjet.",
  "Projects can only be assigned to active workshop staff": "Projekti mund t’i caktohet vetëm një punëtori aktiv.",
  "Projects can only be shared with users that have the client role": "Projekti mund të ndahet vetëm me përdorues që janë klientë.",
  "Quotation identity fields cannot be changed": "Numri dhe projekti i ofertës nuk mund të ndryshohen.",
  "Quotation totals do not match its items": "Totali i ofertës nuk përputhet me rreshtat e saj.",
  "Room not found": "Dhoma nuk u gjet.",
  "Sign in to accept the invitation": "Hyni në llogari për ta pranuar ftesën.",
  "Staff accounts cannot accept client invitations": "Llogaritë e punëtorisë nuk mund të pranojnë ftesa për klientë.",
  "Tasks cannot be added to a finished production order": "Një porosie të përfunduar nuk mund t’i shtohen detyra.",
  "The assignee has no access to this project": "Personi i caktuar nuk ka qasje në këtë projekt.",
  "The assignee must belong to the firm of the project": "Personi i caktuar duhet t’i përkasë firmës së projektit.",
  "The comment is too long": "Komenti është shumë i gjatë.",
  "The customer belongs to another firm": "Klienti i përket një firme tjetër.",
  "The customer of this project is archived": "Klienti i këtij projekti është arkivuar.",
  "The design changed after the client approved it; publish a new version for approval": "Dizajni ndryshoi pasi e miratoi klienti. Dërgo një version të ri për miratim.",
  "The design version belongs to another project": "Versioni i dizajnit i përket një projekti tjetër.",
  "The latest design version has not been approved by the client": "Versioni i fundit i dizajnit nuk është miratuar nga klienti.",
  "The manufacturing data has blocking errors": "Të dhënat e prodhimit kanë gabime që duhen rregulluar.",
  "The manufacturing snapshot belongs to another project": "Të dhënat e prodhimit i përkasin një projekti tjetër.",
  "The message is too long": "Mesazhi është shumë i gjatë.",
  "The pre-production check is not complete": "Kontrolli para prodhimit nuk ka përfunduar.",
  "The previous version belongs to another project": "Versioni i mëparshëm i përket një projekti tjetër.",
  "The production source cannot be changed; create a new production order instead": "Burimi i prodhimit nuk mund të ndryshohet. Krijo një porosi të re.",
  "The project has no room design to publish": "Projekti nuk ka ende një dizajn dhome për t’u dërguar.",
  "The project is archived or past the design stage": "Projekti është arkivuar ose e ka kaluar fazën e dizajnit.",
  "The project is not shared with a client": "Projekti nuk është ndarë me asnjë klient.",
  "The project is not shared with this client": "Projekti nuk është ndarë me këtë klient.",
  "The project is past the design stage": "Projekti e ka kaluar fazën e dizajnit.",
  "The project was changed by someone else": "Projektin e ndryshoi dikush tjetër. Rifresko faqen.",
  "The quotation has missing prices or no items": "Ofertës i mungojnë çmime ose nuk ka rreshta.",
  "The quotation needs a validity date in the future": "Oferta duhet të ketë një afat vlefshmërie në të ardhmen.",
  "The quotation was changed by someone else": "Ofertën e ndryshoi dikush tjetër. Rifresko faqen.",
  "The reference image is not valid": "Fotoja nuk është e vlefshme.",
  "The request itself cannot be changed; submit a new request instead": "Kërkesa nuk mund të ndryshohet. Dërgoni një kërkesë të re.",
  "The room was changed by someone else": "Dhomën e ndryshoi dikush tjetër. Rifresko faqen.",
  "The team member has no access to this project": "Anëtari i ekipit nuk ka qasje në këtë projekt.",
  "This design version is no longer awaiting a decision": "Ky version i dizajnit nuk pret më vendim.",
  "This invitation has expired": "Kjo ftesë ka skaduar.",
  "This invitation link is not valid": "Linku i ftesës nuk është i vlefshëm.",
  "This link was already revoked": "Ky link është revokuar tashmë.",
  "Sign in to open the link": "Nuk u hap. Provojeni përsëri.",
  "Staff accounts cannot open client links": "Llogaritë e stafit nuk i hapin linqet e klientëve.",
  "This link is not valid": "Linku nuk vlen më.",
  "This account is not active": "Kjo llogari nuk është aktive.",
  "This invitation was already used or revoked": "Kjo ftesë është përdorur ose është hequr.",
  "This invitation was already used": "Kjo ftesë është përdorur tashmë.",
  "This invitation was issued to a different email address": "Kjo ftesë është dërguar për një email tjetër.",
  "This invitation was revoked": "Kjo ftesë është hequr.",
  "This quotation has expired; ask the workshop for a new version": "Kjo ofertë ka skaduar. Kërkojini punëtorisë një version të ri.",
  "This quotation is no longer open for a decision": "Kjo ofertë nuk pret më vendim.",
  "Unknown check or empty message": "Kontrolli nuk u gjet ose mesazhi është bosh.",
  "Unknown decision": "Vendim i panjohur.",
  "Unknown design version": "Versioni i dizajnit nuk u gjet.",
  "Unknown or archived project": "Projekti nuk u gjet ose është arkivuar.",
  "Unknown project": "Projekti nuk u gjet.",
  "Unknown quotation": "Oferta nuk u gjet.",
  "Unknown response": "Përgjigje e panjohur.",
  "You can cancel the request or reply when the workshop is waiting for you": "Mund ta tërhiqni kërkesën, ose të përgjigjeni kur punëtoria pret përgjigjen tuaj.",
  "You can reply when the workshop is waiting for you": "Mund të përgjigjeni kur punëtoria pret përgjigjen tuaj.",
  "You cannot change this project": "Nuk ke leje ta ndryshosh këtë projekt.",
  "You cannot decide on this design": "Nuk mund të vendosni për këtë dizajn.",
  "You cannot publish this project": "Nuk ke leje ta dërgosh këtë projekt.",
  "You cannot record decisions for this project": "Nuk ke leje të regjistrosh vendime për këtë projekt.",
};

const ERROR_RULES: Rule[] = [
  [/^A change request cannot move from \S+ to \S+$/, () => "Kërkesa nuk mund të kalojë në këtë status."],
  [/^A production order cannot move from \S+ to \S+$/, () => "Porosia e prodhimit nuk mund të kalojë në këtë status."],
  [/^A project cannot move from \S+ to \S+$/, () => "Projekti nuk mund të kalojë në këtë status."],
  [/^A quotation cannot move from \S+ to \S+$/, () => "Oferta nuk mund të kalojë në këtë status."],
  [/^(Cabinet|Countertop|Object|Room) \S+ belongs to another project$/, () => "Ky element i përket një projekti tjetër."],
  [/^(Cabinet|Countertop|Object) \S+ was changed or removed by someone else$/, () => "Një element u ndryshua ose u hoq nga dikush tjetër. Rifresko faqen."],
  [/^Not allowed to change room \S+$/, () => "Nuk ke leje ta ndryshosh këtë dhomë."],
];

/** Albanian text of an error raised by a database function, or the fallback when the message is not one written for users. */
export function dbMessageSq(message: string | null | undefined, fallback: string): string {
  if (!message) return fallback;
  return lookup(ERRORS, message) ?? applyRules(ERROR_RULES, message) ?? fallback;
}
