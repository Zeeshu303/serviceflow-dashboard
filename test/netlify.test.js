import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createHandler } from '../netlify/functions/api.mjs';
import { dateOffset } from '../server/db.js';

function fixture(){
  const records=new Map();
  let counter=0;
  const store={
    async getWithMetadata(key,options){ assert.equal(options.consistency,'strong'); return records.get(key)??null; },
    async set(key,value,options){ const old=records.get(key); if(options.onlyIfNew&&old||options.onlyIfMatch&&options.onlyIfMatch!==old?.etag) return {modified:false}; const etag=String(++counter); const data=Uint8Array.from(value).buffer; records.set(key,{data,etag});return {modified:true,etag}; }
  };
  const call=async(path,token,method='GET',body)=> {
    // New handler each call represents a separate invocation and database.
    const res=await createHandler(()=>store)(new Request('https://demo.test/api'+path,{method,headers:{'x-serviceflow-session':token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}));
    return {status:res.status,data:res.status===204?null:await res.json()};
  };
  return call;
}
test('Netlify handler serves seed data, refresh-safe CRUD and isolated visitors',async()=>{
  const call=fixture(), a=randomUUID(), b=randomUUID();
  const meta=await call('/meta',a);assert.equal(meta.status,200);assert.equal(meta.data.today,dateOffset());
  assert.equal((await call('/orders',a)).data.length,12);
  assert.equal((await call('/clients',a)).data.length,7);
  const c=await call('/clients',a,'POST',{name:'Demo client',contact:'Test only',email:'fictional@example.com',location:'Test location'});
  assert.equal(c.status,201,JSON.stringify(c));
  const o=await call('/orders',a,'POST',{title:'Hosted QA',client_id:c.data.id,service:'Inspection',status:'Scheduled',priority:'Normal',technician:'Unassigned',scheduled_date:dateOffset(),amount:25,notes:'Demo'});
  assert.equal(o.status,201,JSON.stringify(o));
  assert.equal((await call('/orders?search=Hosted%20QA',a)).data.length,1);
  assert.equal((await call('/orders',b)).data.length,12);
  assert.equal((await call('/clients',b)).data.length,7);
  assert.equal((await call('/orders/'+o.data.id,a,'PATCH',{status:'Completed'})).data.status,'Completed');
  assert.equal((await call('/orders/'+o.data.id,a,'DELETE')).status,204);
  assert.equal((await call('/orders/'+o.data.id,a)).status,404);
  assert.equal((await call('/clients/'+c.data.id,a,'PATCH',{name:'Renamed fictional client'})).data.name,'Renamed fictional client');
  assert.equal((await call('/meta','bad')).status,400);
});
test('concurrent changes cannot overwrite existing saved workspace',async()=>{
  const call=fixture(), token=randomUUID();
  const results=await Promise.all([
    call('/clients',token,'POST',{name:'Demo A',contact:'Test',email:'a@example.com',location:'Test'}),
    call('/clients',token,'POST',{name:'Demo B',contact:'Test',email:'b@example.com',location:'Test'})
  ]);
  assert.deepEqual(results.map(x=>x.status).sort(),[201,409]);
  assert.equal((await call('/clients',token)).data.length,8);
});
