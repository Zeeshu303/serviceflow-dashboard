import { getStore } from '@netlify/blobs';
import serverless from 'serverless-http';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { openDatabase } from '../../server/db.js';
import { createApp } from '../../server/index.js';

export const config = { path: '/api/*' };
const json = (data, status) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const MAX_SIZE = 1024 * 1024;
const mutations = new Set(['POST','PATCH','DELETE']);

export function createHandler(storeFactory = () => getStore('serviceflow-demo-v1')) {
  return async function handler(req) {
    const url = new URL(req.url);
    if (url.pathname === '/api/health' && req.method === 'GET') return json({status:'ok',mode:'isolated-demo'},200);
    const token = req.headers.get('x-serviceflow-session');
    if (!token || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
      return json({message:'Please refresh to start your demo workspace.'},400);
    }
    if (req.headers.get('origin') && req.headers.get('origin') !== url.origin) return json({message:'Cross-origin requests are not supported.'},403);
    const body = ['GET','HEAD'].includes(req.method) ? undefined : await req.text();
    if (body && Buffer.byteLength(body) > 32768) return json({message:'Request is too large.'},413);
    const key = createHash('sha256').update(token).digest('hex');
    let folder,db;
    try {
      const store = storeFactory();
      const entry = await store.getWithMetadata(key,{type:'arrayBuffer',consistency:'strong'});
      folder = await mkdtemp(join(tmpdir(),'sf-'));
      const filename = join(folder,'demo.sqlite');
      if (entry?.data) {
        if(entry.data.byteLength > MAX_SIZE) return json({message:'Demo storage limit exceeded.'},507);
        await writeFile(filename, Buffer.from(entry.data));
      }
      db = openDatabase(filename);
      const api = serverless(createApp(db,{staticDir:join(folder,'no-static')}));
      const query = {};
      const multi = {};
      for (const [k,v] of url.searchParams) { query[k]=v; (multi[k]??=[]).push(v); }
      const result = await api({
        httpMethod:req.method,path:url.pathname,
        headers:Object.fromEntries(req.headers),queryStringParameters:query,
        multiValueQueryStringParameters:multi,body,isBase64Encoded:false,
        requestContext:{identity:{sourceIp:'127.0.0.1'},httpMethod:req.method}
      },{});
      if (mutations.has(req.method) && result.statusCode >= 200 && result.statusCode < 300) {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
        db.close(); db = null;
        const data = await readFile(filename);
        if (data.byteLength > MAX_SIZE) return json({message:'Demo storage limit reached.'},507);
        const saved = await store.set(key,data,{...(entry?{onlyIfMatch:entry.etag}:{onlyIfNew:true})});
        if (!saved.modified) return json({message:'Your workspace changed in another tab. Refresh and try again.'},409);
      }
      const headers = new Headers();
      for (const [key,value] of Object.entries(result.headers || {})) {
        if (value != null && !['content-length','transfer-encoding','connection'].includes(key.toLowerCase())) headers.set(key,String(value));
      }
      headers.set('Cache-Control','no-store');
      const responseBody=result.statusCode===204||req.method==='HEAD'?null:result.isBase64Encoded?Buffer.from(result.body,'base64'):result.body;
      return new Response(responseBody,{status:result.statusCode,headers});
    } catch (err) {
      console.error('ServiceFlow API failed:',err?.name);
      return json({message:'The hosted demo is temporarily unavailable. Please retry.'},503);
    } finally {
      if(db) db.close();
      if(folder) await rm(folder,{recursive:true,force:true});
    }
  };
}
export default createHandler();
