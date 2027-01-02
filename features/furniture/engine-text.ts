import type { CabinetIssue } from "@/engines/cabinet";
import "@/lib/i18n/zod-sq";

/*
 * The cabinet engine writes part names, notes and problems in English, and stored calculations contain them. They are
 * translated here for display only; a text without a rule is shown as it is.
 */

type Rule = [RegExp, (...groups: string[]) => string];

function translate(rules: Rule[], text: string): string | null {
  for (const [pattern, format] of rules) {
    const m = pattern.exec(text);
    if (m) return format(...m.slice(1).map((g) => g ?? ""));
  }
  return null;
}

const SIDES: Record<string, string> = { left: "majtas", right: "djathtas", front: "para", rear: "prapa" };

const ARMS: Record<string, string> = { first: "krahu i parë", second: "krahu i dytë" };
const PART_RULES: Rule[] = [
  [/^Left side$/i, () => "Anësore majtas"],
  [/^Right side$/i, () => "Anësore djathtas"],
  [/^Bottom$/i, () => "Fundi"],
  [/^Top$/i, () => "Tavani"],
  [/^Front rail$/i, () => "Shina sipër, para"],
  [/^Rear rail$/i, () => "Shina sipër, prapa"],
  [/^Back panel$/i, () => "Shpina"],
  [/^Plinth$/i, () => "Bazamenti"],
  [/^Filler$/i, () => "Mbushësi"],
  [/^Filler batten$/i, () => "Listelë mbajtëse"],
  [/^Fixed divider (\d+)$/i, (n) => `Ndarëse e shtrirë ${n}`],
  [/^Partition (\d+)$/i, (n) => `Ndarëse në këmbë ${n}`],
  [/^Side, (first|second) arm$/i, (arm) => `Anësorja, ${ARMS[arm]}`],
  [/^Bottom, L-shaped$/i, () => "Fundi L"],
  [/^(Front|Rear) rail, (first|second) arm$/i, (row, arm) => `Shina sipër, ${row.toLowerCase() === "front" ? "para" : "prapa"}, ${ARMS[arm]}`],
  [/^Back, (first|second) arm$/i, (arm) => `Shpina, ${ARMS[arm]}`],
  [/^Plinth, (first|second) arm$/i, (arm) => `Bazamenti, ${ARMS[arm]}`],
  [/^Shelf (\d+), L-shaped$/i, (n) => `Rafti L ${n}`],
  [/^Folding leaf$/i, () => "Dera, fleta me dorezë"],
  [/^Leaf on the cabinet$/i, () => "Dera, fleta te trupi"],
  [/^Leg (\d+)$/i, (n) => `Këmba ${n}`],
  [/^Floating shelf (\d+), (lower|upper) board$/i, (n, layer) => `Rafti i varur ${n}, dërrasa ${layer === "lower" ? "e poshtme" : "e sipërme"}`],
  [/^Shelf (\d+)$/i, (n) => `Rafti ${n}`],
  [/^Shelf (\d+), column (\d+)$/i, (n, column) => `Rafti ${n}, kolona ${column}`],
  [/^Door (\d+)$/i, (n) => `Dera ${n}`],
  [/^Lift-up flap (\d+)$/i, (n) => `Dera ngritëse ${n}`],
  [/^Drawer front (\d+)$/i, (n) => `Fronti i sirtarit ${n}`],
  [/^Blind panel$/i, () => "Paneli i verbër"],
  [/^Drawer side (left|right)$/i, (side) => `Anësore sirtari ${SIDES[side]}`],
  [/^Drawer box front$/i, () => "Para e kutisë së sirtarit"],
  [/^Drawer box back$/i, () => "Prapa e kutisë së sirtarit"],
  [/^Drawer bottom$/i, () => "Fundi i sirtarit"],
  [/^Leg (front|rear) (left|right)$/i, (depth, side) => `Këmbë ${SIDES[depth]} ${SIDES[side]}`],
  [/^Handle, (.+)$/i, (front) => `Doreza, ${partName(front).toLowerCase()}`],
];

/** "Shelf 1 (section 2)" → "Rafti 1 (seksioni 2)". */
export function partName(name: string): string {
  const [, base, kind, n] = /^(.*?)(?: \((section|drawer) (\d+)\))?$/.exec(name) ?? [name, name];
  const text = translate(PART_RULES, base);
  return text === null ? name : `${text}${kind ? ` (${kind === "section" ? "seksioni" : "sirtari"} ${n})` : ""}`;
}

const NOTE_RULES: Rule[] = [
  [/^Calculated part sizes only\./, () => "Vetëm masa të llogaritura. Përpunimet (vrimat e menteshave dhe të rafteve, lidhëset, kanalet) përshkruhen te shënimet dhe nuk janë të dhëna prodhimi."],
  [/^Groove (\S+) mm deep for the (\S+) mm back, (\S+) mm from the rear edge\.$/, (deep, back, edge) => `Kanal ${deep} mm i thellë për shpinën ${back} mm, ${edge} mm nga kanti i prapmë.`],
  [/^Fits into (\S+) mm grooves\.$/, (mm) => `Hyn në kanale ${mm} mm.`],
  [/^Fixed onto the rear edges of the carcass\.$/, () => "Fiksohet te kantet e prapme të trupit."],
  [/^Fixed \(connectors not defined\)\.$/, () => "E fiksuar (lidhëset nuk janë përcaktuar)."],
  [/^Adjustable on shelf pins/, () => "I lëvizshëm mbi mbajtëse rafti (vrimat nuk janë përcaktuar)."],
  [/^(\d+) hinges on the (left|right) /, (n, side) => `${n} mentesha ${SIDES[side]} (vrimat nuk janë përcaktuar).`],
  [/^Decor door for an integrated fridge/, () => "Derë dekorative për frigorifer inkaso (fiksimi derë mbi derë nuk është përcaktuar)."],
  [/^Lift mechanism fixing not defined\.$/, () => "Fiksimi i mekanizmit ngritës nuk është përcaktuar."],
  [/^Fixed blind panel;/, () => "Panel i verbër i fiksuar; e mbulon rreshti i kutive ngjitur."],
  [/^Drilling positions not defined\.$/, () => "Vendet e vrimave nuk janë përcaktuar."],
  [/^Runner length (\S+) mm\.$/, (mm) => `Gjatësia e shinës ${mm} mm.`],
  [/^Plinth fixing/, () => "Fiksimi i bazamentit (kapëse ose këmbë) nuk është përcaktuar."],
  [/^Finish colour (\S+)\.$/, (hex) => `Ngjyra e sipërfaqes ${hex}.`],
  [/^Handleless edge profile:/, () => "Profil pa dorezë: përpunimi i profilit nuk është përcaktuar."],
  [/^Cut-outs for pipes and drains/, () => "Prerjet për gypa dhe shkarkim në shpinë nuk janë përcaktuar."],
  [/^The pull-out frame or baskets/, () => "Korniza ose koshat nxjerrës janë vetëm referencë hekurishtesh; modelohen vetëm fronti dhe kutia e sirtarit."],
  [/^Blind-corner construction only;/, () => "Vetëm kënd i verbër; kutitë e këndit në formë L dhe diagonale nuk mbështeten."],
  [/^Oven ventilation openings/, () => "Hapjet e ajrosjes së furrës nuk janë përcaktuar."],
  [/^Lift mechanism is a hardware reference;/, () => "Mekanizmi ngritës është vetëm referencë hekurishtesh; vendet e fiksimit nuk janë përcaktuar."],
  [/^Fridge niche height follows/, () => "Lartësia e nishës së frigoriferit ndjek udhëzimet e montimit të pajisjes; fiksimi derë mbi derë nuk është përcaktuar."],
];

export const partNote = (note: string): string => translate(NOTE_RULES, note) ?? note;

const DIMENSIONS: Record<string, string> = {
  Width: "Gjerësia",
  Height: "Lartësia",
  Depth: "Thellësia",
  "Plinth/leg height": "Lartësia e bazamentit/këmbëve",
  length: "gjatësia",
  width: "gjerësia",
  thickness: "trashësia",
  "cut length": "gjatësia e prerjes",
  "cut width": "gjerësia e prerjes",
};
const FRONTS: Record<string, string> = { door: "Dera", flap: "Dera ngritëse", "drawer front": "Fronti i sirtarit" };

const ISSUE_RULES: Rule[] = [
  [/^(Width|Height|Depth|Plinth\/leg height) must be at least (\S+) mm \(now (\S+) mm\)\.$/, (what, min, now) => `${DIMENSIONS[what]} duhet të jetë së paku ${min} mm (tani ${now} mm).`],
  [/^(Width|Height|Depth|Plinth\/leg height) must be at most (\S+) mm \(now (\S+) mm\)\.$/, (what, max, now) => `${DIMENSIONS[what]} mund të jetë më së shumti ${max} mm (tani ${now} mm).`],
  [/^Two side panels are wider/, () => "Dy anësoret janë më të gjera se kutia."],
  [/^The back panel is too thick/, () => "Shpina është tepër e trashë për thellësinë e kutisë."],
  [/^(\d+) shelves leave (\S+) mm between them; the minimum is (\S+) mm\.$/, (n, mm, min) => `Me ${n} rafte mbeten ${mm} mm mes tyre; minimumi është ${min} mm.`],
  [/^The (door|flap|drawer front) would be (\S+) mm wide; the minimum is (\S+) mm\.$/, (kind, mm, min) => `${FRONTS[kind]}: gjerësia do të ishte ${mm} mm; minimumi është ${min} mm.`],
  [/^The (door|flap|drawer front) would be (\S+) mm high; the minimum is (\S+) mm\.$/, (kind, mm, min) => `${FRONTS[kind]}: lartësia do të ishte ${mm} mm; minimumi është ${min} mm.`],
  [/^The door would be (\S+) mm wide; the maximum is (\S+) mm/, (mm, max) => `Dera do të ishte ${mm} mm e gjerë; maksimumi është ${max} mm (përdor dy dyer).`],
  [/^A filler needs its kind and side\.$/, () => "Mbushësi duhet të ketë llojin dhe anën."],
  [/^Only fillers have a filler kind\.$/, () => "Vetëm mbushësit kanë lloj mbushësi."],
  [/^Wall cabinets have no plinth or legs\.$/, () => "Kutitë lart nuk kanë bazament as këmbë."],
  [/^Corner cabinets need a blind side and width\.$/, () => "Kutitë e këndit duhet të kenë anën dhe gjerësinë e verbër."],
  [/^Only corner cabinets have a blind panel\.$/, () => "Vetëm kutitë e këndit kanë panel të verbër."],
  [/^The blind width leaves no room for a door\.$/, () => "Gjerësia e verbër nuk lë vend për derë."],
  [/^A .+ cannot have a "\w+" section\.$/, () => "Kjo kuti nuk mund të ketë këtë lloj fronti."],
  [/^Choose one or two fronts, or make the section open\.$/, () => "Zgjidh një ose dy fronte, ose lëre seksionin të hapur."],
  [/^Choose 1 to (\d+) floating shelves\.$/, (n) => `Zgjidh 1 deri në ${n} rafte të varura.`],
  [/^One floating shelf is (\S+) mm high\.$/, (mm) => `Një raft i varur është ${mm} mm i lartë.`],
  [/^(\d+) floating shelves need at least (\S+) mm\.$/, (n, mm) => `${n} rafte të varura duan së paku ${mm} mm lartësi.`],
  [/^An L-shaped corner has one folding door in front of the box\.$/, () => "Këndi L ka një derë të palosshme para trupit."],
  [/^The arms are too short for the folding door\.$/, () => "Krahët janë tepër të shkurtër për derën e palosshme."],
  [/^Blind corner cabinets have one door\.$/, () => "Kutitë e këndit të verbër kanë një derë."],
  [/^A drawer section needs at least one drawer\.$/, () => "Seksioni me sirtarë duhet të ketë së paku një sirtar."],
  [/^Drawer sections cannot have shelves\.$/, () => "Seksionet me sirtarë nuk mund të kenë rafte."],
  [/^Drawer sections cannot have partitions\.$/, () => "Seksionet me sirtarë nuk mund të kenë ndarëse."],
  [/^Appliance sections cannot have shelves or partitions\.$/, () => "Seksionet e pajisjeve nuk mund të kenë rafte ose ndarëse."],
  [/^Sink cabinets have no shelves/, () => "Kutitë e lavamanit nuk kanë rafte (gypat)."],
  [/^(.+): (length|width|thickness|cut length|cut width) is below 1 mm\.$/, (part, what) => `${partName(part)}: ${DIMENSIONS[what]} është nën 1 mm.`],
  [/^(.+): (length|width|thickness|cut length|cut width) is (\S+) mm\.$/, (part, what, mm) => `${partName(part)}: ${DIMENSIONS[what]} është ${mm} mm.`],
  [/^(.+) overlaps (.+)\.$/, (a, b) => `${partName(a)} mbivendoset me: ${partName(b)}.`],
  [/^Unknown construction profile "(.*)"\.$/, (id) => `Profil konstruksioni i panjohur: "${id}".`],
  [/^Must be a whole number of millimeters\.$/, () => "Duhet të jetë numër i plotë në milimetra."],
  [/^Colour must be #rrggbb/, () => "Ngjyra duhet të jetë #rrggbb (me shkronja të vogla)."],
  [/^Give one weight per drawer\.$/, () => "Jep një raport për çdo sirtar."],
  [/^The carcass \(height minus base, (\S+) mm\)/, (mm) => `Trupi (lartësia pa bazën, ${mm} mm) duhet të jetë më i lartë se dy trashësi pllake.`],
  [/^Interior width (\S+) mm is below the minimum of (\S+) mm\.$/, (mm, min) => `Gjerësia e brendshme ${mm} mm është nën minimumin ${min} mm.`],
  [/^The back groove \((\S+) mm\) must be shallower than the board \((\S+) mm\)\.$/, (groove, board) => `Kanali i shpinës (${groove} mm) duhet të jetë më i cekët se pllaka (${board} mm).`],
  [/^Usable interior depth (\S+) mm is below 100 mm\.$/, (mm) => `Thellësia e brendshme e përdorshme ${mm} mm është nën 100 mm.`],
  [/^The sink rails do not fit/, () => "Shinat sipër të lavamanit nuk hyjnë në thellësinë e kutisë."],
  [/^Fixed section heights must add up to (\S+) mm \(now (\S+) mm\)/, (total, now) => `Lartësitë e caktuara të seksioneve duhet të bëjnë ${total} mm gjithsej (tani ${now} mm); lëre një seksion "auto".`],
  [/^Section (\d+) would be (\S+) mm high; the minimum is (\S+) mm\.$/, (n, mm, min) => `Seksioni ${n} do të ishte ${mm} mm i lartë; minimumi është ${min} mm.`],
  [/^With (\d+) partition\(s\) each column is (\S+) mm wide; the minimum is (\S+) mm\.$/, (n, mm, min) => `Me ${n} ndarëse çdo kolonë është ${mm} mm e gjerë; minimumi është ${min} mm.`],
  [/^A (\S+) mm handle does not fit on (.+) \((\S+) mm\)\.$/, (mm, front, span) => `Doreza ${mm} mm nuk hyn te ${partName(front).toLowerCase()} (${span} mm).`],
  [/^No runner length fits the usable depth of (\S+) mm\.$/, (mm) => `Asnjë gjatësi shine nuk hyn në thellësinë e përdorshme ${mm} mm.`],
  [/^Drawer (\d+) leaves room for a (\S+) mm box; the minimum is (\S+) mm\.$/, (n, mm, min) => `Sirtari ${n} lë vend për kuti ${mm} mm; minimumi është ${min} mm.`],
  [/^The cabinet is too narrow for a drawer box\.$/, () => "Kutia është tepër e ngushtë për sirtar."],
];

/** A problem reported by `generateCabinet`; schema problems without an own text become a general sentence. */
export function issueText(issue: CabinetIssue): string {
  const text = translate(ISSUE_RULES, issue.message);
  if (text !== null) return text;
  // Already Albanian, with the limit (lib/i18n/zod-sq).
  if (/^(Duhet|Duhen|Lejohen|Kjo fushë|Vlera|Zgjedhja|Formati) /.test(issue.message)) return issue.message;
  return issue.code.startsWith("invalid_") ? "Një vlerë e kutisë është jashtë kufijve të lejuar." : issue.message;
}
