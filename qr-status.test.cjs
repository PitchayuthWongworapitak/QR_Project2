const test = require("node:test");
const assert = require("node:assert/strict");
const make = require("./qr-status.cjs");
const now = Date.parse("2026-12-24T10:00:00Z");
const pending = { status: "Pending", expiredAt: "2026-12-24T17:01:00+07:00" };

for (const [label, data, http, status] of [
  ["pending", pending, 200, "Pending"],
  ["at expiry", {...pending, expiredAt: new Date(now).toISOString()}, 200, "Expired"],
  ["past expiry", {...pending, expiredAt: new Date(now-1).toISOString()}, 200, "Expired"],
  ["already expired", {...pending, status:"Expired"}, 200, "Expired"],
  ["paid stays paid", {status:"Paid",expiredAt:"2025-01-01",payer_id:"private"}, 200, "Paid"],
  ["missing", null, 404, null],
  ["null status", {...pending,status:null}, 500, null],
  ["missing expiry", {...pending,expiredAt:null}, 500, null],
  ["database error", null, 503, null],
  ["exception", null, 503, null],
  ["blank", null, 400, null]
]) test(label, async () => {
  const calls = [];
  const db = {
    from(x) { calls.push(x); return this; },
    select(x) { calls.push(x); return this; },
    eq(k,v) { calls.push(k,v); return this; },
    async maybeSingle() {
      if (label === "exception") throw Error("private");
      return {data, error:label === "database error" ? {code:"TEST"} : null};
    }
  };
  const res = {
    set(k,v) { this[k]=v; },
    status(n) {this.http=n;return this;},
    json(x) {this.body=x;}
  };
  await make(db,()=>now)({params:{code:label==="blank"?" ":"abc/123"}},res);
  assert.deepEqual(calls,label==="blank"?[]:["QRCode","status,expiredAt","qrString","abc/123"]);
  assert.equal(res.http,http);
  assert.equal(res["Cache-Control"],"no-store");
  assert.equal(res.body.status,status);
  assert.equal(res.body.matched,status==="Paid");
  assert.equal(res.body.name,null);
  assert.equal(Boolean(res.body.error),http!==200);
  assert.ok(!JSON.stringify(res.body).includes("private"));
});
