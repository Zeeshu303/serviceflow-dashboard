import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowDown, ArrowRight, BadgeCheck, BriefcaseBusiness, CalendarDays, Check, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, ChevronsUpDown, CircleAlert, ClipboardList, Clock3, DollarSign, Ellipsis,
  Filter, LayoutDashboard, Menu, Plus, RefreshCw, Search, Settings, SlidersHorizontal, Users, Wrench, X
} from 'lucide-react';
import './styles.css';

const money = n => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n ?? 0);
const fmtDate = s => s ? new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(s+'T00:00:00Z')) : '—';
const weekday = s => new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'}).format(new Date(s+'T00:00:00Z'));
const initials = s => (s||'').split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
const statusKey = s => s.toLowerCase().replaceAll(' ','-');
const navItems = [{key:'overview',label:'Overview',icon:LayoutDashboard},{key:'orders',label:'Work orders',icon:ClipboardList},{key:'clients',label:'Clients',icon:Users}];
const accentColors=['#3b82f6','#8b5cf6','#0d9488','#d97706','#d946ef','#2563eb','#64748b'];
const demoSession = (() => {
  const key = 'serviceflow-demo-session-v1';
  try {
    const stored = localStorage.getItem(key);
    if (stored && /^[0-9a-f-]{36}$/i.test(stored)) return stored;
    const token = crypto.randomUUID();
    localStorage.setItem(key,token);
    return token;
  } catch { return crypto.randomUUID(); }
})();
const jsonRequest = async(path,opts={})=>{
  const res=await fetch('/api'+path,{...opts,headers:{'Content-Type':'application/json','X-ServiceFlow-Session':demoSession,...opts.headers}});
  if(!res.ok) { let message='Something went wrong. Try again.';try{message=(await res.json()).message||message;}catch{}throw new Error(message); }
  return res.status===204?null:res.json();
};

function StatusBadge({status}) {return <span className={'status-badge '+statusKey(status)}><i/>{status}</span>;}
function Priority({priority}) {return <span className={'priority '+statusKey(priority)}><i/>{priority}</span>;}
function Sidebar({tab,onNav,open,onClose}) {
  return <><button className={'mobile-shade '+(open?'visible':'')} onClick={onClose} aria-label="Close navigation" tabIndex={open?0:-1}/>
    <aside className={'sidebar '+(open?'sidebar-open':'')}>
      <div className="brand"><div className="brand-mark"><Wrench size={22} strokeWidth={2.6}/></div><div>service<span>flow.</span><small>FIELD OPERATIONS</small></div></div>
      <div className="workspace"><div className="workspace-logo">N</div><div><strong>Northline Services</strong><small>Demo workspace</small></div><ChevronsUpDown size={16}/></div>
      <div className="nav-heading">WORKSPACE</div>
      <nav aria-label="Main navigation">{navItems.map(({key,label,icon:Icon})=><button key={key} onClick={()=>{onNav(key);onClose();}} className={'nav-item '+(tab===key?'active':'')} aria-current={tab===key?'page':undefined}><Icon size={19}/>{label}{tab===key&&<span className="nav-indicator"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="demo-note"><span className="demo-dot"/> <span>Portfolio demo</span><p>Use fictional data only.</p></div><div className="profile"><div className="avatar profile-avatar">ZA</div><div><strong>Demo operator</strong><small>Operations manager</small></div></div></div>
    </aside></>;
}
function Metric({icon:Icon,label,value,foot,color}) {return <section className="metric"><div className={'metric-icon '+color}><Icon size={20} strokeWidth={2}/></div><div className="metric-label">{label}</div><strong className="metric-number">{value}</strong><div className="metric-foot">{foot}</div></section>;}
function ActivityChart({overview}) {
  const rows=overview.days;
  const max=Math.max(3,...rows.map(row=>Math.max(row.completed,row.scheduled)));
  const scale=Array.from({length:4},(_,i)=>Math.round(max*(3-i)/3));
  return <section className="panel activity-panel"><div className="panel-heading"><div><h2>Work order activity</h2><p>Scheduled and completed over the last 7 days</p></div><span className="period-pill"><CalendarDays size={15}/> Last 7 days</span></div>
    <div className="chart-legend"><span><i className="legend-scheduled"/>Scheduled</span><span><i className="legend-completed"/>Completed</span></div>
    <div className="chart-area"><div className="chart-values">{scale.map((i,index)=><span key={index}>{i}</span>)}</div><div className="chart-main"><div className="gridlines">{scale.map((_,i)=><div key={i}/>)}</div><div className="bars">{rows.map(row=><div key={row.date} className="bar-group"><div className="bar-pair" aria-label={`${fmtDate(row.date)}: ${row.scheduled} scheduled and ${row.completed} completed`}><i className="bar scheduled" title={`${row.scheduled} scheduled`} style={{height:row.scheduled/max*100+'%',minHeight:row.scheduled?'4px':0}}/><i className="bar complete" title={`${row.completed} completed`} style={{height:row.completed/max*100+'%',minHeight:row.completed?'4px':0}}/></div><span>{weekday(row.date)}</span></div>)}</div></div></div>
    <p className="chart-note"><Activity size={15}/> Based on live work order records.</p>
  </section>;
}
function StatusChart({overview}) {
  const shades={Scheduled:'#3b82f6','In progress':'#12a594',Pending:'#f0ab43',Completed:'#8b5cf6',Cancelled:'#cbd5e1'};
  let start=0;
  const gradient=overview.total?overview.statusCounts.map(({status,count})=>{const from=start;start+=count/overview.total*100;return `${shades[status]} ${from}% ${start}%`;}).join(', '):'#e2e8f0 0% 100%';
  return <section className="panel status-panel"><div className="panel-heading"><div><h2>Order breakdown</h2><p>Current status across all work orders</p></div></div>
    <div className="donut-content"><div className="donut" style={{background:`conic-gradient(${gradient})`}} aria-label={overview.statusCounts.map(x=>`${x.status}: ${x.count}`).join(', ')}><div><strong>{overview.total}</strong><span>Total orders</span></div></div>
      <div className="status-legend">{overview.statusCounts.map(({status,count})=><div key={status}><span><i style={{background:shades[status]}}/>{status}</span><strong>{count}</strong></div>)}</div></div>
    <div className="status-footer"><span><span className="live-dot"/> Live data</span><span>{overview.active} open orders</span></div>
  </section>;
}
function OrdersTable({orders,meta,search,setSearch,status,setStatus,priority,setPriority,onEdit,onCreate,overview,onViewAll}) {
  const [page,setPage]=useState(0),[sort,setSort]=useState('queue'),[ascending,setAscending]=useState(true);
  const sorted=useMemo(()=>sort==='queue'?[...orders]:[...orders].sort((a,b)=>{
    const val=sort==='queue'?0:sort==='date'?a.scheduled_date.localeCompare(b.scheduled_date):sort==='amount'?a.amount-b.amount:a.title.localeCompare(b.title);
    return (ascending?1:-1)*val || a.id-b.id;
  }),[orders,sort,ascending]);
  const pageSize=overview?5:8,numPages=Math.max(1,Math.ceil(sorted.length/pageSize)),current=Math.min(page,numPages-1),shown=sorted.slice(current*pageSize,(current+1)*pageSize);
  useEffect(()=>setPage(0),[search,status,priority,sort,ascending]);
  function flipSort(value){if(sort===value)setAscending(v=>!v);else{setSort(value);setAscending(true);}}
  const handleClear=()=>{setSearch('');setStatus('');setPriority('');};
  return <section className="panel table-panel">
    <div className="panel-heading orders-heading"><div><h2>{overview?'Work order queue':'All work orders'}</h2><p>{overview?'Monitor active assignments and scheduled work':'Search, filter and manage your team’s work'}</p></div>{overview?<button className="text-btn" onClick={onViewAll}>View all orders <ArrowRight size={16}/></button>:<button className="btn primary small" onClick={onCreate}><Plus size={16}/> New order</button>}</div>
    {!overview&&<div className="filters"><label className="search-input"><Search size={18}/><input aria-label="Search work orders" placeholder="Search orders, clients, technicians…" value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button className="icon-plain" onClick={()=>setSearch('')} aria-label="Clear search"><X size={15}/></button>}</label>
      <label className="select-wrap"><Filter size={16}/><select aria-label="Filter status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{meta.statuses.map(s=><option key={s}>{s}</option>)}</select><ChevronDown size={15}/></label>
      <label className="select-wrap"><SlidersHorizontal size={16}/><select aria-label="Filter priority" value={priority} onChange={e=>setPriority(e.target.value)}><option value="">All priorities</option>{meta.priorities.map(s=><option key={s}>{s}</option>)}</select><ChevronDown size={15}/></label>
      {(search||status||priority)&&<button className="text-btn muted" onClick={handleClear}>Clear filters</button>}</div>}
    <div className="table-scroll"><table><thead><tr><th><button onClick={()=>flipSort('title')}>Work order <ChevronsUpDown size={13}/></button></th><th>Client</th><th>Status</th><th>Priority</th><th><button onClick={()=>flipSort('date')}>Due date <ChevronsUpDown size={13}/></button></th><th><button onClick={()=>flipSort('amount')}>Value <ChevronsUpDown size={13}/></button></th><th><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{shown.map(o=><tr key={o.id}><td><button className="order-title" onClick={()=>onEdit(o)}>{o.title}</button><small>{o.code} · {o.service}</small></td><td><span className="client-cell"><span className="client-avatar" style={{color:accentColors[o.client_id%accentColors.length],backgroundColor:accentColors[o.client_id%accentColors.length]+'15'}}>{initials(o.client_name)}</span>{o.client_name}</span></td><td><StatusBadge status={o.status}/></td><td><Priority priority={o.priority}/></td><td className="date-cell">{o.scheduled_date===meta.today?'Today':fmtDate(o.scheduled_date)}</td><td className="amount-cell">{money(o.amount)}</td><td><button className="icon-button row-action" aria-label={'Edit '+o.title} onClick={()=>onEdit(o)}><Ellipsis size={19}/></button></td></tr>)}</tbody></table></div>
    {!shown.length&&<div className="empty"><Search size={26}/><h3>No work orders found</h3><p>Try a different search or clear your filters.</p><button className="btn secondary" onClick={handleClear}>Clear filters</button></div>}
    <div className="table-footer"><span>{sorted.length?`Showing ${current*pageSize+1}–${Math.min((current+1)*pageSize,sorted.length)} of ${sorted.length} work orders`:'0 work orders'}</span><div className="pagination"><button aria-label="Previous page" onClick={()=>setPage(current-1)} disabled={current===0}><ChevronLeft size={17}/></button><span>{current+1} / {numPages}</span><button aria-label="Next page" onClick={()=>setPage(current+1)} disabled={current>=numPages-1}><ChevronRight size={17}/></button></div></div>
  </section>;
}
function ClientsView({clients,onEdit,onCreate}) {
  const [search,setSearch]=useState('');
  const filtered=clients.filter(c=>[c.name,c.contact,c.email,c.location].some(v=>v.toLowerCase().includes(search.toLowerCase().trim())));
  return <section className="panel clients-panel"><div className="panel-heading"><div><h2>Client directory</h2><p>Manage service accounts and contact information</p></div><button className="btn primary small" onClick={onCreate}><Plus size={18}/> Add client</button></div>
    <div className="filters"><label className="search-input"><Search size={18}/><input aria-label="Search clients" placeholder="Search clients…" value={search} onChange={e=>setSearch(e.target.value)}/></label></div>
    <div className="clients-grid">{filtered.map(c=><button className="client-card" key={c.id} onClick={()=>onEdit(c)}><div className="client-card-top"><span className="client-card-avatar" style={{color:accentColors[c.id%accentColors.length],backgroundColor:accentColors[c.id%accentColors.length]+'15'}}>{initials(c.name)}</span><Ellipsis size={20}/></div><h3>{c.name}</h3><p>{c.contact}</p><p className="email">{c.email}</p><div className="client-location">{c.location}</div><div className="client-stats"><span>{c.order_count} work orders</span><strong>{money(c.completed_revenue)}</strong></div></button>)}</div>
    {!filtered.length&&<div className="empty"><Users size={28}/><h3>No matching clients</h3><p>Try another search.</p></div>}
  </section>;
}
const defaultOrder = (meta,clients) => ({title:'',client_id:clients[0]?.id||'',service:meta.services[0],status:'Scheduled',priority:'Normal',technician:'Unassigned',scheduled_date:meta.today,amount:0,notes:''});
function Drawer({mode,record,meta,clients,onClose,onSave,onDelete}) {
  const clientMode=mode==='client';
  const [form,setForm]=useState(()=>record?{...record}:clientMode?{name:'',contact:'',email:'',location:''}:defaultOrder(meta,clients));
  const [saving,setSaving]=useState(false),[error,setError]=useState(''),[confirmDelete,setConfirmDelete]=useState(false);
  const titleRef=useRef(null),drawerRef=useRef(null);
  useEffect(()=>{const previous=document.activeElement;titleRef.current?.focus(); const key=e=>{if(e.key==='Escape'&&!saving)onClose();if(e.key==='Tab'){const focusables=[...drawerRef.current.querySelectorAll('button:not(:disabled),input,select,textarea')].filter(el=>!el.disabled);if(!focusables.length)return;const first=focusables[0],last=focusables.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);previous?.focus();};},[onClose,saving]);
  const set=(key,value)=>setForm(f=>({...f,[key]:value}));
  async function save(e){e.preventDefault();setSaving(true);setError('');try{await onSave(clientMode?form:{...form,client_id:Number(form.client_id),amount:Number(form.amount)});}catch(e){setError(e.message);setSaving(false);}}
  async function remove(){setSaving(true);setError('');try{await onDelete();}catch(e){setError(e.message);setSaving(false);}}
  const field=(label,key,props={})=><label className="field"><span>{label}</span><input name={key} value={form[key]??''} onChange={e=>set(key,e.target.value)} required {...props}/></label>;
  const select=(label,key,options)=><label className="field"><span>{label}</span><select name={key} value={form[key]} onChange={e=>set(key,e.target.value)} required>{options.map(o=>typeof o==='object'?<option key={o.id} value={o.id}>{o.name}</option>:<option key={o}>{o}</option>)}</select></label>;
  return <div className="modal-layer"><button className="drawer-shade" aria-label="Close dialog" onClick={saving?undefined:onClose}/><section className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" ref={drawerRef}><header><div><p>{clientMode?'CLIENT DIRECTORY':'WORK ORDER DETAILS'}</p><h2 id="drawer-title">{record?'Edit':'New'} {clientMode?'client':'work order'}</h2></div><button className="icon-button" onClick={onClose} disabled={saving} aria-label="Close dialog"><X size={22}/></button></header><form onSubmit={save}>
    <div className="drawer-fields">
      {clientMode?<>{field('Company name','name',{ref:titleRef,maxLength:150,placeholder:'e.g. Harbor House'})}{field('Contact person','contact',{maxLength:150})}{field('Email address','email',{type:'email',maxLength:254})}{field('Service location','location',{maxLength:200})}</>:<>
        {field('Work order title','title',{ref:titleRef,maxLength:150,placeholder:'e.g. Inspect rooftop unit'})}
        {select('Client','client_id',clients)}
        <div className="field-row">{select('Service type','service',meta.services)}{select('Priority','priority',meta.priorities)}</div>
        <div className="field-row">{select('Status','status',meta.statuses)}{select('Technician','technician',meta.technicians)}</div>
        <div className="field-row">{field('Scheduled date','scheduled_date',{type:'date'})}{field('Order value (USD)','amount',{type:'number',min:'0',max:'1000000',step:'.01'})}</div>
        <label className="field"><span>Notes <small>Optional</small></span><textarea name="notes" maxLength={1000} rows={4} value={form.notes||''} onChange={e=>set('notes',e.target.value)} placeholder="Add useful details for the technician"/></label>
      </>}
      {error&&<div role="alert" className="form-error"><CircleAlert size={17}/>{error}</div>}
      {confirmDelete&&<div className="delete-warning"><strong>Delete this work order?</strong><p>This removes the record from the demo database.</p><button type="button" className="btn danger" disabled={saving} onClick={remove}>Confirm delete</button><button type="button" className="text-btn muted" onClick={()=>setConfirmDelete(false)}>Keep order</button></div>}
    </div><footer><div>{record&&!clientMode&&!confirmDelete&&<button type="button" className="text-btn danger-text" onClick={()=>setConfirmDelete(true)} disabled={saving}>Delete order</button>}</div><button type="button" className="btn secondary" onClick={onClose} disabled={saving}>Cancel</button><button className="btn primary" type="submit" disabled={saving||(!clientMode&&!clients.length)}>{saving?'Saving…':record?'Save changes':'Create '+(clientMode?'client':'order')}</button></footer>
  </form></section></div>;
}

function App(){
  const [tab,setTab]=useState('overview'),[menu,setMenu]=useState(false),[meta,setMeta]=useState(null),[overview,setOverview]=useState(null),[orders,setOrders]=useState([]),[clients,setClients]=useState([]),[filtered,setFiltered]=useState([]);
  const [search,setSearch]=useState(''),[status,setStatus]=useState(''),[priority,setPriority]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[drawer,setDrawer]=useState(null),[notice,setNotice]=useState('');
  const closeRef=useRef(()=>setDrawer(null));
  const searchRef=useRef(0);
  async function load(){
    setError('');
    try{const [m,v,o,c]=await Promise.all([jsonRequest('/meta'),jsonRequest('/overview'),jsonRequest('/orders'),jsonRequest('/clients')]);setMeta(m);setOverview(v);setOrders(o);setClients(c);setLoading(false);}
    catch(err){setError(err.message);setLoading(false);}
  }
  useEffect(()=>{load();},[]);
  useEffect(()=>{
    const id=++searchRef.current;
    const debounce=setTimeout(async()=>{
      try{const params=new URLSearchParams();if(search.trim())params.set('search',search.trim());if(status)params.set('status',status);if(priority)params.set('priority',priority);const result=await jsonRequest('/orders?'+params);if(id===searchRef.current)setFiltered(result);}
      catch(err){if(id===searchRef.current)setError(err.message);}
    },180);
    return()=>{clearTimeout(debounce);searchRef.current++;};
  },[search,status,priority,orders]);
  useEffect(()=>{if(!notice)return;const timeout=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(timeout);},[notice]);
  function nav(value){setTab(value);setSearch('');setStatus('');setPriority('');}
  function editOrder(order){setDrawer({mode:'order',record:order});}
  async function save(form){const {mode,record}=drawer;const endpoint='/'+(mode==='client'?'clients':'orders')+(record?'/'+record.id:'');await jsonRequest(endpoint,{method:record?'PATCH':'POST',body:JSON.stringify(form)});setDrawer(null);setNotice((mode==='client'?'Client':'Work order')+(record?' updated.':' created.'));await load();}
  async function remove(){await jsonRequest('/orders/'+drawer.record.id,{method:'DELETE'});setDrawer(null);setNotice('Work order deleted.');await load();}
  return <div className="app">
    <Sidebar tab={tab} onNav={nav} open={menu} onClose={()=>setMenu(false)}/>
    <main>
      <header className="topbar"><div className="breadcrumb"><button className="icon-button menu-button" aria-label="Open navigation" onClick={()=>setMenu(true)}><Menu size={24}/></button><span>Workspace</span><ChevronRight size={15}/><strong>{navItems.find(n=>n.key===tab)?.label}</strong></div><div className="top-actions"><span className="today"><CalendarDays size={17}/>{meta?new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(meta.today+'T00:00:00Z')):''}</span><button className="icon-button refresh" aria-label="Refresh dashboard" onClick={load}><RefreshCw size={18}/></button><span className="avatar top-avatar">ZA</span></div></header>
      <div className="content">
        <section className="page-heading"><div><div className="eyebrow"><span className="live-dot"/> NORTHLINE SERVICE OPERATIONS</div><h1>{tab==='overview'?'Operations overview':tab==='orders'?'Work orders':'Clients'}</h1><p>{tab==='overview'?'Here’s what’s happening across your service operations today.':tab==='orders'?'Plan, assign and track every service request in one place.':'Keep client records organized and ready for the next service call.'}</p></div>
          <button className="btn primary" onClick={()=>setDrawer({mode:tab==='clients'?'client':'order',record:null})} disabled={!meta}><Plus size={20}/> {tab==='clients'?'Add client':'New work order'}</button></section>
        {error&&<div className="error-banner" role="alert"><CircleAlert size={20}/><span>{error}</span><button className="text-btn" onClick={load}>Retry</button></div>}
        {loading?<div className="loading">Loading workspace…</div>:meta&&overview&&<>
          {tab==='overview'&&<>
            <div className="metrics"><Metric icon={ClipboardList} color="blue" label="Active work orders" value={overview.active} foot={<><span className="foot-highlight amber">{overview.urgent} urgent</span> require attention</>}/><Metric icon={CalendarDays} color="purple" label="Due today" value={overview.dueToday} foot={<>{overview.overdue?<span className="foot-highlight amber">{overview.overdue} overdue</span>:<span className="foot-highlight good">On schedule</span>} across active orders</>}/><Metric icon={CheckCircle2} color="teal" label="Completed in 7 days" value={overview.completedWeek} foot={<><span className="foot-highlight good"><Check size={13}/> Completed</span> in last 7 days</>}/><Metric icon={DollarSign} color="green" label="Completed order value" value={money(overview.revenueWeek)} foot="Value completed in last 7 days"/></div>
            <div className="charts"><ActivityChart overview={overview}/><StatusChart overview={overview}/></div>
            <OrdersTable orders={orders} meta={meta} search={search} setSearch={setSearch} status={status} setStatus={setStatus} priority={priority} setPriority={setPriority} onEdit={editOrder} onCreate={()=>setDrawer({mode:'order'})} overview onViewAll={()=>nav('orders')}/>
          </>}
          {tab==='orders'&&<OrdersTable orders={filtered} meta={meta} search={search} setSearch={setSearch} status={status} setStatus={setStatus} priority={priority} setPriority={setPriority} onEdit={editOrder} onCreate={()=>setDrawer({mode:'order'})}/>}
          {tab==='clients'&&<ClientsView clients={clients} onEdit={record=>setDrawer({mode:'client',record})} onCreate={()=>setDrawer({mode:'client'})}/>}
        </>}
      </div><footer className="site-footer">ServiceFlow <span>·</span> Fictional operations workspace for demonstration purposes.</footer>
    </main>
    {drawer&&meta&&<Drawer key={drawer.mode+(drawer.record?.id||'new')} mode={drawer.mode} record={drawer.record} meta={meta} clients={clients} onClose={closeRef.current} onSave={save} onDelete={remove}/>}
    {notice&&<div className="toast" role="status"><BadgeCheck size={21}/>{notice}<button aria-label="Dismiss notification" onClick={()=>setNotice('')}><X size={17}/></button></div>}
  </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
