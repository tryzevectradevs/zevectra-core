import test from 'node:test';
import assert from 'node:assert/strict';
import { LiquidityEngine,units } from '../src/index.js';
const setup=()=>{let now=100; const e=new LiquidityEngine({clock:()=>now}); e.addPool('demo','100');return {e,tick:n=>{now+=n}};};
test('reserve and release preserves capacity',()=>{const {e}=setup();const r=e.reserve({poolId:'demo',amount:'60',ttl:10});assert.equal(e.capacity('demo').available,'40');assert.throws(()=>e.reserve({poolId:'demo',amount:'41',ttl:10}));e.release(r.id);assert.equal(e.capacity('demo').available,'100');assert.throws(()=>e.settle(r.id));});
test('expiry restores capacity exactly at deadline',()=>{const {e,tick}=setup();const r=e.reserve({poolId:'demo',amount:'100',ttl:5});tick(5);assert.equal(e.get(r.id).status,'expired');assert.equal(e.capacity('demo').available,'100');});
test('settlement consumes capacity',()=>{const {e}=setup();const r=e.reserve({poolId:'demo',amount:'20',ttl:1});e.settle(r.id);assert.equal(e.capacity('demo').available,'80');assert.equal(e.verify(r.id).active,false);});
test('integer validation',()=>{for(const a of ['0','-1','1.2','01',1])assert.throws(()=>units(a));assert.equal(units('9007199254740993'),9007199254740993n);});
