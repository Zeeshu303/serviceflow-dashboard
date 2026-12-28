import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { openDatabase, dateOffset } from '../server/db.js';
import { createApp } from '../server/index.js';

async function fixture(t) {
  const db=openDatabase(':memory:');
  const server=createApp(db).listen(0,'127.0.0.1');
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));db.close();});
  return async(path,method='GET',body)=>{
    const response=await fetch(base+'/api'+path,{method,headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:response.status,data:response.status===204?null:await response.json()};
  };
}

const newOrder = (overrides={})=>({
  title:'Inspect test unit',client_id:1,service:'Inspection',status:'Scheduled',priority:'Normal',technician:'Alex Morgan',scheduled_date:dateOffset(),amount:128.5,notes:'Test only',...overrides
});
test('seeded workspace has joined, fictional order and client records',async t=>{
  const request=await fixture(t);
  const {data:orders}=await request('/orders');
  const {data:clients}=await request('/clients');
  assert.equal(orders.length,12);
  assert.equal(clients.length,7);
  assert.equal(typeof orders[0].amount,'number');
  assert.ok(orders.every(o=>o.client_name&&/^WO-\d+$/.test(o.code)));
  assert.ok(clients.every(c=>c.email.endsWith('@example.com')));
  assert.equal(clients.reduce((sum,c)=>sum+c.order_count,0),orders.length);
});
test('create, update, complete, filter and delete work order',async t=>{
  const request=await fixture(t);
  const before=(await request('/overview')).data;
  const created=await request('/orders','POST',newOrder());
  assert.equal(created.status,201);
  assert.equal(created.data.amount,128.5);
  assert.equal(created.data.completed_date,null);
  const {id}=created.data;
  assert.equal((await request('/orders?search=Inspect%20test&status=Scheduled')).data[0].id,id);
  const updated=await request('/orders/'+id,'PATCH',{title:'Updated title',status:'Completed',priority:'Urgent'});
  assert.equal(updated.status,200);
  assert.equal(updated.data.completed_date,dateOffset());
  assert.equal(updated.data.priority,'Urgent');
  const after=(await request('/overview')).data;
  assert.equal(after.completedWeek,before.completedWeek+1);
  assert.equal(after.revenueWeek,before.revenueWeek+128.5);
  assert.equal((await request('/orders/'+id,'DELETE')).status,204);
  assert.equal((await request('/orders/'+id)).status,404);
  assert.deepEqual((await request('/overview')).data,before);
});
test('validation rejects missing clients, invalid dates, choices, negative and fractional-cent amounts',async t=>{
  const request=await fixture(t);
  for(const change of [{client_id:999},{scheduled_date:'2026-02-30'},{status:'Bad'},{priority:'Bad'},{service:'Bad'},{amount:-10},{amount:0.001},{title:''}]){
    const result=await request('/orders','POST',newOrder(change));
    assert.equal(result.status,400,JSON.stringify(change));
    assert.equal(typeof result.data.message,'string');
  }
  assert.equal((await request('/orders?status=bad')).status,400);
  assert.equal((await request('/orders?search=%25')).data.length,0);
});
test('client create and edit return accurate joined work-order stats; duplicate names prevented',async t=>{
  const request=await fixture(t);
  const body={name:'Demo Business',contact:'Demo Person',email:'demo@example.com',location:'Demo City'};
  const client=await request('/clients','POST',body);
  assert.equal(client.status,201);
  assert.equal((await request('/clients','POST',{...body,name:'DEMO BUSINESS'})).status,409);
  assert.equal((await request('/clients','POST',{...body,name:'Other',email:'oops'})).status,400);
  await request('/orders','POST',newOrder({client_id:client.data.id,status:'Completed'}));
  const renamed=await request('/clients/'+client.data.id,'PATCH',{name:'Renamed Demo'});
  assert.equal(renamed.data.name,'Renamed Demo');
  const row=(await request('/clients')).data.find(c=>c.id===client.data.id);
  assert.equal(row.order_count,1);
  assert.equal(row.completed_revenue,128.5);
  assert.equal((await request('/orders?search=Renamed%20Demo')).data.length,1);
});
test('file database persists modifications after closing and reopening',async t=>{
  const temp=mkdtempSync(join(tmpdir(),'serviceflow-db-'));
  t.after(()=>rmSync(temp,{recursive:true,force:true}));
  const path=join(temp,'demo.sqlite');
  let db=openDatabase(path);
  db.prepare('UPDATE orders SET title=? WHERE id=1').run('Persisted edit');
  db.close();
  db=openDatabase(path);
  assert.equal(db.prepare('SELECT title FROM orders WHERE id=1').get().title,'Persisted edit');
  assert.equal(db.prepare('SELECT count(*) AS total FROM orders').get().total,12);
  db.close();
});
