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
  #requests = new Map();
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
  listPools() { return [...this.#pools.keys()].map(id=>this.capacity(id)); }
  quote({poolId,amount,ttl}) {
    const n=units(amount); if (!Number.isSafeInteger(ttl)||ttl<1||ttl>86400) throw new Error('ttl must be 1..86400 seconds');
    const p=this.capacity(poolId);
    return {poolId,amount:String(n),ttl,available:p.available,fillable:n<=BigInt(p.available),mode:'simulation'};
  }
  reserve(input, { idempotencyKey } = {}) {
    if (idempotencyKey !== undefined) {
      key(idempotencyKey);
      const prior = this.#requests.get(idempotencyKey);
      if (prior) {
        if (prior.poolId !== input.poolId || prior.amount !== input.amount || prior.ttl !== input.ttl) throw new Error('idempotency key conflict');
        return this.get(prior.id);
      }
    }
    const q=this.quote(input); if (!q.fillable) throw new Error('insufficient capacity');
    const now=this.#now(), amount=units(q.amount), p=this.#pool(q.poolId);
    const r={id:randomUUID(),poolId:q.poolId,amount,createdAt:now,expiresAt:now+q.ttl,status:'reserved'};
    p.locked+=amount; this.#reservations.set(r.id,r);
    if (idempotencyKey !== undefined) this.#requests.set(idempotencyKey,{id:r.id,poolId:q.poolId,amount:q.amount,ttl:q.ttl});
    return this.#view(r);
  }
  snapshot() {
    this.#sweep(this.#now());
    return {version:1,pools:[...this.#pools].map(([id,p])=>({id,capacity:String(p.capacity)})),reservations:[...this.#reservations.values()].map(r=>this.#view(r)),requests:[...this.#requests].map(([key,r])=>({key,...r}))};
  }
  static restore(data, options={}) {
    if (!data || data.version!==1 || !Array.isArray(data.pools) || !Array.isArray(data.reservations) || !Array.isArray(data.requests)) throw new Error('invalid snapshot');
    const e=new LiquidityEngine(options);
    for(const p of data.pools)e.addPool(p.id,p.capacity);
    for(const r of data.reservations) {
      key(r.id); if(e.#reservations.has(r.id))throw new Error('duplicate reservation');
      const p=e.#pool(r.poolId), amount=units(r.amount);
      if(!['reserved','settled','released','expired'].includes(r.status)||!Number.isSafeInteger(r.createdAt)||r.createdAt<0||!Number.isSafeInteger(r.expiresAt)||r.expiresAt-r.createdAt<1||r.expiresAt-r.createdAt>86400)throw new Error('invalid reservation');
      if(r.status==='reserved')p.locked+=amount;
      if(r.status==='settled')p.consumed+=amount;
      if(p.locked+p.consumed>p.capacity)throw new Error('snapshot exceeds capacity');
      e.#reservations.set(r.id,{id:r.id,poolId:r.poolId,amount,createdAt:r.createdAt,expiresAt:r.expiresAt,status:r.status});
    }
    for(const req of data.requests) {
      key(req.key);const r=e.#reservations.get(req.id);
      if(!r||e.#requests.has(req.key)||r.poolId!==req.poolId||String(r.amount)!==req.amount||r.expiresAt-r.createdAt!==req.ttl)throw new Error('invalid idempotency record');
      e.#requests.set(req.key,{id:req.id,poolId:req.poolId,amount:req.amount,ttl:req.ttl});
    }
    e.#sweep(e.#now());return e;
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
