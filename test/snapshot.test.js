import test from 'node:test';
import assert from 'node:assert/strict';
import {LiquidityEngine} from '../src/index.js';
test('replay survives snapshot restore and rejects conflicts',()=>{
 let now=100;const clock=()=>now;const e=new LiquidityEngine({clock});e.addPool('demo','100');
 const input={poolId:'demo',amount:'60',ttl:10};
 const r=e.reserve(input,{idempotencyKey:'request-1'});
 assert.equal(e.reserve(input,{idempotencyKey:'request-1'}).id,r.id);
 const copy=LiquidityEngine.restore(JSON.parse(JSON.stringify(e.snapshot())),{clock});
 assert.equal(copy.capacity('demo').available,'40');
 assert.equal(copy.reserve(input,{idempotencyKey:'request-1'}).id,r.id);
 assert.throws(()=>copy.reserve({...input,amount:'61'},{idempotencyKey:'request-1'}),/conflict/);
 now=110;assert.equal(copy.get(r.id).status,'expired');assert.equal(copy.capacity('demo').available,'100');
});
test('restore recomputes accounting and rejects impossible snapshots',()=>{
 const e=new LiquidityEngine({clock:()=>100});e.addPool('demo','100');
 const a=e.reserve({poolId:'demo',amount:'60',ttl:10});e.settle(a.id);
 e.reserve({poolId:'demo',amount:'20',ttl:10});
 const data=e.snapshot();const copy=LiquidityEngine.restore(data,{clock:()=>100});
 assert.equal(copy.capacity('demo').available,'20');assert.equal(copy.capacity('demo').consumed,'60');
 data.pools[0].capacity='10';assert.throws(()=>LiquidityEngine.restore(data),/capacity/);
});
