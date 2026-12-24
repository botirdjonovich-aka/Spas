const http=require('http'),fs=require('fs');
const R=['3','7','8','9','J','Q','K','10','A'],S=['♠','♥','♦','♣'],PTS={A:11,'10':10,K:4,Q:3,J:2};
const rooms={},signals={};
const suit=c=>c.slice(-1),rank=c=>R.indexOf(c.slice(0,-1)),pts=a=>a.reduce((s,c)=>s+(PTS[c.slice(0,-1)]||0),0);
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const beats=(c,d,t)=>suit(c)===suit(d)?rank(c)>rank(d):suit(c)===t;
const cover=(mine,table,t)=>!table.length||mine.some((c,i)=>beats(c,table[0],t)&&cover(mine.filter((_,j)=>j!==i),table.slice(1),t));
const special=(h,t)=>h.length===4&&(pts(h)>=41||h.every(c=>suit(c)===t));

function deal(g){
  const d=shuffle(S.flatMap(s=>R.map(r=>r+s)));
  g.hands=[[],[],[],[]];for(let i=0;i<16;i++)g.hands[i%4].push(d.pop());
  g.hidden=d.pop();g.open=d.pop();g.trump=suit(g.open);g.stock=d;g.taken=[[],[]];
  g.table=[];g.phase='pick';
}
function draw(g){
  if(g.stock.length)return g.stock.pop();
  if(g.open){const c=g.open;g.open=null;return c}
  if(g.hidden){const c=g.hidden;g.hidden=null;g.trump=suit(c);g.msg='Yangi kozir: '+c;return c}
}
function lead(g,p){
  g.phase='play';g.table=[];g.turn=g.leader=g.win=p;
  for(let i=0;i<4;i++){const q=(p+i)%4;if(special(g.hands[q],g.trump)){
    g.turn=g.leader=g.win=q;const h=g.hands[q].splice(0);g.best=h;g.table=[{p:q,cards:h}];
    g.msg=g.names[q]+': '+(pts(h)>=41?'41!':'4 ta kozir!');g.turn=(q+1)%4;return}}
}
function play(g,p,cards,fold){
  if(g.phase!=='play'||g.turn!==p)return;
  const h=g.hands[p];
  if(!Array.isArray(cards)||!cards.length||new Set(cards).size!==cards.length||!cards.every(c=>h.includes(c)))return;
  if(!g.table.length){
    if(fold||!cards.every(c=>suit(c)===suit(cards[0])))return 'Faqat bir xil mast bilan yuriladi';
    g.best=cards;g.win=p;g.msg='';
  }else{
    if(cards.length!==g.best.length)return g.best.length+' ta karta tanlang';
    if(!fold){if(!cover(cards,g.best,g.trump))return 'Bu kartalar bosolmaydi';g.best=cards;g.win=p}
  }
  g.hands[p]=h.filter(c=>!cards.includes(c));
  g.table.push({p,cards,fold:!!fold});
  if(g.table.length<4){g.turn=(p+1)%4;return}
  g.phase='wait';setTimeout(()=>finishTrick(g),2500);
}
function finishTrick(g){
  const w=g.win;g.taken[w%2].push(...g.table.flatMap(x=>x.cards));
  for(let n=0;n<16;n++){const q=(w+n)%4;if(g.hands[q].length<4){const c=draw(g);if(c)g.hands[q].push(c)}}
  if(g.hands.some(h=>h.length))return lead(g,w);
  endHand(g);
}
function endHand(g){
  const a=pts(g.taken[0]),b=120-a;g.table=[];
  if(a===b){g.mult*=2;g.msg='60:60! Keyingi qo‘l '+g.mult+' baravar';return deal(g)}
  const w=a>b?0:1,l=1-w;
  const n=(!g.taken[l].length?6:pts(g.taken[l])<31?4:2)*g.mult;
  g.mult=1;g.score[w]+=n;g.picker=w;g.msg=`Ochko ${a}:${b}. ${w+1}-jamoaga +${n}`;
  if(g.score[w]>=12){
    g.matches[w]++;g.score=[0,0];g.msg+=`. O‘yin ${g.matches[0]}:${g.matches[1]}`;
    if(g.queue.length>=2){
      [l,l+2].forEach(seat=>{const nw=g.queue.shift();g.queue.push({id:g.ids[seat],name:g.names[seat]});g.ids[seat]=nw.id;g.names[seat]=nw.name});
      g.matches=[0,0];g.msg+='. Yangi jamoa kirdi';
    }
  }
  deal(g);
}
function handle(q){
  const id=String(q.id||''),name=String(q.name||'O‘yinchi').slice(0,16);
  if(!id)return {};
  const g=rooms[q.room]=rooms[q.room]||{ids:[],names:[],queue:[],phase:'lobby',score:[0,0],matches:[0,0],mult:1,msg:'',table:[]};
  let p=g.ids.indexOf(id),err;
  if(p<0&&!g.queue.some(x=>x.id===id)){
    if(g.ids.length<4){g.ids.push(id);g.names.push(name);p=g.ids.length-1}else g.queue.push({id,name});
    if(p===3){g.picker=Math.random()*2|0;deal(g);g.msg='Qura: '+(g.picker+1)+'-jamoa'}
  }
  if(p>=0){
    if(q.act==='pick'&&g.phase==='pick'&&p%2===g.picker)lead(g,p);
    if(q.act==='play'||q.act==='fold')err=play(g,p,q.cards,q.act==='fold');
  }
  return {me:p,err,phase:g.phase,names:g.names,score:g.score,matches:g.matches,msg:g.msg,turn:g.turn,picker:g.picker,
    trump:g.trump,open:g.open,left:g.stock?g.stock.length+!!g.open+!!g.hidden:0,
    hand:p>=0&&g.hands?g.hands[p]:[],counts:g.hands?g.hands.map(h=>h.length):[],
    table:g.table.map(x=>({p:x.p,fold:x.fold,cards:x.fold?x.cards.map(()=>'?'):x.cards})),queue:g.queue.length,
    peers:g.ids.filter(x=>x&&x!==id)};
}
function signal(q){
  const room=String(q.room||''),id=String(q.id||'');
  if(!room||!id)return {};
  const key=room+'|'+id;
  if(q.action==='send'){
    const to=String(q.to||'');
    if(to&&to!==id&&q.message){
      const dest=room+'|'+to;
      (signals[dest]||(signals[dest]=[])).push({from:id,message:q.message});
      if(signals[dest].length>100)signals[dest].shift();
    }
    return {ok:true};
  }
  if(q.action==='poll'){
    const messages=signals[key]||[];
    delete signals[key];
    return {messages};
  }
  return {};
}
function readBody(req,callback){
  let body='';req.on('data',d=>{body+=d;if(body.length>100000)req.destroy()});
  req.on('end',()=>{try{callback(JSON.parse(body||'{}'))}catch(e){callback({})}});
}
http.createServer((req,res)=>{
  if(req.method==='POST'){
    readBody(req,q=>{
      let out={};
      try{out=req.url==='/signal'?signal(q):handle(q)}catch(e){console.error(e)}
      res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
      res.end(JSON.stringify(out));
    });
  }else{
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
    res.end(fs.readFileSync(__dirname+'/index.html'));
  }
}).listen(process.env.PORT||3000);
