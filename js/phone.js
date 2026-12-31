import { peerId, peerOptions } from './net.js';
const $=s=>document.querySelector(s), m=$('#m');
let mem={};
const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return mem[k]}},set:(k,v)=>{mem[k]=v;try{localStorage.setItem(k,v)}catch(e){}}};
let pid=store.get('pid'); if(!pid){pid=Math.random().toString(36).slice(2)+Date.now().toString(36);store.set('pid',pid)}
const qt=new URLSearchParams(location.search).get('t');
let want=qt===null?null:+qt, S=null, key='', off=0, fails=0, pick=null, pickN=-1, joinedHere=false;
function el(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
function add(...x){x.forEach(e=>m.append(e))}
function btn(txt,cls,fn){const b=el('button',cls,txt);b.onclick=fn;return b}
const buzz=p=>{try{navigator.vibrate&&navigator.vibrate(p)}catch(e){}};
let code=(new URLSearchParams(location.search).get('room')||'').toUpperCase(),peer=null,conn=null,heard=0,attempt=0,retry=null,errBox=null,wake=null;
function send(a){if(conn&&conn.open)conn.send({pid,...a})}
const act=(type,v,n)=>send({type,v,n});
function connect(){
  clearTimeout(retry);const my=++attempt;heard=Date.now();
  try{conn&&conn.close()}catch(e){} try{peer&&peer.destroy()}catch(e){}
  const again=()=>{if(my===attempt){clearTimeout(retry);retry=setTimeout(connect,1500)}};
  peer=new Peer(peerOptions());
  peer.on('open',()=>{conn=peer.connect(peerId(code),{reliable:true,serialization:'json'});
    conn.on('open',()=>{fails=0;send({type:'hi'})});
    conn.on('data',m=>{if(my!==attempt)return;heard=Date.now();fails=0;$('#lost').hidden=true;
      if(m.error){if(errBox)errBox.textContent=m.error;joinedHere=false;return}
      off=m.now-Date.now()/1000;S=m.s;render()});
    conn.on('close',again);conn.on('error',again)});
  peer.on('error',e=>{fails++;if(!S){if(e.type==='peer-unavailable'&&fails>2){codeView("No TV found for room "+code+". Check the code.");return}waitView()}again()});
}
setInterval(()=>{if(!code)return;send({type:'ping'});if(heard&&Date.now()-heard>4500){$('#lost').hidden=!S;if(Date.now()-heard>7000)connect()}},1500);
async function stayAwake(){try{wake=await navigator.wakeLock.request('screen')}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(S&&S.you)stayAwake();if(code&&Date.now()-heard>2500)connect()});
function waitView(){if(key==='wait')return;key='wait';m.innerHTML='';m.className='mid';add(el('h1','','Finding the TV...'),el('p','note','Room '+code))}
function codeView(msg){
  attempt++;clearTimeout(retry);try{peer&&peer.destroy()}catch(e){} code='';fails=0;key='code';m.innerHTML='';m.className='mid';
  const i=el('input');i.maxLength=4;i.placeholder='Room code';i.setAttribute('aria-label','Room code');i.autocapitalize='characters';i.autocomplete='off';i.style.textAlign='center';
  const go=()=>{const v=i.value.trim().toUpperCase();if(v.length===4){code=v;connect();waitView()}};i.onkeydown=e=>{if(e.key==='Enter')go()};
  const e=el('p','danger',msg||'');e.setAttribute('role','alert');add(el('h1','','The Way Out'),el('p','note','Enter the 4 letters shown on the TV.'),i,btn('Find the game','go',go),e)}
function render(){
  const y=S.you;
  const needJoin=!y||(S.phase==='lobby'&&S.mode>0&&want!==null&&want<S.mode&&want!==y.team&&!joinedHere);
  $('#top').hidden=needJoin;
  if(needJoin){const k='join'+S.mode;if(k!==key){key=k;joinView()}return}
  document.documentElement.style.setProperty('--team',y.color);
  $('#tn').textContent=y.teamName; $('#cash').textContent=S.money!=null&&S.phase!=='lobby'?'$'+S.money.toLocaleString():'';
  if(S.phase==='lobby'||S.state==null){
    const k=JSON.stringify(['lob',S.phase,S.mates,y,S.mine,S.taken,S.slots]);if(k!==key){key=k;lobbyView()}return}
  if(S.phase==='over'){const k='over'+S.n;if(k!==key){key=k;overView()}return}
  const k=S.state==='fight'?'f'+S.n+'|'+S.lead+S.leader+S.up:JSON.stringify([S.n,S.state,S.lead,S.leader,S.up,S.next,S.d]);
  if(S.state==='fight'&&k===key){$('#hp i').style.width=100*S.d.hp/S.d.max+'%';return}
  if(k===key)return;
  const fresh=!key.startsWith('['+S.n+',')&&!key.startsWith('f'+S.n+'|'); key=k;
  m.innerHTML='';m.className='';
  ({walk,question,reveal,fight,out}[S.state]||(()=>{}))(fresh);
  if(fresh)scrollTo(0,0);
}
function joinView(){
  document.documentElement.style.setProperty('--team','#2b5e5a');
  m.innerHTML='';m.className='';let t=want!==null&&want<S.mode?want:null;
  const inp=el('input');inp.maxLength=14;inp.placeholder='Your name';inp.setAttribute('aria-label','Your name');inp.value=store.get('name')||'';inp.autocomplete='off';
  const err=el('p','danger');err.setAttribute('role','alert');
  add(el('h1','','The Way Out'),el('p','note','Answer right to find the exit. Answer wrong and you meet the bandits.'),inp);
  if(S.mode>0){
    const g=el('div','teams');
    S.palette.forEach((p,i)=>{const b=btn(p.name,i===t?'sel':'',()=>{t=i;[...g.children].forEach((c,j)=>c.classList.toggle('sel',j===i))});b.style.background=p.color;g.append(b)});
    add(el('p','tag','Your team'),g);
  }
  const go=btn('Join the game','go',()=>{
    if(!inp.value.trim()){err.textContent='Type your name first.';inp.focus();return}
    store.set('name',inp.value.trim());err.textContent='';errBox=err;joinedHere=true;stayAwake();send({type:'join',name:inp.value,team:t})});
  add(go,err);
}
function lobbyView(){
  m.innerHTML='';m.className='';const y=S.you;
  add(el('h1','',"You're in, "+y.name));
  if(S.phase!=='lobby')return add(el('p','note',"A race is under way. You'll be in the next one."));
  const left=S.slots-S.mine.length;
  add(el('h2','',left?(S.slots>1?'Lock your subjects ('+left+' left)':'Lock your subject'):S.slots>1?'Your subjects are locked':'Your subject is locked'),
    el('p','note',S.mode?"Your team gets questions from every subject your team locks. Pick something your teammates don't know.":'All of your questions come from these.'));
  const g=el('div','subs');
  S.cats.forEach(c=>{const b=btn(c,S.mine.includes(c)?'sel':'',()=>send({type:'subject',v:c}));b.setAttribute('aria-pressed',S.mine.includes(c));
    if(S.taken[c]){b.append(el('small','',S.taken[c]+' has it'));b.disabled=Object.keys(S.taken).length<S.cats.length}g.append(b)});add(g);
  if(y.host)add(btn('Everyone is here. Start!','go',()=>send({type:'start'})));
  else add(el('p','note','The race starts from the TV.'));
}
function walk(){
  m.className='mid';const d=S.d;
  if(d.won){add(el('div','big good','You got away!'));add(el('p','',d.back?'Fast work. You grabbed back $'+d.back+'.':'Too slow to get any money back.'));}
  else if(d.cave)add(el('div','big danger','Go back!'),el('p','','Run to the last intersection and try again.'));
  else if(d.then==='fight')add(el('div','big danger','Something is moving down there...'),el('p','',S.up?'You fight first. Get your thumbs ready.':S.next+' fights first, then pass it on.'));
  else if(d.then==='escape')add(el('div','big good','Daylight!'),el('p','','Run for it!'));
  else add(el('h1','',S.up?"You're up next":'Running!'),el('p','note',S.up?'The next question is yours.':S.next+' answers the next question.'));
}
function question(fresh){
  if(pickN!==S.n){pickN=S.n;pick=null}
  const d=S.d,n=S.n,solo=!S.mates.length;
  if(!solo)add(el('h1',S.lead?'good':'',S.lead?'Your turn':S.leader+"'s turn"));
  add(el('p','tag',d.cat+(solo||!d.by?'':' ('+(d.by===S.you.name?'your':d.by+"'s")+' subject)')),el('h2','',d.q));if(S.lead&&fresh)buzz(60);
  const bs=d.opts.map((o,i)=>{const b=el('button','opt'+(pick===i?' sel':''));b.append(el('span','',o),el('span','who',d.picks.filter(p=>p[1]===i).map(p=>p[0]).join(', ')));b.disabled=!S.lead;if(!S.lead)b.style.opacity=.85;
    b.onclick=()=>{pick=i;bs.forEach((c,j)=>c.classList.toggle('sel',j===i));if(lk)lk.disabled=false;act('pick',i,n)};add(b);return b});
  let lk=null;
  if(S.lead){lk=btn('Lock it in','go',()=>{if(pick!==null)act('lock',pick,n)});lk.disabled=pick===null;add(lk);
    if(!solo)add(el('p','note','Ask your team, then lock it in before the tunnel caves in.'))}
  else add(el('p','note','Help out loud. Only '+S.leader+' can answer.'+(S.up?" You're next.":'')));
}
function reveal(){
  const d=S.d,none=d.choice<0;
  add(el('div','big '+(d.ok?'good':'danger'),d.ok?'Right!'+(d.pay?' +$'+d.pay:''):none?'Cave-in!':'Wrong turn!'),el('h2','',d.q.q));if(none)add(el('p','danger','Too slow. The tunnel ahead is blocked, so you have to go back.'));
  d.q.opts.forEach((o,i)=>{const b=btn(o,'opt'+(i===d.q.right?' right':i===d.choice?' bad':''));b.disabled=true;add(b)});
  buzz(d.ok?40:none?[300,80,300,80,400]:[80,60,160]);
}
const DIR=[['u','▲','Up'],['l','◀','Left'],['d','▼','Down'],['r','▶','Right']];
let hits=0,bout=0;
function fight(fresh){
  const n=S.n,d=S.d,my=++bout,solo=!S.mates.length;let cur=-1,stun=false;hits=0;
  const names=['A bandit','A bandit gang','The bandit boss'];
  add(el('h1','danger',names[d.lvl-1]+(d.stolen?' stole $'+d.stolen+'!':' attacks!')));
  const hp=el('div');hp.id='hp';const i=el('i');i.style.width=100*d.hp/d.max+'%';hp.append(i);
  const cue=el('div');cue.id='cue';const pad=el('div','pad');
  const next=()=>{let x;do x=Math.floor(Math.random()*4);while(x===cur);cur=x;cue.className='';cue.textContent=DIR[x][1]};
  DIR.forEach(([c,s,l],x)=>{const b=el('button',c,s);b.setAttribute('aria-label',l);
    b.onpointerdown=e=>{e.preventDefault();if(stun)return;
      if(x===cur){hits++;buzz(15);next()}else{stun=true;buzz(90);cue.className='stun';cue.textContent='Missed!';setTimeout(()=>{stun=false;next()},600)}};pad.append(b)});
  if(!S.lead){add(hp,el('h1','',S.leader+' is fighting'),el('p','',S.up?"Get ready, you're next!":'Wait for your turn.'));if(fresh)buzz(60);return}
  if(!solo)add(el('h1','good','Your turn!'));
  add(hp,el('p','','Hit the matching arrow, fast. Win in '+d.quick+' seconds to grab back half.'),cue,pad);next();buzz([60,40,60]);
  const iv=setInterval(()=>{if(my!==bout||!S||S.n!==n||S.state!=='fight'||!S.lead){clearInterval(iv);return}
    if(hits){const h=Math.min(hits,6);hits-=h;act('hit',h,n)}},120);
}
function out(){m.className='mid';buzz([60,40,60,40,200]);const p=S.d.place;
  add(el('div','big good','You escaped!'),el('p','',(p===1?'First out':'Out in place '+p)+', and that\'s worth $'+S.d.bonus+'.'),el('p','note','Heckle everyone still in there.'))}
function overView(){m.innerHTML='';m.className='mid';
  const win=S.rank===1;
  add(el('div','big '+(win?'good':''),win?'You win!':S.winner+' won'),el('h2','','You finished '+S.rank+' of '+S.of+' with $'+S.money.toLocaleString()));
  if(S.state==='trapped')add(el('p','danger','The tunnel caved in on you. You lost $'+S.d.lost+'.'));
  if(S.you.host)add(btn('Race again','go',()=>send({type:'start'})));
}
function bar(){
  const b=$('#bar'),i=$('#bar i');let f=0;
  if(S&&S.phase==='race'&&S.you&&['question','fight'].includes(S.state)){
    const now=Date.now()/1000+off,end=S.state==='fight'?S.since+S.d.quick:S.until;f=Math.max(0,Math.min(1,(end-now)/(end-S.since)))}
  i.style.width=f*100+'%';b.classList.toggle('low',f<.3);requestAnimationFrame(bar)}
bar();if(code){connect();waitView()}else codeView();

