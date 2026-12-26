# Dogfight – F-16C Viper, F/A-18E Super Hornet, F-15EX Eagle II és F-22A Raptor: teljes dokumentáció

Ez a dokumentum mindent leír, ami a projektben elkészült: hol és hogyan lehet játszani, mit tud a játék,
hogyan épülnek fel a gépek és a kód, hogyan kell karbantartani, és milyen lépésekben készült
(fejlesztési napló). A rövidebb, játékosoknak szóló leírás a [README](../README.md)-ben van.

**Tartalom:** 1. Áttekintés · 2. Hol lehet játszani · 3. Irányítás · 4. Főmenü és játékmenet ·
5. A két repülőgép · 6. A rendszerek részletesen · 7. A modellek (Blender) · 8. A kód felépítése ·
9. Karbantartás és közzététel · 10. Fejlesztési napló · 11. Ismert korlátok · 12. Ötletek

---

## 1. Áttekintés

War Thunder-szerű légiharc-játék két géppel: az **F-16C Block 50 Viperrel** és az **F/A-18E Super
Hornettel**. A repülés, a hajtóművek, a radar, a rakéták és a lockolás valós adatokra épülnek. Két változat van:

| Változat | Hol fut | Mit tud |
|---|---|---|
| **Böngészős** (`web/`, Three.js) | Chrome, telepítés nélkül; GitHub Pages-ről vagy egyetlen letöltött fájlból | **a teljes, aktuális játék**: két gép, Blender-modellek, élő kabinkijelzők, menü, fegyverzet-szerkesztő, harci zóna |
| **Python** (`dogfight/`, Panda3D) | saját gépen, `python main.py` | az „eredeti” változat, csak F-16-tal és a régi, kódból épített modellel; ebből készül a terep és a böngészős F-16 kabinmodellje |

A böngészős változat a Python-szimuláció JavaScriptre átírt és azóta továbbfejlesztett változata. A
későbbi fejlesztések (Super Hornet, kabinkijelzők, harci zóna, erősebb saját / gyengébb ellenséges rakéták,
orr-alapú célzás, egér-botkormány) **csak a böngészős változatban** vannak meg.

---

## 2. Hol és hogyan lehet játszani

| Mód | Link / parancs | Megjegyzés |
|---|---|---|
| **GitHub Pages** | https://davidlipcs.github.io/Dogfight/ | bárki megnyithatja; a gyökér átirányít a `web/` oldalra; a `main` ágra pusholás után ~1 perc alatt frissül |
| **Letöltött fájl** | https://davidlipcs.github.io/Dogfight/web/dogfight-offline.html | ~22 MB, dupla kattintással indul Chrome-ban, internet sem kell; a menüben „Letöltés egy fájlban” link is van |
| **Helyi szerver** | `web/` mappa kiszolgálása bármilyen statikus szerverrel, pl. `python -m http.server` a `web/` mappában | fejlesztéshez; `file://`-ból a moduláris változat nem fut, csak az offline fájl |
| **claude.ai artifact** | https://claude.ai/artifact/KAfUJ7Wu7RVBsrRqSdVNGE | régebbi, csak F-16-os állapot; privát (a Share menüből osztható) |
| **Python** | `pip install -r requirements.txt` → `python main.py` | Python 3.9+, Panda3D, numpy |

Az iskolai hálózatokra figyelve a böngészős változat **nem tölt semmit külső szerverről** (a three.js a
repóban van). Csak a Google-betűtípusok jönnek kívülről; ha le vannak tiltva, a játék rendszerbetűkkel megy.
Ha egy hálózat a `github.io` címeket is tiltja, a letöltött egyfájlos változat működik.
Kivétel az online szoba (Barátokkal): a PeerJS kódja a repóban van, de a szobakóddal való összekapcsoláshoz
a PeerJS nyilvános közvetítője (`0.peerjs.com`) és szükség esetén a TURN-reléje kell – csak amikor szobát
nyitsz vagy belépsz.

---

## 3. Irányítás

### Egér és billentyűzet (böngésző)

| Gomb | Funkció |
|---|---|
| **Egér – külső nézet** | egeres célzás: a gép **orra** áll a fehér körre (a zöld kör a valódi repülési irányt mutatja) |
| **Egér – kabinnézet** | az egér a **botkormány**: előre tolva orr le, magad felé húzva orr fel, oldalra orsózás. A bot **ott marad, ahová teszed**, semmi nem húzza vissza középre; középen 7%-os holtsáv, a bal oldali kis kijelzőn a pont zöld, ha semlegesben vagy |
| S / W | orr fel / le kézzel – amíg nyomod, a segítő elengedi a gépet, a célzókör az orron marad |
| A / D, Q / E | orsózás, oldalkormány |
| Shift / Z vagy Ctrl | gáz fel / le: koppintás 5%, tartva 40%/s; 100%-nál (MIL) megáll, újabb Shift = utánégető; lefelé az első nyomás kikapcsolja |
| G | futómű ki / be |
| B (tartva) | földön kerékfék, levegőben légfék |
| C / jobb egérgomb (tartva) | körülnézés (kabinban a fejet fordítja, ±160°) |
| V | kabin / külső nézet |
| **N** | kabinban: lenézés a **kijelzőkre** (ráközelít, olvasható); újra N = vissza. Külső nézetből egyből a kabinba és a kijelzőkre vált |
| **J / K / L** | a bal / jobb / középső kabinkijelző lapozása (RDR, SA, SMS, ENG, RWR) |
| **Tab** | F-16: EXTRÉM mód (tolóerő-vektorálás) be / ki – 9 G-s fordulók, teljes húzás 600 km/h alatt = Cobra |
| Görgő / középső egérgomb | fegyverváltás / zoom (3 fokozat) |
| Bal egérgomb / Space | gépágyú / rakéta |
| 1 / 2 | AIM-9M / AIM-120A |
| X (tartva) | flare + chaff |
| T / F / Y / R | radar lock / hőkövető lock / következő radarcél / radar be-ki |
| M | célpont-, zóna- és bázisjelölők ki / be |
| H vagy F1, P, Enter, Esc | súgó, szünet, újraéledés, menü (Folytatás / Főmenü / Súgó / Teljes képernyő) |

A Python változatban a zoom a **Z** (tartva), a gáz le a **Ctrl**; ott nincs N / J / K / L és egér-botkormány.

### Kontroller (Xbox / PlayStation)

Bal kar = közvetlen irányítás (hátra = orr fel) · jobb kar = célzókör · RT / LT = gáz · RB = ágyú ·
A = rakéta · LB = flare · X / B = radar / hőkövető lock · Y = fegyverváltás · D-pad: futómű / fék / nézet /
zoom · L3 tartva = körülnézés · R3 = jelölők · Start = szünet · Back = súgó. A menüben A = Folytatás vagy
felszállás, X = indulás a levegőben, B = új meccs a kifutóról. (Böngésző: Gamepad API; Python: Panda3D.)

---

## 4. Főmenü és játékmenet

### Kezdőképernyő és haveri mód (`web/index.html` `#quick`, `web/js/game.js`)

Azoknak, akik még sosem repültek ilyet: a játék egy egyszerű kezdőképernyővel indul (a bázis képe előtt), nem a hosszú főmenüvel.

- **▶ Azonnal harc**: a levegőben, a harci zónában indul (`opts.quick`), könnyű ellenfelekkel (Szu-35, MiG-29, Szu-57, J-20, F-16, Typhoon vegyesen), arkád újratöltéssel; az első hullám 4 másodperc múlva jön, 6,5 km-re előtted, egymás mellett (nem a zóna túlsó végén). A későbbi hullámok is a játékos előtt jelennek meg.
- **👥 Haverokkal**: szobát nyit (ugyanaz, mint a főmenü Barátokkal sora), a meghívót egy gombbal ki lehet másolni. A szobaablakban két indítógomb van: **▶ Együtt az ellenség ellen** (közös hullámok, a szoba létszámával több ellenfél) és **⚔ Egymás ellen** (csapatharc). Aki a meghívó linkkel jön, egyből a szobában van, és ugyanezeket a gombokat látja. Az indítás `quick` jelzője a szobán át a többiekhez is eljut, így mindenki a zónában, egymás közelében indul.
- **A géped**: 8 gyakori gép egy kattintással (F-16C, F-22A, F-35A, Szu-57, MiG-29, Gripen, Rafale, Typhoon); a többi a teljes menüben.
- **Négy gomb**: egér, bal klikk, szóköz, X (érintőképernyőn a kar és a képernyő gombjai). Az első harc elején ugyanez 9 másodpercig a HUD-on is látszik.
- **Könnyű irányítás** (`opts.assist`, a teljes menüben „Segítség” sor; új játékosnál alapból be, akinek már van mentett menüje, annál ki): `Game.assistStep` minden képkockában 6 másodpercre előre nézi a repülési pályát, és ha a gép a földbe menne (vagy 110 m alatt süllyed), felfelé fordítja a célzókört és kihúz („FEL!”); teljes gázt tart (lassan utánégetőt), 8 másodpercre átadja, ha a játékos a gázt nyomja; az üzemanyag nem fogy el; 0,4 másodpercenként a célzókörhöz legközelebbi ellenséget lockolja (40°-on belül), és a távolsághoz illő rakétát választja (3,5 km-en belül a hőkövetőt, 4,2 km-en túl a radarost); lelövés után 3,5 másodperc múlva magától újraéledsz.
- **Lelövés**: nagy felirat a kép felső közepén (LELŐVE!, 10 másodpercen belüli újabb lelövésnél DUPLA / TRIPLA LELÖVÉS!, utána MEGÁLLÍTHATATLAN!, ötös sorozatnál ÁSZ VAGY!), alatta a lelőtt gép, a fegyver és a sorozat (`HUD.splash`).
- **⚙ Teljes menü**: a régi főmenü (karrier, mind a 17 gép, hangár, versenyek, világtérkép); onnan a **◀ Egyszerű kezdés** gomb visz vissza. „Legközelebb rögtön a teljes menü” bepipálva a játék a teljes menüvel indul (`menuSaved.full`). Esc → Főmenü abba a képernyőbe tér vissza, amelyiket utoljára használtad.

### Főmenü (böngésző)

| Beállítás | Lehetőségek |
|---|---|
| **Saját gép** | F-16C Viper · F/A-18E Super Hornet · F-15EX Eagle II · F-22A Raptor (a cím is vált: Viper / Rhino / Eagle / Raptor) |
| **Fegyverzet** | AIM-9M és AIM-120A darabszám (− / +), „Alap” gomb; alatta a függesztési pontok sora mutatja, melyik állomásra mi kerül, mellette a rakéták száma és tömege |
| **Ellenfél** | F-16C · F/A-18E · F-15EX · F-22A · Vegyes (a négy típus véletlenszerűen keverve) |
| **Játékmód** | Arkád · Realisztikus · Szimulátor (csak kabin, nincs ellenségjelölő, nincs egeres instruktor; 6.14) |
| **Lőszer** | Általános · Nyomjelzős · Páncéltörő · Gyújtó · Rejtett (6.11) |
| **Nehézség** | Könnyű · Normál · Nehéz · Ász (a jelölők a nehézséggel ritkulnak, 6.14) |
| **Időjárás** | Tiszta · Eső · Vihar · Köd (látótáv és észlelés is változik; a szünet menüben is, 6.16) |
| **Ellenség** | 1–4 ellenség az első hullámban |
| **Egér célzás / Botkormány** | két külön érzékenység-csúszka (5–200%, alap 60%), fordított Y; a szünet menüben (Esc) is állítható, a böngésző megjegyzi |
| Gombok | Folytatás (ha fut meccs) · Felszállás a kifutóról · Indulás a levegőben · **Oktatás** |

**Fegyverzet-kiosztás** (`buildLoadout` a `specs.js`-ben): minden fegyver először azokat az állomásokat
foglalja el, amelyeket csak ő használhat, utána a közöseket a saját sorrendjében – úgy, ahogy az igazi gépen:

| Gép | Állomások | AIM-9M | AIM-120A | Alap |
|---|---|---|---|---|
| F-16C | 1, 2, 3, 7, 8, 9 | mindegyikre (sorrend: 1, 9, 2, 8, 3, 7) | mindegyikre (3, 7, 1, 9, 2, 8) | 4× AIM-9M + 2× AIM-120A |
| F/A-18E | 1–5, 7–11 (6 = középső, üres) | 1, 11 (szárnyvég, csak AIM-9) + 2–4, 8–10 | 5, 7 (törzs, csak AIM-120) + 2–4, 8–10 | 4× AIM-9M + 6× AIM-120A |

Egy fegyverből legfeljebb annyi lehet, ahány állomás viszi, és a kettő együtt nem lehet több az állomások
számánál (F-16: 6, Hornet: 10). Az ellenséges Hornetek 2× AIM-9M + 4× AIM-120A, az ellenséges F-16-osok az
alap fegyverzettel repülnek.

A főmenü meccs közben is elérhető (Esc → Főmenü): onnan a **Folytatás** visszavisz, vagy új meccs indul
ugyanazon a jeleneten (a terep és a modellek nem töltődnek újra).

### Online szoba a barátokkal (`web/js/net.js`, `web/js/session.js`)

* **Szobát nyitok** → 5 jeles kód (`K7QXM`) és meghívó link (`?room=K7QXM`); **Belépek kóddal** → a kód, a
  link vagy az egész meghívó szöveg beillesztése. Legfeljebb 8 pilóta; a szoba ablakában a név megadható, és
  látszik, ki van bent, milyen géppel, melyik csapatban.
* Csillag-hálózat: minden vendég csak a szoba nyitójához kapcsolódik (PeerJS adatcsatorna + egy saját,
  rendezetlen „gyors” csatorna ugyanazon a kapcsolaton), a nyitó továbbítja az üzeneteket, és beírja a
  feladót (más nevében senki nem küldhet). Régi mód: kézzel másolt ajánlat/válasz kód (csak STUN), a
  kapcsolat ugyanúgy a szoba vendége lesz.
* Közös meccs: aki a Küldetés sorból indít (Hullámok, Csapatharc, futamok, Közös repülés), annál az egész
  szoba indul; aki később lép be, egyenesen a futó meccsbe kerül. Párbaj és Túlélés egyedül megy.
* Mindenki a saját gépének a gazdája; a többiek gépe „ghost” (csomagonként követett pozíció, másodpercenként
  15 csomag, holtszámítással simítva), saját fizika és szenzor nélkül, de látszik a nyomjelzője és a radarlockja
  (az RWR hallja).
* Közös harc: a nyitó gépén fut az AI, 10/s küldi az állapotát; a többieknél ghost-ellenfelek. Gépágyú: a lövő
  gépe számolja a találatot és üzen („dmg”, legfeljebb 40 sebzés üzenetenként); rakéta: indítás-üzenet,
  minden gépen saját másolat, de csak a célpont gépén lévő sebez; a halált a gép gazdája jelenti („kill”).
  A hullámot a nyitó indítja, a vendégek hullám-bónuszt kapnak a teljesítéskor.
* Csapatharc: A és B csapat (a nyitó felváltva osztja), a zóna két oldalán 14 km-re egymástól indulnak; minden
  gépen a saját csapat kék, a másik piros. A pontot a nyitó számolja, és másodpercenként elküldi.
* Online a szünet (menü) nem állítja meg a világot, a gép magától egyenesen repül; a bullet time nem megy.
* A beérkező csomagokat a játék ellenőrzi (számok tartománya, hossz, ki küldheti), a rosszakat eldobja.

### Oktatás (`web/js/tutorial.js`)

Nem kötelező, vezetett repülés a menüben kiválasztott géppel, levegőben indulva, hullámok nélkül, arkád
módban. A jobb oldali kártya minden leckénél elmondja, **mit** csinál a funkció, **hogyan** kell használni és
**mikor** érdemes, alatta a feladat és élő állapot (pl. „Drón: 12,4 km · radar lock OK”). A feladatot a játék
ellenőrzi; sikerre 2,5 s múlva jön a következő lecke. Enter = olvasó leckénél tovább, feladatnál kihagyás;
Esc = menü. Közben a HUD jobb oszlopa a bal alá kerül, hogy a kártya ne takarja.

| # | Lecke | Feladat (amit a játék figyel) |
|---|---|---|
| 1 | Üdvözlés, a képernyő részei | Enter |
| 2 | Repülés az egérrel, kézi irányítás | 90° fordulás |
| 3 | Gáz, utánégető, fogyasztás | AB be, majd vissza 100%-ra |
| 4 | Forduló, G, energia, sarok-sebesség | 6 G |
| 5 | Kabin, egér-botkormány, kijelzők (N, J/K/L) | V → N → N |
| 6 | Radar lock és AIM-120 (céldrón 22 km-ről, szemből) | a drón lelövése |
| 7 | AIM-9 hőkövető (drón 3 km-re előtted) | a drón lelövése |
| 8 | Gépágyú, előretartás-jelző (drón 900 m-re) | a drón lelövése |
| 9 | Védekezés: RWR, MISSILE, notch, chaff / flare, éles forduló | egy hátulról-oldalról indított AIM-120 túlélése (ha eltalált volna, újra jön) |
| 10 | F-16: extrém mód és Cobra · Hornet: nagy állásszög | Tab + 50° fölötti AoA · Hornet: 30° fölötti AoA |
| 11 | Harci zóna, hullámok, leszállás, kiszolgálás | Enter → főmenü |

A drónok (`DronePilot`) egyenesen vagy enyhén kanyarogva repülnek, radar nélkül, fegyvertelenül; ha
elrepülnek vagy nem a te lövésedtől esnek le, új drón jön. A játékos gépe az oktatásban sebezhetetlen
(`invulnerable`: a találat csak jelzés), a földbe csapódás után a lecke elölről indul.

### Harci zóna és biztonsági kör

![Helyzetkép a Hornet középső kijelzőjén](fa18_cockpit_displays.jpg)

* A légibázis a térkép **délkeleti** részén van (x = 19 km, y = −26 km). A **harci zóna** a túloldalon:
  középpontja (−14 km, +16 km), sugara **16 km** – kb. 53 km-re a bázistól.
* A bázis körüli **14 km-es biztonsági körben** az ellenség senkit nem támad.
* Az AI csak azokra a célokra megy rá, amelyek a zóna középpontjától **28 km-en belül** vannak (zóna + 12 km),
  és nincsenek a biztonsági körben. A zónában járőrözik, és ha 32 km-nél messzebbre sodródik, visszafordul.
  A biztonsági kör széle ~39 km-re van a zóna középpontjától, így felszállás és leszállás közben nem lőnek rád.
* **Levegőben indulva** a bázis és a zóna között indulsz (a táv 45%-ánál, 4500 m-en, a zóna felé), kb.
  13 km-re a zóna szélétől. A kifutóról indulva ~37 km az út a zóna széléig.
* Jelölések: a HUD-on borostyán rombusz „HARCI ZÓNA xx km” (ha mögötted van, nyíl a kép szélén), ciánkék
  négyzet „BÁZIS xx km”; bal fent „HARCI ZÓNA” vagy „BIZTONSÁGI ZÓNA (bázis)” felirat, ha benne vagy. A
  kabin SA-térképén piros szaggatott kör a zóna, ciánkék a biztonsági kör; a DED / UFCD sorában irány és távolság.

### Hullámok, módok, kiszolgálás

* **Hullámok:** az első 25 s-mal azután jön, hogy a gép 150 m fölé emelkedett; mindig a zónában, annak a
  tőled távolabbi oldalán jelenik meg, feléd fordulva, 3000–7500 m-en. Minden hullám eggyel több ellenséget
  hoz (legfeljebb 6). Hullám után 5 s szünet.
* **Arkád** – minden kilőtt rakéta 10 s múlva visszakerül a sínre; a lőszer és a flare / chaff 2 s szünet
  után 10 s alatt feltölt. **Realisztikus** – újratöltés csak leszálláskor.
* **Kiszolgálás:** mindkét módban, ha a bázis betonján 25 m/s alá lassulsz: azonnal újrafegyverzés (a
  menüben beállított fegyverzettel), tankolás, javítás.
* **Halál / baleset:** „LELŐTTEK!” / „LEZUHANTÁL!”, Enter (kontrolleren A) = újraéledés ugyanazzal a géppel.

---

## 5. A két repülőgép

Mindkét gép ugyanazzal a repülésmodellel repül (`web/js/flight.js`); a különbség csak az adatokban van
(`web/js/specs.js`: `F16C`, `FA18E`). Az alábbi értékeket a játék saját modelljével mértük
(50% üzemanyag, alap fegyverzet):

| | F-16C Block 50 | F/A-18E Super Hornet |
|---|---|---|
| Hajtómű | 1× F110-GE-129: 76,3 / 131,6 kN | 2× F414-GE-400: 2× 57,8 / 2× 97,9 kN |
| Fogyasztás MIL / utánégető | 1,64 / 7,25 kg/s | 2,75 / 10,3 kg/s (két hajtómű) |
| Üres tömeg / belső üzemanyag | 8 900 / 3 200 kg | 14 552 / 6 530 kg |
| Szárnyfelület / fesztáv / hossz | 27,9 m² / 9,96 m / 15,06 m | 46,5 m² / 13,62 m / 18,31 m |
| cL,α / cL,max / cD0 / k | 4,1 / 1,8 / 0,0205 / 0,118 | 4,4 / 2,0 / 0,0235 (+0,0035 pilonok) / 0,105 |
| Max G / min G / AoA-limit / orsózás | 9 / −3 / 25° / 270°/s | 7,5 / −3 / 40° / 220°/s |
| Tolóerő/tömeg | 1,20 | 1,05 |
| Végsebesség tengerszinten / 11 km-en | M1,18 / M1,88 | M1,0 / ~M1,4 |
| Emelkedés tengerszinten | ~320 m/s | ~230 m/s |
| Tartós forduló 3 km, M0,6 | 5,3 G, 14,9°/s | 5,0 G, 14,1°/s |
| Pillanatnyi forduló 3 km, 600 km/h | 5,8 G, 19,2°/s | 6,3 G, 20,9°/s |
| Átesési sebesség tengerszinten | ~215 km/h | ~206 km/h |
| Utánégetővel bírja | ~7,4 perc | ~10,6 perc |
| Felszállás utánégetővel (álló helyzetből) | ~14 s | ~16 s |
| Gépágyú | M61A1, 511 lövés | M61A2 (orrban), 412 lövés |
| Radar | AN/APG-68(V)9: 74 km keresés, 55 km lock, 0,5 s | AN/APG-79 AESA: 90 km, 70 km, 0,35 s, gyorsabb pásztázás |
| Futómagasság / farokütés / elforgatás | 2,05 m / 13° / 60 m/s IAS-tól | 1,95 m / 12° / 64 m/s-tól |
| Találati pont, RCS szemből / oldalról | 100, 1,5 / 6 m² | 115, 1,0 / 8 m² |

**A különbség a játékban:** a Hornet nagyobb szárnnyal és a LEX-szel lassan jobban fordul és messzebbre
fordítja az orrát (40°-os állásszög), de nehezebb és nagyobb az ellenállása (a döntött pilonok is), ezért
lassabban gyorsul, és nagy állásszögnél gyorsan elveszti az energiáját – mint az igazi. A Viper több
tolóerővel és 9 G-vel az energiaharcban erősebb.

### F-15EX Eagle II (`F15EX`)

| | F-15EX |
|---|---|
| Hajtómű | 2× F110-GE-129 (az F-16 hajtóműve): 2× 76,3 / 2× 131,6 kN, fogyasztás 3,28 / 14,5 kg/s |
| Üres tömeg / üzemanyag | 14 500 / 10 000 kg (konform tartályokkal) |
| Szárnyfelület / fesztáv / hossz | 56,5 m² / 13,05 m / 19,43 m |
| cL,α / cL,max / cD0 / k | 3,7 / 1,7 / 0,0215 (+0,0012 pilonok) / 0,125 |
| Max G / AoA / orsózás | 9 / 30° / 240°/s |
| Tolóerő/tömeg (alap fegyverzet) | 1,31 |
| Végsebesség tengerszinten / 11 km-en | M1,18 / M1,89; emelkedés ~350 m/s |
| Tartós forduló 3 km, M0,6 | 5,6 G, 15,7°/s |
| Radar | AN/APG-82(V)1 AESA: 110 km keresés, 90 km lock, 0,35 s |
| RCS szemből / oldalról | 4 / 12 m² (nagy gép, messziről látszik) |
| Gépágyú | M61A1, 511 lövés (jobb szárnytő) |
| Fegyverzet | 1, 12: külső szárnypilon · 2–3, 10–11: belső pilon két sínje (AIM-9M / AIM-120A) · 4–9: konform tartály (AIM-120A) – legfeljebb 12; alap 4× AIM-9M + 4× AIM-120A |
| Légfék | nagy hátsó légfék (`sb_dorsal`, 45°) |

Ellenséges változat: 7 G, 180°/s, 22° AoA, 2× AIM-9M + 4× AIM-120A.

### F-22A Raptor (`F22A`)

| | F-22A |
|---|---|
| Hajtómű | 2× F119-PW-100: 2× 116 / 2× 156 kN, fogyasztás 4,9 / 16,8 kg/s |
| Üres tömeg / belső üzemanyag | 19 700 / 8 200 kg |
| Szárnyfelület / fesztáv / hossz | 78,0 m² / 13,56 m / 18,92 m |
| cL,α / cL,max / cD0 / k | 3,6 / 1,9 (TVC-vel 2,7) / 0,019 / 0,085; kis hullám-ellenállás |
| Max G / AoA / orsózás | **10 G**, 18 G/s felépülés (a többieké 10 G/s), elszürkülés 10,8 G-től / 40° (teljes kézi húzásnál 60°) / 330°/s; a vektorált tolóerő ×1,3 |
| Tolóerő/tömeg | 1,28 |
| Végsebesség tengerszinten / 11 km-en | M1,55 / M2,30; utánégető nélkül M1,09 / **M1,45** (supercruise) |
| Emelkedés tengerszinten | ~370 m/s |
| Radar | AN/APG-77 AESA: 120 km keresés, 100 km lock, 360°/s pásztázás, **0,12 s lock**, LPI; ACM-kúp ±12° (55° fel), T-billentyű kúpja 45° (a többieké 30°), notch 6 m/s, 2,5 s követési memória, a chaff 75%-kal kevésbé zavarja |
| RCS szemből / oldalról / nyitott ajtónál | 0,0006 / 0,006 / 1,5 m² |
| Hő | a kiáramlás hője 65% (hidegebb, takart fúvócső) |
| Hőkövető-segéd | AIM-9 keresőkúp 20° (a többieké 10°), F-billentyű kúpja 45° (30°) |
| Rakéta-elhárítás | az ellenséges rakéták fordulóképessége 35%-kal kisebb, amíg őt követik; éles forduló (≥ 65% G) a becsapódás előtti 2 s-ban: 70% eséllyel elhúz a rakéta (rakétánként egyszer); a radaros rakéták és radarok kétszer szélesebb notch-ablakban vesztik el; ALE-52: 48 flare (4,5-ös erősség, 4,5 s) és 48 chaff, 0,25 s-onként |
| Gépágyú | M61A2, 480 lövés (a jobb szárnytőben) |
| Fegyverzet | 1 és 8: AIM-9M (oldalsó terek) · 2–7: AIM-120A (hasi tér) – legfeljebb 8 rakéta, ellenállás nélkül |

**Észlelési távolság** (`radarRange`, a radar keresési hatótávja × (RCS / 5)^0,25 – az alsó korlát ki lett véve):
egy F-16 radarja egy F-22-t ~8 km-ről lát (F-16-ot 55 km-ről), a Hornet ~9 km-ről, egy F-22 ~13 km-ről. A HUD a
legközelebbi lopakodó ellenség alá kiírja: „lopakodó – radar ~8 km-től”.

**Belső fegyvertér és kilövés** (`Aircraft.fireMissile` / `updateLaunches`, `specs.F22A.launch`): Space-re az állomás
`launch` állapotba kerül: AIM-120: ajtó nyit 0–0,30 s, kar ki 0,30–0,65 s, leoldás 0,70 s (8 m/s-mal lefelé),
kar vissza 0,80–1,15 s, ajtó csuk 1,15–1,45 s; AIM-9: ajtó 0–0,25, sín ki 0,25–0,55, a rakéta 0,75 s-kor
lerepül a sínről, vissza 0,85–1,15, csuk 1,15–1,40 s. Leoldáskor a hőkövető a kereső aktuális célját, a radaros
a radar lockját kapja. `bayOpen(group)` és `rackOut(station)` adja a megjelenítésnek az ajtók és a karok
állását; nyitott ajtónál az RCS felugrik. A HUD-on „FEGYVERTÉR NYITVA”.

**Megjelenítés** (`Models.setBays`): a modell `bay_*` ajtói (`bay` fok, `group`), `rack_N` karjai (`rack` fok vagy
`slide_x/y/z`) és `store_N` pontjai alapján; a rakéták a modell glTF-keretében lógnak, a trapéz-kar végén
vízszintesen maradnak. A fúvócső-lapok (`vec_L/R`) a bottal együtt ±20°-ot térnek ki.

**Ellenséges változatok** (`BANDITS`): ugyanazok a gépek gyengébb sárkánnyal – F-16C: 7 G, 190°/s, 20° AoA;
F/A-18E: 6,3 G, 150°/s, 28° AoA; F-22A: 6,8 G, 190°/s, tolóerő-vektorálás nélkül (2× AIM-9 + 4× AIM-120).

**F-16 EXTRÉM mód** (`F16C.tvc`, Tab): tolóerő-vektorálás, mint a kísérleti F-16 MATV / VISTA-n. Bekapcsolva:

| | Normál | Extrém |
|---|---|---|
| Fúvócső-kitérés | – | ±20° a pitch bottal (a tolóerő egy része a gép „felfelé” tolja) |
| Tolóerő / indukált ellenállás | 100% / 100% | 120% / 75% |
| cL,max | 1,8 | 2,4 |
| AoA-limit | 25° | 32° (instruktor), 80° teljes kézi húzásnál 600 km/h alatt (Cobra) |
| Max pitch-sebesség / orsózás | 0,9 rad/s / 270°/s | 2,4 rad/s / 330°/s, kis sebességen is |
| Egeres instruktor G-határa | a max G 85%-a | a teljes 9 G |
| 9 G-ben tartva (3 km, 860 km/h-ról) | 2,6 s | 4,1 s |

**Cobra és rakéták** (`Missile.checkCobra`): ha a rakéta célpontja 40° fölötti állásszögben van, miközben a
rakéta 4 másodpercen belül érne oda, a rakéta egyszer „dönt”: a játékos ellen 90%, az AI ellen 60% eséllyel
elveszíti a célt és elrepül mellette (MISSED). Mérve (bandita AIM-120 / AIM-9 hátulról, 5 km): jó időzítéssel
8-ból 7 elvétette, túl korán (9 s) vagy semmit sem csinálva mind talált. A HUD bal oszlopában „TVC EXTRÉM”
(Cobra közben „COBRA”) jelzi a módot.

**Rakéták mindkét gépen:** AIM-9M és AIM-120A. Ellenállásuk a gépre 0,031 m² rakétánként (indítósínnel),
ezért nagyobb szárnyú gépen kisebb együtthatót ad (a valóságnak megfelelően).

---

## 6. A rendszerek részletesen

### 6.1 Repülésmodell (`web/js/flight.js`, Pythonban `sim/flight_model.py`)

* ISA légkör 0–32 km; magasság- és Mach-függő tolóerő, késleltetett hajtómű-felpörgés (alapjárat → MIL ~4 s),
  utánégető (~1,5 s), üzemanyag-fogyasztás a tolóerővel arányosan (TSFC a gép adataiból).
* Felhajtóerő: cL,α × Mach-tényező, cL,max-nál telítődik, átesés után fokozatosan csökken.
  Ellenállás: cD0 + pilonok + transzonikus hullám-ellenállás (gépenként külön görbe) + k·cL² + rakéták +
  0,8·sin²α (nagy állásszög) + légfék + futómű + fékszárny.
* Fly-by-wire: a bot G-t kér (gMin … gMax), G-felépülés 10 G/s, AoA-limiter (gépenként), orsózás a
  gép adatai szerint, nagy állásszögnél és kis sebességnél csökkenő kormányhatással.
* Futómű és földi fizika: gördülés (beton / fű), kerékfék, orrkerék-kormányzás, elforgatás csak elég
  légsebességnél, farokütés, kemény / ferde / futómű nélküli földet érés = baleset, fékszárnyak a futóművel.
  A futómagasság, a farokütési szög és az elforgatási sebesség gépenként más.
* Kijelzéshez számolt értékek: tolóerő, ellenállás, fogyasztás (a kabin ENG oldala ezeket mutatja).
* Fix lépésköz: fizika 100 Hz, szenzorok 30 Hz, AI 10 Hz.

### 6.2 Egeres „instruktor” (`web/js/ai.js` – `steerTowards`)

A War Thunder egeres irányításához hasonló robotpilóta; a játékos és az AI ugyanazt használja.

* Az AI a **repülési pályát** viszi a cél felé; a játékos gépénél az **orrot** állítja a kurzorra.
  Gravitáció-kompenzációval.
* Kért fordulási sebesség = 0,9 × szöghiba (max 1 rad/s), a pálya meglévő fordulásával csillapítva.
* Kis korrekció: a bedöntés korlátozott, a maradékot oldalkormány végzi. Kicsit lejjebb lévő cél:
  negatív G-s nyomás, nem fordul hátára; a húzás / nyomás döntésnek hiszterézise van.
* A játékosnál a segítő a gép max G-jének 85%-ánál megáll; az S-sel kihúzható a teljes G.
* Kézi irányítás (W/S/A/D, bal kar vagy kabinban az egér-botkormány): a segítő elenged, a nem nyomott
  tengely tartja a helyzetét.

### 6.3 Gázkar

Koppintás = 5%, tartva 0,3 s után 40%/s. Felfelé 100%-nál (MIL) megáll, az utánégetőhöz új nyomás kell;
lefelé az első nyomás az utánégetőből egyből 100%-ra vált. A HUD `THR` a gázkar, `MOT` a hajtómű valós
állása. A Shift / Ctrl állapotot minden esemény újraszinkronizálja (elveszett felengedés ellen).
Böngészőben a Ctrl+W előtt a lap rákérdez a kilépésre.

### 6.4 Fegyverek és lockolás

| Fegyver | Adatok |
|---|---|
| M61A1 / M61A2 | 6000 lövés/perc, 511 / 412 lőszer, 1050 m/s, nyomjelzők, előretartás-jelző radar lockkal |
| AIM-9M | IR kereső, IRCCM (flare-szűrés), ~M2,5 |
| AIM-120A | datalink + inerciális középszakasz, PITBULL (aktív), lofting, ~M4, maddog indítás |
| ALE-47 | 30 flare + 30 chaff |

**Saját és ellenséges rakéták (böngésző):** a játékos rakétái (`PLAYER_MISSILES`) sokkal erősebbek
(55 G, tolóerő-vektorálás, 0,1 s sínidő, széles kereső, szinte nem téveszthető meg, nagy gyújtó- és
hatósugár), az ellenségéi (`BANDIT_MISSILES`) gyengébbek (kis G, lassú követés, könnyen becsapható,
korán notcholható). Mérés kitérő, flare-t / chaffot szóró célra: saját AIM-9 közelről ~90–100%, AIM-120
~90%; az ellenség rakétái a kitérő gépet nem találták el.

**Lock segítő (csak a játékosnál):** AIM-9M: a kereső 10°-os körben keres és magától lockol; az F
azonnal lockol ±30°-on belül vagy elenged. Radar: a **T** a nézési irányhoz legközelebbi ellenséget fogja
be (±30°, a radar lock-hatótávján belül: F-16 55 km, Hornet 70 km); újra T = következő cél vagy unlock.

**Lock kijelzés:** négyzet a célon, „LOCK” + fegyver, távolság, Vc; „LŐHETSZ! (Space)” hatótávon belül;
szaggatott vonal a várható találati pontig; saját rakéták rombusz-jelölővel és becsapódási idővel.
**DLZ:** 1D fly-out modell, Rmax ott, ahol a rakéta 450 m/s alá lassul.

### 6.5 Szenzorok és figyelmeztetés

* **Radar:** SRCH (±60° pásztázás), ACM, STT; pulzus-Doppler notch, chaff a notch közelében hat.
  APG-68: 120°/s pásztázás, 25 m/s notch; APG-79: 260°/s, 20 m/s notch, gyorsabb lock.
* **RWR:** keresés (zöld), lock (sárga), indítás (piros); a jel a fenyegető gép típusa (`16` / `18`).
* **Rakétaközelítés-jelző (MAWS):** minden rád kilőtt rakéta 15 km-en belül, a hőkövetők is: sípolás,
  „MISSILE!”, piros jel a rakétán távolsággal és becsapódási idővel, kép szélén nyíl.
* **HUD-figyelmeztetések:** PULL UP, MISSILE!, RADAR LOCK, SPEED LOW (< 252 km/h), FUTÓMŰ!, GEAR SPEED
  (> 558 km/h kiengedett futóval), BINGO FUEL (a belső üzemanyag 12%-a alatt); G és AoA sárga a gép
  határának 85% / 80%-a felett.
* Ellenség-jelölők 80 km-ig, zóna- és bázisjelölő (lásd 4.).

### 6.6 AI (`web/js/ai.js`, Pythonban `ai/pilot.py`)

| Nehézség | max G | pontosság | rakéta-szünet | flare-esély | észlelés | DLZ-hányad, ahonnan lő |
|---|---|---|---|---|---|---|
| könnyű | 0,60 | 0,65 | 36 s | 0,30 | 0,20 | 0,5 (csak AIM-9) |
| normál | 0,80 | 0,85 | 24 s | 0,60 | 0,45 | 0,7 |
| nehéz | 0,92 | 0,95 | 15 s | 0,90 | 0,75 | 0,8 |

Viselkedés: járőrözés a harci zónában, célkövetés (rakéta, ágyú), védekezés (notch, flare / chaff,
kitérés), terep- és pályahatár-kerülés; csak „tisztességes” célra támad (zónában, nem a biztonsági körben).

**Legnagyobb lőtávolság** (a DLZ-hányadon felül), hogy senki ne kapjon rakétát „a semmiből”, amíg ő maga még
nem tud lockolni: könnyű – AIM-9 3,5 km, AIM-120 nincs; normál – 4,5 / 8 km; nehéz – 5,5 / 10 km. A játékos a
radarral 55 km-ről (F-16) / 70 km-ről (Hornet) lockolhat; ha egy ellenség lock-távolságon belül van és nincs
lock, a legközelebbi jelölője alatt „T = lock” felirat jelenik meg.

### 6.7 Kabin, kijelzők, nézetek

![F-16 kabin, a kijelzőkre nézve (N)](f16_cockpit_displays.jpg)

**Kabinok.** F-16: a régi, kódból épített kabinmodell (`web/assets/f16.json`): ACES II ülés, oldalsó bot,
két MFD, DED, ICP, RWR-szkóp, tartalék műszerek, HUD. F/A-18E: a Blender-modell része: NACES ülés,
keretes szélvédő, majdnem átlátszó HUD-üveg, két DDI, UFCD, AMPCD, középső bot, gázkarok, figyelmeztető lámpák.

**Élő kijelzők (`web/js/mfd.js`, `CockpitDisplays`).** Minden képernyő egy canvas-textúra; kabinnézetben
képkockánként a kijelzők fele rajzolódik újra (mindegyik ~30-szor másodpercenként), külső nézetben semmi.

| Oldal | Tartalom |
|---|---|
| **RDR** | B-scope: célok magassággal és irányvektorral, pásztázó nyaláb, ACM-doboz; lockolt cél: távolság, Vc, magasság, Mach, aspektus, **NCTR** (típus), notch / memória; jobb oldalt DLZ-csík (Rmax, no-escape, Rmin, SHOOT / NOESC) |
| **SA** | orr-felfelé térkép 20 / 40 / 80 km-es tartománnyal: ellenségek (radarcél tömött, datalink üres), saját és rád tartó rakéták, RWR-irányok a peremen, harci zóna, bázis és biztonsági kör, irány és távolság mindkettőhöz |
| **SMS** | gép-felülnézet az állomásokkal (töltött / üres, kiválasztott fehér, arkád újratöltés), darabszámok, lőszer, flare / chaff, a kiválasztott rakéta állapota |
| **ENG** | hajtóművenként fordulatszám-oszlop, fúvócső, EGT, fogyasztás, tolóerő, utánégető; tolóerő/tömeg, **Ps** (fajlagos többletteljesítmény), ellenállás, Mach, IAS, AoA / limit, G (min / max a felszállás óta), tömeg; üzemanyag-csík, hátralévő idő, **BINGO** (ennyi kell a hazaúthoz) |
| **RWR** | fenyegetések a szkópon, rád tartó rakéták listája távolsággal és idővel, flare / chaff |
| **DED / UFCD** | adatsor: zóna és bázis iránya / távolsága, üzemanyag és BINGO, fegyverek, hullám; a Hornet UFCD-jén magasság, Mach, G, hátralévő idő, fogyasztás, flare / chaff is |

| Gép | Bal (J) | Jobb (K) | Középső (L) | Fix |
|---|---|---|---|---|
| F-16C | MFD: RDR / SMS / ENG | MFD: SA / ENG / SMS | – | DED, RWR-szkóp |
| F/A-18E | DDI: ENG / SMS / RWR | DDI: RDR / SMS | AMPCD: SA / RWR | UFCD |

**Gépenkénti elrendezés (`mfd.js` `LAYOUTS` / `MODEL_LAYOUT`).** Mind a 17 gép a saját kabinjának megfelelő
oldalakat kapja: F-15A/ACTIVE és T-6: mutatós műszerek (sebesség, magasság, variométer, fordulat, EGT,
üzemanyag, G, műhorizont, HSI), MiG-29 / MiG-31: régi szovjet műszerek és SPO-15 lámpás RWR (MiG-31 hátul:
navigátor-radarernyő), Szu-35 / Szu-57 / Gripen / Typhoon / Rafale / J-20 / T-38 / T-45: üveg-PFD (műhorizont,
sebesség- és magasságszalag, irány) és a saját kijelzők, F-35: egy nagy panoráma-képernyő. Minden oldal a gép
saját nevét, hajtóművét, rakétáit és RWR-jét írja ki (pl. MiG-29: RD-33, R-73 / R-27R, SPO-15).

Az F-16 képernyői a régi modell négy képernyő-négyszögére kerülnek (0–1 UV-val szétválasztva), a Hornetéi a
`screen_*` objektumokra – ezekre a JS vetíti a UV-t (`Models.modelScreens`).

**Nézetek.**
* **N – kijelzők nézése:** a fej a műszerfal közepére fordul, a látószög 30° (F-16) / 40° (Hornet); a
  HUD-réteg ilyenkor csak a figyelmeztetéseket és üzeneteket rajzolja. C-vel körülnézve kilép belőle.
* Kabinnézetben a kép 13%-kal lejjebb van tolva (lencseeltolás, `setViewOffset`): a HUD a középpont fölé
  kerül, alul beférnek a kijelzők; a fegyver-sorok a kép tetejére, a botkormány-kijelző balra kerül; a HUD
  dőlésskálája csak ±16°-on belül látszik (mint az igazi HUD).
* **Egér-botkormány:** a bot ott marad, ahová teszed (nincs visszarugózás), 7%-os holtsáv; pointer lock
  nélkül a kurzor középtől mért eltérése a bot.
* A kabinnézet a géphez rögzített; a fej a nyak körül fordul (±160°), hátranézéskor előre-oldalra dől;
  G alatt a fej lesüllyed; 8,2 G felett lassan elszürkül a kép (egy tartott 9 G-s fordulónál ~6 s után), −1,8 G alatt bevörösödés.
* A saját gép kabinnézetben külön, közeli (3 cm-es near plane) renderelési menetben rajzolódik (layer 1).
* Külső nézet: War Thunder-féle követő kamera.

### 6.8 Grafika és hang

* **Külső nézet:** a Blenderben épített F-16 és Super Hornet (`.glb`), saját olvasóval (`web/js/glb.js`).
  Gépenként: mozgó kormányfelületek, behúzódó futómű ajtókkal, helyzetjelző fények, stroboszkóp (F-16:
  1 a vezérsíkon, Hornet: 2), utánégető-láng (Hornet: két kisebb), páracsóva a LEX / szárnytő-kiterjesztésből
  nagy állásszögnél, szárnyvég-örvények 5,5 G felett, torkolattűz a gépágyú helyén.
* **Hornet kormányfelületei:** csűrő orsózásra, fékszárny állásszög szerint (és kis sebességnél
  differenciálisan), orrsegédszárny 34°-ig, két oldalkormány; légféknél a kormányok kifelé, a csűrők fel,
  a LEX-spoilerek ki; a kifutón a kormányok befelé állnak (toe-in).
* **Utánégető-láng gépenként** (`render.js` `FLAME`): sugár, hossz és szín a hajtómű szerint (F-22: lapos),
  a mag fényesebb, a külső láng normál keveréssel (nem fehéredik ki az égen), teljes utánégetőnél
  lökéshullám-gyémántok (11 km alatt).
* **Festés tónusa:** a festett textúra a játék fényében 0,58-szoros tónussal és gyengébb környezeti
  tükröződéssel jelenik meg, így a szürkék nem fakulnak ki fehérre.
* **Személyzet:** minden gépben ül pilóta (a saját gépen részletes, a többin egyszerűsített figura),
  kétüléseseken (F-15EX, F-15 ACTIVE, MiG-31, T-38, T-45, T-6) a hátsó ülésen is; 900 m-en túl nem rajzolódik.
* A reptéren 2 F-16 és 2 Super Hornet parkol.
* 102 × 102 km-es sziget LOD-terepen, légibázis, felhők, tenger, füst, robbanás, flare, nyomjelzők.
* **Felhők** (`render.js` `buildClouds`, `web/js/vclouds.js`): kis gomolyfelhők és gomolyfelhő-tornyok közös,
  lapos aljjal 1,9 km-en (a kicsapódási szint) és 4,2–5,6 km-es karfiolszerű tetővel, így 5 km körül repülve a
  felhők között, mellettük és felettük lehet manőverezni. **Szép és ultra szinten térfogati felhők** (War
  Thunder-módszer): a sziget 1024 × 1024-es térképe minden 100 m-es oszlopra megadja a felhő tetejét, a
  legközelebbi felhő távolságát (az üres levegőn nagy ugrásokkal megy át) és a 300 m-en belüli legmagasabb
  tetőt (biztonságos ugrás a tetők fölött); két ismétlődő 3D zaj (Perlin–Worley és Worley) gomolyokat mar a
  tetőbe és az oldalakba, foszlányokat az aljba, felhőnként egy méretben (a tornyokon nagyobb gomolyok). Fél
  felbontásban, pixelenként sugármenetelés a szilárd kép mélységéig: a napfény néhány lépés a nap felé
  (Beer–Lambert, több szórási rend), előreszóró fázis (ezüstös perem a nap ellen), az égbolt fénye a tetőn
  erősebb, az aljon gyengébb; a pára a többi tárggyal azonos. A felhő felülete a mélységpufferbe kerül: a
  mögötte lévő füst, láng és nyomjelző takarva, az előtte lévő elöl marad. **Felhőárnyék a földön** közepes
  szinttől (a terep a térképből nézi a nap felé eső felhőt; csak a napfényt veszi el). Közepes szinten (és
  WebGL1-en vagy utófeldolgozás nélkül) a régi, megvilágított billboard-felhők; az alacsony szinten nincsenek
  felhők, a térkép sem készül el (nem lassít). Darabszám: tornyok közepes 10, szép 26, ultra 40. Belerepülve
  egyenletes szürke pára (nem villanás), viharban szürkék; a felhők takarnak az észlelésben (6.14) és
  villámlanak viharban (6.16).
* **Effektek** (`web/js/fx.js`, `web/js/wreck.js`):
  * **Részecskék:** kamera felé forduló négyszögek egy kódból rajzolt textúra-atlasszal: gomolygó füst, lángok, izzás, csillag-villanás, foszlány. Három réteg van: a füst normál keveréssel és köddel; a tűzgömb lángjai szintén normál keveréssel (így sűrűn sem égnek ki fehérre, sárga-narancs maradnak); a villanás és az izzás összeadó keveréssel. A tűz és a villanás eltűnik, mielőtt kitöltené a képet, a füst pedig elvékonyodik, ha a kamera benne van. **Nincs teljes képernyős villanás és nincs lökéshullám-gyűrű.**
  * **Csíkok:** a nyomjelzők vastag, fényes csíkok (mindig legalább 2 képpont szélesek), a robbanás izzó szilánkjai repülnek, esnek és kihűlnek, a rakéta hajtóművének lángcsíkja és füstje folyamatos.
  * **Robbanás:** fény a környéken, tűzgömb (fehér-sárga → narancs → sötétvörös), amiből sötét füstfelhő lesz, megmaradó füst, izzó szilánkok, égő darabok füstcsíkkal, földön por és égő roncs, tengeren vízoszlop.
  * **Lelövés:** a gép 7–9 nagy darabra esik szét a saját modelljéből: orr a kabinnal, két szárny, két vízszintes vezérsík, függőleges vezérsík(ok), hajtóműrész, és a törzs zuhan tovább. Minden darab a saját pályáján pörög és ég, folyamatos füstcsíkot húz, a szárnyakban az üzemanyag külön felrobban, a földön a darabok becsapódnak. Mellette sok apró égő szilánk. A pilóta mindig katapultál (kétüléseseken mindkettő, a hátsó egy kicsit később), ejtőernyővel ér földet (a személyszállítóban nincs katapultülés). Mind a 18 géptípuson ellenőrizve.
  * **Gépágyú-találat:** kis villanás, füstpamacs, a gépről kis lemezdarabok szakadnak le és lebegnek el, és fémes csattanás hallatszik.
* Minden shader az első képkockán lefordul (nincs akadás).
* Hangok kódból generálva (WebAudio): hajtómű, utánégető, ágyú, growl, lock-hang, RWR, MAWS, robbanás.

### 6.9 Sérülés (`web/js/damage.js`, `web/js/damagefx.js`)

Minden módban egyformán (az Arcade-ban is).

* **Részek:** pilóta, orr (radar), üzemanyagtartály, hajtómű (kétmotorosokon bal és jobb), bal és jobb
  szárny, bal és jobb vízszintes vezérsík, függőleges vezérsík. A gép méretéből (hitboxok) számolt
  határok döntik el, melyik részt érte a lövedék (`partAt`); a lövedék a gép testén belépési pontot kap.
  Közeli rakétarobbanásnál a sebzés repeszekre oszlik, több részt is ér.
* **Hatás a repülésre** (`fm.dmg`): sérült hajtómű kevesebb tolóerőt ad, a kilőtt leáll; sérült szárny
  kevesebb felhajtóerőt ad és a gép a sérült oldalra billen; a vezérsíkok a bólintást és a csúszást
  gyengítik, ha mindkettő odavan, az orr magától kóvályog; a lyukak ellenállást adnak.
* **Tűz és szivárgás:** a tartály, a hajtómű és a szárny kigyulladhat (gyújtólövedékkel 2,5-ször
  könnyebben), a tűz égeti a részt és a sárkányt, nagy sebességnél vagy alapjáraton (hajtómű) hamarabb
  kialszik; a lyukas tartály és szárny folyik (3–8 kg/s), lassan magától tömítődik.
* **Halálos esetek:** halott pilóta (a gép orral lefelé siklik tovább), leszakadt szárny (pörögve
  zuhan), mindkét vízszintes vezérsík elvesztése, kiégett tartály (felrobban).
* **Látszik:** golyóütötte lyukak a találat helyén (gépenként legfeljebb 64), füst a sérült hajtóműből,
  fehér üzemanyagcsík a szivárgásból, láng és fekete füst az égő részből; a leszakadt szárny vagy
  vezérsík eltűnik a gépről (a vágási vonal shaderben, `damagefx.js`), és a darab szikrázva, pörögve
  külön esik le.
* **Fizikai határok:** a gép határán (`gMax`) túl 20%-kal húzva (a repülésvezérlő gép ezt amúgy nem engedi)
  a szárnyak és a vezérsíkok hajlanak, majd egyikük letörik; a sebességhatár (`vneOf`, műszer szerinti
  sebesség: 10%-kal a gép leggyorsabb földközeli vízszintes sebessége fölött, a legjobb hajtómű-fejlesztéssel
  is) fölött a vezérsíkok rezegni kezdenek és leszakadnak. Előtte figyelmeztetés: „TÚLTERHELÉS!”,
  „SEBESSÉGHATÁR! LASSÍTS”. Az AI a határ 92%-ánál visszaveszi a gázt.
* **Találati kamera:** amikor a játékos lövése eltör valamit egy gépen, jobbra a radar fölött 3–4 másodpercig
  kis kép mutatja az eltalált gépet, alatta, mi történt vele („JOBB SZÁRNY LESZAKADT”, „TANK ÉG”,
  „LELŐVE”). A kép ugyanabba a HDR képbe rajzolódik, mint a játék (nincs új shader, nincs akadás);
  alacsony minőségen kép nélkül, csak a sorok jelennek meg.
* **Saját gép rajza:** az RWR mellett felülnézetben a saját gép, részenként színezve: halvány, ha ép,
  aztán sárga, narancs, piros; ami odavan, szaggatott vonal, ami halott, X; ami ég, villog, ami folyik,
  mellette csepp; a pilóta sisakja a kabinban. Ha a játékos gépe sérül, az a rész egy pillanatra felvillan.
* **Online:** a sérülés részenként megy át (`dh`, `df`, `dl`, `dk` a csomagban), a találat helyével (`lp`).

### 6.10 Visszajátszás és fotó mód (`web/js/replay.js`)

* **Felvétel** (`Recorder`): másodpercenként 15-ször minden gép (hely, helyzet, sebesség, kormányok, gáz,
  futó, fegyverterek, állapot, betöltött függesztők) és minden rakéta állapota kis `Float32Array`-ekbe kerül,
  a világ eseményei (találat, lelövés, robbanás, indítás, flare, chaff) és a sérülés változásai külön
  listába; az utolsó 10 perc marad meg. Új meccsnél törlődik. Szünetben nem vesz fel.
* **Lejátszás** (`Replay`): a szünetmenüben „Visszajátszás”. Nincs újraszámolás: a gépek bábok (valódi
  `Aircraft`, így a renderer mindent ugyanúgy rajzol: kormánylapok, futó, láng, sérülés, lyukak), a két
  felvett pillanat között simítva; az események újra a rendererhez és a hangokhoz mennek, a nyomjelzők,
  flare-ek és chaffok újra kirepülnek. Az élő jelenet addig elrejtve vár, kilépéskor minden visszaáll.
* **Kezelés:** alul sáv: lejátszás/szünet, idővonal (tekerés), sebesség 0,25×–4×, kamerák, gépváltás, kép,
  videó, kilépés. Billentyűk: Szóköz szünet, ←/→ 5 mp, ↑/↓ sebesség, C kamera, Tab másik gép
  (Shift+Tab vissza), Enter kép, Esc kilépés; kontrolleren Start lép ki.
* **Kamerák:** követő (a gép mögött, a helyzetét simítva), kabin (a pilóta szeméből), szabad (egérhúzás
  nézelődés, W/S/A/D/Q/E mozgás, Shift gyorsabban, görgő zoom), mozi (4–7 másodpercenként vált: üldöző,
  körbeforgó, elhúzás egy álló pont mellett, kísérő, a gép mögül az ellenfél felé; lelövésnél a lezuhanó
  gépre, indításnál néha a lövőre vág).
* **Videó:** „● Videó”: a játék képe (HUD nélkül) és hangja WebM fájlba megy (VP9 vagy VP8, Opus hang,
  30 kép/s, 8 Mbit/s) a megállításig, aztán letöltődik. Közben a lejátszás megy.
* **Kép:** Enter vagy „Kép”: PNG a játék képéről (HUD nélkül), letöltésként.
* **Fotó mód:** F2 vagy a szünetmenüben „Fotó mód”: a játék megáll, szabad kamera indul onnan, ahol a nézet
  volt, látószög csúszkával, a kijelzők ki-be kapcsolhatók, Enter menti a képet, Esc visszalép.
  Érintőképernyőn egy ujjal nézelődés, két ujjal mozgás (mindkét módban, a szabad kamerával).
* **Online:** a közös meccs közben is megy: a saját gép addig tartja magát (vízszintes repülés), a meccs
  eseményei számítanak, csak a képük és a hangjuk marad el.

### 6.11 Lőszerövek (`web/js/weapons.js` – `BELTS`)

* A menü „Lőszer” sorában: **általános** (vegyes), **nyomjelzős** (minden lövedék világít, könnyebb célozni,
  de messziről látszik), **páncéltörő** (több sebzés a hajtóműre, a szárnyra és a földi páncélra: tank és
  légvédelmi rakéta ×2,2), **gyújtó** (kisebb sebzés, de nagy eséllyel tüzet és szivárgást okoz), **rejtett**
  (nyomjelző nélkül: nem látod, hova lősz, de az ellenfél sem látja, honnan jön).
* Az öv a `Gun.belt`-ben él; a találat a `DamageModel.hit` `parts` (részenkénti szorzó) és `fire` (tűzesély)
  opcióival hat. Online is átmegy (`bt` a csomagban), így a barátod a te nyomjelzőidet látja.

### 6.12 Földi támadás (`web/js/ground.js`, `web/js/specs.js` – `AG_WEAPONS`, `agLoadout`)

* **Fegyverek:** Mk 82 bomba (241 kg, 14 m-en belül halálos, 55 m-en belül sebez) és LAU-68 rakétakonténer
  (7 Hydra 70 rakéta, 1200 m-re összetartó irányzással). Csapásmérésnél és tesztrepülésnél a gép a belső
  szárny- és törzsállomásokon bombát, a második szárnypáron rakétát, a többin AIM-9M-et visz (belső
  fegyverterű gépnél a fegyvertérben bomba). A **3** billentyű vált a bomba és a rakéta között; a
  csapásmérés bombával indul.
* **Repülés:** a bombák és rakéták (`Ordnance`) a rakéták listájában repülnek (`ag` jellel), légellenállással,
  gravitációval, a rakéta 1,1 s-ig tolóerővel. A renderer, a visszajátszás és a rakétakamera így
  ugyanúgy kezeli őket; az RWR és az AI nem törődik velük.
* **Célzó (CCIP):** a HUD köre ugyanazzal a számítással (`impactPoint`) mutatja, hová esne a következő bomba
  vagy rakéta; bombánál szaggatott esésvonal fut a repülésirány-jeltől. Ha egy cél alatta van, piros,
  és villog az „OLDJ!” / „TŰZ!”. 200 m alatt, 4 s-nál rövidebb esésnél „TÚL ALACSONY” figyelmeztetés.
* **Földi célok** (`GroundForces`): harckocsi (260 életpont, a gépágyú alig sebzi), teherautó, hangár
  (nagy, 720 életpont), radar, légvédelmi ágyú (ZU-23, 2,4 km) és légvédelmi rakéta (hőkövető,
  6,5 km, 4 rakéta, utána 11 s töltés). Az oszlop 6,5 m/s-mal halad az útvonalán, találatra megáll. A
  légvédelem a nehézséggel élesedik: a tüzérség sorozatokban lő, hibája másodpercenként új irányba
  vándorol (egyenesen átrepülve ér, kígyózva alig); a rakéta előbb követi a gépet (radarral
  gyorsabban), csak hőkövető-távon belül indít, és az RWR-en „SA” lockként és indításként látszik.
  Flare ellen jól véd.
* **Rajz:** kis, kódból épített modellek (`GroundView`), forgó toronnyal, indítóval és radarantennával,
  9 km-en túl (hangár 22 km) elrejtve; a megsemmisült egység kiégett feketére vált, a hangár összeroskad.
  A helyük az időből számolható, így a visszajátszás is jó helyen mutatja őket.
* **Csapásmérés** (menü: Küldetés → Csapásmérés): célterületek a harci zónában egymás után; a tankok,
  teherautók és hangárok kellenek, a légvédelem és a radar csak pontot ér. A második területtől vadászok
  is védik (legfeljebb 3). Pontok: tank 150, teherautó 60, légvédelem 200–250, hangár 300, terület
  200 × sorszám, a nehézség szorzójával.

### 6.13 Tesztrepülés (menü: Küldetés → Tesztrepülés)

* Bármelyik gép, a bázis és a harci zóna között lőtérrel (8 álló, vissza nem lövő földi cél, 20 s múlva
  újraépülnek) és 3 körbe repülő, vissza nem lövő céldrónnal. Végtelen gépágyú-lőszer, flare, chaff és
  üzemanyag; a lőtt függesztők 1,5 s múlva visszakerülnek.
* A menüben választható: fegyverzet (bomba + rakéta, vagy légiharc) és sérülés (be / ki). Pont nem jár.

### 6.14 Szimulátor fokozat és észlelés (`web/js/spot.js`)

* **Szimulátor** (menü: Játékmód → Szimulátor): csak kabinnézet (a V és a rakétakamera nem működik), nincs
  ellenségjelölő, földi célpontjelölő és rakétajelölő a HUD-on (az RWR, a radar, a lock-négyzet és a
  CCIP marad), és nincs egeres instruktor: az egér a botkormány, a középre engedett bot tartja a gép
  helyzetét, a „Könnyű irányítás” sem segít. Az újratöltés a realisztikus szerint (a bázison).
* **Észlelés** (`Spotter`, másodpercenként ötször): ellenségjelölő csak azon a gépen van, amelyiket valaki
  a mi oldalunkon látja: a saját szemed (normál 12 km, nehéz 8 km, ász 5 km egy 12 m-es gépre; a
  fesztávval és utánégetővel nő, alkonyatkor, borúban és éjjel csökken; domb és a kirajzolt felhők
  takarnak), a radarod (normál és nehéz fokozatban minden kontakt, ászban csak a lockolt cél), vagy a
  kísérőd szeme (ászban nem). A látótávon kívül került gép még néhány másodpercig jelölve marad (normál 8,
  nehéz 4, ász 2 s). Saját szemmel látott gép tele háromszöget kap, a megosztott szaggatottat „R”
  (radar) vagy „K” (kísérő) jellel. A kabin helyzettérképe is csak az ismert gépeket mutatja. Könnyű
  fokozatban és a gyakorlásban minden gép jelölve marad, mint eddig.
* A felhő csak akkor takar, ha ki van rajzolva (az alacsony grafikai szinten nincs felhő, ott nem takar).

### 6.15 Fejlesztési fa (`web/js/research.js`, Hangár → Fejlesztési fa)

* A gyakorlógépek (T-6, T-38, T-45) mindenkinek nyitva vannak. A vadászgépek közül **2-t ingyen** lehet
  választani (🎁 a menüben és a fán; indításkor az első két választott gép magától a tiéd lesz).
* A többi gépet **kutatóponttal (KP)** lehet kifejleszteni: 1 lelövés = 100 KP, földi cél 15–50 KP
  (`KP_GROUND`); egy gép 1000 KP, kb. 10 lelövés. Tesztrepülés, oktatás és teljesítményteszt nem ad KP-t.
  Aki már repült korábban, egyszer az eddig szerzett pontjai 60%-át kapja kezdő KP-nak.
* Saját gépre egyszer beépíthető, kicsi és valósághű **fejlesztések** (`JET_MODS`): hajtómű +4% tolóerő
  (400 KP), radar +12% hatótáv (400 KP), zavarótöltetek ×1,5 flare és chaff (250 KP), G-ruha +0,5 G
  ájulási határ (250 KP). A kártya megmutatja, mennyi ez az adott gépen.
* Zárolt gép (🔒) a menüben választható, de nem indítható (a gyorsindító és a menü megmondja, mennyi KP
  kell, vagy hogy már elég); tesztrepülésben bármelyik kipróbálható. Online szobában a nem saját gép
  helyett az első saját repül.
* A régi, túl erős kredites fejlesztések (`UPGRADES`, pl. +15% tolóerő) megszűntek; az árukat a játék
  egyszer visszaadta kreditben. Mentés: `dogfight-research` (benne van a mentésfájlban).

### 6.16 Időjárás (`web/js/weather.js`; menü és szünet menü: Időjárás)

| Időjárás | Kép | Látótáv a földön (kb.) | Szem az észlelésben |
|---|---|---|---|
| Tiszta | mint eddig | 67 km | 100% |
| Eső | szürkébb, sötétebb ég és táj, eső a kamera körül, cseppek a kabintetőn | 12 km | 75% |
| Vihar | sötét felhők, villámok a felhőkben (a felhő gyullad ki, a képernyő nem), mennydörgés hangsebességgel késve | 9 km | 60% |
| Köd | sűrű, sötétszürke köd, fent ritkul | 4 km | 100% |

* A köd sűrűsége a magassággal csökken (`visibility(alt)`), ezért fent messzebbre látni. Az észlelés
  (6.14) a látótáv 80%-án túl nem lát gépet.
* Esőcseppek: közepes 1400, szép 2400, ultra 3600 csepp; az alacsony szinten nincs eső-háló és kabintető-csepp
  (a köd és a szürkeség ott is megvan), így az nem lassul.

### 6.17 Festésszerkesztő (`web/js/paint.js`, `web/js/painterui.js`; Hangár → Festések → Saját festés)

* **Kész minták** képes csempékként (egy kattintás, a matricák és a kopás megmaradnak), két sorban.
  *Valódi légierők*: F-16 kétszürke (sötét gerinc közepes szürkén, világos has), Szu-27 kék foltos,
  svéd szilánk (Viggen, négy szín), haditengerészeti szürke (F/A-18, lágyan átmenő világos has), MiG-29
  szürke-zöld, vietnámi SEA (F-4), izraeli sivatagi, európai erdei (Tornado, körbefutó), Gripen szürke,
  kék agresszor; a színek az FS 595 / szovjet zománc árnyalatai nappali fényben. *További álcák és bemutató
  festések*: erdei, sivatagi és téli álca, északi szilánk, városi, tengeri és erdei digitális, homok
  agresszor, tigris, bemutató sávok, lángnyelvek, sakktábla, méhsejt, tengerész hullám. Az alapértelmezett
  az erdei álca.
* **Az álca a gép testén** (`web/js/jetpaint.js`): az egyszínű, a foltos, a szilánk, a digitális és a
  sötét gerinces minta nem a textúrára, hanem a gép saját koordinátáira kerül (minden csúcspont tudja a
  helyét a nyugvó gépen, a mozgó kormánylapok és a csukott ajtók is), így a foltok a varratokon és a
  paneleken át folytatódnak, mint egy valódi szórt festésen. Foltos: három zajmező lágy szórt széllel,
  menetirányban kissé nyújtva; szilánk: szögletes cellák ragasztószalagos éllel; digitális: 20 cm-es
  négyzetek; sötét gerinc: hullámos szélű sáv a hát tetején, a szárnytövekig. A has saját színt kaphat
  („Más színű has”): éles vonallal, egyszínű festésnél lágy átmenettel. A többi minta (tigris, csíkok,
  sávok, láng stb.) a textúrára rajzolódik, mint eddig.
* **Kopás** (Új / Használt / Kopott): néhány javított, kicsit más árnyalatú panel, a nap fakította felső
  felület, menetirányú koszcsíkok (főleg a hason).
* **Saját festés**: alapszín (bármilyen szín, gyorsválasztó valódi légierő-színekkel), minta képes
  csempékről három saját színnel (a harmadik a foltos, a szilánk és a digitális mintáé), a has színe,
  felület (matt, selyemfényű, fényes, fémes), kopás, **orrszám** (max. 3 számjegy, az orr két oldalán),
  **betűk** (max. 2, a függőleges vezérsíkon) és **embléma** (magyar háromszög, csillag, kokárda, koponya,
  villám, pikk, farkas) saját matricaszínnel.
* Élő 3D előnézet a kiválasztott gépen (egérrel vagy ujjal forgatható); a festés minden gépedre kerül.
  A gyári textúra panelvonalai megmaradnak, a gyári feliratok és jelzések halvány árnyékká fakulnak.
* A matricák helyét a játék minden gépen sugarakkal keresi meg (orr középvonala, a vezérsík húrja; ikerfarkú
  gépen a külső oldalon), és a felületre simítja őket. Szétesésnél a darabokon is megmaradnak.
* Mentés a böngészőben (`dogfight-paint`, a mentésfájlban is). Online szobában a barátaid ugyanígy látják a
  gépedet (a festés a szoba névsorában utazik, ellenőrzött értékekkel). Bolti festés felszerelése vagy
  vásárlása kikapcsolja a saját festést; a „Felszerelem” gomb visszakapcsolja.

### 6.18 Harci feladatok (`web/js/challenges.js`; főmenü és gyorsindítás: Napi feladatok)

* Minden nap 3 új feladat (könnyű 100, közepes 200, nehéz 300 KP), naponta legfeljebb egy földi. A haladás
  mentődik (`dogfight-tasks`); a HUD jelzi, a teljesítés kitüntetés-sávot és KP-t ad.
* A 3. feladatért jutalom is jár, sorban: szárny-, sas-, korona- és célkereszt-embléma, „Ász fekete” és
  „Sarkvidéki” festés (Festésszerkesztő → Jutalom-festések; addig lakattal). Ha mind megvan: +150 KP.
* Meccs közbeni kihívás (45 mp után, majd 100 mp-enként): pl. két lelövés 150 mp alatt, gépágyús vagy
  hőkövető lelövés, 3 perc rakétatalálat nélkül, földi célok. Bal felül óra és csík; ha nincs ellenfél, az
  óra áll, 25 mp után elmarad. Verseny, kanyon, cső, szabad repülés, párbaj és oktatás alatt nincs.

### 6.19 Pilóta kiképzés (`web/js/research.js` – `PILOT_SKILLS`; Hangár → Kiképzés)

* G-tűrés (+0,3 G szintenként), éles szem (+8% szemmel látott távolság), gyors újratöltés (−12% árkád
  újratöltési idő); mind 3 szint, 250–800 KP. Minden gépre érvényes.

### 6.20 Harcérték szerinti ellenfelek (`web/js/specs.js` – `BR`, `brFoes`)

* Minden gépnek harcértéke van (MiG-29 11.0 … F-22 14.0, gyakorlógépek 10.0). A menüben a „Harcérték
  szerint” bekapcsolva ±0,7 körüli gépeket hoz ellenfélnek (legalább 3 típus); kézi választás kikapcsolja.
  A gyorsindítás mindig így párosít.

### 6.21 Hangok (`web/js/audio.js`, `web/js/voice.js`, `web/js/radio.js`)

* Gépenként saját hajtómű-hang (`ENGINES`: süvítés hangmagassága, iker hajtómű lebegése, dübörgés, utánégető
  ropogása; a T-6 légcsavar-zúgása). Kabinnézetben a saját gép hangja tompább (aluláteresztő szűrő),
  hangereje a régivel egyezik.
* Figyelmeztetések: „Altitude”, „Missile launch”, „Over G”, „Bingo”, „Fuel low”, előttük figyelmeztető hang.
* Rádió: gombnyomás-kattanás, sistergés, zajzár-farok minden rádiós mondatnál; az AWACS a hullám elején
  bemondja a helyzetet, a végén „picture clean”.
* Kabinnézetben a kabintető üvege nem látszik (belülről fehér fátyolt adott a képre).

### 6.22 Főmenü-bemutató (`web/js/showcase.js`, `web/js/base.js` – `Walker.idle`)

* Széles képernyőn a gyorsindító kártya balra kerül, középen a kiválasztott gép áll a repülőtéren, a kamera
  lassan ingázik az orra és az oldala között. Másik gépet választva a kamera átsiklik a sor következő gépéhez
  (a teljes menüben is). A gép fölötti zöld jelzőoszlop a menü alatt nem látszik.
* Jobbra fent a pilóta kártya: rang (lelövések szerint: Kadét, Hadnagy 5, Főhadnagy 15, Százados 30, Őrnagy 60,
  Alezredes 100, Ezredes 160, Tábornok 250) rangjelzéssel, a következő rangig hátralévő lelövések, KP,
  lelövések, bevetések, kitüntetések, mai feladatok, repült idő.
* Jobbra lent a gép adatlapja: ország, generáció, szerep, harcérték; tolóerő/tömeg, terhelhetőség, orsózás,
  radar és lopakodás csíkokkal; fegyverzet, hajtóművek, hossz. Telefonon a menü a régi.

### 6.23 Főmenü-film (`web/js/cinema.js`)

* A menü mögött a játék magától játszik jeleneteket, valódi repülésmodellel, rakétával, ágyúval, széteséssel,
  füsttel és katapultálással. Sorrend: a kiválasztott gép bemutatása (9 mp), majd véletlen sorrendben:
  * **Felszállás** (18 mp): a kiválasztott gép utánégetővel gurul a kifutón, a kamera a fűben áll mellette
    teleobjektívvel; elemelkedés, futómű be, aztán a kamera mögé ül.
  * **Rakétás lelövés** (15 mp): a kiválasztott gép (vagy egy nyugati gép) rakétát lő egy orosz/kínai gépre;
    az szétesik, a pilóta katapultál, a kísérő gép átrepül a tűzgömbön és a füstön (a kamera mögötte).
  * **Ágyús lelövés** (14 mp): a kamera az áldozat mellett repül, jönnek a nyomjelzők, szétesés, katapultálás.
  * **Alacsony áthúzás** (13 mp): három gép ék alakban 70–100 m-en a kifutó fölött, utánégetővel.
* Új gépet választva újra a bemutató jön. A jelenetek eseményei csak a megjelenítőhöz mennek: nincs pont,
  lelövés-lista, feladat. Ha a menü bezárul (indul a meccs vagy a séta), a jelenet gépei eltűnnek.
* Széles képernyőn a téma a két kártya közötti résbe kerül (a kamera kissé elfordul).
* **Menü-film 2.0:** két új jelenet:
  * **Flare-es kitérés** (13 mp): hátulról rakétát lőnek a gépedre; éles forduló, flare-ek, a rakéta egy flare-t követ és elmegy mellette.
  * **Katapultos indítás az anyahajóról** (13 mp): utánégető, a fékező rúd tart, a katapult ledobja a gépet a hajó orráról, utána emelkedés a tenger fölött. Ha a térképen nincs tenger, ez a jelenet kimarad.
* **Hang a filmhez** (`audio.js` `film`, `filmEvent`): a képen látható gép hajtóműve hallatszik a kamera helyéről, távolsággal halkul, Doppler-hatással. Hallatszanak az elhúzó gépek, a rakéták suhogása, az indítás, a találat és a robbanás is. Fele olyan hangos, mint a meccs, és csak a böngésző hangengedélye után szól.
* Az esti utánégetős jelenet kimaradt: a napszak váltása a menüben az égbolt-tükröződés újraszámolásával jár, ez akadást okozna.

### 6.24 Történet-mód (`web/js/story.js`)

* Menügomb: „🎬 Történet” (az egyszerű kezdésnél és a teljes menüben). Nyolc bevetés egy kitalált rövid háborúból
  (Keleti Szövetség): gyakorlat, határsértő azonosítása, háború első napja, konvoj védelme, éjszakai járőr,
  napnyugta, Vörös Ász, végső csapás. A gép bevetésenként adott (F-16 → F/A-18E → F-15 → F-35 → F-22), a szerep
  az elején kísérő, később vezér.
* **Eligazítás:** a történet pár sora és a parancs balra; jobbra az átvezető jelenet a menü-filmből
  (`Cinema.pinned`: felszállás, áthúzás, rakétás lelövés, flare, katapult, ágyús lelövés), amíg olvasol.
* **Bevetés:** a meglévő `Mission` (mission.js) fut, a rádióban a fejezet saját nyitó sorával (`m.brief`).
* **Értékelés:** ★ siker, ★★ siker és a gép épen hazajött (nincs katapultálás, lelövés), ★★★ a társaid sem estek el.
  KP csillagonként (20 / 40 / 70 összesen), egyszer fizet. A következő fejezet az első csillagtól nyílik.
  Mentés: `localStorage` `dogfight-story`. Jelentés után vissza a hallba (a film újra megy).

### 6.25 Telefon: irányítás és FPS (`web/js/touch.js`, `web/js/game.js`)

* Beállítások (Teljes menü → Telefon): gombméret (kicsi 85 % / közepes / nagy 125 %), **balkezes** (tükrözött
  elrendezés, a feliratok olvashatók maradnak), **döntéssel kormányzás** (giroszkóp: a telefont kormánykerékként
  tartod, az első állás a nulla; ha az ujjad a boton van, az ér; iOS-en a pipa az engedélykérés koppintása),
  **energiatakarékos** (30 FPS, 25 %-kal kisebb felbontás), **automatikus felbontás**.
* **Rezgés:** találatkor a telefon rezeg (rakétánál hosszabban), a „rezgés” pipával kikapcsolható.
* **Automatikus felbontás** (`adaptRes`): ha a képkocka/mp két mérésen át 40 alatt van (energiatakarékosnál 28),
  a pixelarány 10 %-ot csökken (a választott érték 60 %-áig); ha 57 fölött van, lassan visszanő. Csak repülés közben,
  a menüben, szüneten és a teljesítményteszten nem. Az alacsony fokozat nem lassult (mérés: 78 → 73 ms).

### 6.26 Barátos extrák: eredménytábla és visszajátszás-fájl (`web/js/session.js`, `web/js/replay.js`)

* **Eredménytábla a szobában:** minden pilótának lelövés / halál (`NetSession.board`, `bump`, `rows`). Mindenki
  gépe ugyanazt a `kill` üzenetet látja, ezért a host nem számol külön, és az online protokoll nem változott.
  Megjelenik: a **`** billentyű tartásakor (átállítható), szüneten, ha kiestél, és 4 másodpercig minden lelövés
  után (telefonon is). Az első három pilóta 🥇🥈🥉 jelet kap (dobogó); a csapat színe kék / piros, a saját sor kiemelt.
  Automatikus meccsvég nincs, ezért a dobogó mindig a mostani állást mutatja.
* **Visszajátszás fájlban** (`.dfreplay`): a visszajátszó **Fájl** gombja elmenti a felvételt (JSON-fejléc + a
  Float32 képkockák, gzip; pár KB percenként), a szünet-menü **Fájl megnyitása** gombja lejátssza a barát fájlját a
  meglévő `Replay`-jel. A gépek és rakéták név szerint kerülnek a fájlba, ezért ugyanaz a játékverzió nyitja meg.
  A saját felvételed közben nem változik.

### 6.27 Ajtó-elv (nincs új képernyő)

* Minden mód (oktatás, karrier, történet, szabad harc, haverok, hangár) **önálló „ajtó”**: a „Főmenü” gomb
  (és az Esc a bázison) letörli a meccs képét és állását (`wipeScreen` + `newMatch`), nem lehet ott folytatni, ahol
  abbahagytad. A menü kinézete a régi.
* **Megmarad** (localStorage): karrier (`dogfight-path`, `dogfight-career2`, `dogfight-war`), oktatás, történet
  csillagai, KP és fejlesztések, napi feladatok, a profil (statisztika és kitüntetések, `dogfight-career`), beállítások.

### 6.28 Hadi tábla 2.0 – a 3. világháború élő térképe (`warmap.js`, `warboard.js`, `warui.js`, `warmissions.js`, `miniatures.js`)

* **A térkép** (`WarMap`): egy asztalon fekvő, domborművű világtérkép. A képet a `tools/build_warmap.py` készíti: a NASA
  „Blue Marble” műholdképe (szabadon használható), valódi magasság és tengermélység (AWS Terrain Tiles), partvonal és
  országhatár (Natural Earth). Fájlok: `assets/war/world.jpg` (4096 px), `europe.jpg` és `asia.jpg` (részletes, utólag
  töltődnek, a legalacsonyabb fokozaton nem), `height.png` (a dombormű), `countries.json` (240 ország körvonala).
  Az országok a velük álló hatalom színét kapják (`BLOC`), a Krím vitatottként csíkozott. A frontvonalat a térképen
  valóban szemben álló területek határa rajzolja (`frontLines`), a szélessége a közelítéssel változik.
* **Figurák** (`miniatures.js`): kódból épített, festett miniatűrök (harckocsi, hordozó, hadihajó, légibázis, légvédelem,
  gyár, Tu–95 / Tu–22M3 / H–6K / B–52 / B–1B), fajtánként egy `InstancedMesh`; közel egymáshoz automatikusan széthúzódnak.
* **A tábla-modell** (`warboard.js`, a mentésben `w.board`, `v: 2`; a régi hatszöges tábla helyére új lép): valódi nevű
  bázisok, seregek, flották, légvédelmi ütegek, repülőgépgyárak valódi helyen. A föld fél fokos rács (`GEO.base` + `cap`).
  Naponta (`stepBoard`): csaták (erő, minőség, légi támogatás, offenzíva, utánpótlás), előretörés és területfoglalás,
  visszavonulás és feltöltés, elesett bázisok, tengeri harc, bombázó-rajok (`raidDay`), javítás, erősítések, és a hatalmak
  **harci kedve** (`morale`): ha elfogy, megadják magukat (`surrenders`). A bevetés hatása: `applySortie`.
* **A felület** (`WarUI`): felső sáv (te, a négy hatalom harci kedve és gépei, dátum, Pihenő), hadszínterek listája,
  küldetéskártya (leírás, három csillagos cél, veszély, jutalom, ajánlott gépek, kísérők, piros indítógomb), fülek
  (Világtérkép, Légierő, Legénység, Politika, Eredmények), hírsáv, riadó-ablak. A ★ PARANCS (`pickOrder`) másfélszeres
  jutalmat ad. Bevetés után a térkép visszajátssza a csapásod hatását és az eltelt napokat (`playDay`).
* Amíg a térkép látszik, a hangár nem rajzolódik (`game.asleep`), repüléskor a térkép felszabadítja a memóriáját (`dispose`).

### 6.29 A háború küldetései (`strike.js`, `raid.js`, `sites.js`, `ground.js`, `groundmodels.js`, `strikeai.js`, `bombers.js`)

* **Valódi hely:** a küldetés a térképen kattintott cél szélességi / hosszúsági fokán épül fel. A `pickSite` (`sites.js`)
  a valódi irányból (`bearingOf`: a legközelebbi saját egységtől a cél felé) keres jó helyet 20–38 km-re a bázistól: hajóknak
  mély vizet, bázisnak és gyárnak sík terepet (ezt a `world.js` ki is egyengeti, ha csak tenger van, szigetet emel).
  Ahol a domborzat-csempéken a tenger pontosan 0 m, a `deepen` ad neki mélységet (így a hordozó is mindenhol a vízre kerül).
* **Csapás** (`StrikeMission`, a `Mission` leszármazottja: kötelék, rádió, járőröző vadászok, REQUEST BACKUP bombákkal):
  `army`, `cas`, `airbase`, `naval`, `sead`, `factory` (`buildTarget`). Győzelem a célok bizonyos hányadától (`NEED`), utána
  haza lehet menni, vagy lehet folytatni: a térképen a megsemmisített hányad számít.
* **Csapattámogatás (`cas`):** igazi harckocsicsata: 8 saját harckocsi áll fedezékben, egy zászlóalj támad (`battleStep`:
  menet, megállás lőtávon, lövés, találat, visszavonulás). A kék jelek a mieink; a saját bomba őket is érheti.
* **Légvédelem mindkét oldalon** (`GroundForces`, minden egységnek `team`-je van): rövid hatótávú hőkövető rakéta, nagy hatótávú
  üteg (`lsam` + `fcr`: a tűzvezető radar nélkül vak; alacsonyan és keresztbe fordulva elkerülhető), gépágyúk, hajók
  rakétája és közelvédelmi ágyúja. A saját bázist Patriot és C-RAM (`homeDefence`), a hordozót rombolók (`carrierGroup`) védik.
* **Irányított fegyverek** (`Ordnance.steer`, `pickTarget`, `guidedReach`): GBU–54 (kettesével egy tartón), GBU–39 (belső fegyvertér,
  négyesével), AGM–88 HARM (radarra), AGM–84 Harpoon (hajóra, a víz felett). A cél az, amire nézel, a <kbd>T</kbd> rögzíti.
* **Bombázók** (`RaidMission`): `raid` = visszaszámlálás a riadótól, aki átjut, tényleg ledobja a bombáit a bázisra; a megsérült
  bombázó visszafordul, a Tu–95 és a Tu–22M3 farok-lövésze visszalő; `escort` = a saját B–52 / B–1B kötelék kísérése valódi célig.
* **Időjárás a frontokon** (`weatherOf`): két naponta más, mindenkinek ugyanaz (eső, vihar, köd – a kártya kiírja, a küldetés abban
  repül). **Csata a légiharc alatt** (`battleBelow`): a szárazföldi frontokon a vadászok alatt is lövik egymást a harckocsik
  (csak látvány; alacsony fokozaton nincs). A harcmezőn kiégett roncsok füstoszlopai és kráterek jelzik messziről, hol folyik a csata.
* **Összesítés és kitüntetések** (`tallyUp`): páncélos, hajó, légvédelmi állás, bombázó, megmentett csapat – az Eredmények fülön;
  tíz új kitüntetés (Tankvadász, Vad Menyét, Bombázóvadász, Égi pajzs…).
* **Bombázók országonként** (`RAIDER`, `pickRaider`): USA B–52H, B–1B, B–2A Spirit, B–21A Raider; Oroszország Tu–95MS, Tu–22M3,
  Tu–160M; Kína H–6K, H–20; Európa Tornado IDS, Rafale-kötelék, Avro Vulcan. A lopakodók (`STEALTHY`) párban jönnek, a radar és a
  légvédelem nehezebben állítja meg őket. A H–20 alakja nem nyilvános (a megjelent rajzok alapján), a Vulcan a valóságban
  1984 óta nyugdíjas: itt a háború miatt tér vissza.
* **Modellek kódból:** a bombázók valódi méretekkel (`bombers.js`, `bombers2.js`: repülve és a földön). A csupaszárny gépek
  egyetlen sima felületből állnak (`Skin`: magasság a körvonal felett, `pod`: hajtóműpúp fogazott beömlővel). Harckocsik,
  rakétaütegek, hajók, gyár, bázis (`groundmodels.js`). A küldetéskártyák képei a játékból készültek (`assets/war/m_*.jpg`).

### 6.30 Vezethető bombázók és a célzókamera (`heavy.js`, `specs.js` `BOMBERS`, `bombers.js`, `bombers2.js`)

* **11 bombázó** választható a gépválasztó „Bombázók” csoportjában: B–2A, B–21A, B–1B, B–52H, Tu–160M, Tu–95MS, Tu–22M3, H–6K,
  H–20, Vulcan B.2, Tornado IDS. A `flyable()` az ellenséges változatból (`HEAVIES`) csinál játékos-gépet: bombaterhelés
  állomásonként (`x12` = tizenkét bomba egy tartón), radar, több flare, saját utánégető, ahol van. Legjobb a Csapásmérés és a
  Tesztrepülés módban; az „Azonnal harc” bombázóval rögtön célterületre visz, vadászkísérettel.
* **Sorozatdobás** (`BombRun`): a dobógombot (<kbd>Szóköz</kbd>, telefonon BOMBA) tartva a bombatér ajtói kinyílnak, és a bombák egymás
  után hullanak. Az irányított bombák mindegyike **más célra** megy (`next()`: a küldetés céljai előbb, erős célra több bomba), a sima
  bombák szőnyeget húznak. Új fegyverek: GBU–31 JDAM, GBU–57 bunkerromboló, AGM–158 / H–101 / CJ–20 / Taurus robotrepülő (száz méteren
  követi a terepet: `cruise`), H–32, LS–6, FAB–500, MC 1000.
* **Célzókamera** (`TargetPod`, <kbd>6</kbd>, bombázón a <kbd>V</kbd> is; három nagyítás): fekete-fehér hőkép a célról, a bombák mellett a
  becsapódásig hátralévő idővel; a célon marad, amíg a bomba oda nem ér. A böngésző szűrője színteleníti a képet, a fényerőt fél
  másodpercenként magától állítja (`rendered`), a járművek és a parkoló gépek melegek (`hotUnits`, `hotBombers`), a közeli vágósík
  kijjebb megy, a `view.lodPoint` miatt a távoli cél is ki van rajzolva. Vadászgépen is működik irányított bombákkal.
* **A háborúban** (`warui.js`, `warmissions.js` `HEAVY_US`): csapás-küldetésre főhadnagytól vihető B–2A, B–21A, B–1B vagy B–52H, szárazföldi
  bázisról, két-három vadász kíséretében, a levegőben kezdve (`airborne`) vagy felszállással. Több célpont és több védő vár.
* **Pilótafülke** (`flightdeck.js`): a <kbd>V</kbd> sorrendje külső nézet → célzókamera → pilótafülke. A modern gépekben hat élő kijelző van
  (`mfd.js` `LAYOUTS.deck`), a B–52, Tu–95, Tu–22M3 és Vulcan kerek műszereket kap (`deckdials`); a gázkarok, a kormány és a másodpilóta
  is ott van. <kbd>N</kbd>: lenézés a műszerekre.
* **Kötelék** (`strikeai.js` `WingBomber`, `strike.js` `secondBomber`): a háborús csapáson egy második, ugyanolyan bombázó tartja melletted a
  helyét, és az első bombád után ő is old, mindig olyan célra, amelyikre még nem megy bomba. Bombázóval 10 %-kal több célt kell elpusztítani.
* **Sziluett** (`bombers.js` `topView`): a sérülésjelző és a fegyver-kijelző a bombázó valódi felülnézetét rajzolja, a sérült részek színesek.
* **Bombázó-oktatás** (`tutorial.js` `bomberLessons`): ha bombázó van kiválasztva, az Oktatás gomb ezt indítja (forduló, célzókamera, irányított
  bombák, bombaszőnyeg, flare).
* **Feladat-panel telefonon** (`touch.js`, `game.js` `phonePanel`): középen felül, a gombok nevét írja a billentyűk helyett, a TOVÁBB gomb az
  <kbd>Enter</kbd>, máshová koppintva összecsukódik.
* A Tu–95 és a Tu–22M3 farok-lövésze magától lő. A külső kamera a gép méretéhez igazodik (`viewScale`).

### 6.31 Drónraj, robotrepülők, AWACS-vadászat (`swarm.js`, `hunt.js`, `special.js`)

* **Rajtámadás** (`warboard.js` `raidDay`, `isSwarm`): Oroszország 12–16 Geran–2 drónt vagy 7–9 H–101-et, Kína CJ–20 robotrepülőket küld a
  front közelében lévő bázisok, gyárak, csapatok ellen. A térképen külön figura és kártya, saját bázisnál riadó.
* **Küldetés** (`SwarmMission`, a `RaidMission` változata): a támadók maguk a bombák. Sínen repülnek (`SwarmPilot`: nincs repülésmodell, követik a
  terepet: a drón 340 m-en 52 m/s-mal, a robotrepülő 95 m-en 215 m/s-mal), a cél fölött lebuknak. 10 drón fölött a maradék robotrepülőként
  indul, úgy időzítve, hogy együtt érjenek oda. A bázis légvédelme is lövi őket. A drón nem számít légi győzelemnek; győzelem, ha legfeljebb
  40 % jut át.
* **AWACS** (`HuntMission`): a térképen hat ellenséges légtérellenőrző gép (`kind: 'awacs'`: A–50, KJ–2000), amíg él, kis előnyt ad a frontján, és a
  légi csatákba eggyel több vadászt hoz (`watched`). Küldetés: 38 km-re a bázistól köröz kísérőkkel; 1200 m fölött 78 km-ről meglát (lopakodót
  12 km-ről), alacsonyan csak 22 km-ről. Riasztás után a leghosszabb úton menekül. Lelövése: 10 napig gyengébb ellenség, 18 nap múlva jön új.

### 6.32 Légideszant és harci helikopterek (`para.js`, `helo.js`)

* **Légideszant** (`warboard.js` `isDrop`, `landTroops`): négy Il–76 (Oroszország) vagy Y–20 (Kína) ejtőernyősöket hoz egy célpont mellé. Ha
  legalább 30 % átjut, új, gyenge ellenséges csapat (`para`) jelenik meg a hátunkban; utánpótlás nélkül naponta 4,5 %-ot veszít, bázist nem
  foglalhat el, és ha elfogy, a terület visszakerül. `ParaMission` (a `RaidMission` változata): a gépek 1300 m-en jönnek egy mező fölé a bázis
  és a front között (`aimAt`), ott ugranak (`DropPilot`, gépenként 22 fő). Az ejtőernyők egyetlen példányosított háló (`Troops`).
* **Harci helikopterek** (`HeloPilot`, `strike.js` `helicopters`): csapattámogatásnál a csata kezdete után 14 másodperccel 1–3 Ka–52 vagy Z–10 jön
  az ellenség tankjai mögé, és irányított rakétával (`ATGM`) lövi a mieinket; főhadnagytól két saját AH–64E segít. Magasabb rangnál a
  hadoszlop fölött is járőröznek. Sínen repülnek, mint a drónok. A gépi vadászok nem vadásznak rájuk (`ai.js`): a légvédelem fölé csalnák őket.

### 6.33 Hadműveletek (`ops.js`)

* Egy front kártyáján (a hadszínterek listájából) három egymásra épülő küldetés indítható közös céllal: **Kapunyitás** (AWACS vagy légi csata →
  légvédelem → bázis), **Páncélököl** (légi csata → csapatok → csapattámogatás), **Tengerzár** (légi csata → flotta → partvédelem),
  **Mélységi csapás** (AWACS → gyár → bombázóbázis). A célpontok valódi egységek a térképről; csak az jelenik meg, amihez van célpont.
* Egyszerre egy hadművelet fut (`board.op`), lépésenként 9 nap; ha a célt más pusztítja el, a lépés kész; két kudarc vagy lejárt idő: bukás.
  A következő célt kék ◆ jelöli, a lépések a felső sávban látszanak.
* A végén (`finish`): a front ellenséges támogatása 12 napra −0,4, a miénk +0,3, saját offenzíva 7 napig, és a hadművelet külön csapása
  (kiütött bázis, −32 % csapatok, −48 % flotta, vagy −45 % gyárak); +500 KP és hadműveleti érem. A pilótáid által repült küldetés is számít.

### 6.34 Egyedi küldetés (`single.js`)

* A főmenü **🎯 Egyedi küldetés** gombja (a gyors képernyőn „Küldetések”) a háború 13 küldetését kínálja karrier nélkül: gép, nehézség, napszak,
  indulás a levegőben vagy felszállással. `SingleMissions` a `CareerMode` gépezetét használja, de saját, csak memóriában élő háborúval: a valódi
  karrierhez nem nyúl (`load`, `save` felülírva). Csak a csillagok maradnak meg (`dogfight-single`); minden új csillag 60 KP.
* A küldetés végén nincs hazaút és napló (`m.single`, `sortie.js`), rögtön a jelentés jön.
* A hadi táblán egyszer megjelenik az „Újdonságok a háborúban” ablak (`warui.js` `whatsNew`, `NEWS_V`).

### 6.35 A saját AWACS védelme és a második rivális (`guard.js`, `aces.js`)

* A táblán saját E–3 Sentry gépek is köröznek (`AWACS2`, `b.awx = 2`; a régi mentések is megkapják). Oroszország és Kína néha vadászokat küld ellenük
  (támadásfajta: `hunters`). Ha senki sem védi meg, az E–3 elveszhet: két hétig gyengébb a támogatás azon a fronton.
* `GuardMission`: az E–3 a bázis és a front között köröz, a támadók két-három hullámban jönnek, és 230 másodperc után elfogy az üzemanyaguk.
  40% alatt az E–3 hazafelé fordul. Csillagok: túléli / legalább 70% ép / te is hazaérsz.
* Az E–3 modellje a `special.js` `sentry` függvénye (Boeing 707 alak, forgó radartányérral).
* Rivális ász a csendes-óceáni frontokon is van: a Jáde Tigris (`RIVALS.cn`, J–20). Az állása a `rival2` mezőben van, az Eredmények fülön látszik.
* Javítva (`mission.js`): ha az utolsó két ellenség egyszerre esett ki, a küldetés véget ért az épp érkező erősítés előtt.

### 6.36 Frontcsata (`front.js`)

* Új játékmód (`scenario: 'front'`), egyedül vagy szobában: tíz támadás egymás után a bázis ellen (`STAGES`): vadászok, drónraj, bombázók, légideszant,
  a Fekete Kobra, robotrepülők, helikopterek, kínai csapás, minden irányból, végső roham két ásszal. A bázisnak közös életereje van (`hp`), minden átjutott
  támadó csökkenti (`HURT`); 0%-nál elölről indul, a tizedik után új, nehezebb kör jön (+300 KP).
* Indítás: főmenü → Egyedi küldetés → Frontcsata, a teljes menü „Küldetés” sora, vagy a szoba ablakában a „Frontcsata” gomb.
* Szobában a nyitó gépe futtatja (ugyanúgy, mint a közös hullámokat); a többiek az `st` üzenetből kapják a szakaszt és a bázis állapotát (`state`, `fromHost`).
  Több pilótánál több támadó jön. A felső sáv (`#frontbar`) mutatja, hányan jönnek, és mikor ér ide az első.
* A drónok lelövése kevesebb pontot és KP-t ad (a KP ötöde), hogy ne lehessen velük gyűjtögetni.
* Szobapróba helyben: két lap egy böngészőben, a PeerJS helyén egy `BroadcastChannel`-es pótlással (a teszt `window.Peer`-t ad meg az oldal előtt).

### 6.37 Légi utántöltés (`tanker.js`)

* KC–135R tartálygép (`special.js` `sentry(d, false)`) mozgó töltőrúddal. Egyenesen repül 205 m/s-mal (`TankerPilot`), a térkép szélén fordul.
* `Refuel`: a kapcsolódás menete távol → közelítés → rúd előtt → töltés (`state`). Segítség: 1600 m-en belül a gáz magától tartja a tempót, 70 m-en belül lágyan
  a jó helyre húz, és a célzás lassan a tartálygép irányába áll. Kapcsolódás 2,6 m-en belül, leválás 7 m felett; a tele tartály kb. 35 másodperc.
* `#pdl`: irányjelző pont, távolság és üzemanyag. Ha nekirepülsz a tartálygépnek, lezuhansz.
* Hol van: Egyedi küldetés → Légi utántöltés; a karrierben a távoli bevetések (gyár, AWACS, légibázis, kísérés) után hazafelé előtted repül a TEXACO,
  a tankolás választható (`sortie.js` `offerFuel`), az elsőért kitüntetés jár.

### 6.38 A háború magyar pilótaként (`hungary.js`)

* A gyors képernyő „Magyar pilóta” gombja (a teljes menüben is): kiképzés nélkül, rögtön a hadi táblán, JAS–39 Gripennel Kecskemétről. `HungarianWar` a
  `CareerMode` leszármazottja, saját mentéssel (`dogfight-hu-career`, `-roster`, `-war`): az amerikai karrierhez nem nyúl.
* A háború más: Európa oldalán (`player: 'eu'`), az USA szövetséges, Kína semleges, az egyetlen ellenfél Oroszország (`w.goal`). A Kárpátokban erősebb és
  kitartóbb (`w.mod`: `home`, `might`, `grit`), a parancsok és riadók a haza közelében jönnek (`w.home`, `w.guard`). Ha Kecskemét elesik, a háború elveszett.
* Mérés (5-5 végigszámolt háború): minden bevetést megnyerve 36–49, 70%-kal 49–56 bevetés a győzelem; 50%-nál ötből kettő, 30%-nál ötből négy vereség.
* A Gripenen magyar háromszög (`HU_PAINT`, `opts.jetSkins`), a kísérők elsősorban magyar pilóták, a kitüntetések magyar neveket kapnak (`medalName`).
  Csapásra Tornadóval vagy Vulcannal is lehet menni (`heavyOf`).
* A `careermode.js` ehhez általános lett: a saját oldal a `side`, az új háború a `freshWar`.
* A gyors képernyőn a játékmódok (Küldetések, Magyar pilóta, Karrier, Történet) külön sort kaptak a nagy gombok alatt.

### 6.39 Rakétavadászat (`scud.js`)

* A táblán Oroszország és Kína néha ballisztikusrakéta-indítókat küld a front közelébe (támadásfajta: `iskander`, `df17`; `isBallistic`). Két nap múlva
  lőnek, a légvédelem alig tudja megállítani őket. A küldetés típusa `scud`: a helyszín maga az indítóállás (`r.from`).
* `ScudMission` (a `StrikeMission` leszármazottja): négy szétszórt indító (`ground.js` `tel`, `sites.js` `scud`). Egymás után, 62 másodperccel a kilövés
  előtt felállítják a rakétát, aztán lőnek (`BallisticShot`: lángcsóva, füstoszlop). Győzelem: legfeljebb egy indul el.
* Vadászgéppel repülhető (bombázó túl lassú hozzá). Karrier-számláló és kitüntetés: `T.scuds`, „Rakétavadász”.

### 6.40 „Címlapon vagy!” (`newspaper.js`)

* Háromcsillagos, legalább 3 győzelmes vagy hadműveletet lezáró bevetés után a jelentésben megjelenik a másnapi újság címlapja (`showPaper` a
  `careermode.js`-ben; az egyedi küldetéseknél is, három csillagra). Magyar pilótánál „Magyar Égbolt”, egyébként „Frontújság”.
* A fotó valódi: a küldetés végén `game.js` `snapPhoto` a gép napos oldaláról rajzol egy külön képkockát, és azonnal átmásolja. A szöveget a `story`
  írja a bevetés adataiból (típus, front, győzelmek, veszteség), a szélső hasáb a hadi tábla legfrissebb hírei.
* „Mentés képként”: PNG letöltés, telefonon a megosztás ablaka. Kattintásra nagyítható. A címek az Eredmények fülön gyűlnek (`s.papers`), képet nem mentünk.

### 6.41 Nevezetességek a valódi helyükön (`landmarks.js`)

* Budapest: Országház, Lánchíd, Budavári Palota, Mátyás-templom és Halászbástya, Szent István-bazilika, Erzsébet, Szabadság és Margit híd, Citadella a
  Szabadság-szoborral, Puskás Aréna. Kódból épített modellek (épületenként egy háló, 700–4900 háromszög), a `CITIES` valódi koordinátáin és irányában.
* Nappal árnyékot vetnek, éjjel díszkivilágítást kapnak, és ég a város kb. 5000 lámpája, külön sorban a Duna két partján (egyetlen pontfelhő).
  Távolról (17–22 km, alacsony fokozaton kb. feleennyi) nem rajzolódnak. Nem ütközhetők. Google 3D térképnél (saját kulccsal) kimaradnak.
* A repülőtér város mellé kerül: Budapestnél a valódi Tököl helyére. A magyar front légi csatája a főváros felett zajlik (`m.over`).
* Ha nincs műholdkép, a festett talajra a város és a Duna is rákerül (`paintCity`). Új város: egy sor a `CITIES`-be és modellek a `BUILD`-be.
* A többi város a `landmarks2.js`-ben: Párizs (Eiffel-torony, Diadalív, Notre-Dame), London (Westminster és Big Ben, Tower Bridge, London Eye, Shard, Szent Pál),
  New York (Szabadság-szobor, Empire State, Chrysler, One WTC, Brooklyn híd), San Francisco (Golden Gate), Dubaj (Burdzs Kalifa, Burdzs al-Arab), Rio (Krisztus-szobor),
  Kairó (piramisok, Szfinx), Varsó (Kultúrpalota), Tajpej (Taipei 101), Tokió (Tokió-torony, Skytree). Új helyek a térképes listában (`world.js` `PLACES`).
* A felhőkarcolók falán ablakminta van (`windows()`), éjjel egy részük világít; a díszkivilágítás alulról erősebb (`flood`).

### 6.42 Fővárosok védelme (`city.js`)

* A hadi táblán négy főváros áll (`kind: 'city'`, `TOWNS`): Budapest, Varsó, Tajpej, Tokió. Bombázók, drónrajok és robotrepülők indulnak ellenük; a saját
  oldal városáért riadó szól, a szövetségeséért a térképen lehet felszállni. Találat: −4 harci kedv, sikeres védés: +2,5 a védőnek, −4 a támadónak.
  Ellenséges sereg el is foglalhatja (−14), vissza is lehet venni. Régi mentésbe maguktól bekerülnek (`b.ctx`).
* A küldetés a `RaidMission` / `SwarmMission`, `m.raid.city` jelzi a várost: a `CityGuard` adja a célpontokat (a nevezetességek), a légvédelmet, és figyeli a
  találatokat. Az eltalált épület ég és kormos marad (`Landmarks.burn`). Csillag: egyetlen nevezetesség se sérüljön (`r.city.hit`).
* Éjjel nyolc keresőfény (alacsony fokozaton négy) pásztázza az eget, és követi a közeli támadókat (`Landmarks.searchlights`, `sweep`).
* Egyedi küldetésként is választható: város, támadók fajtája, napszak. Új épületek: Királyi Vár, Nemzeti Stadion, Świętokrzyski híd, Varso Tower, Grand Hotel,
  Csang Kaj-sek-emlékcsarnok, Szivárvány híd, Tokió pályaudvar.

### 6.43 Párbaj az ászokkal (`duel.js`)

* `DUELS`: nyolc név szerinti ász (Pöröly, Szürke Farkas, Vörös Báró, Jégtigris, Vörös Sárkány, Kísértet, Jáde Tigris, Fekete Kobra), mindegyiknek saját gépe,
  helye (Gibraltár, fjordok, Mont Blanc, Izland, Fuji, Grand Canyon, Taroko, Magas-Tátra) és napszaka. Egyedi küldetésként sorban nyílnak meg.
* Menete (`DuelMission`, `DuelPilot`): szemből indultok, lőni csak az első keresztezés után szabad; radaros rakéta és erősítés nincs. 60%-nál a völgyekbe menekül,
  27%-nál jön az utolsó roham. Szoros követésnél hirtelen fékez, a tolóerő-vektoros ászok kobrát csinálnak. 40 másodperc eredménytelen körözés után kiszáll a körből.
  Egy találat legfeljebb 30%-ot visz, és egy szakaszhatáron nem léphet túl. Felül az ász ereje látszik (`#frontbar`).
* A háborúban a riválist kétszeri lelövés (vagy hat találkozás) után csak párbajban lehet végleg legyőzni: kihívás ablak, ⚔ jel a térképen (`duelsOpen`, `duelBox`,
  `duelOver`). Győzelem: +400 KP, az ellenség harci kedve −9; vereség után öt nappal újra kihív.
* Jutalom: a legyőzött ász festése a saját gépre (`ACE_PAINTS`, `taskStore().grant('ace:…')`, festésszerkesztő külön sor).

### 6.44 Városvédelem haverokkal (`front.js`, `city.js`)

* A szoba ablakában: város (Budapest, Varsó, Tajpej, Tokió, Párizs, London, New York), napszak, **Városvédelem** gomb. A Frontcsata tíz támadása jön, de a célpont
  a város: a `FrontBattle` a `townHere(g)` alapján vált át (`this.town`, `this.city`), a szövegeket a `w()` cseréli le.
* Indulás a város felett, egymás mellett (`spawnPlayer`), támadásonként levegőben újratöltés (a repülőtér messze van). Vereség után az épületek újra épek (`heal`).
* Szobában a gazda futtatja; az állapotüzenet (`st`) új mezője a `h`: az eltalált épületek bitjei, így mindenkinél ugyanaz ég. A `start` üzenet `place.tod` mezője
  a napszak, hogy mindenkinél egyszerre legyen éjjel. A menü saját helyszíne megmarad (`townKeep`).

### 6.45 A háborús térkép küldetései haverokkal (`front.js`, `careermode.js`)

* Ha a szoba nyitva van és te vagy a gazda, a térképen a légi csata és a bombázók / drónok / ejtőernyősök elfogása mellett megjelenik az **A szobával** gomb
  (`roomKind`, `roomCan`, `roomFly`; a riadó ablakában is). A csapás-küldetések nem mennek közösen: a földi egységek nincsenek a hálózaton.
* A küldetés egyetlen támadás a `FrontBattle`-ben (`opts.war` → `cleanScript`, a hálózatról jött adatot ellenőrizve). Vége: `end()`; a gazda háborúja kapja az
  eredményt (`opts.onWar` → `afterWarMission`), a többiek az állapotüzenet `e` mezőjéből tudják meg, +120 KP-t kapnak, és visszakerülnek a szobába (`dogfightRoomBack`).
* Ha valaki a szobában indít valamit, a nyitott térkép bezárul nálad is. Későn belépő is megkapja a futó küldetést (`room.match.war`).

---

### 6.46 Városok Blenderben (`citypack.js`, `houses.js`, `tools/blender/city_*.py`)

A nevezetességek és a házak Blenderben készülnek, kódból.

- **Homlokzatlap** (`city_sheet.py`): 48 × 96 m-es valódi dombormű (csúcsíves ablakok, timpanonok, erkélyek, cserepek),
  szemből lerenderelve. Minden fal ezt használja, így egy egész városhoz egyetlen anyag elég. A `sheet_e.jpg` az éjjel égő ablakok képe.
- **Nevezetességek** (`city_lib.py` a készlet, `city_<város>.py` a modellek): 74 épület 11 városban, valódi méretekkel. Az árnyékokat
  a Cycles süti a csúcsszínekbe. Gyártás: `python tools/blender/build_city.py budapest,paris…` → `web/assets/city/<város>.bin`
  (tömörített; csak az a város töltődik le, ahol a játékos repül). Három részletesség: teljes, távoli (`far`), gyenge gépre (`low`).
- **Házak** (`city_blocks_sheet.py`, `city_houses.py` → `houses.bin`): 112 × 90 m-es háztömbök utcával, udvarral, fákkal
  (pesti bérház, párizsi manzárd, londoni sorház, New York, Ázsia, homokszínű, lakótelep, villa, iroda, 9 felhőkarcoló, park,
  templom, romos tömb), mindegyik három részletességgel.
- **Városépítés** (`houses.js`): a várost negyedekre osztja, mindegyiknek saját utcairánya van (a folyó mentén a folyóhoz igazodik),
  kihagyja a vizet, a meredek hegyoldalt, a repteret, a nevezetességeket és a parkokat (`PARKS`); ahol van műholdkép, a zöld és
  a vízszínű részeket is. 7–42 ezer háztömb. Kirajzolás modulonként egy-egy példányosított hálóval; ha a játék 27 kép/mp alá
  lassul, a város magától kisebb körben rajzolódik (`pace`).
- Ha a csomag nem töltődik le vagy a böngésző nem tudja kibontani, a régi, kódból épített nevezetességek látszanak.

### 6.47 A város a háborúban (`cityfx.js`, `city.js`, `stunts.js`)

- **Rombolás:** minden földi robbanást (`render.js handleEvent`) megkap a város. A bomba a háztömböt romtömbre cseréli; a
  nevezetesség az első találattól kormos és ég, három után lyuk szakad benne (`landmarks.js breakAt`: kráter, elvágott híd vagy
  letört torony; a shader vágja ki). Új meccsnél minden újra áll (`heal`).
- **Tűz:** legfeljebb 26 tűz füsttel; éjjel a hat legelső megvilágítja a közeli falakat (`FIRES`).
- **Légiriadó:** 90 másodperccel az érkezés előtt sziréna (WebAudio, a távolsággal halkul), éjjel a város elsötétít; a végén
  hosszú egyenletes hang és visszajön a fény. A háztetőkről nyomjelzők és repesz-felhők lövik a támadókat (csak látvány, az
  igazi légvédelem: `ground.js`).
- **Vegyes támadás** (`swarm.js MixedMission`, a Főváros védelme kártyán „mind egyszerre”): drónok, mögöttük robotrepülők, és egy
  másik irányból bombázók. A jelentés kiírja, hány százalékban maradt épen a város és hány háztömb dőlt romba.
- **Alacsonyan a város felett:** a házak és a nevezetességek a saját gépednek tömörek. A hidak alatt, az Eiffel-torony lábai
  között, a Diadalíven vagy a Tower Bridge tornyai között átrepülve KP jár (meccsenként egyszer), és megvan a „Hídbújó” érem.
  A folyómeder 8 m-rel mélyebb a partnál (`carveRivers`), ezért van hely a hidak alatt.

### 6.48 A párbaj újratöltve (`duel.js`, `duelintro.js`, `tools/blender/build_aces.py`)

- **Bemutatkozó jelenet** (`duelintro.js`): nyolc másodperc, három beállítás (az ász a saját festésével, te, majd ketten szemben),
  portréval és a harcstílusával; bármelyik gomb átugorja. A kamerát a `cam.walker` helyén adja.
- **Portrék:** Blenderben (`build_aces.py`), saját sisakfestéssel és emblémával → `web/assets/war/ace_<id>.jpg`. Az emblémák a
  `paint.js decalCanvas`-ból jönnek, a gép farkán is ott vannak, és győzelem után a festésszerkesztőben is használhatók.
- **Nyolc harcstílus** (`DuelPilot mv_…`): frontális roham, támadás a mélyből, lovagi szünet, orsótánc, csapás a Napból, köddé
  válás (`cloak`: a HUD és a radar sem látja), csúszó orsó két rakétával, dupla kobra. Az elsőnél kiírja, mi az ellenszere.
- **Veszélyesebb ászok:** régen szinte sosem lőttek, mert az irányításuk 10–15 fokkal lemaradt a forduló célról. A `track` előretart
  annyival, amennyit a célvonal elfordul; rövid sorozatokat lőnek, és három tartalék hőkövetőjük van. A találataik a nehézségtől
  függően 26–85%-ot sebeznek. Minden szakasz elején 7 másodpercig alig sebezhetők, így nincs vége egyetlen sorozattól.

### 6.49 Légiverseny a városok felett (`airrace.js`)

- **Négy pálya:** Budapest, London, Párizs, New York (`COURSES`). A pontok a folyó közepére ugranak (`landmarks.js` `waters`), közéjük
  700 méterenként kerülnek a kapuk: két pilon, szlalomoszlop a jelölt oldalon, híd, a végén Párizsban az Eiffel-torony. Oda-vissza.
- **Szabályok:** pilon, kihagyott vagy túl magas kapu +3 s, híd alatt −2 s. Senkinek nem kell visszafordulnia. Az alacsony Margit híd
  felett kell átmenni (alatta is jár a bónusz), a Tower Bridge-nél a két torony között.
- **Ellenfelek:** három ász a pálya vonalán (`lead`), mindegyik egy érem idejével; a saját legjobb köröd áttetsző szellemgép
  (`dogfight-airrace` a böngészőben, 5 állapot másodpercenként).
- **Könnyű irányítás:** `help` + `ai.js steerAcc`: a pálya vonalához húzza a gépet, a hídnak ütközés csak +3 s. Enélkül lezuhansz.
- **Indítás:** főmenü → Légiverseny, vagy a szoba ablakából együtt. A hely azonosítója `race-<város>`, a küldetésfajta a régi `race`.
- A kijelzőn nincs fegyver: óra, helyezés, a pálya sávja mindenkivel, sebesség, magasság, éremidők (`board`).

### 6.50 A pilóták képei (`tools/blender/build_pilots.py`)

- 13 nemzet négy-négy sisakja (`assets/people/pilots/<nemzet>_<0-3>.jpg`: klasszikus, sisakkijelzős, nemzeti csíkos, terepmintás) és a
  hangár tíz ruhája (`outfit_<id>.jpg`) ugyanazzal a modellel készül, mint az ászok portréi (`build_aces.py`), a `skins.js` színeiből.
- Ezt látod a karrier és a magyar pilóta sisakválasztójában, a hangárban, a századnál és a rádióban.

### 6.51 A 3. világháború együtt (`coopwar.js`, `squad.js`, `roomstrike.js`)

- **Egy térkép az egész szobának:** a gazda térképe (a közös háború – `CoopWar`, saját mentéssel –, a karrierje vagy a magyar háborúja)
  12 kB-os darabokban megy át (`cw` üzenet), valahányszor változik (kb. 22–27 kB). A többiek élőben látják (`WarWatch`), nézelődhetnek
  rajta, és küldetést javasolhatnak; a gazdának ez sávként jelenik meg. A vendégnél semmi nem mentődik. A kapott szövegekből a
  `<>&"` jeleket kivesszük, mielőtt a képernyőre kerülnek.
- **Rakétavadászat és AWACS-vadászat szobában:** az indítók idejét és az AWACS riadóját a gazda dönti el, a többiek bitekben kapják (`bits`,
  `fromHost`), és az órájuk is a gazdáéhoz igazodik. Egyedül marad: a kíséret, a tengeri csapás, a tankolás és a párbaj.
- **Földi küldetések szobában:** hadoszlop, csapattámogatás, légibázis, légvédelem, gyár (`roomstrike.js`, a `front.js` szkriptjének `ground`
  része). Minden gép ugyanabból a magból ugyanazt a célpontot építi fel; a sebzés megy át (`gd`: egység sorszáma, mennyi). A légvédelem
  mindenkinél a saját pilótájára lő. Ha elfogyott a bombád, 7 km-re a céltól újratölt.
- **Közös század** (`squad.js`): névre szólóan küldetés, légi győzelem, földi cél, veszteség és rang; a jelentésben és a Legénység fülön.
- A szoba vendégei csak a `net.js` `GUEST_SAYS` listájában lévő üzeneteket küldhetik: új üzenettípust oda is fel kell venni.
- A karrier kiképzése (iskola, vizsgák) továbbra is egyedül megy; közösen a háborús szakasz játszható.

## 7. A modellek (Blender)

![F/A-18E elölről (Blender-render)](../models/fa18/previews/fa18_front.png)

![A 17 gép a valódi méretekhez mérve (a játék saját képe)](gepek_attekintes.png)

Mindkét gép **Blender-szkriptből** épül, kézi modellezés nélkül; a szkriptek bármikor újrafuttathatók.

| Fájl | Tartalom |
|---|---|
| `tools/blender/aircraft_lib.py` | közös eszközök: mesh-darabok (`Part`), geometria (cső, doboz, szárnyprofil-felület, kerék, futóakna, futóajtó), anyagok (festés textúrával, matt / fém színnel, üveg, HUD-üveg, kijelző, lámpák), objektum-építés UV-val és csuklóval, renderképek, GLB-export |
| `jk.py` | a gépek geometriája (numpy): `Line` (túllövés nélküli görbe a mért pontokon), `Body` (hosszmerevítőkön átmenő keresztmetszetek: a felül- és oldalnézeti körvonal maga a rajz), `Surface` (szárny / vezérsík a felülnézeti élekből, profillal, kormányfelületekre vágva) |
| `jk_blend.py` | Blender-oldal: a játék objektumai és pontjai (`fuselage`, kormányfelületek csuklóval, `gear_*` / `door_*`, `screen_*`, `ref_*`, `store_1..8`), kabin (katapultülés párnákkal, hevederekkel; kapcsolósorok, kijelzőkeretek), futómű (a szár alatt a rugóstag `<láb>_oleo` `travel` úttal és a kerék `<láb>_wheel` `wheel_r` sugárral, a játék forgatja és rugóztatja), belső fegyverterek (`skin_door`, `skin_well`, `ejector_rack`), lapát-antennák és oldalsó pitotcsövek (`antennas`), lámpák, közös UV-atlasz és 3D-festés (minden texel tudja a helyét a gépen), export A kabintető pereme alá festett szoknya ér le a burkolatig, ahol a perem a törzs fölött lebegne (minden gépen). Villás orrfutó (`GEAR_NOSE["fork"]`): a kerék középen, két oldallap és keresztrúd tartja (F-22). A közös gerincantenna a T-6-on nincs (annak saját antennája van) |
| `jk_paint.py` | festés-segédek: zaj, panelvonal, háromszög-felségjel (magyar), szöveg (oldalszám, HuAF) |
| `jk_weather.py` | közös kopásréteg minden gép festésére (a festő után fut): eltérő árnyalatú panelek és kormányfelületek, menetirányú koszcsíkok (főleg a hason), kopott belépőélek, szegecssorok a panelvonalak mellett, RESCUE nyíl, katapultülés-háromszög, NO STEP, adattáblák, formációs fénycsíkok. `LOW_VIS`: a lopakodók jelzései a bőr sötétebb árnyalatában; `SLIME`: a fénycsíkos gépek |
| `mig29_shape.py`, `mig29_mesh.py`, `mig29_paint.py`, `build_mig29.py` | MiG-29 (9.12, magyar 04): a MiG-29UB tervrajzáról lemért alak, a fotó alapján festve |
| `su35_shape.py`, `su35_mesh.py`, `su35_paint.py`, `build_su35.py` | Szu-35S: a Szu-35UB sablonrajzról lemérve (hossz 21,9 m), fesztáv, nyilazás, magasság a valódi gépről; kacsaszárny és második kabin nélkül; fotókhoz illesztve (a fotó kamerahelyzetét a kerekekből visszaszámolva): magasan ülő szárny és LERX, púpos hát, a szemből készült fotó szerint 1,3 m széles, a sablon tengelyén ülő radom, keskeny kabintető, hosszú futók, 4,6 m-re álló vezérsíkok; kétszínű kékesszürke festés a fotó alapján |
| `su57_shape.py`, `su57_mesh.py`, `su57_paint.py`, `build_su57.py` | Szu-57: a háromnézeti rajzról lemérve (20,1 × 14,1 m; LEVCON, élezett orr, széles középtörzs, 25°-ban döntött vezérsíkok, farokkúp), a vezérsíkok a valódi 4,6 m magassághoz igazítva; a szemből készült fotó alapján nagy, trapéz alakú (felül kifelé dőlő falú) szívónyílások, 4,8 m-es nyomtáv, 0,9 m széles, a törzsön ülő kabintető és középen, a szélvédő tövénél ülő IRST-gömb; digitális (pixeles) kékesszürke terepszín a fotó alapján |
| `mig31_shape.py`, `mig31_mesh.py`, `mig31_paint.py`, `build_mig31.py` | MiG-31: a Wikimedia háromnézeti rajzáról lemérve (22,69 × 13,46 m): kerek orr, tandem kabin, nagy ferde szögletes beömlők, vállszárny ívelt tővel és 7° negatív V-vel, 6°-ban kifelé dőlő vezérsíkok (a valódi 6,15 m magassághoz nyújtva), hasúszók, kettős (egymás mögötti) főfutókerekek; világosszürke festés a fotó alapján; fotóhoz illesztve: a kettős főfutók elcsúsztatása fordított (az első kerék van belül), az orrkerék 0,16 m-rel előrébb, sötétebb 2,1 m-es radom, az oldalszám az első kabin alatt |
| `gripen_shape.py`, `gripen_mesh.py`, `gripen_paint.py`, `build_gripen.py` | JAS 39C Gripen: a Wikimedia háromnézeti rajzáról lemérve (14,1 m): hegyes orr, buborékkabin, D-alakú oldalsó beömlők rajtuk a kacsaszárnyakkal, 50°-os törtélű deltaszárny, egy vezérsík (a valódi 4,5 m-hez nyújtva), egy hajtómű; a magyar légierő kékesszürke festése, alacsony láthatóságú (körvonalas) háromszögek, HUNAF; fotóhoz illesztve: a hosszú, ferde szélvédő 0,75 m-rel előrébb kezdődik és a törzsön ül, alacsonyabb vezérsík keskeny csúccsal és kevésbé nyilazott belépőéllel, antennaburkolat a vezérsíkon, alatta a szonda, kissé lecsüngő radom, nyitva csak egy kis orrfutóajtó |
| `rafale_shape.py`, `rafale_mesh.py`, `rafale_paint.py`, `build_rafale.py` | Rafale C: a Rafale B rajzáról lemérve a rajz saját méretvonalai szerint (15,27 × 10,80 m), együléses kabinnal: hegyes orr, buborékkabin, alacsony vese alakú beömlők rajtuk a kacsaszárnyakkal, 45°-os deltaszárny, nagy nyilazott vezérsík, két közeli M88 fúvócső; sötétszürke festés, francia felségjelek; fotóhoz illesztve: a kabin mögött magasabb felső hosszborda, a kacsaszárnyak feljebb és előrébb, a tankolócső a fotó vonalán |
| `typhoon_shape.py`, `typhoon_mesh.py`, `typhoon_paint.py`, `build_typhoon.py` | Eurofighter Typhoon: a Wikimedia háromnézeti rajzáról lemérve (15,96 m), a fesztáv a valódi 10,95 m-re, a magasság 5,28 m-re igazítva: hosszú hegyes orr, kacsaszárnyak a kabin előtt, osztott hasi beömlő, 53°-os törtélű delta, nagy vezérsík a hátsó beömlővel, szárnyvég-konténerek; kétszínű szürke festés a fotó alapján, RAF alacsony láthatóságú felségjelek; fotóhoz illesztve: a szélvédőkeret 0,5 m-rel hátrébb (hosszú, ferde szélvédő), a kabintető az ülés mögött 2,05 m-ig fut le a gerincre, 10 cm-rel lejjebb, a peremei a törzsön ülnek; az ülés 0,65 m-rel előrébb és 17 cm-rel lejjebb |
| `j20_shape.py`, `j20_mesh.py`, `j20_paint.py`, `build_j20.py` | Chengdu J-20: a „Black Eagle” háromnézeti rajzról lemérve (20,3 × 13,1 m): hosszú élezett orr, buborékkabin, DSI beömlők rajtuk a kacsaszárnyakkal, LERX, 48°-os delta, széles lapos törzs, 24°-ban döntött teljesen mozgó vezérsíkok rövid farokgerendákon, hasúszók; szürke festés, alacsony láthatóságú felségjelek, fűrészfogas panelvonalak. Orr-pitotcső nélkül (csak a 2001-es és 2002-es prototípuson volt); a rajz 21,35 m-es hossza hosszában 20,4 m-re zsugorítva (`LENGTH_K`, a műholdképes mérések 20,3–20,5 m-t adnak; a fesztáv és a magasság marad); fotóhoz illesztve (felülről-szemből): a vezérsíkok és a hasúszók távolabb egymástól (kijjebb tolt, mélyebb aljú farokgerendák), kicsit rövidebb kacsaszárnyak, 4°-os negatív V-állású szárny, a beömlők kijjebb, a kacsaszárnyak töve alá, a beömlőknél magasabb törzsél, nyitott szájak (a törzs nem tölti ki őket, `jk_std.intake_walls`), rövidebb sötét csatorna |
| `f35_shape.py`, `f35_mesh.py`, `f35_paint.py`, `build_f35.py` | F-35A: I. Mikhelevich háromnézeti rajzáról és A–H metszeteiről lemérve (15,67 × 10,7 m): élezett orr, hosszú buborékkabin, DSI beömlők, széles lapos törzs a szárnnyal összeolvasztva (egy szemből készült fotóval is összevetve, a kamerát az orrhegyre, a vízszintes vezérsíkok végére és a kabintetőre illesztve: a kabintető mögött lekerekített púp meredek oldalakkal, a tövében éles törés, onnan lapos, lejtős vállak a szárnytőig; a kabintető alja a törzsön ül; a beömlők szájai felül kifelé dőlő paralelogrammák, a felső perem kifelé lejt; egy darabból álló, sötét bronz kabintető), előre nyilazott kilépőél, vízszintes vezérsíkok, 25°-ban döntött kettős vezérsík, egy F135 fúvócső; „Have Glass” szürke festés világosabb élekkel, alacsony láthatóságú csillag-sáv jelzések, HL farokkód. `jk_std.py`: a törzstáblázat (élek: `sharp` a gerinc-él, `sharp_top` a váll, `sharp_upper` a felső vonal, pl. egy púp töve), a kabintető és a szárny közös leírása `jk_std.intake_walls(g, edge_z)`: a törzs a törzsél alatt a beömlők belső faláig húzódik be, hogy a beömlő szája nyitott maradjon (F-22, J-20) |
| `fa18_shape.py`, `fa18_mesh.py`, `fa18_paint.py`, `build_fa18.py` | F/A-18E Super Hornet: a háromnézeti rajzról lemérve (a ferdén rajzolt felülnézetet az orr körül visszaforgatva; 18,2 m, a fesztáv a valódi 13,62 m-re igazítva): hosszú kerek orr, nagy egyrészes kabintető, nagy LEX, ferde négyszögletes beömlők, trapézszárny, 20°-ban kifelé dőlő kettős vezérsík, vízszintes vezérsíkok, két F414 fúvócső; US Navy kétszínű szürke, alacsony láthatóságú jelzések (csillag-sáv, NAVY, 200, NH). A rajz méretaránya úgy készült, mintha a radomtól a fúvócsövekig 18,2 m lenne, pedig a valódi 18,31 m a teljes hossz (a vízszintes vezérsíkok végéig): ezért az orrból 0,90 m le van vágva (`NOSE_CUT`, `nose_y()`), a teljes hossz így 18,30 m |
| `f16_shape.py`, `f16_mesh.py`, `f16_paint.py`, `build_f16.py` | F-16C: az F-16A/B háromnézeti rajzáról lemérve (15,03 m; a vezérsík a valódi 5,09 m magassághoz igazítva): rövid radom, buborékkabin, ívelt törzs-szárny átmenet (strake), mosolygó hasi beömlő (középvonali gondola), 40°-os csonka delta szárnyvég-sínekkel, egy vezérsík, két hasúszó, egy F110 fúvócső; „Hill grey II” festés, HL farokkód, sárga-fekete kockás vezérsík-csúcs. Az F-16 pilótanézete is az új modell saját kabinja lett (a régi `f16.json` kabin helyett) |
| `f15_shape.py`, `f15_mesh.py`, `f15_paint.py`, `build_f15.py` | F-15EX: A. V. Khaustov F-15E rajzáról lemérve (19,43 × 13,05 m, a rajz méretléce szerint): hosszú orr, nagy kétüléses kabintető (két ülés), nagy ferde négyszögletes beömlők a konform tartályokkal, magas 45°-os csonka delta, farokgerendák a két függőleges vezérsíkkal és a vízszintes vezérsíkokkal, két F110 fúvócső; „Mod Eagle” szürke foltos festés, ET farokkód; fotóhoz illesztve (repülés közben, elölről-felülről, a kamerát az orrhegyre, a vezérsíkok, a szárnyak és a vízszintes vezérsíkok végére illesztve): a beömlő szája rövidebb (alsó pereme z = −0,62 helyett 0,10-en, alatta a fotón már az ég látszik), a beömlőcsatorna alja csak hátrébb mélyül le a teljes mélységig (Y0−8,5 m-ig) |
| `f15a_shape.py`, `f15a_mesh.py`, `f15a_paint.py`, `build_f15a.py` | F-15 ACTIVE (NASA 837, az F-15B 71-0290): az F-15EX rajza konform tartályok nélkül (karcsúbb hajtóműtér, a szárnytő beljebb ér), az S/MTD kacsaszárnyai (F/A-18 vízszintes vezérsíkokból) a beömlők külső oldalán, 20° V-állással, teljesen mozgók (`canard_L` / `canard_R`, fordított csuklóval: a játék a magassági kormánnyal együtt mozgatja); NASA fehér festés kék és piros csíkokkal (a csíkok formája a fotókhoz képest egyszerűsítve), NASA és 837 feliratok, sötét tükröződésgátló a szélvédő előtt; a beömlők az F-15EX szerint (rövidebb száj, hátrafelé mélyülő csatorna) |
| `f22_shape.py`, `f22_mesh.py`, `f22_paint.py`, `build_f22.py` | F-22A: a háromnézeti rajzról lemérve (18,92 × 13,56 m), a korábbi F-22 koordinátarendszerében (a fegyverállomások a helyükön maradnak): élezett orr, egyrészes kabintető, hátrafelé ferde beömlők, gyémánt szárny, 28°-ban döntött vezérsíkok, lapos kétdimenziós fúvócsövek; a fő fegyvertér és a két oldalsó fegyvertér kivágással, sötét belsővel, nyíló ajtókkal (`bay_main_L/R`, `bay_side_L/R`), lengő (`rack_2..7`) és kitolható (`rack_1`, `rack_8`) indítókkal; kétszínű szürke festés, fűrészfogas élek, FF farokkód. `jk_mesh.HOLES` (kivágások a burkolatban), lapos fúvócső; fotóhoz illesztve (szemből-alulról): a beömlők szája dőlt paralelogramma (felül kifelé, `nacelle_skew` negyedik értéke: az alsó perem is lejt), a csatornák fala kifelé dől, a törzs a törzsél alatt a beömlők belső faláig húzódik be (`jk_std.intake_walls`), így a szájak nyitottak; a törzsél a szárnyig megemelve, rövidebb sötét csatorna, a vezérsíkok 0,2 m-rel közelebb, az orrkerék villában, középen |
| `t38_shape.py`, `t38_mesh.py`, `t38_paint.py`, `build_t38.py` | T-38C Talon: a háromnézeti rajzról lemérve (14,14 × 7,70 m): hosszú tűorr, tandem kabin két üléssel, kis oldalsó beömlők, darázsderekú törzs, vékony alsó szárny, nagy vezérsík, vízszintes vezérsíkok, két J85 fúvócső; fényes fehér festés, fekete tükröződésgátló, színes csillag-sáv. `jk_paint.star_and_bar_colour`. Fotóhoz illesztve (44. pont): a hátsó kabintető magasabb (teteje 1,31 m) és magasan, Y0−6,65-nél ér véget, mögötte a gerinc 0,3 m-rel magasabb; kabinkeretek Y0−4,10 / −5,55-nél; Edwards-festés: fekete „U.S. AIR FORCE” a beömlő előtt, csillag-sáv közvetlenül a beömlő mögött, ED farokkód, AF 68-155, fekete kockasor a vezérsík tetején |
| `t45_shape.py`, `t45_mesh.py`, `t45_paint.py`, `build_t45.py` | T-45C Goshawk: a háromnézeti rajzról lemérve (11,99 m; a fesztáv a valódi 9,39 m-re nyújtva, a rajzé 9,10 m): rövid orr, lépcsős tandem kabin két üléssel, oldalsó beömlők, alsó szárny, magas ívelt belépőélű vezérsík, negatív V-állású vízszintes vezérsíkok, egy Adour fúvócső, fékhorog; fehér-narancs US Navy gyakorló festés |
| `t6_shape.py`, `t6_mesh.py`, `t6_paint.py`, `build_t6.py` | T-6A Texan II: a tervrajzról lemérve (10,16 × 10,19 m; az oldalnézet a valódi hosszra nyújtva): orrkúp és négylapátos légcsavar (`prop`, a játék forgatja), hosszú motorburkolat a kipufogókkal, lépcsős tandem kabin két üléssel, alsó egyenes trapézszárny V-állással, nyilazott vezérsík gerincuszonnyal, vízszintes vezérsík; A `jk_mesh` beömlő és fúvócső nélküli (légcsavaros) gépet is épít. Fotóhoz illesztve (44. pont, két fotó): főfutók 0,8 m-rel előrébb (Y0−4,15), a kabintető 0,45 m-rel rövidebb (Y0−5,85-nél ér véget) és hátul alacsonyabb, mögötte rövid burkolat után lapos, alacsony gerinc; szélesebb vezérsík-csúcs (húr 0,71 m), saját ferde antenna a kabintető mögött (a közös gerincantenna nélkül); mai AETC-festés: fehér felső és sötétkék alsó rész fehér és piros csíkkal, fehér „U.S. AIR FORCE”, sötétkék szárny-alsó, sárga vezérsík-sáv, XL farokkód, AF 07-3864, krómozott légcsavar-kúp |
| `jk_mesh.py` | a hálók egy alakmodulból: törzs, kabintető, szárny és kormányfelületek, vízszintes vezérsík vagy kacsaszárny (a játék `stab_*`-ként mozgatja, fordított csuklóval), egy vagy két függőleges vezérsík, hasúszók, szárnyvég-konténerek, gondolák beömlővel, egy vagy két fúvócső, farokgerendák. **A vezérsíkok töve a törzsbe ér** (`root_skirt`): a függőleges és vízszintes vezérsík, az oldalkormány és a hasúszó tövének minden pontja a saját síkjában a törzs, a gondola vagy a farokgerenda felé nyúlik, amíg 7 cm-rel a burkolat alá nem ér (legfeljebb a test vastagságának 60%-áig, hogy a túloldalon ne bújjon ki); ahol nincs alatta test (a farok mögé nyúló rész), vagy a test messzebb van, mint 1,4 m (függőleges vezérsík), 0,9 m (vízszintes) vagy 0,8 m (hasúszó), ott marad (különben pl. az F-22 vízszintes vezérsíkja a fúvócsövek fölött átnyúlna). **A fúvócsőbe sosem nyúlik** (`blocker`): ahol fúvócső van az útjában, 2 cm-rel előtte megáll, és ha a tő két szomszédos pontja közti lap mégis átvágna rajta, azokat a pontokat visszahúzza; ezt a vízszintes vezérsík ±22°-os és az oldalkormány ±45°-os kitérésénél is ellenőrzi, mert a toldás együtt mozog a felülettel. Kikapcsolható: `ROOT_SKIRTS = False` az alakmodulban `Y_OPEN1`: a kabintető üvege alatt az ülés mögött megmarad a felső burkolat (Typhoon). `nacelle_skew(y)` negyedik értéke: a száj alsó pereme is lejt (az első kettővel dőlt paralelogramma, F-22) |
| `preview.py`, `look.py` | ellenőrzés: a modell a tervrajzra vetítve; fotószerű Cycles-képek több szögből |
| `build_missiles.py` | 12 rakéta, mindegyik a saját méretével és formájával: AIM-9M, AIM-120C (amerikai gépek), R-73, R-77, R-27R, R-33 (orosz), ASRAAM (a Typhoon IRIS-T-je helyett, közel azonos forma), MICA IR / EM, Meteor (Rafale, Gripen, Typhoon), PL-10, PL-15 (J-20) |

**Kimenet:** `models/<gép>/<gép>.glb` (teljes felbontású textúrák), `web/assets/<gép>.glb` (kisebb
textúrák, ezt tölti a játék), `models/<gép>/<gép>.blend`, a festés textúrái `models/<gép>/textures/`
(nincs a repóban, újragenerálható), renderképek `models/<gép>/previews/`. Az F-16 építése a rakéták
`.glb`-jét is kiírja (`aim9m.glb`, `aim120c.glb`); a többi rakétát a `build_missiles.py` építi (`web/assets/<rakéta>.glb`).

**Kabin gépenként (`jk_blend.COCKPIT_STYLES`).** Minden gép saját kabinstílust kap a `build_<gép>.py`
`cockpit=dict(style=...)` sorában: a képernyők száma és helye, középső vagy oldalsó bot (F-16, F-22, F-35,
Rafale: oldalsó), HUD vagy anélkül (F-35: sisak-kijelző), F-22 középső konzol, orosz gépeken türkiz falak és
mutatós műszerek, kétüléseseken a hátsó ülés saját műszerfallal (MiG-31: a navigátor radarernyője). A
műszerfal az ülés előtt 0,88 m-re van (a kézzel elérhető távolságban), a peremek lezárják a kabinkádat, így
a törzs burkolata nem látszik belülről. A pilótanézetet a `ref_eye` (hátsó ülés: `ref_eye_rear`) adja.

**Domború panelvonalak.** A festés panelvonalaiból (`P.LINES`) normáltérkép készül (`groove_normals`, 1024 px a
webes változatban), így a vonalak fényben-árnyékban kirajzolódnak, nem csak rá vannak festve.

**Kabinüveg-árnyalat gépenként** (`<gép>_shape.GLASS`, alapból `jk_blend.GLASS`): az F-16, F-22, J-20 és
Szu-57 aranyos bevonatú, az F-35 füstös arany, a többi semleges szürkés.

**Konvenciók** (a játék ezekre épít):
* Tengelyek: +Y előre, +X jobbra, +Z fel, méter (a glTF-export +Y fel / −Z előre; a játék visszaforgatja).
* Mozgó részek origója a csuklón, a helyi X tengely a csuklóvonal; pozitív forgatás = kilépőél le /
  belépőél le / oldalkormány kilépőéle jobbra / légfék nyit. Nevek: `lef_*`, `flap_*`, `ail_*`, `stab_*`,
  `rudder` vagy `rudder_L` / `rudder_R`, `sb_up_*`, `sb_lo_*`, `canard_*` (F-15 ACTIVE: a vízszintes vezérsík
  mellett külön kacsaszárny, fordított csuklóval).
* Futószárak és ajtók glTF-extrában: `retract` / `door` = ennyi fokkal kell a helyi X körül forgatni a
  behúzáshoz.
* Üres csomópontok: `store_N` (N. függesztési pont), `ref_nozzle*`, `ref_wingtip_L/R`, `ref_nav_L/R`,
  `ref_tail`, `ref_strobe*`, `ref_vapor_L/R`, `ref_gun`, `ref_eye`, `ref_gear_main_L/R`, `ref_gear_nose`,
  `ref_intake_light_L/R` (F-16).
* `screen_*` objektumok (Hornet): a kabin kijelzői, a játék ezekre rajzol.

**Futtatás Blenderben** (Scripting fül, vagy a blender-mcp kiegészítő 9876-os portján keresztül):

```python
path = r"...\tools\blender\build_fa18.py"
exec(compile(open(path, encoding="utf-8").read(), path, "exec"),
     {"__file__": path, "OPTS": dict(textures=False, export=True, save=True)})
```

`OPTS`: `build` (modell építése), `textures` (textúrák újrafestése), `export` (GLB-k kiírása), `save`
(`.blend` mentése), `previews` (mappa a renderképeknek), `views` (melyik nézetek). Egy jelenetben egyszerre
egy gép van: az építés törli a korábbi `F16` / `FA18` / `F22` gyűjteményt.

Futtatható ablak nélkül is: `blender.exe -b --factory-startup --python-expr "<a fenti exec>"`. A mentett
`.blend` fájlok úgy nyílnak meg, ahogy a játékban látszik a gép (`viewport_like_game`: Material Preview,
festéssel, a gépre irányított nézet). **Az ülés sosem lóg ki a kabintetőből:** `fit_under_canopy` minden
gépnél addig süllyeszti az ülést, amíg minden pontja legalább 7 cm-rel a tető alatt van (F-22: 9 cm,
F/A-18: 19 cm lett lejjebb; az F-22 kabintetője közben valódi buborékformát kapott).

---

## 8. A kód felépítése

### 8.1 Böngészős változat (`web/`)

| Fájl | Tartalom |
|---|---|
| `index.html` | menü (gép, fegyverzet, ellenfél, mód, nehézség, egér), szünet, súgó, betöltő |
| `js/specs.js` | `F16C`, `FA18E`, `BANDITS`, rakéták (`PLAYER_MISSILES`, `BANDIT_MISSILES`), gépágyúk, radarok, `buildLoadout`, `loadoutLimits` |
| `js/flight.js` | légkör, aerodinamika, fly-by-wire, hajtómű, futómű |
| `js/terrain.js` | magasságmező, reptér |
| `js/weapons.js` | IR kereső, radar, RWR, rakéták, gépágyú, DLZ, flare / chaff |
| `js/sim.js` | `Aircraft` (fegyverzet, kiszolgálás, szenzorok), `World` (fix lépésköz, események) |
| `js/ai.js` | instruktor, játékos pilóta, AI pilóta harci zónával |
| `js/render.js` | modellek (`Models.typeInfo`: gépenkénti pontok és effektek), kormányfelületek, terep (felhőárnyékkal), reptér, felhők és felhőtornyok (`buildClouds`, `cumulus`, `turret`), effektek, kabin-menet |
| `js/atmo.js` | légkör: pixelenkénti ég (napkorong, napfény körüli fény, fátyolfelhők, magasabban mélyebb kék), a köd cseréje (a magassággal ritkul, a horizonton az ég színét veszi fel), az ég tükröződése a fényes felületeken (`SkyEnvironment`), a billboard-felhők anyaga és gomoly-atlasza (`cloudPuffMaterial`, `cloudPuffAtlas`) |
| `js/vclouds.js` | térfogati felhők (`VolumeClouds`, szép és ultra szinten): felhőtérkép, 3D zajok, fél felbontású sugármenetelés, rárajzolás párával és mélységgel; a felhőárnyék térképe (`CLOUD_SHADOW`) |
| `js/post.js` | utófeldolgozás (`Post`): HDR kép élsimítással, ragyogás (bloom) a fényforrásokon, napszakonkénti színkorrekció (`GRADES`), vignetta; alacsony minőségen ki van kapcsolva |
| `js/fx.js` | effektmotor: textúra-atlasz, részecskék (`Billboards`), fénycsíkok (`Streaks`), szilánkok (`Debris`), fényvillanások; a robbanás, a találat és a becsapódás receptje |
| `js/damage.js` | sérülésmodell: részek (`partAt`, `partCentre`), `DamageModel` (találat, tűz, szivárgás, terhelés, hatás a repülésre, hálózati csomag), sebességhatár (`vneOf`) |
| `js/damagefx.js` | látható sérülés: lyukak (instanced matricák), a leszakadt rész levágása shaderrel, a leszakadó darab |
| `js/replay.js` | visszajátszás: felvétel (`Recorder`), lejátszás bábgépekkel és kamerákkal (`Replay`, `CAMS`), szabad kamera (`FreeCam`, a fotó mód is ezt használja), fájlba mentés / megnyitás (`packReplay`, `unpackReplay`) |
| `js/strike.js` | csapás-bevetések a háború térképéről (`StrikeMission`: csapatok, csapattámogatás, légibázis, gyár, tengeri kötelék, SEAD) |
| `js/raid.js` | bombázók elfogása és saját bombázók kísérése (`RaidMission`) |
| `js/sites.js` | a célterületek helye (`pickSite`) és felépítése (`buildTarget`), saját légvédelem (`homeDefence`, `carrierGroup`) |
| `js/strikeai.js` | bombázni tudó robotpilóták (`WingStriker`, `FlightStriker`) és a nehézbombázó pilótája (`BomberPilot`) |
| `js/bombers.js` | a nehézbombázók kódból épített modelljei (repülő és parkoló) |
| `js/special.js` | Geran–2, H–101, CJ–20, A–50, KJ–2000, Il–76, Y–20, Ka–52, Z–10, AH–64 alakja |
| `js/swarm.js` | drónraj és robotrepülők elfogása (`SwarmMission`) |
| `js/duel.js` | párbaj az ászokkal: a nyolc ász, a párbaj szakaszai, a völgyrepülés |
| `js/duelintro.js` | a párbaj előtti rövid film |
| `js/airrace.js` | légiverseny a városok felett: pálya, kapuk, óra, ellenfelek, kijelző |
| `js/coopwar.js`, `js/squad.js`, `js/roomstrike.js` | a szoba közös háborúja: térkép, század, földi küldetések |
| `js/city.js` | fővárosok védelme: célpontok, légvédelem, találatok, a városok szavai |
| `js/landmarks.js` | nevezetességek 3D-ben a valódi helyükön (rajzolás, éjszakai fények, Budapest) |
| `js/citypack.js` | a Blenderben készült városi modellek betöltése, közös anyaguk (éjszakai ablakok, díszkivilágítás, korom) |
| `js/houses.js` | a házak: városterv, parkok, kirajzolás három részletességgel, romok |
| `js/cityfx.js` | rombolás, tüzek, sziréna, elsötétítés, légvédelmi tűz a város felett |
| `js/stunts.js` | ütközés az épületekkel, átrepülés a hidak alatt |
| `js/landmarks2.js` | a többi világváros nevezetességei (Párizs, London, New York, Tokió…) |
| `js/newspaper.js` | újságcímlap a kiemelkedő bevetésekről, valódi fotóval |
| `js/scud.js` | rakétavadászat: ballisztikusrakéta-indítók visszaszámlálással |
| `js/hungary.js` | a háború magyar pilótaként, saját mentéssel |
| `js/tanker.js` | légi utántöltés: tartálygép, töltőrúd, kapcsolódás-segítő |
| `js/front.js` | Frontcsata: tíz támadás a bázis ellen, egyedül vagy szobában |
| `js/guard.js` | a saját AWACS (E–3) védelme |
| `js/single.js` | egyedi küldetések karrier nélkül |
| `js/ops.js` | hadműveletek: háromlépéses küldetéssorok |
| `js/para.js` | légideszant elfogása (`ParaMission`), ejtőernyősök (`Troops`) |
| `js/helo.js` | harci helikopterek pilótája (`HeloPilot`) |
| `js/hunt.js` | AWACS-vadászat (`HuntMission`) |
| `js/landpaint.js` | festett talaj, ahol nincs műholdkép: szántóföldek, utak, falvak, erdők, sivatag, hó |
| `js/flightdeck.js` | a bombázók pilótafülkéje: műszerfal, ablakkeret, gázkarok, kormány, másodpilóta |
| `js/heavy.js` | a játékos bombázója: sorozatdobás (`BombRun`), célzókamera (`TargetPod`), farok-lövész |
| `js/bombers2.js` | újabb bombázók alakja: B–2A, B–21A, H–20 (csupaszárny-felület), Tu–160M, Vulcan B.2, Tornado IDS |
| `js/groundmodels.js` | földi egységek, hajók, épületek, bombák modelljei és kirajzolása (`GroundView`, `storeModel`) |
| `js/warmap.js` | a háború 3D térképe (`WarMap`): dombormű, országszínek, frontvonalak, figurák, kamera, napok animációja |
| `js/warboard.js` | a háború tábla-modellje: bázisok, seregek, flották, terület, bombázó-rajok, harci kedv (`stepBoard`, `applySortie`, `pickOrder`) |
| `js/warui.js` | a hadműveleti központ felülete a térképen (`WarUI`): küldetéskártya, fülek, riadó |
| `js/warmissions.js` | a küldetésfajták szövegei, csillagos céljai, veszély, csillagok (`MISSIONS`, `starsOf`) |
| `js/miniatures.js` | a térkép figurái, kódból (`FIGURES`) |
| `js/ground.js` | földi támadás: bombák és rakéták röppályája (`Ordnance`, `stepBallistic`, `impactPoint`), földi egységek és légvédelem (`GroundForces`, `UNITS`), modelljeik és rajzuk (`GroundView`, `storeModel`) |
| `js/spot.js` | észlelés: ki látja az ellenséges gépet (szem, radar, kísérő; domb és felhő takar), mennyi ideig marad jelölve (`Spotter`, `SPOT_RULES`) |
| `js/research.js` | fejlesztési fa: KP, 2 ingyenes gép, gép kifejlesztése, gépenkénti fejlesztések (`Research`, `JET_MODS`, `KP_KILL`, `KP_GROUND`) |
| `js/weather.js` | időjárás: égbolt- és ködbeállítás (`WEATHER`, `weatherTime`), látótáv (`visibility`), eső, kabintető-cseppek, villám a felhőkben (`WeatherFx`) |
| `js/paint.js` | saját festés: adatok és ellenőrzés (`cleanPaint`), kész minták (`PAINT_PRESETS`), mentés, festésből bőr (`paintSkin`), matricaképek (`decalCanvas`) |
| `js/painterui.js` | a festésszerkesztő ablaka élő 3D előnézettel (`PainterUI`) |
| `js/challenges.js` | napi feladatok és meccs közbeni kihívások, jutalmak (`Tasks`, `taskStore`, `LiveChallenges`, `REWARDS`) |
| `js/showcase.js` | a főmenü pilóta kártyája és gép adatlapja, rangok (`pilotCard`, `jetCard`, `RANKS`) |
| `js/story.js` | a történet-mód: fejezetek, eligazítás, csillagok, KP (`Story`, `CHAPTERS`, `starsOf`) |
| `js/cinema.js` | a főmenü filmje: jelenetek (felszállás, rakétás és ágyús lelövés, áthúzás), kamera (`Cinema`, `LinePilot`, `ChasePilot`) |
| `js/jetpaint.js` | az álca a gép testén: a csúcspontok helye a nyugvó gépen (`bakeJetFrame`), a festés shadere (foltos, szilánk, digitális, sötét gerinc, has, kopás; `applyScheme`), ugyanez kis képként a csempékhez (`schemeTile`) |
| `js/wreck.js` | a lelőtt gép szétvágása darabokra (`splitAircraft`), a repülő roncsdarabok (`Wrecks`), a katapultált pilóta ejtőernyővel (`Parachute`) |
| `js/glb.js` | `.glb`-olvasó |
| `js/mfd.js` | élő kabinkijelzők |
| `js/hud.js` | HUD, radar, RWR, G-hatások, zóna- és bázisjelölők |
| `js/audio.js` | hangok |
| `js/game.js` | kamera, bemenet (egér-botkormány), játékmenet (zóna, hullámok, kiszolgálás), betöltés, menü |
| `js/tutorial.js` | az oktatás leckéi, céldrónok, rakéta-gyakorlat |
| `js/net.js` | online szoba: PeerJS szobakód, kódmásolós kapcsolat, továbbítás a nyitón át, `NetPilot` (ghost), csomag |
| `js/session.js` | a közös meccs: ghostok, közös ellenség, gépágyú-sebzés, rakéta-másolatok, lelövések, csapatpontok, eredménytábla |
| `js/peerjs.min.js` | PeerJS 1.5.5 (MIT, `peerjs.LICENSE`), csak szobanyitáskor töltődik be |

### 8.2 Megfeleltetés a Python változattal

| Python (`dogfight/`) | Böngésző (`web/js/`) |
|---|---|
| `sim/specs.py` | `specs.js` |
| `sim/atmosphere.py`, `sim/flight_model.py` | `flight.js` |
| `sim/terrain.py`, `sim/airfield.py` | `terrain.js` |
| `sim/ir_seeker.py`, `radar.py`, `rwr.py`, `missile.py`, `guns.py`, `signatures.py`, `countermeasures.py` | `weapons.js` |
| `sim/aircraft.py`, `sim/world.py` | `sim.js` |
| `ai/steering.py`, `ai/pilot.py`, `controls.py` | `ai.js`, `game.js` (Input, Pad) |
| `camera.py`, `game.py` | `game.js` |
| `render/*` | `render.js` (+ `glb.js`, `mfd.js`) |
| `ui/*` | `hud.js`, `index.html` |
| `audio.py` | `audio.js` |

### 8.3 Eszközök (`tools/`)

| Parancs | Mit csinál |
|---|---|
| `python tools/export_web_assets.py` | a Python modellből / terepből előállítja a `web/assets/*` fájlokat (f16.json, festések, terep, kabin-textúra) |
| `python tools/make_cockpit_texture.py` | megrajzolja az F-16 kabin-textúráját (Pillow kell) |
| `python tools/build_offline.py` | elkészíti a `web/dogfight-offline.html` egyfájlos változatot (Node.js nélkül a beépített csomagoló dolgozik; minden `web/assets` fájl data: URI-ként kerül bele) |
| `tools/blender/build_f16.py`, `build_fa18.py` | **Blenderben** futtatandó modell-építők (lásd 7.) |

### 8.4 Tesztek

`python -m pytest` – 50 teszt a **Python** változathoz: repülésmodell, földi fizika, rakéták, szenzorok,
instruktor, gázkar, világ. A böngészős változat új részeit (Hornet, kijelzők, zóna) Chrome-ban, a
játék saját függvényeivel mértük és próbáltuk ki (lásd 11.); automata JS-teszt nincs.

---

## 9. Karbantartás és közzététel

* **Új gépadat / hangolás:** `web/js/specs.js` → `python tools/build_offline.py`.
* **Blender-modell változott:** a gép építője Blenderben (`export=True`) → `build_offline.py`.
* **Python modell / terep változott:** `make_cockpit_texture.py` (ha a kabin változott) →
  `export_web_assets.py` → `build_offline.py`.
* **GitHub Pages:** „Deploy from branch: main / (root)”. A gyökér `index.html` átirányít a `web/`-re.
  Pusholás (`git push origin main`) után ~1 perc alatt frissül. Ezen a gépen a pusholáshoz a tulajdonos
  GitHub-bejelentkezése kell.
* **Offline fájl:** `build_offline.py` után a `web/dogfight-offline.html` commitolva (a Pages-ről tölthető le).

---

## 10. Fejlesztési napló

| # | Kérés | Ami elkészült | Commit |
|---|---|---|---|
| 1 | War Thunder-szerű játék, először csak F-16, rakéták, lockolás | Python + Panda3D játék: F-16C, AIM-9M, AIM-120A, gépágyú, radar, RWR, AI, HUD | `cadf9c6` |
| 2 | Térkép kisebb-nagyobb hegyekkel | 102 km-es sziget, LOD-terep, gyorsítótár | `3de7ea1` |
| 3 | Realisztikus mozgás, gyorsulás, magasság | ISA légkör, hajtómű-késleltetés, G-felépülés, plafon, instruktor | `b7f5160` |
| 4 | Felszállópálya, több realizmus | Viper Base, felszállás / leszállás fizika, kiszolgálás | `724ecd3` |
| 5 | Sokkal részletesebb, szebb F-16 | kódból épített részletes modell, rakéták, festés | `0204790` |
| 6 | Még szebb F-16 | mozgó kormányfelületek, háromszínű festés, fények, páracsóva | `41e7aca` |
| 7 | Kipróbálás Chrome-ban, telepítés nélkül | teljes böngészős port (Three.js), claude.ai artifact | `318cb0e` |
| 8 | Kevésbé gyerekes modell, részletes kabin, pilóta nélkül | kabin-kád, ülés, műszerfal MFD-kkel, HUD; pilóta törölve; kabin-menet | `ede5940` |
| 9 | Fegyverváltás görgővel, S fel / W le | görgő = fegyverváltás, zoom a középső gombon, S/W csere | `714b24a` |
| 10 | Könnyebb lockolás | lock segítő: önálló IR-lock, T a nézési irányba | `ae256b2` |
| 11 | Elérés GitHubról, iskolában | GitHub Pages, three.js a repóban, gyökér-átirányítás | `b9f79c6` |
| 12 | Egyértelmű lock: négyzet, hova megy | lock-négyzet, LŐHETSZ, találati pont, rakéta-pályák | `8b140a4` |
| 13 | Letöltés | egyfájlos offline változat | `73ee2d0` |
| 14 | Beakad az utánégető | Shift-újraszinkron, Z = AB ki, shader-előfordítás | `4bfc908` |
| 15 | Kabin forogjon a géppel, realisztikusabb forduló, figyelmeztetés minden rakétára; Arkád / Realisztikus mód; precíz gázkar | rögzített kabin, G-hatások, MAWS, gázkar MIL-ütközővel, játékmódok | `021dca0` |
| 16 | Furcsa fordulás, forog W/S-nél – legyen War Thunder-szerű | új instruktor (arányos, nyom, hiszterézis), kézi irányítás átvétele | `b62b4a1` |
| 17 | Kontroller, flare és lőszer újratöltés | Gamepad (böngésző + Python), arkád lőszer / flare töltés | `2bc5829` |
| 18 | AI ugyanolyan gép, kicsit gyengébb; én is lőhessek messziről | azonos F-16, gyengébb AI, DLZ alapú AI-lövés, 80 km-es jelölők | `b8c41ae` |
| 19 | Dokumentáció | ez a dokumentum, README frissítés, új képek | `f74219f` |
| 20 | High quality F-16 modell Blenderben, GLB-ben, bekötve a játékba | Blender-szkriptből épített modell és rakéták, saját `.glb`-olvasó, új külső nézet, Node nélküli offline építés | `32cf8f4` |
| 21 | Behúzható futómű aknákkal, kabin ne lógjon ki, orr kövesse a kurzort, fej 160°, erős saját / gyenge ellenséges rakéták, gyengébb ellenséges gép | futóműaknák és -ajtók, behúzás-animáció, ülés- és ernyőjavítás, orr-alapú instruktor, fejforgatás ±160°, `PLAYER_MISSILES` / `BANDIT_MISSILES`, `F16C_BANDIT`, tolóerő-vektorálás | `feefd29` |
| 22 | Kabinból joystickként irányítani, a kabinnézet ne takarjon, főmenü meccs közben / után | egér-botkormány kabinnézetben, nyak körüli fejforgatás előre-oldalra dőléssel, szünetmenü, főmenü Folytatással, új meccs ugyanazon a jeleneten | `a4f9287` |
| 23 | Kabin: több infó olvashatóan (az alapok maradnak); F/A-18E Super Hornet Blenderben saját kabinnal; valós aerodinamika és tolóerő mindkettőnél; gép- és ellenfélválasztás, fegyverzet; a harc a térkép túloldalán | `aircraft_lib.py` + `build_fa18.py` (Super Hornet GLB), élő kabinkijelzők (`mfd.js`), N = kijelzők nézése, lencseeltolás kabinban; `FA18E` adatok, rakéta-ellenállás felület szerint, gépenkénti futómagasság; menü: saját gép, ellenfél, fegyverzet-szerkesztő; harci zóna és biztonsági kör | `92dc6ab` |
| 24 | A kabin-botkormány ne álljon vissza magától középre | a bot ott marad, ahová teszed; 7%-os holtsáv, zöld pont a semlegesben | `4a9d873` |
| 25 | Dokumentálj mindent | a dokumentáció és a README teljes átírása a jelenlegi állapotra | `ad1f7ca` |
| 26 | Oktatás, ami tényleg elmagyaráz mindent (csak aki akarja); ne lőjenek rám 15 km-ről, amíg én nem tudok lockolni; az F-16 legyen jobb az F-18-nál, extrém mód tolóerő-vektorálással egy gombra, 9 G, Cobra rakéta ellen | `tutorial.js` (11 lecke, céldrónok, rakéta-gyakorlat, Oktatás gomb); AI lőtávolság-plafon (normál 8 / 4,5 km), „T = lock” jelzés; F-16 extrém mód (Tab): TVC, 9 G instruktor, cL,max 2,4, 80° Cobra, `Missile.checkCobra`; enyhébb G-sötétülés | `d77a1ca` |
| 27 | F-22 Raptor: 8 rakéta belül, nehezen lockolható (lopakodó), hasból kijövő rakéta szép animációval, jobb radar, max 8 G; a fejtámla ne lógjon ki egyik gépnél se; Blenderben festve mutasd | `build_f22.py` + `f22_shape.py` + `f22_paint.py`, `F22A` (2× F119, 78 m², APG-77 LPI, RCS 0,0006, 8 G, TVC mindig), belső fegyvertér kilövési sorrenddel és animációval, RCS-alsó korlát törölve, HUD „lopakodó” jelzés, F-22 oktatási lecke, menü; `fit_under_canopy` mindhárom gépre; `.blend` Material Preview nézettel, háttérben futtatható Blender-építés | `e889689` |
| 28 | Az egér érzékenysége legyen állítható (túl érzékeny) | két csúszka (célzás, kabin-botkormány) százalékban, 5–200%, alap 60%; a főmenüben és a szünet menüben is, mindkét egérmódra (pointer lock és kurzoros) hat, `localStorage`-ban megmarad | `16c713e` |
| 29 | F-15EX, hasonló legyen, mint az F-16 | `build_f15.py` + `f15_shape.py` + `f15_paint.py`, `F15EX` (2× F110, 56,5 m², 9 G, T/W 1,31), APG-82, 12 állomás (pilonok + konform tartályok), menü, kabin (nagy kijelző + UFC), oktatási lecke (energiaharc, 8 G), parkoló F-15 | – |
| 30 | Online játék a barátokkal (GitHub-os változat) | szoba 5 jeles kóddal és meghívó linkkel (PeerJS), max 8 pilóta; közös harc a hullámok ellen (a nyitó vezeti az AI-t), csapatharc A/B csapatban pontokkal, futamok helyezéssel, közös repülés; gépágyú- és rakéta-sebzés a célpont gépén; a régi kódmásolós mód megmaradt; tesztelve saját PeerServerrel 4 böngészőablakkal | – |
| 31 | Ellenőrizd a gépek kinézetét, olyanok-e, mint a valódiak | mind a 17 gép felül-, oldal- és elölnézetből lemérve a valódi méretekhez (14 gép 3%-on belül); javítva: T-45C fesztáv 8,75 → 9,39 m (a rajz nyújtása fordított irányú volt), J-20 orr-pitotcső törölve (csak prototípuson volt), F-15 ACTIVE saját modell (`build_f15a.py`: kacsaszárny, konform tartály nélkül, NASA piros-fehér-kék, mozgó `canard_*`); ismert eltérés: F/A-18E kb. 5%-kal hosszabb | – |
| 32 | Írd le minden gép gyengéjét kinézetben, majd javítsd ki mindet, egyiket a másik után | 12 javítás mind a 17 gépen: átlátszó beömlők és fúvócsövek lezárva; T-6A farokkód hibája; MiG-31 hátsó kabin navigátorral és lapos farokrész; szirmos fúvócsövek (F-35 fűrészfogas, F-15 ACTIVE vektorált); nemzetenként saját rakéták (10 új modell, pl. MiG-29: R-73 / R-27R, Gripen: AIM-9M / AIM-120 a magyar gépeken); saját kabin gépenként (`COCKPIT_STYLES`) és saját kijelzőoldalak (`LAYOUTS`); domború panelvonalak (normáltérkép); a szürkék nem fakulnak ki; második pilóta a kétüléseseken; gépenkénti utánégető-láng gyémántokkal; méretek: F/A-18E 18,30 m, J-20 20,4 m, Typhoon fesztáv 10,95 m, T-38 magasság, kabinüveg-árnyalatok, sötétebb F-35 | – |
| 33 | A gépek hátsó része a levegőben lóg: nincs jól hozzákötve | a vezérsíkok töve sok gépen a törzs fölött lebegett (F-22 függőleges vezérsík 0,7 m-rel, vízszintes 0,2–1,6 m-re a törzstől, F-35 és Szu-57 hasonlóan, a többinél kisebb rések a farok felé); `jk_mesh.root_skirt` minden gépen a törzsbe nyújtja a függőleges és vízszintes vezérsíkok, oldalkormányok és hasúszók tövét; mind a 17 gép újraépítve, közelről ellenőrizve | – |
| 34 | Az F-22-n és még pár gépen a szárny belelóg a hajtóműbe | az előző javítás (33) a vezérsíkok tövét a törzsbe nyújtotta, de a toldás néhol a fúvócsövön is átment: az F-22 első változatán a vízszintes vezérsík töve keresztben a fúvócsövek fölött, az F-16, F/A-18E, Szu-57 és T-38 vízszintes, az F-16 és F/A-18E függőleges vezérsíkjáé a fúvócső elejébe, a Szu-35-é teljes kitérésnél; `root_skirt` most a fúvócső előtt megáll, és a mozgó felületeket minden kitérésnél is ellenőrzi; mind a 17 gép újraépítve, egyik felület sem vág bele a fúvócsőbe (nyugalomban és kitérítve sem), a farok továbbra is a törzshöz ér | – |
| 35 | Csináld meg úgy, hogy a haverjaim, akik nem biztos, hogy szeretnék ezt a játékot, is nagyon szeressék | új kezdőképernyő két nagy gombbal (Azonnal harc, Haverokkal), 8 gép egy kattintással, négy gomb leírása; könnyű irányítás (földvédelem, automatikus gáz, lock és rakétaválasztás, nem fogy az üzemanyag, magától újraéledés); gyors harc a zónában, az ellenfelek 4 másodperc múlva 6,5 km-re; a szobaablakban indítógombok (együtt / egymás ellen); nagy lelövés-felirat sorozattal. Tesztelve: kezdőként 25 másodpercig a föld felé tartott orral is 183 m felett maradt (könnyű irányítás nélkül becsapódott), automatikus lock és AIM-9 választás 3 km-en, két böngészővel a meghívó link és a közös indítás (helyi szobaszerverrel) | – |
| 36 | Látványosabb lövések és robbanások, profibb játék; nagyobb robbanás, a gép darabjai essenek szét; lökéshullám nélkül, a képernyő ne villanjon, ne legyen vakító szín | új effektmotor (`fx.js`): füst, láng és villanás textúra-atlasszal, vastag fényes nyomjelzők, izzó szilánkok, rakétaláng; a lelőtt gép 7–9 nagy darabra esik szét a saját modelljéből (`wreck.js`) égő szilánkokkal, a pilóta mindig katapultál; gépágyú-találatnál lemezdarabok szakadnak le és fémes csattanás szól; a robbanás hangja távolság szerint; nincs lökéshullám-gyűrű, nincs képernyővillanás, a tűzgömb sűrűn sem ég ki fehérre, a kamera közelében a tűz és a füst elhalványul. Tesztelve lépésenként (0,1 s) rögzített képkockákkal: 200 m-ről és a katapultált pilóta mellől egyetlen képkocka sem fehéredik ki, a nyomjelzők látszanak, a találatok számolódnak, mind a 18 géptípus hiba nélkül esik szét | – |
| 37 | A Szu-35 és a Szu-57 alakja még mindig nem jó, legyen olyan, mint a fotókon (Szu-57 szemből, Szu-35 kabin és test) | a fotók kamerahelyzetét a kerekekből (ismert méret) kiszámoltam, és a modellt ugyanabból a szögből rávetítettem a fotóra. Szu-57: a szívónyílás 0,6 m helyett 0,9 m magas, trapéz alakú (`nacelle_skew`), a törzs oldala nem takarja el, a főfutók kijjebb (nyomtáv 4,1 → 4,8 m). Szu-35: a szárny, a LERX, a farokgerendák, a vízszintes vezérsíkok és a hasúszók 0,35 m-rel feljebb a törzsön, púpos hát a kabin mögött, keskenyebb kabintető (1,2 → 1,0 m), teltebb és 0,18 m-rel jobban lecsüngő orr, 0,42 m-rel hosszabb futók (a beömlő alja a kerék teteje fölött van, mint a fotón; `gearHeight` 2,95 → 3,37), a függőleges vezérsíkok 3,9 helyett 4,6 m-re egymástól, a magasság továbbra is 5,93 m. A rávetítésen a fülke, a szárny, a beömlők, az orr, a kerekek és a vezérsíkok a fotóra esnek | – |
| 38 | Csinálj egy játék skillt, amivel mai szintű játékokat tudsz írni, aztán hozd a játékot a legújabb játékok szintjére | játékfejlesztő skill (`.claude/skills/jatekfejleszto`): a felhasználó ízlésszabályai (nincs képernyővillanás, nincs vakító szín, ne legyen kifakult), munkamenet, mai mérce, renderelési útmutató a three.js csapdáival, kipróbált modulok, képernyőkép- és pixelellenőrző szkriptek. A játékban: utófeldolgozás (`post.js`) HDR képpel, 2–4× élsimítással, ragyogással csak a valódi fényforrásokon (nap, láng, nyomjelző), napszakonkénti színkorrekcióval (naplementekor arany tónus) és finom vignettával; légkör (`atmo.js`): pixelenkénti ég, magasan mélyebb kék és süllyedő horizont, napkorong, fátyolfelhők (éjjel halványak), a köd a magassággal ritkul és a horizonton pontosan az ég színét veszi fel, 150 km-en túl minden beleolvad; az ég valódi tükröződése a festésen, az üvegen és a tengeren; megvilágított felhők (napos oldal fehér, alja szürke, ezüst perem a nap felé); a tenger a távolban simább és az eget tükrözi; nagy sebességnél a látószög kicsit tágul. Alacsony minőségen a régi kép és sebesség. Tesztelve: 8 jelenet előtte/utána (nappal, naplemente, borult, éjjel, kabin, magasan, alacsonyan), az átlagos fényerő a régi körül; robbanás és gépágyú lépésenként: nincs kifehéredés, nincs villanás; mind a 18 géptípus és az offline fájl hiba nélkül | – |
| 39 | Csináld meg az animációkat és a kinézetet: kerekek, belső fegyverterek, kabintető; alak-ellenőrzés, kopás, apró részletek, kabin | **Animációk:** a kerekek gurulás közben forognak, a futószárak rugóznak (földet éréskor összenyomódnak és kilengenek, a levegőben kinyúlnak, a pálya illesztésein rezegnek), az orrkerék kormányoz; belső fegyverterek az F-35-ön (két oldalsó akna, 3–3 rakéta), a J-20-on (fő akna 4 AIM-120-nal, két oldalsó akna sínen kitolt rövid hatótávú rakétával) és a Szu-57-en (első és hátsó akna); az ajtók indításkor kinyílnak, a rakéta kilökőkaron lesüllyed, utána minden visszacsukódik; a kabintető parkoláskor kinyílik és gázadáskor lassan lecsukódik (hátul, elöl vagy oldalt csuklópánttal, gépenként a valóság szerint). **Kinézet:** mind a 17 gép mérete 2%-on belül egyezik a valódival; közös kopásréteg (`jk_weather.py`): eltérő árnyalatú panelek és kormányfelületek, menetirányú koszcsíkok (főleg a hason), kopott és lepattogzott belépőélek, szegecssorok a panelvonalak mellett, RESCUE nyíl és katapultülés-háromszög a kabin alatt, NO STEP a szárnyakon, adattáblák, formációs fénycsíkok; lapát-antennák a háton és a hason, oldalsó pitotcsövek (F-15, F/A-18E, Typhoon, T-6); részletes katapultülés (párnák, hevederek, sárga-fekete kioldók), kapcsolósorok az oldalkonzolokon, keret és gombsor a kijelzők körül | – |
| 40 | A méretek minden részen jók? Az F-35 kicsit fura; mutasd közelebbről a gépeket | futóművek az ismert adatokkal összevetve: MiG-29 nyomtáv 2,60 → 3,09 m és tengelytáv 3,87 → 3,65 m, F-16 tengelytáv 4,21 → 4,00 m (F-15, Szu-35, MiG-31 egyezett); F-35: matt festés a fényes-fémes helyett, szögletes, ferde falú (caret) beömlőnyílás a kerek cső helyett, laposabb, élesebb vállú törzstető; mind a 17 gép közeli, felülről ferde képeken | – |
| 41 | Így néz ki egy F-35 (fotó); a nagy kerek teste zavar | a fotóhoz illesztett kamerával (az orrhegy, a vízszintes vezérsíkok vége és a kabintető szélessége alapján) a mi F-35-ünk ugyanabból a szögből, átfedésben: **a törzs nem gömbölyű tojás többé**: a kabintető mögött lekerekített púp meredek oldalakkal, a tövében éles törés (`jk_std.fuselage(..., sharp_upper=...)`), onnan lapos, lejtős vállak a szárnytőig, ezeken állnak a függőleges vezérsíkok; a beömlők előtt lapos lapok futnak a kabintető aljától a beömlők felső pereméig; **a kabintető a törzsön ül** (eddig 14–23 cm-rel fölötte lebegett, oldalt kilátszott a kabin), 35 cm-rel hátrébb és magasabban kezdődik, egy darabból áll (nincs szélvédőkeret), sötét bronz színű; **a beömlők** szája felül 19 cm-rel kifelé, alul befelé dől (a fala párhuzamos a törzs oldalával), a felső perem kifelé 22 cm-t lejt (`nacelle_skew` harmadik értéke, `jk_mesh`); az EOTS ablak a kabintető elé került; a gépágyú-burkolat a bőrt követő lapos dudor a csőszerű rúd helyett | – |
| 42 | Most a többi gépet is hasonlítsd össze fotóval | a korábban küldött Szu-57 (szemből) és Szu-35 (szemből, földön) fotóhoz újra kiszámoltam a kamerát a kerekekből és a kabintetőből, és a modellt ugyanabból a szögből rávetítettem; most már a játék azon eltolását is levonva, amivel a modellt a kerekeire ülteti (`modelZ`), ezt a 37. pontbeli összevetés még nem vette figyelembe. **Szu-57**: a kabintető a fotó szerint keskenyebb (1,09 → 0,97 m, elliptikus metszet), és nem lebeg a törzs fölött (eddig 5–22 cm-es rés volt alatta, elöl sötét ék látszott); az IRST-gömb középre, a szélvédő tövéhez került (eddig oldalt és 25 cm-rel lejjebb ült); a többi (beömlők, futók, vezérsíkok, orr) a fotóra esik. **Szu-35**: a radom 0,30 m-rel feljebb (a tengelye újra a sablon szerinti z = 0-n) és 11%-kal keskenyebb (1,52 → 1,32 m), a 37. pontbeli lecsüngetés és szélesítés visszavonva; vele az orr két oldalsó szondája és az IRST-gömb is; a fülke, a kerekek, a beömlők és a szárnytő a fotóra esik. A többi 14 géphez nincs fotónk (a fotóoldal innen nem érhető el) | – |
| 43 | Itt vannak a képek (11 fotó: F-35, MiG-31, MiG-29UB, Gripen, J-20, Rafale, Typhoon, F/A-18, F-22, F-16, F-15) | minden fotóhoz kiszámoltam a kamerát ismert pontokból (orrhegy, szárnyvégek, vezérsík-csúcsok, kerekek, kabintető), a modellt ugyanabból a szögből a játék saját rajzolójával rávetítettem, és a sziluettjét a fotóra rajzoltam. **MiG-31**: kettős főfutók fordított elcsúsztatással, orrkerék előrébb, sötétebb radom. **Gripen**: hosszabb, előrébb kezdődő szélvédő a törzsön, alacsonyabb, keskeny csúcsú vezérsík antennaburkolattal. **Typhoon**: hosszú ferde szélvédő, a kabintető a törzsön ül, a pilóta előrébb és lejjebb. **Rafale**: magasabb hosszborda a kabin mögött, kacsaszárnyak feljebb és előrébb, tankolócső a helyén. **F-22**: dőlt paralelogramma szájú beömlők kifelé dőlő csatornafallal, nyitott szájak, magasabb törzsél, vezérsíkok közelebb, villás orrfutó. **J-20**: vezérsíkok és hasúszók távolabb, rövidebb kacsaszárnyak, negatív V-állású szárny, nyitott beömlők a kacsaszárnyak alatt. **F-15**: a beömlő szája rövidebb (alja 0,7 m-rel feljebb, a fotón alatta már az ég látszik), a csatorna alja hátrafelé mélyül; az F-15 ACTIVE is. **Minden gép**: a kabintető pereme alá festett szoknya, ahol a perem a burkolat fölött lebegett. Változatlan: F-35 (a 41. pontban már ehhez a fotóhoz illesztve), F-16 és MiG-29 (a fotóra esnek), F/A-18 (a fotón régi F/A-18C, a modell F/A-18E: a nagyobb vezérsík, szárny és LEX és a szögletes beömlő a valódi különbség). Az F-15 ACTIVE, a T-38, a T-45 és a T-6 fotó nélkül maradt | – |
| 44 | Itt vannak (fotók: T-6A szemből-ferdén és oldalról, T-38 oldalról) | a két T-6 fotóhoz és a T-38 fotóhoz kiszámoltam a kamerát (légcsavarkúp, vezérsík-csúcs, szárnyvég, stabilizátor-vég, kipufogó, kerekek), és a modellt a játék rajzolójával rávetítettem. **T-6A**: a főfutók 0,8 m-rel előrébb (mindkét fotó szerint); a kabintető 0,45 m-rel előbb ér véget és hátul alacsonyabb, mögötte a gerinc 0,1–0,25 m-rel lejjebb; a vezérsík csúcsa kétszer szélesebb, kevésbé nyilazott, hosszú gerincuszony nélkül; a kettős antenna helyett egy ferde antenna a kabintető mögött; a szárnytő 4 cm-rel lejjebb; új, mai festés (fehér/sötétkék, piros csík, „U.S. AIR FORCE”, sárga sáv a vezérsíkon, XL kód, krómozott kúp, sötétkék szárny-alsó). **T-38**: a hátsó kabintető magasabb és magasabban ér véget, mögötte a gerinc kb. 0,3 m-rel magasabb, a kabinkeretek a fotó szerint, a perem kicsit feljebb; a fotón látott Edwards-gép festése (ED kód, fekete kockasor, fekete „U.S. AIR FORCE”, csillag-sáv a beömlő mögött). Változatlan: a T-6 farokkúpjának vége (a fotókon nem egyértelmű), a T-38 orrfutó-ajtói és kerékméretei, a T-38 fotón látott tesztrúd (csak a tesztgépeken van) | – |
| 45 | Mi az, amit a War Thunderből licenc nélkül meg tudnánk csinálni? Állíts össze tervet, és kövesd megállás nélkül (`docs/TERV_WAR_THUNDER.md`) | **1. szakasz, sérülés** (6.9 pont): a gép részenként sérül (pilóta, radar, tartály, hajtómű(vek), szárnyak, vezérsíkok), ez hat a repülésre (tolóerő, felhajtóerő, billenés, bólintás); tűz és szivárgás; halálos a halott pilóta, a leszakadt szárny, mindkét vezérsík és a kiégett tartály. Látszik: lyukak a találat helyén, füst, üzemanyagcsík, láng, a leszakadt szárny/vezérsík eltűnik a gépről és külön esik le. Találati kamera (kis kép az eltalált gépről és mi tört el), a saját gép rajza a sérülésekkel az RWR mellett, túlterhelés és sebességhatár (a szárny, a vezérsík letörhet), figyelmeztetéssel; az AI sérülten visszavonul és lassít a határ előtt. Minden módban egyforma | – |
| 46 | (a War Thunder-terv 2. szakasza) | **Visszajátszás és fotó mód** (6.10 pont): az utolsó 10 perc felvétele, visszajátszás idővonallal, 0,25×–4× sebességgel, követő, kabin, szabad és mozi kamerával, bármelyik gépre váltva; kép (PNG) és videó (WebM, hanggal) mentése; fotó mód szabad kamerával (F2), érintőképernyőn is | – |
| 47 | (a War Thunder-terv 3. szakasza) | **Új játékmenet** (6.11–6.14 pont): lőszerövek (általános, nyomjelzős, páncéltörő, gyújtó, rejtett); földi támadás: Mk 82 bomba és Hydra rakéta, CCIP célzó, harckocsioszlop, teherautók, hangárok, radar, visszalövő légvédelmi ágyú és rakéta, új küldetés: Csapásmérés; Tesztrepülés lőtérrel, céldrónokkal, végtelen lőszerrel, kikapcsolható sérüléssel; Szimulátor mód (csak kabin, nincs ellenségjelölő, nincs egeres instruktor); észlelés: jelölő csak a látható gépen, a domb és a felhő takar, a radar és a kísérő megosztja | – |
| 48 | (a War Thunder-terv 4. szakasza) | **Fejlődés és világ** (6.15–6.17 pont): fejlesztési fa 2 ingyenes géppel, kutatóponttal (kb. 10 lelövés = 1 gép) és kicsi, valósághű gépenkénti fejlesztésekkel (a régi túl erős fejlesztések ára visszajár); időjárás: eső (kabintető-cseppekkel), vihar (villám a felhőkben, mennydörgés), köd, a látótáv és az észlelés is változik; festésszerkesztő: saját szín, álcaminta, fényesség, orrszám, betűk, embléma, élő 3D előnézet, online is látszik | – |
| 49 | Inkább minták legyenek, ne csak színek; és ha 5 km-ig felmegyünk, legyenek felhőtornyok, mint a War Thunderben | festésszerkesztő: 16 kész minta képes csempékkel (erdei, sivatagi, téli, digitális, agresszor, tigris, bemutató sávok stb.), mintaválasztó képekkel, valódi kétszínű álca, új minták (bemutató sávok, méhsejt); felhőtornyok 1,7–5,6 km között (közepes 10, szép 26, ultra 40, alacsonyon nincs), takarnak és villámlanak; a szép szint felhőszáma javítva (70 → 120) | – |
| 50 | Legyen realisztikusabb (a felhők) | **térfogati felhők** szép és ultra szinten (6.8 pont, `js/vclouds.js`): közös lapos alj 1,9 km-en, gomolyos karfiol-tető, árnyékos oldal és sötétebb alj a nap felől számolt fénnyel, ezüstös perem a nap ellen, foszlányos alj; a felhők árnyéka a földön (közepes szinttől); a gép, a robbanás, a füst a felhő előtt látszik, mögötte takarva; a közepes szint billboard-felhői új gomoly-atlaszt kaptak; az alacsony szint változatlan. Javítva útközben: fehér pöttysor a felhő alján (a zaj léptéke felhőn belül változott), szögletes „ablak” a felhőn és levágott távoli tornyok (a tetők fölötti ugrás túllőtt a magasabb szomszédba) | – |
| 51 | Folytasd a tervet (valósághűbb festésminták) | **valódi légierő-festések** (6.17 pont): F-16 kétszürke, Szu-27 kék foltos, svéd szilánk, haditengerészeti szürke, MiG-29, SEA, izraeli, európai erdei, Gripen szürke; az álca a gép testére kerül (`js/jetpaint.js`), így a foltok a varratokon át folytatódnak; külön színű has; három kopásfokozat; harmadik mintaszín. Javítva útközben: a futóajtók a csukott helyzetük szerint kapják a has színét | – |
| 52 | Folytasd a frissítési tervet (5. szakasz) | **harci feladatok** (6.18), **pilóta kiképzés** (6.19), **harcérték szerinti ellenfelek** (6.20), **valósághűbb hangok** (6.21). Javítva útközben: a kihívás doboza a rádiónapló alá került volna (a napló lejjebb csúszik), a kabintető üvege belülről fehér fátyolt adott | – |
| 53 | Legyen menőbb a főmenü | **főmenü-bemutató** (6.22): élő 3D gépbemutató a repülőtéren, gép adatlap csíkokkal, pilóta kártya ranggal | – |
| 54 | Legyenek jelenetek a menü mögött (felszállás, lelövés + füst, katapultálás) | **főmenü-film** (6.23): magától játszott jelenetek valódi szimulációval | – |
| 55 | A torony üzeneteiből telefonon 1, gépen 3 legyen egyszerre | a rádiónapló telefonon csak a legutolsó, gépen a 3 legutolsó üzenetet mutatja (`radio.js` `render`) | – |
| 56 | 6.1 Menü-film 2.0 | flare-es kitérés és katapultos indítás jelenet, hang a menü-filmhez (6.23) | – |
| 57 | 6.2 Történet-küldetések | **történet-mód** (6.24): 8 bevetés, eligazítás átvezető jelenettel, 1–3 csillag, KP | – |
| 58 | 6.3 Telefonos irányítás és FPS | méret, balkezes, giroszkóp, rezgés, energiatakarékos mód, automatikus felbontás (6.25) | – |
| 59 | 6.4 Barátos extrák | szobai eredménytábla dobogóval, visszajátszás mentése és megnyitása fájlból (6.26) | – |
| 60 | Főmenü-javítás | a „Főmenü” gomb előbb letörli a meccs minden képét (HUD, üzenetek, rádió, tábla), és csak utána tölt (`wipeScreen`) | – |
| 61 | Ajtó-elv | nincs új képernyő: minden mód önálló, a Főmenü gomb elfelejti a meccs / küldetés / szoba állását; megmarad a karrier, oktatás, történet-csillagok, KP, profil (6.27) | – |
| 62 | Gépelés javítás | a játék billentyűkezelője nem veszi el a betűket, ha szövegmezőbe (név, szobakód, rádió) írsz | – |
| 63 | Navy: tengeri bevetések | a Navy pilóta bevetései víz felett vannak: BFM-vizsga és riadó Hawaii–Oahu, légtérrendészet Izland / Atlanti-óceán, a háborúban csak a tengeri frontok (`sea: true`) | – |
| 64 | Navy: hordozóról indulás | a Navy bevetései katapulttal indulnak az anyahajóról, a leszállás fékezőkötéllel a fedélzeten; nincs séta / ellenőrzés / torony (a gyakorló riadó marad a bázison) | – |
| 65 | Hadi tábla 1/3 | a háborús karrier hadműveleti központjában „🗺 Hadi tábla”: 3D asztali világtérkép valódi partvonalakkal és országhatárokkal (Natural Earth 110m, `assets/world.json`; a hex-rács csak a csapatok láthatatlan alapja), a hatalmak csapatai figurákként (harckocsi, hajó, légibázis, légvédelem); jobb oldali panel hexára kattintva, „Küldetés indítása” a frontra; a csapatok maguk harcolnak naponta (`stepBoard`), a te bevetésed eredménye beleszól (`nudgeBoard`). A következő szakaszok: földi csapás / tengeri / bázis-támadás küldetések, légvédelem és bombázó-rajok | – |
| 66 | Hadi tábla 2/3 | a térképen az ellenséges csapatra / légibázisra / hajókötelékre / légvédelemre kattintva külön csapás-küldetés indul (bomba-felszereléssel); sikeres csapás gyengíti a célt a táblán (`strikeBoard`); új földi egységek: szállítóhajó, romboló (légvédelmes), földön álló bombázó | – |
| 67 | Enyhébb kemény leszállás | süllyedés földetéréskor (m/s): szárazföldi gép 3 fölött figyelmeztetés, 4,5 fölött sérül a futómű (sebzés), 7,5 fölött csuklik össze (becsapódás); hordozós gép (F/A-18, T-45) 5 / 7,5 / 10,5. Orral érkezés −10°-ig és dőlés 20°-ig sérüléssel túlélhető (régen 4,2 m/s, −3°, 12° azonnali robbanás) | – |
| 68 | Hadi tábla 3/3 | bombázó-rajok a táblán (`raidStep`): a hatalmak légibázisai 2 napos úton bombázókat küldenek az ellenség bázisaira, csapataira, hajóira; ha a te oldaladat célozzák, megszólal a riadó – ha lassú vagy (150 s fölött) vagy elbukod, a bombák lehullanak (`resolveRaid`). Térképről is elfoghatók („bombázók elfogása”). A csapásoknál a környező légvédelmi ütegek (`samNear`) is védik a célt, tengeren rombolók. Új rádióhívás: REQUEST BACKUP – ha túlerőben van az ellenség, az AWACS 2–4 gépnyi erősítést küld (egyszer bevetésenként). Bombázó: `BANDITS.bomber` (egyelőre utasszállító-modellel) | – |
| 69 | Izgalmasabb karrier és harc | időgyorsítás és robotpilóta, pontozott vizsgák váratlan helyzetekkel, fordulatok a bevetéseken, rivális, ászok, pilótaszint (README „Plus 6”) | – |
| 70 | Hadi tábla 2.0 (1/3) | a háború fő képernyője az élő világtérkép: műholdas dombormű, országszínek, izzó frontvonal, miniatűrök, valódi nevű bázisok és seregek, területfoglalás, offenzívák, harci kedv; új felület csillagos küldetéskártyával; a hatszöges tábla (`hexwar.js`) megszűnt (6.28) | – |
| 71 | Hadi tábla 2.0 (2/3): küldetések | minden küldetés a valódi helyen, valódi terepen: harckocsicsata támogatása, hadoszlop, légibázis, gyár, hajókötelék, légvédelem, bombázók elfogása és kísérése; irányított fegyverek; légvédelem mindkét oldalon; 5 nehézbombázó-modell; küldetéskártya-képek (6.29) | – |
| 72 | Hadi tábla 2.0 (3/3) és új bombázók | sodródó felhők és csatazaj a térképen; a parancsnok elküldheti a pilótáit maga helyett; időjárás a frontokon; füstös csatatér a légiharc alatt; összesítés, tíz kitüntetés, új háborúvége-képernyő; hat új bombázó: B–2A Spirit, B–21A Raider, Tu–160M, H–20, Avro Vulcan, Tornado IDS |
| 73 | Vezethető bombázók | 11 bombázó repülhető (B–2A, B–21A, B–1B, B–52H, Tu–160M, Tu–95MS, Tu–22M3, H–6K, H–20, Vulcan, Tornado): sorozatdobás, minden irányított bomba más célra, robotrepülők, bunkerromboló, nyíló bombatér; célzókamera hőképpel; a háború csapásain bombázóval is, vadászkísérettel |
| 74 | Bombázó-kötelék és pilótafülke | belső nézet mind a 11 bombázóhoz, második bombázó az oldaladon, saját körvonal a sérülésjelzőn, bombázó-oktatás; javítva: telefonon az oktatás az első lépésnél elakadt |
| 75 | Szebb talaj műholdkép nélkül | ha a műholdkép nem tölthető be (blokkolt hálózat, offline), a táj szántóföldekkel, utakkal, falvakkal, erdőkkel, sivataggal festve látszik; ha betöltődik, nem kell előre kifesteni, így gyorsabb az indulás; lágyabb felhőárnyék |
| 76 | Drónraj és AWACS-vadászat | két új háborús küldetés: Geran–2 drónok és robotrepülők a bázisod ellen, illetve lopakodás az ellenség radargépéhez; öt új gépmodell, térképi figurák, kártyaképek, három kitüntetés |
| 77 | Légideszant és harci helikopterek | Il–76 / Y–20 szállítógépek ejtőernyősökkel (ha leérnek, ellenséges csapat a hátunkban), Ka–52 / Z–10 helikopterek a csatákban, saját Apache-ok; két kitüntetés |
| 78 | Hadműveletek | frontonként indítható háromlépéses hadművelet (Kapunyitás, Páncélököl, Tengerzár, Mélységi csapás) nagy csapással a végén, éremmel; légiriadó-sziréna a bázis közelében |
| 79 | Egyedi küldetés | a háború 13 küldetése a főmenüből, karrier nélkül, csillagokkal; újdonság-ablak a térképen; javítva: a csapás-küldetés nem lépett tovább a hazaútra, ha maradt célpont |
| 80 | AWACS védelme, Jáde Tigris | E–3 Sentry modell, új védő küldetés hullámokkal, kínai rivális ász, riválisok az Eredmények között; javítva: túl korán véget érő légi csata |
| 81 | Frontcsata | közös bázisvédelem tíz támadással, egyedül vagy haverokkal; bázis-életerő sáv; szobapróba két lappal |
| 82 | Légi utántöltés | KC–135R töltőrúddal, egyedi küldetés, hazaúton választható a karrierben |
| 83 | Magyar pilóta a háborúban | új kampány Kecskemétről Gripennel, NATO-oldalon, saját mentéssel; a játékmódok sora a gyors képernyőn |
| 84 | Rakétavadászat | Iszkander- és DF–17-indítók felállítható rakétával, visszaszámlálás, füstoszlopos indítás; új támadás a térképen és egyedi küldetés |
| 85 | Címlapon vagy! | újságcímlap a remek bevetések után, fotóval a gépedről, menthető és megosztható |
| 86 | HUD-üzenetek helye | az üzenetek a számoszlopok fölött, sötét csíkon állnak, a hosszúak összemennek, a feladatkártya mellől balra húzódnak (`hud.js` `drawMessages`) |
| 87 | Budapest 3D-ben | Országház, Lánchíd, Vár, hidak, bazilika a valódi helyükön, éjszakai kivilágítással; a magyar légi csata a főváros felett |
| 88 | Világvárosok 3D-ben | tíz város valódi nevezetességei, felhőkarcolók éjjel világító ablakokkal; hét új hely a térképes listában |
| 89 | Fővárosok védelme | Budapest, Varsó, Tajpej, Tokió a hadi térképen; bombázók és drónok a nevezetességek ellen, keresőfények, égő épületek |
| 90 | Párbaj az ászokkal | nyolc ász sorban, szakaszos főellenfél-csata a hegyek között; a riválisok kihívása a hadi térképen; a legyőzött ász festése a tiéd |
| 91 | Városvédelem haverokkal | hét város közös védelme a szobában, nappal vagy éjjel, tíz támadás a nevezetességek ellen |
| 92 | Háborús küldetések haverokkal | légi csata és elfogás a szobával a hadi térképről, az eredmény a gazda háborújába számít |
| 93 | Városok Blenderben | 74 nevezetesség újraépítve, körülöttük igazi városok: bérházak, sorházak, felhőkarcolók, parkok, éjjel világító ablakok |
| 94 | A város a háborúban | rombolás, tűzfény, sziréna, elsötétítés, vegyes támadás, átrepülés a hidak alatt |
| 95 | A párbaj újratöltve | bemutatkozó jelenet, nyolc portré és embléma, nyolc harcstílus, tényleg lövő ászok |
| 96 | Légiverseny | négy város folyója felett, hidak alatt, három ász ellen, szellemgéppel és érmekkel; haverokkal is |
| 97 | Új pilótaképek | Blenderben készült sisakok és ruhák a választókban |
| 98 | A 3. világháború együtt | közös térkép, javaslatok, közös földi küldetések, közös század rangokkal |
| 99 | Közös rakéta- és AWACS-vadászat | a szoba két új küldetésfajtája |

---

## 11. Ismert korlátok és tesztelési megjegyzések

* A böngészős változatot csak Chrome-ban, **szoftveres rendereléssel** próbáltuk ki (kb. 10–20 FPS);
  valódi videokártyán a sebességet nem mértük. Gyenge gépen kisebb ablak segíthet.
* **Mérve / kipróbálva (Chrome):** a táblázat repülési értékei (a játék saját függvényeivel), felszállás
  mindkét géppel, a zóna-logika (zónában támadnak, a bázis fölött nem), kevert ellenséges hullám hiba nélkül,
  a Hornet kormányfelületeinek iránya, a botkormány (2 s után is a helyén marad), az offline fájl betöltése.
* A Python tesztek ezen a gépen nem futottak (nincs numpy / Panda3D); a Python kód nem változott.
* **Kontroller:** szimulált kontrollerrel teszteltük.
* A Hornet 87 ezer, az F-16 70 ezer háromszög; sok egyszerre látszó gépnél gyenge videokártyán lassabb lehet.
* A kijelzők szövege normál kabinnézetben kicsi – olvasáshoz az **N** (ráközelítés) való.
* Az F-16 kabinnézete továbbra is a régi, kódból épített modell, ezért belülről a gép formája kicsit eltér
  a külsőtől. A Hornet kabinja a saját modellje.
* A claude.ai artifact és a Python változat a régi (csak F-16-os) állapotban maradt.
* Az „aggressor” F-16 festés elkészül, de a játék nem használja.
* Böngészőben a Ctrl lenyomva tartása közben a böngésző gyorsbillentyűi működnek – a Z biztonságosabb gáz le.
* Az offline fájl pillanatkép: változtatás után újra kell építeni és újra letölteni.
* **Online szoba:** helyi PeerServerrel és 4 fej nélküli Chrome-ablakkal teszteltük (belépés kóddal, linkkel és
  kódmásolással, közös harc, csapatharc, futam, kilépés). A nyilvános PeerJS-közvetítőt és a TURN-relét innen
  nem lehetett elérni, élesben azt nem próbáltuk. Ha a szoba nyitója kilép, a szoba bezárul (nincs
  gazdaváltás). Szigorú mobil- vagy céges hálózaton a kapcsolat lassabb lehet (relén megy).

## 12. Ötletek a folytatáshoz

* Részletes Blender-kabin az F-16-ba is (a régi modell kikerülhetne).
* Hornet: középső póttartály (6. állomás), saját hajtómű-hangok; kijelzők lapozása a gombjaikra kattintva.
* Több repülőgép (pl. MiG-29, Su-27) saját adatokkal; aggressor festés az ellenfeleknek.
* Beállítások mentése (gép, fegyverzet, egér) a böngészőben.
* Többjátékos mód; pontosabb rakéta-fly-out (2D, manőverező céllal).
