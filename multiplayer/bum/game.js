/* Bum Aréna – herní logika (běží v prohlížeči; online hru simuluje zakladatel hry) */
(function(){
'use strict';
let W=15,H=13,SIZE='stredni';const EMPTY=0,WALL=1,CRATE=2;
/* velikost arény: mapy jsou navržené pro 15×13 a při jiné velikosti se zmenší/zvětší
   vyjmutím nebo zopakováním prostředních řádků a sloupců (po dvou, aby zůstal vzor sloupů) */
const SIZES={mala:[11,9],stredni:[15,13],velka:[21,17]};
const FLAME_T=0.6,BASE_SPEED=3.4,SPEED_STEP=0.5,KICK_STEP=0.22; // KICK_STEP = s na 1 políčko kopnuté bomby
const SPAWNS=[[1,1],[W-2,H-2],[W-2,1],[1,H-2]];
function setSize(k){if(!SIZES[k])k='stredni';SIZE=k;[W,H]=SIZES[k];SPAWNS[0]=[1,1];SPAWNS[1]=[W-2,H-2];SPAWNS[2]=[W-2,1];SPAWNS[3]=[1,H-2]}
function resizeAxis(list,target){const n=list.length,d=target-n;if(!d)return list.slice();const mid=n>>1,out=list.slice();
 if(d<0){out.splice(mid+d/2,-d);return out}
 const pair=list.slice(mid-1,mid+1),ins=[];for(let i=0;i<d/2;i++)ins.push(...pair);out.splice(mid-1,0,...ins);return out}
function resizeRows(rows){return resizeAxis(rows,H).map(r=>resizeAxis(r.split(''),W).join(''))}
const DIRS=[[-1,0,1,2],[1,0,2,1],[0,-1,4,8],[0,1,8,4]];
const DIRV={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]};
const OPP={left:'right',right:'left',up:'down',down:'up'};

/* mapy: # zeď, - vždy volno, + možná bedna */
const MAPS={
 klasika:{name:'Klasika',desc:'Pravidelná mřížka sloupů. Ideální na začátek.',rows:[
 '###############','#--+++++++++--#','#-#+#+#+#+#+#-#','#+++++++++++++#','#+#+#+#+#+#+#+#','#+++++++++++++#','#+#+#+#+#+#+#+#','#+++++++++++++#','#+#+#+#+#+#+#+#','#+++++++++++++#','#-#+#+#+#+#+#-#','#--+++++++++--#','###############']},
 labyrint:{name:'Labyrint',desc:'Úzké chodby a slepé uličky. Snadno se zavřeš vlastní bombou!',rows:[
 '###############','#--++++#++++--#','#-#+##+#+##+#-#','#+++#+++++#+++#','#+#+#+###+#+#+#','#++++++#++++++#','##+##+++++##+##','#++++++#++++++#','#+#+#+###+#+#+#','#+++#+++++#+++#','#-#+##+#+##+#-#','#--++++#++++--#','###############']},
 pevnost:{name:'Pevnost',desc:'Uprostřed hradby se třemi vchody. Kdo ovládne střed?',rows:[
 '###############','#--+++++++++--#','#-#+#+#+#+#+#-#','#+++#######+++#','#+#+#+++++#+#+#','#+++#+++++#+++#','#+#+++#+#+++#+#','#+++#+++++#+++#','#+#+#+++++#+#+#','#+++###+###+++#','#-#+#+#+#+#+#-#','#--+++++++++--#','###############']},
 ostrovy:{name:'Ostrovy',desc:'Shluky skal a otevřené plochy. Málo úkrytů.',rows:[
 '###############','#--+++++++++--#','#-##+++#+++##-#','#+#+++++++++#+#','#+++##+++##+++#','#+++#+++++#+++#','#+++++###+++++#','#+++#+++++#+++#','#+++##+++##+++#','#+#+++++++++#+#','#-##+++#+++##-#','#--+++++++++--#','###############']},
 pole:{name:'Otevřené pole',desc:'Skoro žádné sloupy. Plameny letí daleko, nikde se neschováš.',rows:[
 '###############','#--+++++++++--#','#-+++++#+++++-#','#+++#+++++#+++#','#++++++#++++++#','#+++#+++++#+++#','#+#+++#+#+++#+#','#+++#+++++#+++#','#++++++#++++++#','#+++#+++++#+++#','#-+++++#+++++-#','#--+++++++++--#','###############']},
 mozaika:{name:'Mozaika',desc:'Rozbitý vzor zdí, cesty se kroutí a lámou.',rows:[
 '###############','#--+++#+#+++--#','#-#+#+#+#+#+#-#','#+++#+++++#+++#','#+#++#+++#++#+#','##+#+++#+++#+##','#++++#+++#++++#','##+#+++#+++#+##','#+#++#+++#++#+#','#+++#+++++#+++#','#-#+#+#+#+#+#-#','#--+++#+#+++--#','###############']},
 hradby:{name:'Hradby',desc:'Dvě dlouhé hradby dělí arénu na tři pásy. Průchody jsou úzké.',rows:[
 '###############','#--+++++++++--#','#-#+#+#+#+#+#-#','#+++++++++++++#','##+####+####+##','#+++++#+#+++++#','#+#+#+++++#+#+#','#+++++#+#+++++#','##+####+####+##','#+++++++++++++#','#-#+#+#+#+#+#-#','#--+++++++++--#','###############']},
 diamant:{name:'Diamant',desc:'Kosočtverec zdí uprostřed. Dovnitř se dá jen z boků.',rows:[
 '###############','#--+++++++++--#','#-#+#+#+#+#+#-#','#+++++++++++++#','#+#+++#+#+++#+#','#++++#+++#++++#','#+#+++++++++#+#','#++++#+++#++++#','#+#+++#+#+++#+#','#+++++++++++++#','#-#+#+#+#+#+#-#','#--+++++++++--#','###############']},
 komnaty:{name:'Komnaty',desc:'Čtyři komnaty spojené dveřmi. Kdo hlídá dveře, vyhrává.',rows:[
 '###############','#--++++#++++--#','#-#+#++#++#+#-#','#++++++#++++++#','#+#+#+++++#+#+#','#++++++#++++++#','###+#######+###','#++++++#++++++#','#+#+#+++++#+#+#','#++++++#++++++#','#-#+#++#++#+#-#','#--++++#++++--#','###############']},
 sloupy:{name:'Sloupořadí',desc:'Řady trojitých sloupů. Dlouhé chodby, rychlé souboje.',rows:[
 '###############','#--+++++++++--#','#-#+#+#+#+#+#-#','#+++++++++++++#','#+###+###+###+#','#+++++++++++++#','#+#+#+#+#+#+#+#','#+++++++++++++#','#+###+###+###+#','#+++++++++++++#','#-#+#+#+#+#+#-#','#--+++++++++--#','###############']},
 kanaly:{name:'Kanály',desc:'Svislé kanály, do kterých se vchází jen shora a zdola.',rows:[
 '###############','#--+++++++++--#','#-#+#+#+#+#+#-#','#+#+#+++++#+#+#','#+#+#+#+#+#+#+#','#+#+++#+#+++#+#','#+#+#+#+#+#+#+#','#+#+++#+#+++#+#','#+#+#+#+#+#+#+#','#+#+#+++++#+#+#','#-#+#+#+#+#+#-#','#--+++++++++--#','###############']},
 kruh:{name:'Kruh',desc:'Kruhová chodba kolem středu. Honička dokola!',rows:[
 '###############','#--+++++++++--#','#-###+++++###-#','#+#+++###+++#+#','#+#+#+++++#+#+#','#+++#+#+#+#+++#','#+++++++++++++#','#+++#+#+#+#+++#','#+#+#+++++#+#+#','#+#+++###+++#+#','#-###+++++###-#','#--+++++++++--#','###############']},
 cikcak:{name:'Cikcak',desc:'Zdvojené sloupy v řadách. Plameny se lámou a chodby kličkují.',rows:[
 '###############','#--+++++++++--#','#-##+##+##+##-#','#+++++++++++++#','#+#+##+#+##+#+#','#+++++++++++++#','#+##+##+##+##+#','#+++++++++++++#','#+#+##+#+##+#+#','#+++++++++++++#','#-##+##+##+##-#','#--+++++++++--#','###############']},
 chaos:{name:'Chaos',desc:'Náhodně rozházené zdi. Každé kolo jiná mapa.',rows:null}};

const THEMES={
 leto:{name:'Letní louka',icon:'☀️',kind:'meadow',bg:'#0f1d0b',floor:['#7cc451','#74ba4a'],speck:['#94d867','#5c9a38','#a8e27a'],wtop:'#d8cfb8',wfront:'#9a907a',btop:'#b9ae94',bfront:'#7c7360',crate:'#c98d4a',crateDark:'#6a421b',metal:'#8f949c'},
 zima:{name:'Zimní krajina',icon:'❄️',kind:'snow',bg:'#0c1420',floor:['#eef4fa','#e4edf6'],speck:['#ffffff','#c7d6e6','#dbe7f3'],wtop:'#8e98a6',wfront:'#5c6675',btop:'#7a8492',bfront:'#4b5462',crate:'#9c6e44',crateDark:'#55361b',metal:'#a2aebc'},
 poust:{name:'Poušť',icon:'🏜️',kind:'desert',bg:'#1e140a',floor:['#e3c48a','#dcbb7f'],speck:['#f0d6a2','#c9a467','#b8925a'],wtop:'#d19a5e',wfront:'#9a6a3c',btop:'#b9844f',bfront:'#80552f',crate:'#a7743f',crateDark:'#583718',metal:'#9a8f80'},
 les:{name:'Les',icon:'🌲',kind:'forest',bg:'#0b120a',floor:['#4b5d33','#44562e'],speck:['#5b7040','#2f3d20','#6a5532'],wtop:'#7d8a74',wfront:'#4a5545',btop:'#66725f',bfront:'#3a4337',crate:'#9a6a36',crateDark:'#4d3214',metal:'#7b7a6c'},
 sopka:{name:'Lávový svět',icon:'🌋',kind:'lava',bg:'#0d0706',floor:['#3b312e','#342b28'],speck:['#4c403c','#1e1716','#5a2a14'],wtop:'#5a4d47',wfront:'#2b2321',btop:'#463b37',bfront:'#1e1817',crate:'#7d5233',crateDark:'#33200f',metal:'#5c5552'},
 hrad:{name:'Kamenný hrad',icon:'🏰',kind:'stone',bg:'#15120e',floor:['#6e675b','#655e52'],speck:['#857d70','#4a443b','#9a9284'],wtop:'#9d978d',wfront:'#5f5b55',btop:'#79746b',bfront:'#46423d',crate:'#b07a43',crateDark:'#5a3518',metal:'#8a8f98'},
 led:{name:'Ledová jeskyně',icon:'🧊',kind:'ice',bg:'#071822',floor:['#b8dcec','#a9d1e4'],speck:['#ffffff','#8dbcd4','#d8f0fa'],wtop:'#e4f7fe',wfront:'#7fb6d0',btop:'#c0e2f0',bfront:'#5a92ad',crate:'#a77a4c',crateDark:'#5c3d20',metal:'#a8bccb'},
 dzungle:{name:'Džungle',icon:'🌴',kind:'jungle',bg:'#0a1408',floor:['#557f38','#4d7632'],speck:['#6b9a48','#365a22','#7da657'],wtop:'#8e9884',wfront:'#525b4b',btop:'#737d6a',bfront:'#3d453a',crate:'#b8843f',crateDark:'#5e3c16',metal:'#7c7a6c'},
 more:{name:'Pod mořem',icon:'🐠',kind:'sea',bg:'#04131f',floor:['#cbbf98','#c2b68e'],speck:['#e8d9b0','#a8996e','#9fd0d6'],wtop:'#4f9e9a',wfront:'#2c6461',btop:'#3f827f',bfront:'#22504e',crate:'#8f6a45',crateDark:'#4a3320',metal:'#8fa6a8'},
 vesmir:{name:'Vesmírná stanice',icon:'🚀',kind:'space',bg:'#05060d',floor:['#2b3142','#262b3b'],speck:['#3a4258','#1b1f2b','#4a5370'],wtop:'#8b95ab',wfront:'#4b5368',btop:'#6c7589',bfront:'#363c4d',crate:'#5c6b85',crateDark:'#2a3242',metal:'#a9b6c9'},
 cukr:{name:'Sladké království',icon:'🍭',kind:'candy',bg:'#1e0d1a',floor:['#ffd6e8','#ffcce2'],speck:['#ffffff','#ff9cc8','#b5e6ff'],wtop:'#ff8fbf',wfront:'#c75b8d',btop:'#b98cff',bfront:'#7a55c2',crate:'#f3c27a',crateDark:'#b07a3a',metal:'#e0e0f0'}};

const PU_DEF={
 bomb:{name:'Bomba navíc',desc:'+1 bomba najednou',col:'#3d56c4',w:28},
 flame:{name:'Plamen',desc:'+1 dosah výbuchu',col:'#d4501a',w:28},
 speed:{name:'Rychlost',desc:'běháš rychleji',col:'#c9a010',w:16},
 kick:{name:'Bota',desc:'kopni do bomby a odjede',col:'#2a9a5e',w:12},
 shield:{name:'Štít',desc:'přežiješ jeden zásah',col:'#2588be',w:8},
 maxflame:{name:'Zlatý plamen',desc:'maximální dosah',col:'#d99a00',w:3},
 skull:{name:'Lebka',desc:'prokletí na 10 s',col:'#6a2c88',w:5}};
const PU_KEYS=Object.keys(PU_DEF);
const CURSES=[{id:'slow',name:'Zpomalení!'},{id:'reverse',name:'Obrácené ovládání!'},{id:'nobomb',name:'Nemůžeš pokládat bomby!'},{id:'autobomb',name:'Bomby padají samy!'}];
const DIFFS=[{name:'Snadná',aggr:0.3,pu:0.5,safe:4,factor:0.3},{name:'Normální',aggr:0.65,pu:0.85,safe:6,factor:0.6},{name:'Těžká',aggr:0.95,pu:1,safe:8,factor:1}];
const SKINS=[
 {name:'Robo',c:'#3fd97f',d:'#167a43',l:'#c4f8da',acc:'antenna'},
 {name:'Blesk',c:'#4aa2ff',d:'#1a4fa6',l:'#cfe6ff',acc:'mohawk'},
 {name:'Růženka',c:'#ff6aad',d:'#a32763',l:'#ffd3e6',acc:'bow'},
 {name:'Kšiltík',c:'#ffc93a',d:'#a8740a',l:'#fff1c4',acc:'cap'},
 {name:'Čertík',c:'#ff4d3d',d:'#8f1a12',l:'#ffd0c9',acc:'horns'},
 {name:'Andílek',c:'#e9eef7',d:'#8792a8',l:'#ffffff',acc:'halo'},
 {name:'Kocour',c:'#a970ff',d:'#55259e',l:'#e6d6ff',acc:'ears'},
 {name:'Král',c:'#ff9a2e',d:'#a5500a',l:'#ffe2bf',acc:'crown'}];
const BOT_NAMES=['Bot Alfa','Bot Beta','Bot Gama','Bot Delta'];

const OPTS={
 map:{label:'Mapa',opts:[...Object.keys(MAPS).map(k=>[MAPS[k].name,k]),['Náhodná','random']]},
 theme:{label:'Motiv',opts:[...Object.keys(THEMES).map(k=>[THEMES[k].name,k]),['Náhodný','random']]},
 size:{label:'Velikost mapy',opts:[['Malá','mala'],['Střední','stredni'],['Velká','velka']]},
 density:{label:'Množství beden',opts:[['Málo',0.5],['Normálně',0.72],['Hodně',0.88]]},
 wins:{label:'Kola k vítězství',opts:[['1',1],['2',2],['3',3],['5',5]]},
 time:{label:'Délka kola',opts:[['1:30',90],['2:30',150],['4:00',240],['bez limitu',0]]},
 sudden:{label:'Náhlá smrt na konci',opts:[['Ano',true],['Ne',false]]},
 fuse:{label:'Rozbuška',opts:[['Pomalá',3.2],['Normální',2.6],['Rychlá',2.0]]},
 startBombs:{label:'Bomby na startu',opts:[['1',1],['2',2],['3',3]]},
 startFlame:{label:'Plamen na startu',opts:[['1',1],['2',2],['3',3]]},
 diff:{label:'Obtížnost botů',opts:DIFFS.map((d,i)=>[d.name,i])},
 puRate:{label:'Kolik bonusů padá z beden',opts:[['Málo',0.2],['Normálně',0.36],['Hodně',0.55]]}};
const DEFAULTS={map:'klasika',theme:'hrad',size:'stredni',density:0.72,wins:3,time:150,sudden:true,fuse:2.6,startBombs:1,startFlame:2,diff:1,puRate:0.36,pu:Object.fromEntries(PU_KEYS.map(k=>[k,true]))};
function sanitize(s){const o=JSON.parse(JSON.stringify(DEFAULTS));if(!s||typeof s!=='object')return o;
 for(const k in OPTS)if(OPTS[k].opts.some(x=>x[1]===s[k]))o[k]=s[k];
 if(s.pu&&typeof s.pu==='object')for(const k of PU_KEYS)if(typeof s.pu[k]==='boolean')o.pu[k]=s.pu[k];
 return o}

const idx=(c,r)=>r*W+c;
const pick=a=>a[(Math.random()*a.length)|0];

/* ---------- generování mapy ---------- */
/* po změně velikosti může vzniknout odříznutá oblast: prorazíme nejkratší cestu vnitřními zdmi */
function repairConnect(wall){for(let guard=0;guard<40;guard++){
 const seen=new Uint8Array(W*H),q=[idx(1,1)];seen[q[0]]=1;
 while(q.length){const k=q.pop(),c=k%W,r=(k/W)|0;for(const[dx,dy]of DIRS){const nk=idx(c+dx,r+dy);if(!seen[nk]&&!wall[nk]){seen[nk]=1;q.push(nk)}}}
 let start=-1;for(let k=0;k<W*H;k++)if(!wall[k]&&!seen[k]){start=k;break}
 if(start<0)return;
 const prev=new Int32Array(W*H).fill(-1),vis=new Uint8Array(W*H),bq=[start];vis[start]=1;let hit=-1;
 while(bq.length&&hit<0){const k=bq.shift(),c=k%W,r=(k/W)|0;for(const[dx,dy]of DIRS){const nc=c+dx,nr=r+dy;if(nc<1||nr<1||nc>W-2||nr>H-2)continue;const nk=idx(nc,nr);if(vis[nk])continue;vis[nk]=1;prev[nk]=k;if(seen[nk]){hit=nk;break}bq.push(nk)}}
 if(hit<0)return;for(let k=prev[hit];k!==start&&k>=0;k=prev[k])wall[k]=0}}
function layoutFromRows(rows){rows=resizeRows(rows);const wall=new Uint8Array(W*H),free=new Uint8Array(W*H);
 for(let r=0;r<H;r++)for(let c=0;c<W;c++){const ch=rows[r][c];if(ch==='#')wall[idx(c,r)]=1;else if(ch==='-')free[idx(c,r)]=1}
 if(SIZE!=='stredni')repairConnect(wall);
 return{wall,free}}
const nearSpawn=(c,r)=>SPAWNS.some(([sc,sr])=>Math.abs(sc-c)+Math.abs(sr-r)<=2);
function connected(wall){let total=0;for(let k=0;k<W*H;k++)if(!wall[k])total++;
 const seen=new Uint8Array(W*H),q=[idx(1,1)];seen[q[0]]=1;let n=0;
 while(q.length){const k=q.pop();n++;const c=k%W,r=(k/W)|0;for(const[dx,dy]of DIRS){const nk=idx(c+dx,r+dy);if(!seen[nk]&&!wall[nk]){seen[nk]=1;q.push(nk)}}}
 return n===total}
function chaosLayout(){
 for(let t=0;t<80;t++){const L=layoutFromRows(MAPS.klasika.rows);let added=0,guard=0;
  const want=Math.round(18*W*H/195);while(added<want&&guard++<500){const c=1+((Math.random()*(W-2))|0),r=1+((Math.random()*(H-2))|0),k=idx(c,r);if(nearSpawn(c,r)||L.wall[k])continue;L.wall[k]=1;added++}
  if(connected(L.wall))return L}
 return layoutFromRows(MAPS.klasika.rows)}
function buildGrid(mapId,density){
 const L=mapId==='chaos'?chaosLayout():layoutFromRows(MAPS[mapId].rows),g=new Uint8Array(W*H);
 for(let k=0;k<W*H;k++){if(L.wall[k])g[k]=WALL;else if(!L.free[k]&&Math.random()<density)g[k]=CRATE}
 for(const[c,r]of SPAWNS)for(const[dc,dr]of[[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const k=idx(c+dc,r+dr);if(g[k]===CRATE)g[k]=EMPTY}
 return g}

/* ---------- zápas a kolo ---------- */
// players: [{slot,ctrl:'human'|'bot',nick,skin,userId}]
function createMatch(settings,players){
 return{settings:sanitize(settings),players:players.map(p=>({...p})),wins:[0,0,0,0],round:0,maps:[],
  stats:[0,1,2,3].map(()=>({kills:0,deaths:0,suicides:0})),started:Date.now()}}
function makePlayer(M,meta){const[c,r]=SPAWNS[meta.slot],s=M.settings;
 return{slot:meta.slot,ctrl:meta.ctrl,nick:meta.nick,skin:meta.skin,userId:meta.userId||null,x:c+.5,y:r+.5,alive:true,speed:BASE_SPEED,bombs:s.startBombs,active:0,flame:s.startFlame,
  kick:false,shield:false,inv:0,curse:null,dir:{x:0,y:1},walkT:0,moving:false,deathT:0,input:{dir:null,bomb:false},ai:{tgt:null,stuck:0,wait:0.2+Math.random()*0.3}}}
function newRound(M){
 M.round++;const s=M.settings;setSize(s.size);
 const mapId=s.map==='random'?pick(Object.keys(MAPS)):s.map,themeId=s.theme==='random'?pick(Object.keys(THEMES)):s.theme;
 M.maps.push(MAPS[mapId].name);
 return{grid:buildGrid(mapId,s.density),pl:M.players.map(p=>makePlayer(M,p)),bombs:[],flames:new Map(),pu:[],time:0,intro:1.9,ending:0,sd:null,
  over:false,winner:-1,events:[],nextId:1,round:M.round,mapId,themeId,mapName:MAPS[mapId].name,settings:s,fuse:s.fuse,stats:M.stats,rs:[0,1,2,3].map(()=>({kills:0,bombs:0,crates:0,picks:0}))}}
function finishRound(M,G){if(G.winner>=0)M.wins[G.winner]++;const champ=G.winner>=0&&M.wins[G.winner]>=M.settings.wins;
 return{winner:G.winner,champ,wins:M.wins.slice(),round:G.round,time:Math.round(G.time),mapName:G.mapName,
  stats:G.pl.map(p=>({slot:p.slot,nick:p.nick,skin:p.skin,bot:p.ctrl==='bot',alive:p.alive,...G.rs[p.slot],totalKills:M.stats[p.slot].kills}))}}
const PLACE_PTS=[10,6,3,1];
function matchResults(M,factor){
 const list=M.players.map(p=>({slot:p.slot,nick:p.nick,skin:p.skin,userId:p.userId,bot:p.ctrl==='bot',rounds:M.wins[p.slot],...M.stats[p.slot]}));
 list.sort((a,b)=>b.rounds-a.rounds||b.kills-a.kills||a.deaths-b.deaths);
 list.forEach((p,i)=>{p.place=i&&list[i-1].rounds===p.rounds&&list[i-1].kills===p.kills?list[i-1].place:i+1;
  p.points=p.bot?0:Math.round(((PLACE_PTS[p.place-1]||0)+p.kills*2)*factor)});
 return list}

/* ---------- pomocné ---------- */
const bombAt=(G,c,r)=>G.bombs.find(b=>b.c===c&&b.r===r);
const puAt=(G,c,r)=>G.pu.find(u=>u.c===c&&u.r===r&&u.hide<=0);
const cellOf=p=>[Math.floor(p.x),Math.floor(p.y)];
const effSpeed=p=>p.speed*(p.curse&&p.curse.id==='slow'?0.5:1);
function cellBlocked(G,c,r,p){if(c<0||r<0||c>=W||r>=H)return true;if(G.grid[idx(c,r)]!==EMPTY)return true;const b=bombAt(G,c,r);return!!(b&&!(p&&b.pass.has(p.slot)))}

/* ---------- pohyb ---------- */
function movePlayer(G,p,dx,dy,d){
 const ax=dx!==0,s=ax?dx:dy;let pos=ax?p.x:p.y,lat=ax?p.y:p.x;
 const blk=(a,l)=>ax?cellBlocked(G,a,l,p):cellBlocked(G,l,a,p);
 const cur=Math.floor(pos);let lane=Math.floor(lat),off=lane+.5-lat;
 if(blk(cur+s,lane)&&Math.abs(off)>0.22){const alt=lane-Math.sign(off);if(!blk(cur+s,alt)&&!blk(cur,alt)){lane=alt;off=lane+.5-lat}}
 if(Math.abs(off)>1e-4){const st=Math.min(Math.abs(off),d);lat+=Math.sign(off)*st;d-=st}
 if(d>0){let np=pos+s*d;const center=cur+.5;
  if(blk(cur+s,lane)){
   if(p.kick&&(s>0?pos>=center-0.06:pos<=center+0.06)){const b=ax?bombAt(G,cur+s,lane):bombAt(G,lane,cur+s);if(b&&!b.mv&&!b.pass.has(p.slot)){b.mv=[ax?s:0,ax?0:s];b.mt=0;b.pass.clear();G.events.push({e:'kick',c:b.c,r:b.r,dx:b.mv[0],dy:b.mv[1],s:p.slot})}}
   np=s>0?Math.min(np,Math.max(pos,center)):Math.max(np,Math.min(pos,center))}
  pos=np}
 if(ax){p.x=pos;p.y=lat}else{p.y=pos;p.x=lat}}
function placeBomb(G,p){
 if(p.curse&&p.curse.id==='nobomb')return false;
 const[c,r]=cellOf(p);if(p.active>=p.bombs||bombAt(G,c,r)||G.grid[idx(c,r)]!==EMPTY)return false;
 const b={id:G.nextId++,c,r,t:G.fuse,range:p.flame,owner:p.slot,pass:new Set(),mv:null,mt:0};
 for(const q of G.pl)if(q.alive){const[qc,qr]=cellOf(q);if(qc===c&&qr===r)b.pass.add(q.slot)}
 G.bombs.push(b);p.active++;G.rs[p.slot].bombs++;G.events.push({e:'place',c,r,s:p.slot});return true}

/* ---------- výbuchy ---------- */
function addFlame(G,k,bits,owner){const f=G.flames.get(k);if(f){f.bits|=bits;f.t=FLAME_T;f.owner=owner}else G.flames.set(k,{bits,t:FLAME_T,owner})}
function rollPU(G){const pool=PU_KEYS.filter(k=>G.settings.pu[k]);if(!pool.length)return null;let n=Math.random()*pool.reduce((a,k)=>a+PU_DEF[k].w,0);for(const k of pool){if((n-=PU_DEF[k].w)<0)return k}return pool[0]}
function explode(G,b){
 if(b.dead)return;b.dead=true;G.bombs.splice(G.bombs.indexOf(b),1);const o=G.pl.find(p=>p.slot===b.owner);if(o)o.active--;
 const ck=idx(b.c,b.r);let cbits=0;const cells=[[b.c,b.r]];
 for(const[dx,dy,fw,bk]of DIRS){let prev=-1;
  for(let i=1;i<=b.range;i++){const c=b.c+dx*i,r=b.r+dy*i,k=idx(c,r),t=G.grid[k];
   if(t===WALL)break;if(i===1)cbits|=fw;else addFlame(G,prev,fw,b.owner);addFlame(G,k,bk,b.owner);prev=k;cells.push([c,r]);
   if(t===CRATE){G.grid[k]=EMPTY;if(G.rs[b.owner])G.rs[b.owner].crates++;G.events.push({e:'crate',c,r});
    if(Math.random()<G.settings.puRate){const ty=rollPU(G);if(ty)G.pu.push({c,r,type:ty,hide:0.65})}break}
   if(bombAt(G,c,r)||puAt(G,c,r))break}}
 addFlame(G,ck,cbits|16,b.owner);
 G.events.push({e:'boom',c:b.c,r:b.r,cells})}

/* ---------- AI ---------- */
function blastCells(G,c,r,range){const out=[idx(c,r)];for(const[dx,dy]of DIRS){for(let i=1;i<=range;i++){const k=idx(c+dx*i,r+dy*i),t=G.grid[k];if(t===WALL)break;out.push(k);if(t===CRATE)break}}return out}
function computeDanger(G,extra){
 const bs=G.bombs.map(b=>({c:b.c,r:b.r,t:b.t,range:b.range}));if(extra)bs.push(extra);
 const cells=bs.map(b=>blastCells(G,b.c,b.r,b.range));
 for(let it=0;it<3;it++)for(let i=0;i<bs.length;i++)for(let j=0;j<bs.length;j++)if(i!==j&&bs[i].t<bs[j].t&&cells[i].includes(idx(bs[j].c,bs[j].r)))bs[j].t=bs[i].t;
 const dz=new Float32Array(W*H).fill(Infinity);bs.forEach((b,i)=>{for(const k of cells[i])if(b.t<dz[k])dz[k]=b.t});
 for(const k of G.flames.keys())dz[k]=0;return dz}
function bfs(G,p,sc,sr,dz){
 const dist=new Int16Array(W*H).fill(-1),prev=new Int16Array(W*H).fill(-1),order=[],s=idx(sc,sr),sp=effSpeed(p);dist[s]=0;const q=[s];
 while(q.length){const k=q.shift();order.push(k);const c=k%W,r=(k/W)|0;
  for(const[dx,dy]of DIRS){const nc=c+dx,nr=r+dy,nk=idx(nc,nr);
   if(dist[nk]>=0||G.grid[nk]!==EMPTY||bombAt(G,nc,nr)||G.flames.has(nk))continue;
   const at=(dist[k]+1)/sp,t=dz[nk];if(t<Infinity&&t-0.45<at+0.35&&t+0.8>at)continue;
   dist[nk]=dist[k]+1;prev[nk]=k;q.push(nk)}}
 return{dist,prev,order,s}}
function firstStep(B,k){if(k===B.s)return[k%W,(k/W)|0];while(B.prev[k]!==B.s&&B.prev[k]>=0)k=B.prev[k];return[k%W,(k/W)|0]}
function bombValue(G,c,r,p,dz){let v=0;for(const k of blastCells(G,c,r,p.flame)){if(G.grid[k]===CRATE&&dz[k]===Infinity)v+=1;for(const q of G.pl)if(q!==p&&q.alive){const[qc,qr]=cellOf(q);if(idx(qc,qr)===k)v+=3}}return v}
function canEscape(G,p,c,r,D){const dz2=computeDanger(G,{c,r,t:G.fuse,range:p.flame}),B2=bfs(G,p,c,r,dz2);return B2.order.some(k=>dz2[k]===Infinity&&B2.dist[k]<=D.safe)}
function botDecide(G,p){
 const ai=p.ai,D=DIFFS[G.settings.diff],[c,r]=cellOf(p),here=idx(c,r),dz=computeDanger(G,null),B=bfs(G,p,c,r,dz);
 if(dz[here]<Infinity){let k=B.order.find(k=>dz[k]===Infinity);if(k===undefined){let best=-1;for(const o of B.order)if(best<0||dz[o]>dz[best])best=o;k=best}ai.tgt=firstStep(B,k);return}
 if(p.active<p.bombs&&!bombAt(G,c,r)&&!(p.curse&&p.curse.id==='nobomb')){const v=bombValue(G,c,r,p,dz);
  if(v>0&&Math.random()<D.aggr){const dz2=computeDanger(G,{c,r,t:G.fuse,range:p.flame}),B2=bfs(G,p,c,r,dz2);const k=B2.order.find(k=>dz2[k]===Infinity&&B2.dist[k]<=D.safe);
   if(k!==undefined){placeBomb(G,p);ai.tgt=firstStep(B2,k);return}}}
 let best=here,bs=-Infinity;const enemies=G.pl.filter(q=>q!==p&&q.alive);
 for(const k of B.order){if(dz[k]<Infinity)continue;const kc=k%W,kr=(k/W)|0;let s=-B.dist[k]*0.55+Math.random()*0.4;
  const u=puAt(G,kc,kr);if(u){if(u.type==='skull')s-=6;else if(Math.random()<D.pu)s+=9}
  if(p.active<p.bombs){const v=bombValue(G,kc,kr,p,dz);if(v>0&&canEscape(G,p,kc,kr,D))s+=Math.min(v,4)*2.2}
  let md=99;for(const q of enemies){const[qc,qr]=cellOf(q);md=Math.min(md,Math.abs(qc-kc)+Math.abs(qr-kr))}s-=md*0.12;
  if(s>bs){bs=s;best=k}}
 if(best===here){ai.wait=0.15+Math.random()*0.25;return}ai.tgt=firstStep(B,best)}
function botUpdate(G,p,dt){const ai=p.ai;
 if(ai.wait>0){ai.wait-=dt;p.moving=false;return}
 if(!ai.tgt){botDecide(G,p);if(!ai.tgt){p.moving=false;return}}
 const tx=ai.tgt[0]+.5,ty=ai.tgt[1]+.5,ddx=tx-p.x,ddy=ty-p.y,dist=Math.abs(ddx)+Math.abs(ddy);
 if(dist<0.02){p.x=tx;p.y=ty;ai.tgt=null;return}
 let dx=0,dy=0;if(Math.abs(ddx)>0.01)dx=Math.sign(ddx);else dy=Math.sign(ddy);
 const bx=p.x,by=p.y;movePlayer(G,p,dx,dy,Math.min(effSpeed(p)*dt,dist));p.dir={x:dx,y:dy};p.moving=true;p.walkT+=dt;
 if(Math.abs(p.x-bx)+Math.abs(p.y-by)<1e-5){ai.stuck+=dt;if(ai.stuck>0.2){ai.tgt=null;ai.stuck=0}}else ai.stuck=0}

/* ---------- krok simulace ---------- */
function updatePlayer(G,p,dt){
 if(!p.alive){p.deathT+=dt;return}
 if(p.inv>0)p.inv-=dt;
 if(p.curse){p.curse.t-=dt;if(p.curse.t<=0)p.curse=null;else if(p.curse.id==='autobomb')placeBomb(G,p)}
 if(p.ctrl==='bot'){botUpdate(G,p,dt);return}
 let dir=p.input.dir;if(dir&&!DIRV[dir])dir=null;
 if(dir&&p.curse&&p.curse.id==='reverse')dir=OPP[dir];
 if(p.input.bomb){p.input.bomb=false;placeBomb(G,p)}
 if(dir){const[dx,dy]=DIRV[dir];p.dir={x:dx,y:dy};
  if(p.netPos){if(p.kick)movePlayer(G,{x:p.x,y:p.y,slot:p.slot,kick:true},dx,dy,0.001)}  // online hráč hlásí polohu sám, tady jen odkopnutí bomby
  else movePlayer(G,p,dx,dy,effSpeed(p)*dt);
  p.walkT+=dt;p.moving=true}else p.moving=false}
function kill(G,p,force,by){if(!p.alive)return;if(!force&&p.inv>0)return;
 if(!force&&p.shield){p.shield=false;p.inv=1.5;G.events.push({e:'shield',s:p.slot});return}
 p.alive=false;p.deathT=0;const st=G.stats[p.slot];st.deaths++;
 if(by===p.slot)st.suicides++;else if(by>=0&&G.stats[by]){G.stats[by].kills++;G.rs[by].kills++}
 G.events.push({e:'kill',s:p.slot,by})}
function applyPU(G,p,u){let curse=null;
 switch(u.type){case'bomb':p.bombs=Math.min(8,p.bombs+1);break;case'flame':p.flame=Math.min(10,p.flame+1);break;
  case'speed':p.speed=Math.min(BASE_SPEED+SPEED_STEP*5,p.speed+SPEED_STEP);break;case'kick':p.kick=true;break;
  case'shield':p.shield=true;break;case'maxflame':p.flame=10;break;
  case'skull':{const c=pick(CURSES);p.curse={id:c.id,t:10};curse=c.id;break}}
 G.rs[p.slot].picks++;G.events.push({e:'pick',s:p.slot,type:u.type,curse})}
function spiral(){const out=[];let x0=1,y0=1,x1=W-2,y1=H-2;
 while(x0<=x1&&y0<=y1){for(let x=x0;x<=x1;x++)out.push([x,y0]);for(let y=y0+1;y<=y1;y++)out.push([x1,y]);if(y1>y0)for(let x=x1-1;x>=x0;x--)out.push([x,y1]);if(x1>x0)for(let y=y1-1;y>y0;y--)out.push([x0,y]);x0++;y0++;x1--;y1--}
 return out}
function step(G,dt){
 if(G.over)return;
 if(G.intro>0){G.intro-=dt;for(const p of G.pl)p.input.bomb=false}else{G.time+=dt;for(const p of G.pl)updatePlayer(G,p,dt)}
 for(const b of[...G.bombs]){
  if(b.mv){b.mt+=dt;while(b.mv&&b.mt>=KICK_STEP){b.mt-=KICK_STEP;const nc=b.c+b.mv[0],nr=b.r+b.mv[1];
   if(G.grid[idx(nc,nr)]!==EMPTY||bombAt(G,nc,nr)||puAt(G,nc,nr)||G.pl.some(q=>q.alive&&Math.floor(q.x)===nc&&Math.floor(q.y)===nr))b.mv=null;else{b.c=nc;b.r=nr}}}
  if(G.intro<=0)b.t-=dt;if(G.flames.has(idx(b.c,b.r)))b.t=Math.min(b.t,0.07);
  if(b.t<=0)explode(G,b);
  for(const s of[...b.pass]){const q=G.pl.find(p=>p.slot===s);if(!q)continue;const[qc,qr]=cellOf(q);if(!q.alive||qc!==b.c||qr!==b.r)b.pass.delete(s)}}
 for(const[k,f]of G.flames){f.t-=dt;if(f.t<=0)G.flames.delete(k)}
 for(const u of G.pu)if(u.hide>0)u.hide-=dt;
 G.pu=G.pu.filter(u=>{if(u.hide<=0&&G.flames.has(idx(u.c,u.r))){G.events.push({e:'pudestroy',c:u.c,r:u.r});return false}return true});
 for(const p of G.pl){if(!p.alive)continue;const[c,r]=cellOf(p),u=puAt(G,c,r);
  if(u){G.pu.splice(G.pu.indexOf(u),1);applyPU(G,p,u)}
  const f=G.flames.get(idx(c,r));if(f)kill(G,p,false,f.owner)}
 const lim=G.settings.time;
 if(lim>0&&G.time>lim&&G.settings.sudden){
  if(!G.sd){G.sd={i:0,acc:0,list:spiral()};G.events.push({e:'sd'})}
  G.sd.acc+=dt;
  while(G.sd.acc>0.16&&G.sd.i<G.sd.list.length){const[c,r]=G.sd.list[G.sd.i++],k=idx(c,r);if(G.grid[k]===WALL)continue;G.sd.acc-=0.16;
   G.grid[k]=WALL;const b=bombAt(G,c,r);if(b){G.bombs.splice(G.bombs.indexOf(b),1);const o=G.pl.find(p=>p.slot===b.owner);if(o)o.active--}
   G.pu=G.pu.filter(u=>!(u.c===c&&u.r===r));G.flames.delete(k);
   for(const p of G.pl){const[pc,pr]=cellOf(p);if(p.alive&&pc===c&&pr===r)kill(G,p,true,-1)}
   G.events.push({e:'sdwall',c,r})}}
 const alive=G.pl.filter(p=>p.alive);if(!G.ending&&alive.length<=1)G.ending=1.5;
 if(G.ending){G.ending-=dt;if(G.ending<=0){G.over=true;const a=G.pl.filter(p=>p.alive);G.winner=a.length===1?a[0].slot:-1}}}

/* ---------- přenos stavu po síti ---------- */
function snapshot(G){
 return{t:+G.time.toFixed(2),sz:SIZE,i:G.intro>0?1:0,sd:G.sd?1:0,rd:G.round,m:G.mapId,th:G.themeId,
  g:Array.from(G.grid).join(''),
  p:G.pl.map(p=>[p.slot,+p.x.toFixed(3),+p.y.toFixed(3),p.alive?1:0,p.dir.x,p.dir.y,p.moving?1:0,p.bombs,p.flame,Math.round((p.speed-BASE_SPEED)/SPEED_STEP)+1,p.kick?1:0,p.shield?1:0,p.curse?p.curse.id:0,p.inv>0?1:0]),
  b:G.bombs.map(b=>[b.id,b.c,b.r,+b.t.toFixed(2)]),
  f:[...G.flames].map(([k,f])=>[k,f.bits,+f.t.toFixed(2)]),
  u:G.pu.map(u=>[u.c,u.r,PU_KEYS.indexOf(u.type),u.hide>0?1:0])}}

const api={movePlayer,OPP,SIZES,setSize,EMPTY,WALL,CRATE,FLAME_T,BASE_SPEED,SPEED_STEP,SPAWNS,DIRS,DIRV,MAPS,THEMES,PU_DEF,PU_KEYS,CURSES,DIFFS,SKINS,BOT_NAMES,OPTS,DEFAULTS,
 sanitize,idx,buildGrid,layoutFromRows,connected,createMatch,newRound,finishRound,matchResults,step,snapshot,computeDanger,bfs,blastCells,cellOf};
Object.defineProperties(api,{W:{get:()=>W},H:{get:()=>H},SIZE:{get:()=>SIZE}});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else window.BumGame=api;
})();
