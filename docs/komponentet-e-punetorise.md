# Komponentët e punëtorisë (nga SketchUp)

Klienti dërgoi 55 skedarë `.skp`. Këtu shkruhet çfarë u fut në FurniFlow, si u përkthye dhe çfarë mbetet.

## 1. Kabinetet: shabllone parametrike (gati)

Kabinetet e klientit janë komponentë dinamikë të SketchUp-it, me parametrat `gjeresia`/`lartesia` dhe me formula.
Nuk importohen si figura 3D. Përkthehen në **shabllone** të motorit të kabineteve (`engines/cabinet/presets.ts`),
kështu që ndryshojnë masat dhe dalin në listën e prerjes, në BOM dhe në ofertë si çdo kabinet tjetër.

Në editorin e mobilieve, libraria majtas ka seksionin **"Komponentët e punëtorisë"**, me fotot nga skedarët e klientit.

| Shablloni | Skedari | Lloji në motor | Masat (mm) |
|---|---|---|---|
| Kutia bazë | kutia baze | base_single_door | 600 × 880 × 560 |
| Kutia e fiokëve me 3 kapakë | kutia fijokeve me 3 kapaka | base_drawer | 600 × 880 × 560 |
| Kutia e fiokëve me 2 kapakë | kutia fijokeve me dy kapaka | base_drawer | 600 × 880 × 560 |
| Kutia e lavamanit | kutia llavamanit | base_sink | 600 × 880 × 560 |
| Kuti vetëm e furrës | kuti veq e furres | base_oven (lloj i ri) | 600 × 880 × 560 |
| Kuti teli | kuti teli | base_pullout | 200 × 880 × 560 |
| Kendi 120 cm | Kendi 120cm | base_corner | 1200 × 880 × 560, i verbër 600 |
| Kendi i mesit poshtë | kendi i mesit posht | wall_corner | 795 × 353 × 412 |
| Kuti e mesit | Kuti e mesit | wall_lift_up | 600 × 355 × 350 |
| Kuti lart 60 cm | kuti lart 60cm | wall_lift_up | 600 × 500 × 580 |
| Kuti lart 120 cm | Kuti lart 120 | wall_double_door | 1200 × 455 × 580 * |
| Raft i hapur 150 / 130 cm | Milaim njona / milaim tjetra | wall_open_shelf | 1496 / 1290 × 250 × 250 * |
| Kutia e frigoriferit | kutia frigoriferit | tall_fridge | 648 × 2400 × 560 |
| Kutia e furrës | kutia furres | tall_oven | 600 × 2400 × 560 |
| Kuti regalli 90 × 200 | kuti regalli 90x200 | tall_storage | 900 × 2000 × 553 |
| Kuti 90 me fioka | kuti 90 me fioka komplet 90x200 | tall_storage | 900 × 2000 × 535 |

\* Këta skedarë nuk kanë parametra. Masat u lexuan nga gjeometria dhe duhen konfirmuar me punëtorinë.
Thellësia është ajo e trupit, pa kapakun 18 mm (SketchUp: 57.8 cm = 56 + 1.8).

**Profili "punetoria"** (`engines/cabinet/profiles.ts`) i ndjek formulat e klientit:

- iverica 18 mm; anësoret në lartësi të plotë
- **lidhëse 10 cm** në vend të pllakës së sipërme në të gjitha kutitë poshtë (= gjerësia − 3.6 cm)
- **lesonit 3 mm** në kanal 7 mm (= gjerësia − 2.2 cm)
- kapakët 3 mm më të ngushtë se kutia (= gjerësia − 0.3 cm)
- këmbëzat 35 mm nga anët
- gola (pa doreza)
- dyer deri në 650 mm

Materialet e punëtorisë janë në katalog: iverica e bardhë/gri, mediapan, lesonit, gola dhe 31 pllaka pune Evora me tekstura
(`public/materials/evora`). Për prodhim, këto ID duhen shtuar te tabela `materials` me madhësinë e pllakës dhe çmimin.

## 2. Pajisjet, dekori, dyert dhe dritaret: modele 3D (hapi tjetër)

Këta skedarë janë objekte me formë fikse: frigoriferë, furra, pllaka, lavaman, TV, karrige, krevate, llamba, perde,
dera, dritare etj. Modeli 3D brenda `.skp` është në format të mbyllur, ndaj duhet eksportuar nga SketchUp:

1. Në SketchUp: **Window › Ruby Console**, ngarko `scripts/sketchup/eksporto-per-furniflow.rb` dhe zgjidh folderin me `.skp`.
   Të gjithë skedarët eksportohen si `.obj` (metra, Y lart) te `furniflow_obj/`.
2. Konverto në `.glb`: `bash scripts/models/konverto-ne-glb.sh <furniflow_obj> public/models/objekte`.
3. Pastaj ndërtohet vendosja e objekteve në dhomë (libraria, ruajtja në databazë dhe pamja 3D).

Dorezat (`doreza`, `dorz`), profilet `gola` dhe `kembeza` janë pajisje. Motori i ka tashmë si lloje dorezash,
gola dhe këmbëza.
