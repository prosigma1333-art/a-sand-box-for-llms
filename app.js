/* Brilliant Hunt — Stockfish UCI controller + bounded candidate exploration */
(() => {
const $=id=>document.getElementById(id),glyph={w:{k:"♔",q:"♕",r:"♖",b:"♗",n:"♘",p:"♙"},b:{k:"♚",q:"♛",r:"♜",b:"♝",n:"♞",p:"♟"}},values={p:1,n:3,b:3,r:5,q:9,k:0};
let game=new Chess(),gameStartFen=new Chess().fen(),searchRootFen=null,worker=null,ready=false,busy=false,flipped=false,wasmUrl=null,selected=null,legalTargets=[],searchToken=0,explored=0,activeResolve=null,cancelActive=null;
const setState=(t,ok=false)=>{$("engineState").textContent=t;$("engineState").classList.toggle("ready",ok);};
async function engine(){
 if(worker){worker.terminate();worker=null;ready=false;}
 const jsFile=$("engineJs").files[0],wasmFile=$("engineWasm").files[0];
 if(!jsFile||!wasmFile){setState("Load both engine files");return;}
 try{
  const jsText=await jsFile.text(),wasmBytes=await wasmFile.arrayBuffer();
  if(wasmUrl)URL.revokeObjectURL(wasmUrl);
  wasmUrl=URL.createObjectURL(new Blob([wasmBytes],{type:"application/wasm"}));
  const workerBlob=URL.createObjectURL(new Blob([jsText],{type:"text/javascript"}));
  worker=new Worker(workerBlob+"#"+encodeURIComponent(wasmUrl));
  worker.onmessage=e=>handleEngine(String(e.data));
  worker.onerror=e=>{setState("Engine error");$("progressText").textContent=e.message||"Worker failed to load. Check the selected Stockfish files.";};
  worker.postMessage("uci");setState("Starting engine…");
 }catch(e){setState("Engine unavailable");$("progressText").textContent=e.message;}
}
function handleEngine(line){
 if(line==="uciok"){worker.postMessage("isready");return;}
 if(line==="readyok"){ready=true;setState("Engine ready",true);$("analyzeBtn").disabled=false;return;}
 if(line.startsWith("info ")){
  const d=line.match(/\bdepth (\d+)/),mp=line.match(/\bmultipv (\d+)/),score=line.match(/\bscore (cp|mate) (-?\d+)/),pv=line.match(/\bpv (.+)$/);
  if(d&&score&&pv&&activeResolve)activeResolve({depth:+d[1],multipv:mp?+mp[1]:1,kind:score[1],score:+score[2],pv:pv[1].trim().split(/\s+/)});
  return;
 }
 if(line.startsWith("bestmove")&&activeResolve){const done=activeResolve;activeResolve=null;done(null,true);}
}
function analyzeFen(fen,depth,multi,token){
 return new Promise(resolve=>{
  if(token!==searchToken)return resolve([]);
  const latest=new Map();
  activeResolve=(entry,done=false)=>{if(entry)latest.set(entry.multipv,entry);if(done){cancelActive=null;resolve([...latest.values()].sort((a,b)=>a.multipv-b.multipv));}};
  cancelActive=()=>{activeResolve=null;cancelActive=null;resolve([]);};
  worker.postMessage("setoption name MultiPV value "+multi);
  worker.postMessage("position fen "+fen);worker.postMessage("go depth "+depth);
 });
}
function renderBoard(){
 const board=$("board");board.innerHTML="";
 const rows=flipped?[7,6,5,4,3,2,1,0]:[0,1,2,3,4,5,6,7],cols=flipped?[7,6,5,4,3,2,1,0]:[0,1,2,3,4,5,6,7],b=game.board();
 rows.forEach(r=>cols.forEach((c,ci)=>{
  const sq="abcdefgh"[c]+(8-r),p=b[r][c],el=document.createElement("button");
  el.className="square "+((r+c)%2?"dark":"light")+(selected===sq?" selected":"");
  if(legalTargets.includes(sq))el.classList.add(p?"capture":"target");
  el.setAttribute("aria-label",sq+(p?" "+(p.color==="w"?"white":"black")+" "+p.type:""));
  if(p)el.textContent=glyph[p.color][p.type];
  if(ci===0){const coord=document.createElement("span");coord.className="coords";coord.textContent=8-r;el.append(coord);}
  el.addEventListener("click",()=>clickSquare(sq));board.append(el);
 }));
 $("turnLabel").textContent=(game.turn()==="w"?"White":"Black")+" to move"+(game.in_check()?" · Check":"");$("fenInput").value=game.fen();
}
function clickSquare(sq){
 if(busy)return;const piece=game.get(sq);
 if(selected&&legalTargets.includes(sq)){const move=game.move({from:selected,to:sq,promotion:"q"});if(move){selected=null;legalTargets=[];renderBoard();return;}}
 if(piece&&piece.color===game.turn()){selected=sq;legalTargets=game.moves({square:sq,verbose:true}).map(m=>m.to);}else{selected=null;legalTargets=[];}renderBoard();
}
function uciToMove(chess,uci){if(!uci||uci.length<4)return null;return chess.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]||"q"});}
function pgnFromUci(fen,line){const replay=new Chess(fen);for(const uci of line.trim().split(/\s+/)){if(!uci)continue;const move=uciToMove(replay,uci);if(!move)break;}return replay.pgn();}
function renderResults(items){
 const box=$("results");box.innerHTML="";$("resultCount").textContent=items.length+" candidates";
 if(!items.length){box.innerHTML='<p class="empty">No candidate lines returned. Try a lower depth or check the engine files.</p>';return;}
 const best=items.reduce((a,b)=>Math.max(a,b.rootScore),-Infinity);items.sort((a,b)=>b.rankScore-a.rankScore);
 items.forEach((it,i)=>{const row=document.createElement("div");row.className="candidate";const diff=Math.abs(best-it.rootScore)/100,tag=it.sacrifice&&diff<=0.45?"SACRIFICE · SOUND":"ENGINE CANDIDATE";
  row.innerHTML='<span class="rank">'+String(i+1).padStart(2,"0")+'</span><div><strong>'+it.move+'</strong><small>'+it.line+'</small><button class="watch-line secondary">Watch game</button></div><span class="tag '+(tag.startsWith("ENGINE")?"neutral":"")+'">'+tag+'</span>';row.querySelector(".watch-line").addEventListener("click",()=>{const pgn=pgnFromUci(searchRootFen,it.line);location.href="viewer.html?pgn="+encodeURIComponent(pgn);});
  row.title="Root evaluation "+(it.rootScore/100)+" pawns; sacrifice heuristic "+(it.sacrifice?"yes":"no");box.append(row);
 });
}
async function runSearch(){
 if(!ready||busy)return;busy=true;$("analyzeBtn").disabled=true;$("stopBtn").disabled=false;
 const token=++searchToken,rootFen=game.fen(),rootTurn=game.turn(),width=+$("width").value,depth=+$("depth").value,plies=+$("plies").value,budget=+$("budget").value;
 searchRootFen=rootFen;const tree=$("tree");tree.innerHTML="";const queue=[{fen:rootFen,ply:0,path:""}],seen=new Set(),firstMap=new Map();explored=0;
 $("progressText").textContent="Searching candidate positions…";$("progressBar").style.width="0%";
 try{
  while(queue.length&&explored<budget&&token===searchToken){
   const node=queue.shift();if(node.ply>=plies||seen.has(node.fen))continue;seen.add(node.fen);
   const lines=await analyzeFen(node.fen,depth,width,token);if(token!==searchToken)break;explored++;
   const nodeTurn=new Chess(node.fen).turn(),tg=document.createElement("div");tg.className="tree-node";tg.style.marginLeft=(node.ply*16)+"px";tg.textContent=(node.path||"Root position")+" · depth "+depth+" · "+lines.length+" lines";tree.append(tg);
   for(const line of lines){
    if(!line.pv.length)continue;const branch=new Chess(node.fen),move=uciToMove(branch,line.pv[0]);if(!move)continue;
    const rootScore=(rootTurn===nodeTurn?1:-1)*(line.kind==="mate"?(line.score>0?100000:-100000):line.score);
    if(node.ply===0){
     const after=new Chess(rootFen),played=uciToMove(after,line.pv[0]);if(!played)continue;
     const threatened=after.moves({verbose:true}).some(reply=>reply.to===played.to&&!!reply.captured),sacrificed=threatened&&values[played.piece]>=3;
     firstMap.set(line.pv[0],{move:played.san,line:line.pv.slice(0,Math.min(plies,8)).join(" "),rootScore,sacrifice:sacrificed,rankScore:rootScore+(sacrificed&&Math.abs(rootScore-lines[0].score)<=45?8:0)});
    }
    if(node.ply+1<plies&&explored+queue.length<budget)queue.push({fen:branch.fen(),ply:node.ply+1,path:(node.path?node.path+" ":"")+move.san});
   }
   $("progressBar").style.width=Math.min(100,explored/budget*100)+"%";
   $("progressText").textContent="Explored "+explored.toLocaleString()+" / "+budget.toLocaleString()+" positions · "+queue.length.toLocaleString()+" queued";
   if(explored%5===0)await new Promise(r=>setTimeout(r,0));
  }
  if(token===searchToken){renderResults([...firstMap.values()]);$("treeCount").textContent=explored.toLocaleString()+" positions explored";$("progressText").textContent="Finished: "+explored.toLocaleString()+" positions explored.";$("progressBar").style.width="100%";}
 }catch(e){$("progressText").textContent="Search error: "+e.message;}
 finally{if(token===searchToken){busy=false;$("analyzeBtn").disabled=false;$("stopBtn").disabled=true;}}
}
function stopSearch(){searchToken++;if(worker)worker.postMessage("stop");if(cancelActive)cancelActive();busy=false;$("analyzeBtn").disabled=!ready;$("stopBtn").disabled=true;$("progressText").textContent="Search stopped.";}
async function copyText(value){try{await navigator.clipboard.writeText(value);$("copyStatus").textContent="Copied to clipboard.";}catch(e){const area=document.createElement("textarea");area.value=value;document.body.append(area);area.select();document.execCommand("copy");area.remove();$("copyStatus").textContent="Copied to clipboard.";}}
function positionHistory(){const replay=new Chess(gameStartFen),positions=[replay.fen()];for(const move of game.history({verbose:true})){replay.move(move);positions.push(replay.fen());}return positions;}
$("copyPgnBtn").addEventListener("click",()=>{const pgn=game.pgn()||"[No moves played yet]";copyText(gameStartFen===new Chess().fen()?pgn:'[SetUp "1"]\\n[FEN "'+gameStartFen+'"]\\n\\n'+pgn);});
$("copyFenBtn").addEventListener("click",()=>copyText(positionHistory().map((fen,i)=>"Ply "+i+": "+fen).join("\n")));
$("copyUciBtn").addEventListener("click",()=>copyText(game.history({verbose:true}).map(m=>m.from+m.to+(m.promotion||"")).join(" ")));
$("copyAllBtn").addEventListener("click",()=>copyText("PGN\n"+(game.pgn()||"[No moves played yet]")+"\n\nFEN positions\n"+positionHistory().map((fen,i)=>"Ply "+i+": "+fen).join("\n")));
$("analyzeBtn").addEventListener("click",runSearch);$("stopBtn").addEventListener("click",stopSearch);
$("undoBtn").addEventListener("click",()=>{if(!busy){game.undo();selected=null;legalTargets=[];renderBoard();}});
$("resetBtn").addEventListener("click",()=>{if(!busy){game.reset();gameStartFen=game.fen();selected=null;legalTargets=[];renderBoard();}});
$("flipBtn").addEventListener("click",()=>{flipped=!flipped;renderBoard();});
$("loadFenBtn").addEventListener("click",()=>{if(busy)return;try{game=new Chess($("fenInput").value.trim());gameStartFen=game.fen();selected=null;legalTargets=[];renderBoard();}catch(e){alert("Invalid FEN position.");}});
["width","depth","plies","budget"].forEach(id=>$(id).addEventListener("input",()=>$(id+"Out").textContent=$(id).value));
$("engineJs").addEventListener("change",()=>{ready=false;$("analyzeBtn").disabled=true;setState("Select WASM file");});
$("engineWasm").addEventListener("change",()=>{ready=false;$("analyzeBtn").disabled=true;if($("engineJs").files[0])engine();});
renderBoard();setState("Load both engine files");
})();