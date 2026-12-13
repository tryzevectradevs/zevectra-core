import { randomUUID } from 'node:crypto';

export function units(value) {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,77}$/.test(value)) throw new Error('amount must be a positive integer string');
  const n = BigInt(value);
  if (n >= 2n ** 256n) throw new Error('amount exceeds uint256');
  return n;
}
function key(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9._:-]{1,100}$/.test(value)) throw new Error('invalid identifier');
  return value;
}
export class LiquidityEngine {
  #pools = new Map();
  #reservations = new Map();
  #clock;
  constructor({ clock = () => Math.floor(Date.now()/1000) } = {}) { this.#clock = clock; }
  #now() { const n = this.#clock(); if (!Number.isSafeInteger(n) || n < 0) throw new Error('invalid clock'); return n; }
  addPool(id, capacity) {
    key(id); if (this.#pools.has(id)) throw new Error('pool exists');
    this.#pools.set(id,{capacity:units(capacity), locked:0n, consumed:0n});
    return this.capacity(id);
  }
  #pool(id) { const p=this.#pools.get(key(id)); if (!p) throw new Error('unknown pool'); return p; }
  #sweep(now) {
    for (const r of this.#reservations.values()) if (r.status==='reserved' && r.expiresAt<=now) {
      this.#pool(r.poolId).locked-=r.amount; r.status='expired';
    }
  }
  capacity(id) {
    this.#sweep(this.#now()); const p=this.#pool(id);
    return {poolId:id,capacity:String(p.capacity),locked:String(p.locked),consumed:String(p.consumed),available:String(p.capacity-p.locked-p.consumed)};
  }
  quote({poolId,amount,ttl}) {
    const n=units(amount); if (!Number.isSafeInteger(ttl)||ttl<1||ttl>86400) throw new Error('ttl must be 1..86400 seconds');
    const p=this.capacity(poolId);
    return {poolId,amount:String(n),ttl,available:p.available,fillable:n<=BigInt(p.available),mode:'simulation'};
  }
  reserve(input) {
    const q=this.quote(input); if (!q.fillable) throw new Error('insufficient capacity');
    const now=this.#now(), amount=units(q.amount), p=this.#pool(q.poolId);
    const r={id:randomUUID(),poolId:q.poolId,amount,createdAt:now,expiresAt:now+q.ttl,status:'reserved'};
    p.locked+=amount; this.#reservations.set(r.id,r); return this.#view(r);
  }
  #view(r) { return {...r,amount:String(r.amount),mode:'simulation'}; }
  #get(id) { this.#sweep(this.#now()); const r=this.#reservations.get(key(id)); if (!r) throw new Error('unknown reservation'); return r; }
  get(id) { return this.#view(this.#get(id)); }
  verify(id) { const r=this.get(id); return {id,active:r.status==='reserved',status:r.status,mode:'simulation'}; }
  release(id) { return this.#finish(id,'released'); }
  settle(id) { return this.#finish(id,'settled'); }
  #finish(id,status) {
    const r=this.#get(id); if(r.status!=='reserved') throw new Error('reservation not active');
    const p=this.#pool(r.poolId); p.locked-=r.amount;
    if(status==='settled') p.consumed+=r.amount;
    r.status=status; return this.#view(r);
  }
}
