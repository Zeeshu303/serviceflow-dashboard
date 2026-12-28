import express from 'express';
import { STATUSES, PRIORITIES, SERVICES, TECHNICIANS, dateOffset } from './db.js';

const ordersQuery = `SELECT o.*, c.name AS client_name, c.contact AS client_contact, c.location AS client_location
  FROM orders o JOIN clients c ON c.id=o.client_id`;
const serialize = o => ({ ...o, code: `WO-${String(o.id).padStart(4,'0')}`, amount: o.amount_cents / 100 });
const bad = (message, status = 400) => Object.assign(new Error(message), { status });

function requiredText(value, label, max=150) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw bad(`${label} must contain 1–${max} characters.`);
  return value.trim();
}
function parseId(value, label='ID') {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw bad(`Invalid ${label}.`);
  return n;
}
function choice(value, values, label) {
  if (!values.includes(value)) throw bad(`Invalid ${label}.`);
  return value;
}
function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw bad('Scheduled date must be YYYY-MM-DD.');
  const date = new Date(value + 'T00:00:00Z');
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0,10) !== value) throw bad('Invalid scheduled date.');
  return value;
}
function validateOrder(db, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw bad('Send an order object.');
  const title=requiredText(payload.title,'Title');
  const client_id=parseId(payload.client_id,'client');
  if (!db.prepare('SELECT id FROM clients WHERE id=?').get(client_id)) throw bad('Choose an existing client.');
  const service=choice(payload.service,SERVICES,'service');
  const status=choice(payload.status,STATUSES,'status');
  const priority=choice(payload.priority,PRIORITIES,'priority');
  const technician=choice(payload.technician,TECHNICIANS,'technician');
  const scheduled_date=parseDate(payload.scheduled_date);
  const amount=payload.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount<0 || amount>1000000 || Math.abs(amount*100-Math.round(amount*100))>1e-6) throw bad('Amount must be 0–1,000,000 with at most two decimal places.');
  const notes=payload.notes ?? '';
  if (typeof notes !== 'string' || notes.length > 1000) throw bad('Notes must be 1,000 characters or less.');
  return {title,client_id,service,status,priority,technician,scheduled_date,amount_cents: Math.round(amount*100),notes:notes.trim()};
}
function validateClient(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw bad('Send a client object.');
  const name=requiredText(payload.name,'Client name');
  const contact=requiredText(payload.contact,'Contact');
  const email=requiredText(payload.email,'Email',254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email address.');
  const location=requiredText(payload.location,'Location',200);
  return {name,contact,email,location};
}
function getOrder(db,id) {
  const record=db.prepare(ordersQuery+' WHERE o.id=?').get(id);
  if (!record) throw bad('Order not found.',404);
  return serialize(record);
}
function getClient(db,id) {
  const record=db.prepare('SELECT * FROM clients WHERE id=?').get(id);
  if (!record) throw bad('Client not found.',404);
  return record;
}
export function createApi(db) {
  const api=express.Router();
  api.use(express.json({limit:'32kb'}));
  api.get('/meta',(_req,res) => res.json({statuses:STATUSES,priorities:PRIORITIES,services:SERVICES,technicians:TECHNICIANS,today:dateOffset()}));
  api.get('/orders',(req,res) => {
    const clauses=[], args=[];
    const {search,status,priority,service}=req.query;
    if (search !== undefined) {
      if (typeof search !== 'string' || search.length>100) throw bad('Invalid search.');
      const needle='%'+search.trim().replace(/[\\%_]/g,v=>'\\'+v)+'%';
      clauses.push("(o.title LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR o.technician LIKE ? ESCAPE '\\' OR printf('WO-%04d',o.id) LIKE ? ESCAPE '\\')");
      args.push(needle,needle,needle,needle);
    }
    if(status) {clauses.push('o.status=?');args.push(choice(status,STATUSES,'status'));}
    if(priority) {clauses.push('o.priority=?');args.push(choice(priority,PRIORITIES,'priority'));}
    if(service) {clauses.push('o.service=?');args.push(choice(service,SERVICES,'service'));}
    const sql=ordersQuery+(clauses.length?' WHERE '+clauses.join(' AND '):'')+' ORDER BY CASE WHEN o.status IN (\'Completed\',\'Cancelled\') THEN 1 ELSE 0 END, o.scheduled_date ASC, o.id ASC';
    res.json(db.prepare(sql).all(...args).map(serialize));
  });
  api.get('/orders/:id',(req,res) => res.json(getOrder(db,parseId(req.params.id))));
  api.post('/orders',(req,res) => {
    const p=validateOrder(db,req.body);
    const result=db.prepare('INSERT INTO orders(title,client_id,service,status,priority,technician,scheduled_date,amount_cents,notes,completed_date) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(p.title,p.client_id,p.service,p.status,p.priority,p.technician,p.scheduled_date,p.amount_cents,p.notes,p.status==='Completed'?dateOffset():null);
    res.status(201).json(getOrder(db,Number(result.lastInsertRowid)));
  });
  api.patch('/orders/:id',(req,res) => {
    const id=parseId(req.params.id);
    const current=getOrder(db,id);
    const p=validateOrder(db,{...current,...req.body});
    const completed=p.status==='Completed'?(current.completed_date || dateOffset()):null;
    db.prepare("UPDATE orders SET title=?,client_id=?,service=?,status=?,priority=?,technician=?,scheduled_date=?,amount_cents=?,notes=?,completed_date=?,updated_at=datetime('now') WHERE id=?").run(p.title,p.client_id,p.service,p.status,p.priority,p.technician,p.scheduled_date,p.amount_cents,p.notes,completed,id);
    res.json(getOrder(db,id));
  });
  api.delete('/orders/:id',(req,res) => {
    const id=parseId(req.params.id);
    getOrder(db,id);
    db.prepare('DELETE FROM orders WHERE id=?').run(id);
    res.status(204).end();
  });
  api.get('/clients',(_req,res) => res.json(db.prepare(`SELECT c.*, COUNT(o.id) AS order_count,
    COALESCE(SUM(CASE WHEN o.status='Completed' THEN o.amount_cents ELSE 0 END),0)/100.0 AS completed_revenue
    FROM clients c LEFT JOIN orders o ON o.client_id=c.id GROUP BY c.id ORDER BY c.name`).all()));
  api.post('/clients',(req,res) => {
    const p=validateClient(req.body);
    if(db.prepare('SELECT id FROM clients WHERE lower(name)=lower(?)').get(p.name)) throw bad('That client name already exists.',409);
    const result=db.prepare('INSERT INTO clients(name,contact,email,location) VALUES (?,?,?,?)').run(p.name,p.contact,p.email,p.location);
    res.status(201).json(getClient(db,Number(result.lastInsertRowid)));
  });
  api.patch('/clients/:id',(req,res) => {
    const id=parseId(req.params.id);
    const p=validateClient({...getClient(db,id),...req.body});
    if(db.prepare('SELECT id FROM clients WHERE lower(name)=lower(?) AND id<>?').get(p.name,id)) throw bad('That client name already exists.',409);
    db.prepare('UPDATE clients SET name=?,contact=?,email=?,location=? WHERE id=?').run(p.name,p.contact,p.email,p.location,id);
    res.json(getClient(db,id));
  });
  api.get('/overview',(_req,res) => {
    const rows=db.prepare('SELECT * FROM orders').all();
    const active=rows.filter(o=> !['Completed','Cancelled'].includes(o.status));
    const completed=rows.filter(o=>o.status==='Completed');
    const date=dateOffset(), start=dateOffset(-6);
    const weeklyCompleted=completed.filter(o=>o.completed_date>=start && o.completed_date<=date);
    const weeklyRevenue=weeklyCompleted.reduce((sum,o)=>sum+o.amount_cents/100,0);
    const days=Array.from({length:7},(_,i)=>dateOffset(i-6)).map(day=>({
      date:day,
      completed:completed.filter(o=>o.completed_date===day).length,
      scheduled:rows.filter(o=>o.scheduled_date===day && o.status!=='Cancelled').length
    }));
    res.json({
      active:active.length, urgent:active.filter(o=>o.priority==='Urgent').length,
      dueToday:active.filter(o=>o.scheduled_date===date).length,
      overdue:active.filter(o=>o.scheduled_date<date).length,
      completedWeek:weeklyCompleted.length, revenueWeek:weeklyRevenue,
      statusCounts:STATUSES.map(status=>({status,count:rows.filter(o=>o.status===status).length})),
      days, total:rows.length
    });
  });
  api.use((_req,res) => res.status(404).json({message:'API route not found.'}));
  api.use((err,_req,res,_next) => {
    const status=err.status || 500;
    if(status>=500) console.error(err);
    res.status(status).json({message:status>=500?'An unexpected server error occurred.':err.message});
  });
  return api;
}
