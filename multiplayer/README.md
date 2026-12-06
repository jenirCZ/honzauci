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
