import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(new URL('../src/simulator.worker.js',import.meta.url),'utf8');const context=vm.createContext({performance,postMessage:()=>{},onmessage:null});vm.runInContext(source,context);
const card=(c:string)=>'cdhs'.indexOf(c[1])*13+'23456789TJQKA'.indexOf(c[0]);const score=(s:string)=>vm.runInContext(`evaluate(${JSON.stringify(s.split(' ').map(card))})`,context);
test('straight flush > quads > full house > flush > straight',()=>{const hands=['As Ks Qs Js Ts 2h 3c','As Ah Ad Ac Ks 2h 3c','As Ah Ad Ks Kh 2h 3c','As Js 8s 5s 2s Kh Qc','As Kd Qh Jc Ts 2h 3c'];for(let i=0;i<hands.length-1;i++)assert.ok(score(hands[i])>score(hands[i+1]));});
test('wheel loses to six-high straight, and seven-card ordering is irrelevant',()=>{assert.ok(score('6s 5d 4h 3c 2s Ah Kc')>score('As 2d 3h 4c 5s Qh Jc'));assert.equal(score('As Ks Qs Js Ts 2h 3c'),score('3c Ts 2h Ks Qs As Js'));});
test('simulation counts every outcome and identical board hands tie',()=>{const messages:any[]=[];context.postMessage=(v:any)=>messages.push(v);vm.runInContext(`onmessage({data:{hole:[${['As','Ah','Ks','Kh'].map(card)}],n:40}})`,context);const final=messages.at(-1);assert.equal(final.complete,true);assert.equal(final.wins.reduce((a:number,b:number)=>a+b,0),40);assert.equal(score('2c 3d As Ks Qs Js Ts'),score('4c 5d As Ks Qs Js Ts'));});
function solve(hole:string[],board:string[],extra:Record<string,unknown>={}){const messages:any[]=[];const ctx=vm.createContext({performance,postMessage:(v:any)=>messages.push(v),onmessage:null});vm.runInContext(source,ctx);const input={hole:hole.map(card),board:board.map(card),n:40,...extra};vm.runInContext(`onmessage({data:${JSON.stringify(input)}})`,ctx);return {final:messages.at(-1),messages}}
test('flop enumerates 990 legal runouts, including the unique runner-runner quads win',()=>{const {final}=solve(['As','Ah','Kc','Kh'],['Ks','Kd','2c']);assert.equal(final.method,'exact');assert.equal(final.n,990);assert.deepEqual(Array.from(final.wins),[1,989,0]);});
test('turn enumerates 44 rivers and a 15-out draw has exact 15/44 equity',()=>{const {final}=solve(['As','2s','Kh','Kd'],['Qs','8s','3c','4d']);assert.equal(final.n,44);assert.deepEqual(Array.from(final.wins),[15,29,0]);assert.equal(final.method,'exact');});
test('turn drawing dead and shared royal river are evaluated correctly',()=>{const dead=solve(['As','Ah','Kc','Kh'],['Ks','Kd','2c','3d']).final;assert.deepEqual(Array.from(dead.wins),[0,44,0]);const tie=solve(['2c','3c','4d','5d'],['As','Ks','Qs','Js','Ts']).final;assert.equal(tie.n,1);assert.deepEqual(Array.from(tie.wins),[0,0,1]);assert.equal((tie.wins[0]+tie.wins[2]/2)/tie.n,.5)});
test('fixed made royal cannot lose on flop; Monte Carlo also respects known board',()=>{for(const exact of [true,false]){const {final}=solve(['As','Ks','2c','2d'],['Qs','Js','Ts'],{exact,n:25});assert.equal(final.wins[0],final.n);assert.equal(final.wins[1],0);assert.equal(final.wins[2],0)}});
test('rejects duplicate cards, partial flop and invalid trial count',()=>{assert.ok(solve(['As','Ah','Ks','Kh'],['As','2c','3d']).final.error);assert.ok(solve(['As','As','Ks','Kh'],[]).final.error);assert.ok(solve(['As','Ah','Ks','Kh'],['2c']).final.error);assert.ok(solve(['As','Ah','Ks','Kh'],[],{n:0}).final.error)});
test('turn outs match exact wins and exclude all known blockers',()=>{const hole=['As','2s','Kh','Kd'],board=['Qs','8s','3c','4d'];const {final}=solve(hole,board);assert.equal(final.outs.player,0);assert.equal(final.outs.winCards.length,15);assert.equal(final.outs.remaining,44);assert.ok(final.outs.winCards.every((c:number)=>![...hole,...board].map(card).includes(c)));assert.equal(new Set(final.outs.winCards).size,15)});
test('flop runner-runner win is not counted as a one-card out',()=>{const {final}=solve(['As','Ah','Kc','Kh'],['Ks','Kd','2c']);assert.equal(final.outs.player,0);assert.equal(final.outs.winCards.length,0);assert.equal(final.wins[0],1);assert.equal(final.outs.remaining,45)});
test('outs count current made-hand loser even when a draw has over 50% equity',()=>{const {final}=solve(['Js','Ts','2c','2d'],['Qs','9s','3h']);assert.equal(final.outs.player,0);assert.ok(final.outs.winCards.length>0);assert.ok((final.wins[0]+final.wins[2]/2)/final.n>.5)});
test('tie rivers are separate from winning outs and river/preflop have no outs',()=>{const {final}=solve(['2c','3c','4d','5d'],['As','Ks','Qs','Js']);assert.equal(final.outs.player,0);assert.ok(final.outs.tieCards.includes(card('Ts')));assert.ok(!final.outs.winCards.includes(card('Ts')));assert.equal(solve(['As','Ah','Ks','Kh'],[]).final.outs,null);assert.equal(solve(['2c','3c','4d','5d'],['As','Ks','Qs','Js','Ts']).final.outs,null)});

test('made-hand categories are exclusive and separate royal from lower straight flushes',()=>{
 const fixtures=[
  ['As Kd Qh Jc Ts 2h 3c',0],['As Js 8s 5s 2s Kh Qc',1],
  ['As Ah Ad Ks Kh 2h 3c',2],['As Ah Ad Ac Ks 2h 3c',3],
  ['9s 8s 7s 6s 5s Ah Kc',4],['As Ks Qs Js Ts 2h 3c',5],
  ['As Ah Ad Ks Qh 2h 3c',-1],['As Ah Kd Ks Qh 2h 3c',-1],
  ['As Ks 9s 8s 7s 6d 5c',1], // Both straight and flush exist; count only the stronger flush.
 ] as const;
 for(const [cards,index] of fixtures)assert.equal(vm.runInContext(`madeHandIndex(${score(cards)})`,context),index,cards);
});
test('exact turn category counts include losing hands and total all legal runouts',()=>{
 const {final}=solve(['As','Ah','Kc','Kh'],['Ks','Kd','2c','3d']);
 assert.equal(final.madeHands[1][3],44); // B always has quads.
 assert.equal(final.madeHands[0][2],2); // The two remaining aces give losing full houses.
 assert.equal(final.madeHands[0].reduce((a:number,b:number)=>a+b,0),2);
 assert.equal(final.wins[0],0);
});
test('shared board royal is counted for both players only in the royal category',()=>{
 const {final}=solve(['2c','3c','4d','5d'],['As','Ks','Qs','Js','Ts']);
 for(const counts of final.madeHands)assert.deepEqual(Array.from(counts),[0,0,0,0,0,1]);
});
test('made royal remains royal across exact and sampled runouts; preflop counts stay bounded',()=>{
 for(const exact of [true,false]){
  const {final}=solve(['As','Ks','2c','2d'],['Qs','Js','Ts'],{exact,n:25});
  assert.deepEqual(Array.from(final.madeHands[0]),[0,0,0,0,0,final.n]);
 }
 const {final}=solve(['As','Ah','Ks','Kh'],[],{n:1200});
 for(const counts of final.madeHands){assert.equal(counts.length,6);assert.ok(counts.every((n:number)=>Number.isInteger(n)&&n>=0));assert.ok(counts.reduce((a:number,b:number)=>a+b,0)<=final.n)}
});
