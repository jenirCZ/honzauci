# Honza učí! Multiplayer

Webzdarma obsluhuje web, hry, PHP a MySQL. Prohlížeč vedle toho komunikuje přímo s herním serverem přes Socket.IO. Veřejná adresa serveru používá HTTPS a WSS. Kód serveru běží pod běžným Node.js 24 LTS. Render zajišťuje HTTPS a předává provoz na port z prostředí.

## Spuštění a kontrola

Z adresáře `multiplayer` spusť `npm ci`, `npm test` a `npm start`. Zkouška se otevře na `http://localhost:10000/`. Test otevře 32 klientů v jedné místnosti a dalšího v oddělené místnosti. Ověří také WebSocket, náhradní HTTP polling, synchronizaci pohybu, návrat do místnosti a odmítnutí nepovoleného webového původu.

## Render a Webzdarma

1. V Renderu založ Blueprint z tohoto GitHub repozitáře a vyber větev s kořenovým souborem `render.yaml`. Blueprint žádá jedinou Free webovou službu ve Frankfurtu, bez databáze. Pro ruční vytváření zvol Web Service, adresář `multiplayer`, build `npm ci --omit=dev`, start `npm start`, kontrolu `/healthz` a hodnoty prostředí z Blueprintu.
2. Po nasazení otevři přidělenou adresu HTTPS. Cesta `/healthz` má vrátit `{"ok":true,"protocol":1}`. Na kořenové stránce vytvoř místnost a v druhém okně ji otevři podle kódu. Stavový řádek ukazuje přenos `websocket` nebo `polling`.
3. Na Webzdarma nahraj obsah složky `webzdarma/` do nové složky, například `/multiplayer-test/`. V jejím souboru `config.js` doplň skutečnou HTTPS adresu Renderu bez cesty. Otevři novou stránku přímo z `www.honzauci.cz` a zopakuj zkoušku. Přístup je v Blueprintu povolen pro variantu s www i bez něj. Pokud web posílá CSP, přidej server do `script-src`, jeho HTTPS i WSS adresy do `connect-src` a uprav inline styl zkušební stránky podle pravidel webu.
4. Před hodinou otevři stránku a vytvoř zkušební místnost. Render Free po 15 minutách bez příchozího provozu uspává službu. První požadavek ji znovu nastartuje přibližně za minutu a zkušební klient po tuto dobu kontroluje dostupnost. Restart nebo nové nasazení smaže živé místnosti. Trvalé profily a výsledky mohou zůstat v PHP/MySQL na Webzdarma.

## Napojení vlastní hry

Z vlastního HTML načti `client.js` jako modul a zavolej `await connectMultiplayer(httpsAdresaServeru)`. Funkce vrátí Socket.IO klienta. Nejprve připoj posluchače `connect`, `connect_error`, `disconnect` a `room:state`, potom zavolej `socket.connect()`. Ukázka v `demo.js` obsahuje zpracování obou druhů připojení, obnovu relace po krátkém výpadku, ovládání dotykem a interpolaci poloh.

| Směr | Událost | Data |
| --- | --- | --- |
| Klient → server | `room:enter` | Přidej `game: "arena"` (výchozí) nebo `game: "lobby"` ke každému požadavku.  `{ action: "create" }`, `{ action: "join", code }` nebo `{ action: "resume", code, resumeToken }`. Potvrzení obsahuje `ok`, případně `code`, `id`, `resumeToken` a `field`, nebo `error`. |
| Klient → server | `input` | Dva argumenty `dx, dy`, každý −1, 0 nebo 1. Posílej průběžně přes `socket.volatile.emit`. |
| Klient → server | `player:ready` | Boolean synchronizovaný ve stavu místnosti. |
| Server → klient | `room:state` | `{ tick, players: [{ id, x, y, ready }] }`. Kompletní stav nahrazuje předchozí stav. |
| Klient → server | `room:leave` | Potvrzení `{ ok: true }`. |

Server počítá polohu 60× za sekundu a během pohybu odesílá plný stav místnosti nejvýše 20× za sekundu. Pokud se stav nemění, odesílá ho dvakrát za sekundu. Klient interpoluje mezi přijatými polohami s bufferem 85 ms. Limit je 32 hráčů na místnost, 24 místností a 30 sekund na návrat se soukromým tokenem. Kód místnosti sdílej účastníkům. Relace a výsledky testovací arény jsou pouze v paměti. Server od klienta přijímá směry pohybu a stav připravenosti. Složka serveru obsahuje registr pravidel v `games.mjs`: arénu pro pohyb a lobby pro společnou přípravu. Každá místnost používá jediný registrovaný typ hry. Pro vlastní mapu přidej pravidla vzniku hráče, výpočtu pohybu, kolizí a veřejného stavu. Pro kvízové otázky, předměty, závodní body a podobné události doplň na server konkrétní akce s validací a potvrzením. Kvíz nebo hotový závodní režim se dodává až s pravidly konkrétní hry.

Pro přesun k jinému hostingu stačí Node.js, nastavit `NODE_ENV=production`, `PORT`, `ALLOWED_ORIGINS` a spustit stejný příkaz. Reverzní proxy musí předávat WebSocket upgrade a veřejné TLS. Pak změň adresu ve webovém klientovi.

## Bum Aréna (jmenný prostor `/bum`)

Hra Bum Aréna (web na Webzdarma, např. `https://fyzikasliskou.chytrak.cz/HTML-aplikace/Bomber/`) používá tento server pro živou online hru.
Ostatní hry a události `room:*` ve výchozím jmenném prostoru se nemění.

- **Jediný zdroj živého stavu:** lobby i celou partii (pohyb, bomby, výbuchy, boti, vyřazení, kola) počítá server.
  Pravidla jsou v `bum/game.js` – je to stejný soubor jako v prohlížeči (při změně pravidel ho zkopíruj z `bum-arena/public/game.js`).
  Každá místnost má vlastní instanci pravidel ve `vm` kontextu.
- **Přihlášení:** PHP na Webzdarma vydá token platný 10 minut (`api.php?a=mptoken`, HMAC-SHA256 s tajemstvím `BUM_SECRET`),
  prohlížeč ho pošle v `auth.token`. Funguje pro registrované hráče i hosty bez účtu.
- **Pohyb:** prohlížeč posílá `{t:'in', d, b, x, y}` (směr, počítadlo bomb, vlastní poloha pro okamžitou odezvu).
  Server polohu kontroluje (rychlost, zdi, bomby); při nesouladu pošle `{t:'fix'}`. Vyřazení, bonusy a body počítá jen server.
- **Stav:** `{t:'snap'}` 20× za sekundu, nezměněný stav nejvýš 1× za sekundu, mřížka jen při změně (a každé 2 s).
  Naměřeno: asi 6 kB/s na klienta během živé hry, 30 klientů ≈ 180 kB/s.
- **Výsledek:** na konci zápasu server pošle podepsaný výsledek (`save`), prohlížeče ho předají PHP (`api.php?a=mpresult`),
  které ho ověří, uloží jen jednou a připíše body. Data tak zůstávají na Webzdarma.
- **Místnost:** 4 hráči + diváci, nejvýš 30 lidí; PIN má 4 číslice. Výpadek do 12 s = návrat na své místo, potom za hráče dohraje bot
  (po návratu ovládání dostane zpět). Odchod zakladatele hru neukončí.
- **Proměnné prostředí:** `BUM_SECRET` (aspoň 32 znaků, stejná hodnota jako v `mpconfig.php` vedle `api.php`),
  `ALLOWED_ORIGINS` musí obsahovat doménu hry. Bez `BUM_SECRET` server připojení do `/bum` odmítne a hra jede přes dotazování PHP.
- Testy: `npm test` (mj. 30 klientů v jedné místnosti, WebSocket i polling, kontrola polohy, výpadek a návrat, podpis výsledku, objem dat).

## Zimní výprava Velkou Bíteší (jmenný prostor `/zima`)

- Živý pohyb spoluhráčů ve světě hry (oblast, poloha, směr, vozidlo, gesto) – kód v `zima.mjs`.
- Mise, body a ukládání zůstávají v PHP/MySQL na Webzdarma (`unikovka-vanoce/api.php`).
- Přihlášení: token druhu `ztok` z `api.php?a=mptoken`, podepsaný stejným tajemstvím jako Bum Aréna (`BUM_SECRET`).
- Server kontroluje rychlost (max. 330 px/s) a přesuny (dveře, autobus nejvýš 1× za 1,2 s).
  Hráčům ve stejné oblasti posílá jen změny ~15× za s; celý stav posílá každé 2 s.
- Po výpadku zůstane panáček 10 s stát. Při nedostupnosti serveru hra přejde na dotazování PHP.
- Test: `npm test` (`test/zima.test.mjs` – 30 hráčů, rychlost, oblasti, návrat po výpadku).

## Florbal 3D (jmenný prostor `/florbal`)

Hra Florbal 3D (web na Webzdarma, `https://honzauci.cz/HTML-aplikace/Florbal/`) používá tento server pro online zápas 1 na 1.
Ostatní hry a jmenné prostory se nemění.

- **Jediný zdroj živého stavu:** celý zápas (pohyb hráčů, AI spoluhráčů, míček, zákroky, góly, čas, střídání) počítá server
  souborem `florbal/sim.js` – je to stejný soubor jako `sim.js` ve hře (při změně pravidel ho zkopíruj). Každá místnost má vlastní instanci.
- **Přihlášení:** `api.php?a=mptoken` ve složce hry vydá token druhu `ftok` platný 10 minut (přezdívka, bez účtu), podepsaný `BUM_SECRET`.
- **Vstup:** prohlížeč posílá jen klávesy (`k`: Space, Q, E, R, U) a směr pohybu ve světě (`v`: x, z, sprint) – jen při změně.
  Neznámé klávesy a nečíselné hodnoty server zahodí.
- **Stav:** binární snímek (Int16, ~0,6 kB) 20× za sekundu, nezměněný stav nejvýš 1× za s; události (zvuky, nápisy, góly) zvlášť.
  Prohlížeč vykresluje ostatní hráče 110 ms v minulosti s prolínáním, vlastního hráče podle nejnovějšího snímku.
  Naměřeno: asi 12,7 kB/s na klienta, 30 klientů ≈ 380 kB/s; výpočet zápasu ~0,1 % jádra na místnost.
- **Výsledek:** server podepíše výsledek (druh `fres`), prohlížeč ho předá `api.php?a=result`, které ho ověří a uloží jen jednou.
- **Místnost:** 2 hráči (domácí, hosté) + diváci, nejvýš 30 lidí; PIN má 4 číslice. Prázdný tým hraje AI.
  Výpadek do 30 s = návrat do zápasu (mezitím za tým hraje AI), obnovení stránky vrátí hráče do místnosti.
- Testy: `npm test` (`test/florbal.test.mjs`: 2 hráči a 28 diváků, WebSocket i polling, vstupy, výpadek a návrat, podpis výsledku, objem dat).

## Živé šachy (`/sachy`)

Online partie 1 na 1 (`sachy.mjs`). Server ověřuje tahy, měří čas a podepisuje výsledek; `sachy/engine.js` je kopie `js/engine.js` z webu, po změně pravidel je nutné ji zkopírovat. Přihlášení: token druhu `stok` z PHP, výsledek druh `sres`, tajemství `BUM_SECRET`.

## Lodě (`/lode`)

Online bitvy 1 na 1 (`lode.mjs`). Server zná obě flotily a rozmístění soupeře do konce bitvy neposílá, vyhodnocuje střely, hlídá čas na tah (45 s, pak vystřelí náhodně) a podepisuje výsledek. `lode/pravidla.js` je kopie `js/pravidla.js` z webu, po změně pravidel je nutné ji zkopírovat. Přihlášení: token druhu `ltok` z PHP, výsledek druh `lres`, tajemství `BUM_SECRET`. S každou střelou dostávají hráči zašifrovaný stav (druh `lsea`), ze kterého PHP umí po výpadku serveru v bitvě pokračovat.

## Frontline 1944 (`/front`)

Online taktická střílečka pro až 30 hráčů v místnosti s PINem (`front.mjs`). Server je jediný zdroj stavu zápasu: kola (příprava 6 s, kolo 105 s, nákup 25 s), ekonomika jako v CS, nákup, zdraví a vesty, nálož (položení 3 s, zneškodnění 7 s / 3,5 s se sadou, výbuch za 40 s), zbraně na zemi a skóre. Prohlížeč posílá polohu 20× za s (server hlídá rychlost a hranice mapy) a výstřely; zásah server uzná, jen když paprsek výstřelu míjí cíl v jeho nedávné poloze do ~1 m, a hlídá kadenci, náboje i dostřel nože. Polohy ostatních chodí jako binární snímky (Int16, 9 čísel na hráče) 20× za s a klient je interpoluje se zpožděním ~110 ms. `front/wdata.js` a `front/mapdata.js` jsou kopie `js/wdata.js` a `js/mapdata.js` z webu hry – po změně zbraní nebo mapy je nutné je zkopírovat. Přihlášení: token druhu `frtok` z PHP, výsledek druh `frres`, tajemství `BUM_SECRET`. Když herní server neběží, hra nabídne hru proti botům (živá přestřelka přes PHP není možná).

## FyziQ, hry pro třídu (`/fyziq`)

Šest opakovacích her s otázkami pro web FyziQ. Pravidla, body i vyhodnocení počítá server v `fyziq/hry-jadro.js`. Stejný soubor používá i web (hra nanečisto a záložní spojení), proto se musí měnit na obou místech současně.

- Token: PHP na webu podepíše HMAC-SHA256 druh `fqtok`, platí 10 minut. Tajemství je stejné jako u ostatních her, `BUM_SECRET` v prostředí Renderu.
- Všechny zprávy chodí v události `m`. Učitel: `zaloz`, `ucitel` (návrat do místnosti), `otazky`, `start`, `pauza`, `dal`, `konec`, `znovu`. Žák: `pripoj`, `odp`, `vol`, `cil`, `kup`, `dal`.
- PIN 100000–899999, nejvýš 40 hráčů v místnosti. Když učitel vypadne na 15 s, hra se pozastaví, po 10 minutách se místnost zruší.
- Přezdívky ani výsledky se neukládají, po zrušení místnosti zmizí.
- Test: `test/fyziq.test.mjs`.

## Hradiště (`/hrad`)

Vesnická strategie. Stav světa drží PHP + MySQL na Webzdarma, `hrad.mjs` jen okamžitě doručuje podepsaná oznámení (útok, hlášení, quest, zpráva kmene) a počet připojených. Přihlášení tokenem druhu `htok`, oznámení druhu `hnot` (platí 60 s, každé jen jednou). Bez živého serveru se hra ptá PHP sama.

## Honzův kabinet (`/kabinet`)

Živá hra s třídou (kvíz na projekci, odpovědi z mobilů) pro `https://honzauci.cz/honzuv-kabinet/`. Kód je v `kabinet.mjs`, ostatní jmenné prostory se nemění.

- Hru zakládá PHP a podepíše ji (druh `kbhra`), učitelova stránka ji předá po částech událostí `hra`. Server pak řídí čas, odpovědi, body i pořadí.
- Přihlášení: token z PHP druhu `kbtok` (`h` = učitel, `p` = žák), tajemství `BUM_SECRET`.
- Server posílá `v` (celý pohled učitele nebo žáka) jen při změně, `stav` (podepsaný průběžný stav, druh `kbstav`) po každé otázce. PHP ho uloží a na konci z něj vytvoří výsledky.
- Výpadek serveru: učitelova stránka po 12 s převede hru zpět na PHP a pokračuje od poslední vyhodnocené otázky. Po restartu serveru se hra obnoví z PHP.
- Nejvýš 150 hráčů ve hře. Bez učitele se automatický průběh po 15 s pozastaví, po 20 minutách se hra zruší.
- Pravidla bodování a porovnání odpovědí jsou stejná jako v `live.php`, měň je na obou místech současně.
- Test: `test/kabinet.test.mjs`.
## Fronta 44 (`/fronta44`)

Online bitvy až pro 30 hráčů pro `https://honzauci.cz/HTML-aplikace/Fronta44/`. Ostatní jmenné prostory se nemění.

- `fronta44.mjs`: vstup hráčů, kontrola tokenu z PHP (druh `f44tok`, tajemství `BUM_SECRET`), ochrana proti zahlcení, podpis výsledku (`f44res`).
- `fronta44/svet.mjs`: samostatné vlákno s bitvami. Spustí se s první místností a po dvaceti minutách bez místnosti skončí, ostatní hry tedy nezdržuje.
- `fronta44/sim.mjs`: herní jádro sestavené ze zdrojů hry (skript `sestavit.mjs` u hry), stejné počítá pohyb i v prohlížeči. Neupravovat ručně.
- Klient posílá povely, server z nich počítá pohyb, střelbu, skóre i boty. Zásah se ověřuje podle toho, co střelec viděl, nejvýš 450 ms zpětně.
- Posílají se jen změny, 30× za vteřinu, nad 10 hráčů 15×. Když server nestíhá, sám na čas zpomalí rozesílání.
- Test: `test/fronta44.test.mjs`.

## Čekaná (`/cekana`)

Společné hony pro aplikaci Čekaná (devět střeleckých disciplín ve 3D, web `HTML-aplikace/Cekana`). Kód je v `cekana.mjs`, pravidla a body ve složce `cekana/`. Ta je kopií složky `core/` z webu, po změně pravidel ji zkopíruj znovu. Ostatní jmenné prostory se nemění.

- Přihlášení: `api.php?a=token` vydá token druhu `cktok` na 10 minut (jen přezdívka, bez účtu), tajemství `BUM_SECRET`. Klient posílá i `ver`, starší verze aplikace dostane výzvu k novému otevření.
- Svět vzniká ze semínka a běží po krocích 16 ms. Telefon ho počítá hned a posílá jen rány, nabití a občasné „hraju dál“, server stejný svět přehraje, zásahy ověří a spočítá body.
- Vstup: `m` (`zaloz`, `vstup`, `hra`, `start`, `in`, `zver`, `odejdi`), `solo`, `soloin`, `solokonec`, `hony`, `cas`. Výstup: `v` (místnost při změně), `s` (jen změněné body), `mam` (záznam ran po návratu), `uloz` (podepsaný výsledek druhu `ckres`, ukládá ho PHP).
- Číslo honu 1000–8999, nejvýš 30 střelců. Čísla od 9000 patří záložnímu spojení přes PHP.
- Výpadek: kdo ztratí signál, vrátí se do 25 s do rozehrané leče a doposílá chybějící rány.
- Testy: `test/cekana.test.mjs`, `test/cekana-jadro.test.mjs`, zkušební střelci `test/cekana-boti.mjs`.
