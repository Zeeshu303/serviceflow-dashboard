import { spawn } from 'node:child_process';
const options={stdio:'inherit',shell:process.platform==='win32'};
const npm=process.platform==='win32'?'npm.cmd':'npm';
const processes=[spawn(process.execPath,['server/index.js'],options),spawn(npm,['run','client'],options)];
let exiting=false;
const stop=code=>{ if(exiting)return; exiting=true;for(const p of processes)p.kill();process.exit(code??0); };
processes.forEach(p=>p.once('exit',stop));
process.once('SIGINT',()=>stop(0));
process.once('SIGTERM',()=>stop(0));
