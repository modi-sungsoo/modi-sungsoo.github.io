"use strict";
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {execFileSync}=require("node:child_process");
const {runInNewContext}=require("node:vm");
const {performance}=require("node:perf_hooks");
const root=join(__dirname,"..");
const check=(x,m)=>{if(!x)throw Error(m);};
const seedRng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
function replay(DV,seed,n,expert,profile=false){
  const rng=seedRng(seed), botRng=seedRng(seed^0x51de);
  const config={first:0,expert,players:Array.from({length:n},(_,seat)=>({name:"P"+seat,bot:true,level:"hard"}))};
  const spans={newGame:[],botStep:[],apply:[]};
  const timed=(key,fn)=>{if(!profile)return fn();const t=performance.now();const r=fn();spans[key].push(performance.now()-t);return r;};
  let st=timed("newGame",()=>DV.newGame(config,rng)),steps=0,maxBoard=1;
  check(st.board["0,0"]?.t==="station","starting station");
  while(st.phase.type!=="end"){
    check(++steps<=400,"match exceeds 400 actions");
    const actor=timed("botStep",()=>DV.botStep(st,botRng));
    check(actor && DV.actors(st).includes(actor.seat),"no legal active bot");
    const next=timed("apply",()=>DV.apply(st,actor.seat,actor.a));
    check(next.v===st.v+1 && DV.connected(next.board),"state version or connected board");
    check(next.players.every(p=>p.meeples>=0 && p.plus>=0),"negative resource count");
    maxBoard=Math.max(maxBoard,Object.keys(next.board).length); st=next;
  }
  check(st.phase.rows.length===n && st.phase.winners.length>0,"missing results");
  check(st.phase.rows.every(r=>r.total===DV.score(st,r.seat)),"result differs from scoring engine");
  return {board:st.board,result:st.phase,steps,maxBoard,spans};
}
function p0(DV){
  const a=replay(DV,123,2,false),b=replay(DV,123,2,false);
  check(JSON.stringify(a)===JSON.stringify(b),"same seed yields different game");
  console.log("PASS P0 seeded replay:",a.steps,"actions");
}
function p1(DV){
  const board={"0,0":{t:"home",m:0},"1,0":{t:"school"},"0,1":{t:"cemetery"}};
  check(DV.tileScore({board},"0,0")===3,"school +6, cemetery -3 on adjacent home");
  let matches=0;
  for(let s=1;s<=12;s++)for(const n of [2,3,4])for(const expert of [false,true]){replay(DV,s,n,expert);matches++;}
  console.log("PASS P1 scoring and seeded replay matrix:",matches,"matches");
}
function perf(DV){
  const fixture={seed:2,n:4,expert:true};
  const run=profile=>replay(DV,fixture.seed,fixture.n,fixture.expert,profile);
  for(let i=0;i<3;i++)run(false);
  const samples={newGame:[],botStep:[],apply:[]}; let boardTiles=0;
  for(let i=0;i<9;i++){
    const {spans,maxBoard}=run(true);boardTiles=maxBoard;
    for(const k in spans)samples[k].push(...spans[k]);
  }
  const nodeMs={};
  for(const [k,a] of Object.entries(samples)){
    a.sort((x,y)=>x-y);
    nodeMs[k]={count:a.length,mean:a.reduce((s,x)=>s+x,0)/a.length,p95:a[Math.ceil(a.length*.95)-1]};
  }
  let revision=null;try{revision=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();}catch{}
  console.log(JSON.stringify({utc:new Date().toISOString(),revision,node:process.version,fixture,boardTiles,nodeMs,browserFps:null},null,2));
}
const [mode="affected",base="HEAD",head]=process.argv.slice(2);
try{
  check(["p0","p1","perf","affected"].includes(mode),"usage: node tools/qa.js p0|p1|perf|affected [base] [head]");
  let selected=mode;
  if(mode==="affected"){
    const refPattern=/^[A-Za-z0-9][A-Za-z0-9/_.^~-]*$/;
    check(refPattern.test(base) && (!head || refPattern.test(head)),"invalid git ref");
    let names;
    try{
      names=execFileSync("git",["diff","--no-renames","--name-only","-z",base,...(head?[head]:[]),"--"],{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).split("\0");
      if(!head)names.push(...execFileSync("git",["ls-files","--others","--exclude-standard","-z"],{cwd:root,encoding:"utf8"}).split("\0"));
    }catch(e){throw Error("UNABLE: changed files unavailable; supply an existing base ref");}
    selected=names.some(x=>x==="design-village/index.html"||x==="tools/qa.js")?"p1":names.some(x=>x==="index.html"||x.startsWith("design-village/"))?"p0":"skip";
  }
  if(selected==="skip")console.log("SKIP: no affected Design Village runtime or QA files");
  else{
    const html=readFileSync(join(root,"design-village","index.html"),"utf8");
    const blocks=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
    const core=blocks.find(([,s])=>/module\.exports\s*=\s*DV\s*;/.test(s));
    check(core,"Design Village DV core script not found");
    const mod={exports:null};
    runInNewContext(core[1],{module:mod},{filename:"design-village/index.html:DV",timeout:1500});
    check(mod.exports?.newGame,"DV public core export missing");
    if(selected==="perf")perf(mod.exports);
    else {p0(mod.exports);if(selected==="p1")p1(mod.exports);}
  }
}catch(e){console.error(e.message.startsWith("UNABLE")?e.message:"FAIL "+e.message);process.exitCode=e.message.startsWith("UNABLE")?2:1;}
