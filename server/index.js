import express from 'express';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './db.js';
import { createApi } from './api.js';

export function createApp(db, { staticDir = resolve('dist') } = {}) {
  const app=express();
  app.disable('x-powered-by');
  app.use((_req,res,next)=>{
    res.set('X-Content-Type-Options','nosniff');
    res.set('Referrer-Policy','no-referrer');
    next();
  });
  app.use('/api',createApi(db));
  if(existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get(/.*/,(_req,res)=>res.sendFile(resolve(staticDir,'index.html')));
  } else {
    app.get('/',(_req,res)=>res.send('Run npm run dev or npm run build to use the dashboard.'));
  }
  return app;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const db=openDatabase();
  const port=Number(process.env.PORT || 4173);
  const host=process.env.HOST || '127.0.0.1';
  const server=createApp(db).listen(port,host,()=>console.log(`ServiceFlow: http://${host}:${port}`));
  const stop=()=>server.close(()=>{db.close();process.exit(0);});
  process.once('SIGINT',stop);
  process.once('SIGTERM',stop);
}
