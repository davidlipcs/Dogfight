# Terv: War Thunder-szerű funkciók a Dogfight Plusban

Cél: a War Thunder játékmenetéből mindazt, ami engedély nélkül megcsinálható (szabályok, rendszerek), saját
megoldással, saját grafikával. A War Thunder nevét, grafikáját, hangjait, pályáit és menüjét nem másoljuk.

## Rögzített döntések (2026-12-11, a felhasználó válaszai)

- **Élesítés:** minden kész szakasz után magától megy élesbe (main → GitHub Pages), ha a tesztek és a
  játékbeli ellenőrzés rendben van. Közben nem kérdezek.
- **Tartalom:** mind a négy csomag. A ranglista kimarad (fizetős szerver kellene hozzá).
- **Sérülés:** minden módban ugyanolyan kemény (Arkádban is leszakadhat a szárny, megsebesülhet a pilóta).
- **Jelentés:** minden szakasz végén legfeljebb 2 mondat és képek; nem várok válaszra, megyek tovább.

## Szabályok minden lépésre

- Nincs egész képernyős villanás, nincs vakító, kiégett fehér szín; a sérülés-effektek helyben maradnak.
- A leggyengébb minőségi fokozat ne legyen lassabb, mint eddig; az új költség a közepes és a magas fokozatra kerül.
- Az online szoba ne törjön el: a sérülés-állapot a barátokhoz is átmegy.
- Minden lépés után: `python3 -m pytest tests -q`, betöltés a böngészőben 0 hibával, képernyőkép-ellenőrzés.
- Szakasz végén: offline fájl (`tools/build_offline.py`), `web/sw.js` verzió +1, dokumentáció, commit, push a
  munkaágra, élesítés (main), jelentés képekkel.

## 1. szakasz – Sérülés

1. **Sérülés részenként.** A találat helye dönti el, mi sérül: pilóta/kabin, orr (radar), üzemanyagtartály,
   hajtómű(vek), bal és jobb szárny, vezérsíkok, kormánylapok. Minden résznek saját élete van.
   - Hajtómű: kevesebb tolóerő, leállás, tűz.
   - Tank: szivárgás (fogy az üzemanyag), tűz; a tűz terjedhet vagy kialudhat.
   - Pilóta: megsebesül (lassabb reakció, szűkülő látótér a képszélen) vagy meghal: a gép elveszett.
   - Szárny: kevesebb felhajtóerő, a gép a sérült oldalra orsózik; ha elfogy, letörik.
   - Vezérsíkok és kormánylapok: gyengébb vagy beragadó kormányzás.
   - Rakéta közelrobbanása: a repeszek a robbanás felőli részeket sértik.
   - A gépi ellenfelek is ugyanígy sérülnek, és a sérült gép visszavonulhat.
2. **Látható sérülés.** Golyónyomok (lyuk és korom) a gép felületén, pontosan a találat helyén. Füst-, olaj- és
   üzemanyagcsík, tűz abból a részből, amelyik sérült. A letört szárny vagy farok külön darabként pörögve
   lezuhan, a gépről eltűnik.
3. **Találati kamera és sérülésjelző.** Találatkor kis ablak mutatja az eltalált gépet és azt, mi sérült
   („HAJTÓMŰ ÉG”, „BAL SZÁRNY LETÖRT”). A saját gép állapota kis rajzon a képernyő sarkában (színes részek).
4. **Fizikai határok.** Túl nagy terhelésnél vagy túl nagy sebességnél a szárny és a kormánylapok sérülnek,
   végül letörnek.
5. Teszt, dokumentáció, offline fájl, mentés, élesítés, jelentés.

## 2. szakasz – Visszajátszás és fotó mód

1. **Felvétel:** a meccs minden gépe, rakétája, lövése, robbanása és sérülése rögzítve, kevés memóriával.
2. **Visszajátszó:** lejátszás, szünet, gyorsítás, lassítás, tekerés az idővonalon; kamerák: követő, kabin,
   szabad, mozi (magától váltó); bármelyik gépre át lehet váltani.
3. **Videó kimentése** a böngészőből (WebM), és **fotó mód**: játék közben megállítás, szabad kamera, kép mentése.
4. Teszt, dokumentáció, offline fájl, mentés, élesítés, jelentés.

## 3. szakasz – Új játékmenet

1. **Lőszerválasztás:** övek (általános, nyomjelzős, páncéltörő, gyújtó, nyomjelző nélküli); más sebzés, más
   hatás a részekre, más láthatóság. Választás a menüben.
2. **Földi támadás:** bombák és nem irányított rakéták, célzó a HUD-on; földi célok (tankoszlop, visszalövő
   légvédelem, radar, hangár); új küldetés: csapásmérés.
3. **Tesztrepülés:** bármelyik gép és fegyverzet, végtelen lőszer, céldrónok és földi célok, sérülés ki/be.
4. **Szimulátor fokozat:** csak kabinnézet, nincsenek ellenségjelölők, egeres instruktor nélkül.
5. **Észlelés:** jelölő csak a valóban látható gépen (terep és felhő takar, távolság számít); a radar és a
   társak jelzése megosztva; nehezebb fokozatban kevesebb jelölő.
6. Teszt, dokumentáció, offline fájl, mentés, élesítés, jelentés.

## 4. szakasz – Fejlődés és világ

1. **Fejlesztési fa:** országonként sorban nyíló gépek kutatópontokból, gépenként fejleszthető részek; a
   meglévő hangár, karrier és mentés megmarad.
2. **Időjárás:** eső (cseppek a kabinüvegen is), vihar (sötét felhők, villám a felhőkben, nem a képernyőn),
   köd; a látótávolság és az észlelés függ tőle; menüben választható.
3. **Festésszerkesztő:** saját színek és álcaminták, matricák (szám, betű, jelvény) a gépen; mentés a
   böngészőben; az online barátok is látják.
4. Teszt, dokumentáció, offline fájl, mentés, élesítés, jelentés.

## 5. szakasz – Feladatok, pilóta, párosítás, hangok (2026-12-12, a felhasználó mind a négyet választotta)

1. **Harci feladatok:** napi feladatok (minden nap 3 új, a dátumból sorsolva, mindenkinek ugyanaz) és meccs
   közbeni kihívások (pl. „lőj le 3 gépet ágyúval”, „semmisíts meg egy radart”); jutalom KP, a nehezebbekért
   feloldható festés vagy embléma. A haladás a HUD-on és a menüben látszik.
2. **Pilóta kiképzés:** a pilóta fejlődik KP-ért, kicsi, valósághű lépésekben: G-tűrés (később szürkül el a
   kép), éles szem (messzebbről veszi észre a gépeket), gyorsabb újratöltés (a földi személyzet gyorsabb).
   Gépenként nem kell újra venni: a pilótáé.
3. **Harcérték szerinti ellenfelek:** minden gépnek harcértéke van (korszak, radar, rakéták, lopakodás); a
   menüben választható „harcérték szerint”: a régebbi gépek régebbiekkel, a modernek modernekkel találkoznak.
4. **Valósághűbb hangok:** gépenként más hajtómű (egy vagy két hajtómű, hangszín, utánégető dörgése);
   kabin-figyelmeztetések (rakétaindítás, alacsony magasság, kevés üzemanyag); rádióforgalom recsegő,
   szűrt hanggal.
5. Teszt, dokumentáció, offline fájl, mentés, élesítés, jelentés.

## 6. szakasz – Menü-film 2.0, történet, telefon, barátok (2026-12-12, a felhasználó mind a négyet választotta)

1. **Menü-film 2.0:** hang a jelenetekhez, flare-es kitérés, katapultos indítás az anyahajóról.
2. **Történet-küldetések:** egymásra épülő küldetések eligazítással, átvezető jelenettel, 1–3 csillaggal.
3. **Telefon:** állítható érintéses irányítás, giroszkópos kormányzás, rezgés, automatikus felbontás, energiatakarékos mód.
4. **Barátos extrák:** eredménytábla a szobában, dobogó a meccs végén, visszajátszás mentése fájlba és megnyitása.

## Napló

| Szakasz | Állapot | Megjegyzés |
|---|---|---|
| 1. Sérülés | kész | részek, látható sérülés, találati kamera, saját gép rajza, túlterhelés és sebességhatár |
| 2. Visszajátszás és fotó mód | kész | felvétel (10 perc), visszajátszó idővonallal, sebességgel, 4 kamerával, gépváltással; kép és WebM videó; fotó mód (F2) |
| 3. Új játékmenet | kész | lőszerövek; bomba, rakéta, CCIP, földi célok visszalövő légvédelemmel, Csapásmérés küldetés; Tesztrepülés; Szimulátor mód; észlelés (szem, radar, kísérő; domb és felhő takar) |
| 4. Fejlődés és világ | kész | fejlesztési fa (2 ingyenes gép, KP: kb. 10 lelövés = 1 gép, 4 kicsi valósághű fejlesztés); időjárás (eső, vihar villámmal a felhőkben, köd; látótáv és észlelés); festésszerkesztő (szín, minta, felület, orrszám, betűk, embléma, élő 3D előnézet, online is) |
| 5. Feladatok, pilóta, párosítás, hangok | kész | napi feladatok és meccs közbeni kihívások jutalom-festésekkel; pilóta kiképzés (G, szem, újratöltés); harcérték szerinti ellenfelek; gépenkénti hajtómű-hang, kabin-szűrő, figyelmeztetések, rádió; kabintető-fátyol javítva |
| 6.1 Menü-film 2.0 | kész | hang a filmhez (távolság, Doppler), flare-es kitérés, katapultos indítás az anyahajóról; az esti jelenet kimaradt (akadás) |
| 6.2 Történet-küldetések | kész | 8 bevetés (gyakorlat → végső csapás), eligazítás a menü-film jelenetével, csillagok, KP, mentés |
| 6.3 Telefon | kész | gombméret, balkezes, giroszkópos kormányzás, rezgés, energiatakarékos mód, automatikus felbontás |
| 6.4 Barátos extrák | kész | eredménytábla a szobában (lelövés / halál, dobogó), visszajátszás mentése és megnyitása `.dfreplay` fájlból |
| 7.1 Hadi tábla 2.0: térkép | kész | műholdas 3D világtérkép, országszínek, frontvonal, miniatűrök, élő háborús modell, csillagos küldetéskártyák |
| 7.2 Hadi tábla 2.0: küldetések | kész | valódi hely, csapattámogatás, bombázó-riadó visszaszámlálással, kísérés, irányított bombák, légvédelem mindkét oldalon, bombázó-modellek |
| 7.3 Hadi tábla 2.0: élő térkép és új bombázók | kész | felhők, csatazaj, parancsnoki kiküldés, frontok időjárása, csata a légiharc alatt, kitüntetések; B–2A, B–21A, Tu–160M, H–20, Vulcan, Tornado |
| 7.4 Vezethető bombázók | kész | 11 nehézbombázó, sorozatdobás, célonként egy bomba, robotrepülők, célzókamera hőképpel, háborús bevetés kísérettel |
| 7.5 Bombázó-kötelék, pilótafülke | kész | belső nézet, második bombázó, bombázó-oktatás, telefonos feladat-panel |
| 7.6 Festett táj | kész | `landpaint.js`: hihető talaj műholdkép nélkül is, lágy felhőárnyék |
| 7.7 Drónraj, AWACS-vadászat | kész | rajtámadások a térképen, `SwarmMission`, `HuntMission`, új modellek |
| 7.8 Légideszant, helikopterek | kész | `ParaMission`, `HeloPilot`, új modellek |
| 7.9 Hadműveletek | kész | `ops.js`: három küldetésből álló műveletek |
| 7.10 Egyedi küldetés | kész | `single.js`: háborús küldetések a főmenüből |
| 7.11 AWACS védelme, második rivális | kész | `guard.js`, `aces.js` `RIVALS` |
| 7.12 Frontcsata | kész | `front.js`, `session.js`: háborús bázisvédelem szobában is |
| 7.13 Légi utántöltés | kész | `tanker.js` |
| 7.14 Magyar pilóta a háborúban | kész | `hungary.js` |
| 7.15 Rakétavadászat | kész | `scud.js`, `ground.js` `tel` |
| 7.16 Címlapon vagy! | kész | `newspaper.js` |
| 7.17 Nevezetességek (Budapest) | kész | `landmarks.js` |
| 7.18 Világvárosok nevezetességei | kész | `landmarks2.js` |
| 7.19 Fővárosok védelme | kész | `city.js` |
| 7.20 Párbaj az ászokkal | kész | `duel.js` |
| 7.21 Városvédelem haverokkal | kész | `front.js`, `city.js` |
| 7.22 Háborús küldetések haverokkal | kész | `front.js`, `careermode.js` |
| 7.23 Városok Blenderben (nevezetességek, házak) | kész | `citypack.js`, `houses.js`, `city_*.py` |
| 7.24 A város a háborúban (rombolás, légiriadó, mutatványok) | kész | `cityfx.js`, `stunts.js`, `swarm.js` |
| 7.25 A párbaj újratöltve (jelenet, portrék, harcstílusok) | kész | `duel.js`, `duelintro.js`, `build_aces.py` |
| 7.26 Légiverseny a városok felett | kész | `airrace.js` |
| 7.27 Blenderes pilóták a sisakválasztókban | kész | `build_pilots.py` |
| 7.28 A 3. világháború barátokkal együtt | kész | `coopwar.js`, `squad.js`, `roomstrike.js` |
