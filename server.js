const http=require('http'),fs=require('fs');
const R=['6','8','9','J','Q','K','10','A'],S=['♠','♥','♦','♣'],PTS={A:11,'10':10,K:4,Q:3,J:2};
const rooms={},tgIds={};
const crypto=require('crypto'),TOKEN=process.env.BOT_TOKEN,APP=process.env.APP_URL||'';
// Telegram imzosini tekshirish: birovning nomidan xabar so'rab bo'lmaydi
function tgUser(data){
  try{const p=new URLSearchParams(data),hash=p.get('hash');p.delete('hash');
    const str=[...p].map(([k,v])=>k+'='+v).sort().join('\n');
    const key=crypto.createHmac('sha256','WebAppData').update(TOKEN).digest();
    if(crypto.createHmac('sha256',key).update(str).digest('hex')!==hash)return;
    return JSON.parse(p.get('user')).id}catch(e){}
}
const send=(chat,text)=>fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text})})
  .then(r=>{if(!r.ok)console.log('Telegram xatosi',r.status)}).catch(e=>console.log(e.message));
setInterval(()=>{if(!TOKEN)return;for(const g of Object.values(rooms)){
  g.told=g.told||{};
  for(const x of g.queue){
    if(!free(g))delete g.told[x.id];
    else if(!g.told[x.id]&&tgIds[x.id]){g.told[x.id]=1;send(tgIds[x.id],`🔔 Жой бўшади: ${g.title}\n${APP}`.trim())}
  }
}},3000);
const suit=c=>c.slice(-1),rank=c=>R.indexOf(c.slice(0,-1)),pts=a=>a.reduce((s,c)=>s+(PTS[c.slice(0,-1)]||0),0);
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const beats=(c,d,t)=>suit(c)===suit(d)?rank(c)>rank(d):suit(c)===t;
// har bir kartaga alohida juft topiladimi
const cover=(mine,table,t)=>!table.length||mine.some((c,i)=>beats(c,table[0],t)&&cover(mine.filter((_,j)=>j!==i),table.slice(1),t));
const special=(h,t)=>h.length===4&&(pts(h)>=41||h.every(c=>suit(c)===t));

function anim(g,list,then){
  g.dealN=(g.dealN||0)+1;const wait=g.dwait||0;g.dk=g.dk||0;g.cur={k:g.dk,wait};g.dk=g.dwait=0;g.deal=list;g.phase='deal';g.table=[];
  setTimeout(then,list.length*200+900+(list.some(x=>x.t)?1300:0));
}
function deal(g,starter){
  const d=shuffle(S.flatMap(s=>R.map(r=>r+s)));
  g.hands=Array.from({length:g.n},()=>[]);for(let i=0;i<g.n*4;i++)g.hands[i%g.n].push(d.pop());
  g.hidden=d.pop();g.open=d.pop();g.trump=suit(g.open);g.stock=d;g.taken=[[],[]];
  const list=[];for(let i=0;i<g.n*4;i++)list.push({p:i%g.n,c:g.hands[i%g.n][i/g.n|0]});
  anim(g,list,()=>{if(starter===undefined)g.phase='pick';else lead(g,starter)});
}
function draw(g){
  if(g.stock.length)return g.stock.pop();
  if(g.open){const c=g.open;g.open=null;return c}
  if(g.hidden){const c=g.hidden;g.hidden=null;g.trump=suit(c);g.msg='Янги козир: '+c.replace('J','В').replace('Q','Д').replace('K','К').replace('A','Т');return c}
}
function lead(g,p){
  g.phase='play';g.table=[];g.turn=g.leader=g.win=p;
  for(let i=0;i<g.n;i++){const q=(p+i)%g.n;if(special(g.hands[q],g.trump)){
    g.turn=g.leader=g.win=q;const h=g.hands[q].splice(0);g.best=h;g.table=[{p:q,cards:h}];
    g.call={n:Date.now(),k:pts(h)>=41?'41':'4'};g.msg=g.names[q]+': '+(pts(h)>=41?'41!':'4 та козир!');g.turn=(q+1)%g.n;return}}
}
function play(g,p,cards,fold){
  if(g.phase!=='play'||g.turn!==p)return;
  const h=g.hands[p];
  if(!Array.isArray(cards)||!cards.length||new Set(cards).size!==cards.length||!cards.every(c=>h.includes(c)))return;
  if(!g.table.length){
    if(fold||!cards.every(c=>suit(c)===suit(cards[0])))return 'Фақат бир хил маст билан юрилади';
    g.best=cards;g.win=p;g.msg='';
  }else{
    if(cards.length!==g.best.length)return g.best.length+' та карта танланг';
    if(!fold){if(!cover(cards,g.best,g.trump))return 'Бу карталар босолмайди';g.best=cards;g.win=p}
  }
  g.hands[p]=h.filter(c=>!cards.includes(c));
  g.table.push({p,cards,fold:!!fold});
  if(g.table.length<g.n){g.turn=(p+1)%g.n;return}
  g.phase='wait';setTimeout(()=>finishTrick(g),2500);
}
function finishTrick(g){
  const w=g.win;g.taken[w%2].push(...g.table.flatMap(x=>x.cards));
  const list=[];for(let n=0;n<16;n++){const q=(w+n)%g.n;if(g.hands[q].length<4){const last=!g.stock.length&&!g.open&&!!g.hidden,c=draw(g);if(c){g.hands[q].push(c);list.push({p:q,c,t:last})}}}
  if(list.length)return anim(g,list,()=>lead(g,w));
  if(g.hands.some(h=>h.length))return lead(g,w);
  endHand(g);
}
function endHand(g){
  const a=pts(g.taken[0]),b=120-a;g.table=[];
  if(a===b){g.mult*=2;g.msg='60:60! Кейинги қўл '+g.mult+' баравар';return deal(g,g.win)}
  const w=a>b?0:1,l=1-w;
  const n=(!g.taken[l].length?6:pts(g.taken[l])<31?4:2)*g.mult;
  g.mult=1;g.score[w]+=n;g.picker=w;g.msg=`Очко ${a}:${b}. ${w+1}-жамоага +${n}`;
  if(g.score[w]>=12||(g.score[w]>=6&&!g.score[l])){
    if([l,l+2].some(i=>g.ids[i]===g.admin)){const h=[w,w+2].find(i=>g.ids[i]&&!isBot(g.ids[i]));if(h!==undefined)g.admin=g.ids[h]}
    g.matches[w]++;g.score=[0,0];g.msg+=`. Ўйин ${g.matches[0]}:${g.matches[1]}`;
    if(g.queue.length>=g.n/2){
      [l,l+2].filter(i=>i<g.n).forEach(seat=>{const nw=g.queue.shift();if(g.ids[seat]&&!isBot(g.ids[seat]))g.queue.push({id:g.ids[seat],name:g.names[seat]});g.ids[seat]=nw.id;g.names[seat]=nw.name});
      g.newTeam=true;g.matches=[0,0];g.msg+='. Янги жамоа кирди';
    }
  }
  deal(g,g.win);
}
let next=1;
const isBot=x=>!!x&&x.startsWith('bot:');
const free=g=>g.ids.filter(x=>!x||isBot(x)).length;
function start(g){if(g.phase==='lobby'&&g.ids.every(Boolean)){g.picker=Math.random()*2|0;deal(g);g.msg='Қура: '+(g.picker+1)+'-жамоа'}}
function combo(h,k){if(!k)return [[]];if(h.length<k)return [];return [...combo(h.slice(1),k-1).map(c=>[h[0],...c]),...combo(h.slice(1),k)]}
function bot(g){
  if(g.phase==='pick'){const t=[g.picker,g.picker+2].filter(i=>i<g.n);if(t.every(i=>isBot(g.ids[i])))lead(g,g.picker);return}
  const p=g.turn;if(g.phase!=='play'||!isBot(g.ids[p]))return;
  const cost=c=>pts(c)*2+c.reduce((s,x)=>s+rank(x)+(suit(x)===g.trump?10:0),0);
  const all=k=>combo(g.hands[p],k).sort((a,b)=>cost(a)-cost(b));
  if(!g.table.length)return play(g,p,all(1)[0]);
  const k=g.best.length,win=g.win%2!==p%2&&all(k).find(c=>cover(c,g.best,g.trump));
  play(g,p,win||all(k)[0],!win);
}
setInterval(()=>{for(const g of Object.values(rooms))if(Date.now()-g.seen<10000)bot(g)},1500);
const clean=(v,n)=>String(v||'').trim().slice(0,n);
// сўкиниш филтри (кирилл ва лотин)
const BAD=/^(сик(?!стин)|гандон|далба|долба|лох|хуй|хуя|хуе|еба|ебл|йибан|пизд|бля|сук[аи]|мудак|[жд]+алаб|котак|котаг|қотоқ|кутак|онангни|энангни|пидор|пидар|гнида|даюс|харом[ий])/;
const LAT={sh:'ш',ch:'ч',yo:'ё',ya:'я',yu:'ю',ye:'е',a:'а',b:'б',c:'с',d:'д',e:'е',f:'ф',g:'г',h:'х',i:'и',j:'ж',k:'к',l:'л',m:'м',n:'н',o:'о',p:'п',q:'қ',r:'р',s:'с',t:'т',u:'у',v:'в',w:'в',x:'х',y:'й',z:'з','0':'о','3':'з','@':'а'};
const norm=w=>w.toLowerCase().replace(/sh|ch|yo|ya|yu|ye|[a-z03@]/g,m=>LAT[m]).replace(/[^а-яёўқғҳ]/g,'').replace(/(.)\1+/g,'$1');
function censor(t){
  // "с у к а" каби бўлиб ёзилганини ҳам ушлаш
  t=t.replace(/(?<!\S)(\S[ .\-_]+){2,}\S(?!\S)/g,m=>BAD.test(norm(m))?'***':m);
  return t.split(/(\s+)/).map(w=>BAD.test(norm(w))?'***':w).join('');
}
// чат: сўкиниш ва жамоадошга ишора
const SHORT=/^(ам|аминг.*|кус|кусинг.*|кер|керам|керинг.*|гом|кот|куток|қутоқ|сикай)$/;
const HINT=/^(бос|босма|босинг|босвор|ур|урма|уринг|урвор|ёт|йот|ётма|ётинг|юр|йур|юрма|юринг)$/;
function moderate(t,playing){
  const words=t.split(/[\s.,!?…\-_]+/).filter(Boolean);
  if(censor(t)!==t||words.some(w=>SHORT.test(norm(w))))return 'оғзим туалет';
  if(playing&&(/^[\s\d.,…\-+]*[1-4][\s\d.,…\-+]*$/.test(t)||words.some(w=>HINT.test(norm(w.replace(/\d+/g,'').replace(/йу/gi,'ю'))))))return 'ғирромчиман';
  return t;
}
function handle(q){
  const id=clean(q.id,64),name=censor(clean(q.name,16))||'Меҳмон',now=Date.now();
  if(!id||id.startsWith('bot:'))return {};
  let g=rooms[q.room],err='';
  if(TOKEN&&q.init){const u=tgUser(q.init);if(u)tgIds[id]=u}
  const humans=r=>r.ids.length-free(r);
  if(q.act==='create'){for(const k in rooms)if(rooms[k].admin===id){if(humans(rooms[k]))err='Сизда стол бор: '+rooms[k].title;else delete rooms[k]}}
  if(q.act==='create'&&!err&&Object.keys(rooms).length<100){
    const k=next++;
    rooms[k]={title:censor(clean(q.title,24))||'Стол '+k,pass:clean(q.pass,20),n:q.size===2?2:4,ids:Array(q.size===2?2:4).fill(null),names:[],queue:[],allowed:{[id]:1},admin:id,theme:[0,1,2,3].includes(q.theme)?q.theme:0,voice:{},mail:{},
      phase:'lobby',score:[0,0],matches:[0,0],mult:1,msg:'',table:[],seen:now};
    q.room=k;g=rooms[k];
  }
  if(q.act==='delete'&&rooms[q.del]&&rooms[q.del].admin===id){if(g===rooms[q.del])g=null;delete rooms[q.del]}
  if(g&&!g.allowed[id]){
    if(g.pass&&clean(q.pass,20)!==g.pass){if(q.act==='enter'||q.act==='wait')err='Парол нотўғри';g=null}
    else g.allowed[id]=1;
  }
  if(g){
    g.seen=now;
    g.last=g.last||{};g.last[id]=now;
    const here=x=>x&&!isBot(x)&&x!==g.admin&&now-(g.last[x]||0)<8000;
    const pass=spect=>{const h=g.ids.find(here)||(spect&&Object.keys(g.last).find(here));if(h)g.admin=h};
    if(g.admin===id&&q.act==='stand')pass(false);
    if(q.act==='out'){if(g.admin===id)pass(true);delete g.last[id]}
    else if(now-(g.last[g.admin]||0)>20000)pass(true);
    let p=g.ids.indexOf(id);
    const unq=()=>g.queue=g.queue.filter(x=>x.id!==id);
    if(q.act==='sit'&&p<0&&[0,1,2,3].slice(0,g.n).includes(q.seat)&&(!g.ids[q.seat]||isBot(g.ids[q.seat]))){
      if(g.phase!=='lobby'&&g.queue.some(x=>x.id===id))g.newTeam=true;
      g.ids[q.seat]=id;g.names[q.seat]=name;p=q.seat;unq();
      start(g);
    }
    if(q.act==='stand'&&p>=0){g.ids[p]=null;p=-1}
    if(q.act==='wait'&&p<0&&!g.queue.some(x=>x.id===id))g.queue.push({id,name});
    if(q.act==='unwait')unq();
    if(p>=0){
      if(q.act==='pick'&&g.phase==='pick'&&p%2===g.picker)lead(g,p);
      if(q.act==='play'||q.act==='fold')err=play(g,p,q.cards,q.act==='fold')||'';
    }
    const s=q.seat;
    if(g.admin===id&&[0,1,2,3].slice(0,g.n).includes(s)){
      if(q.act==='bot'&&!g.ids[s]){g.ids[s]='bot:'+s;g.names[s]='🤖 '+(s+1);start(g)}
      if(q.act==='remove'&&g.ids[s]!==id){g.ids[s]=null;if(s===p)p=-1}
    }
    if(q.act==='say'&&clean(q.text,20))g.emoji={n:now,e:99,text:moderate(clean(q.text,20),g.phase!=='lobby'),who:name};
    if(q.act==='emoji'&&Number.isInteger(q.e)&&q.e>=0&&q.e<16)g.emoji={n:now,e:q.e,who:name};
    const key=g.phase+g.turn+g.table.length;
    if(key!==g.key){g.key=key;g.since=now}
    const late=g.phase==='play'&&now-g.since>45000;
    if(q.act==='kick'&&p>=0&&late&&g.turn!==p){g.ids[g.turn]=null;g.since=now}
    if(q.voice)g.voice[id]=now;else delete g.voice[id];
    const peers=Object.keys(g.voice).filter(v=>v!==id&&now-g.voice[v]<6000);
    if(q.signal&&g.allowed[q.signal.to]){const m=g.mail[q.signal.to]=g.mail[q.signal.to]||[];if(m.length<20)m.push({from:id,sdp:q.signal.sdp})}
    const mail=q.voice?g.mail[id]||[]:[];if(q.voice)delete g.mail[id];
    var view={call:g.call&&now-g.call.n<6000?g.call:null,deal:g.phase==='deal'?{n:g.dealN,k:g.cur.k,wait:g.cur.wait,list:g.deal.map(x=>({p:x.p,c:x.p===p?x.c:null,t:x.t?x.c:null}))}:null,room:q.room,theme:g.theme,size:g.n,title:g.title,me:p,phase:g.phase,names:g.ids.map((x,i)=>x?g.names[i]:null),score:g.score,matches:g.matches,msg:g.msg,
      turn:g.turn,picker:g.picker,trump:g.trump,open:g.open,left:g.stock?g.stock.length+!!g.open+!!g.hidden:0,
      hand:p>=0&&g.hands?g.hands[p]:[],table:g.table.map(x=>({p:x.p,cards:x.fold?x.cards.map(()=>'?'):x.cards})),
      queue:g.queue.map(x=>x.name),queued:g.queue.some(x=>x.id===id),late:late&&p>=0&&g.turn!==p,peers,mail,admin:g.admin===id,bots:g.ids.map(isBot),emoji:g.emoji&&now-g.emoji.n<3500?g.emoji:null};
  }
  for(const k in rooms)if(now-rooms[k].seen>(rooms[k].ids.some(x=>x&&!isBot(x))?6e5:12e4))delete rooms[k];
  const list=Object.entries(rooms).map(([k,r])=>({k,title:r.title,lock:!!r.pass,mine:r.admin===id,n:r.n-free(r),max:r.n,w:r.queue.length}));
  const alerts=Object.values(rooms).filter(r=>free(r)&&r.queue.some(x=>x.id===id)).map(r=>r.title);
  return {...view,err,list,alerts};
}
http.createServer((req,res)=>{
  if(req.method==='POST'){
    let body='';req.on('data',d=>{body+=d;if(body.length>30000)req.destroy()});
    req.on('end',()=>{let out={};try{out=handle(JSON.parse(body))}catch(e){console.error(e)}
      res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(out))});
  }else{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(fs.readFileSync(__dirname+'/index.html'))}
}).listen(process.env.PORT||3000);
