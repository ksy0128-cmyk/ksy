import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {api} from './api.mjs';
const sqlite=new DatabaseSync(process.env.DB_PATH||new URL('./groups.sqlite',import.meta.url));
sqlite.exec(await readFile(new URL('./migrations/0001_groups.sql',import.meta.url),'utf8'));
const db={
  get(code){const row=sqlite.prepare('SELECT payload FROM groups WHERE code=?').get(code);return row&&JSON.parse(row.payload);},
  create(code,group){return sqlite.prepare('INSERT OR IGNORE INTO groups VALUES(?,?,?)').run(code,group.revision,JSON.stringify(group)).changes===1;},
  update(code,revision,group){return sqlite.prepare('UPDATE groups SET revision=?, payload=? WHERE code=? AND revision=?').run(group.revision,JSON.stringify(group),code,revision).changes===1;}
};
const assets={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
const port=Number(process.env.PORT||4173);
createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    let output;
    if(url.pathname.startsWith('/api')){
      const chunks=[];
      let size=0;
      for await(const chunk of req){if((size+=chunk.length)>8192){res.writeHead(413).end();return;}chunks.push(chunk);}
      output=await api(new Request(url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined}),db);
    } else {
      const asset=assets[url.pathname];
      output=asset?new Response(await readFile(new URL('./public/'+asset[0],import.meta.url)),{headers:{'content-type':asset[1]+'; charset=utf-8'}}):new Response(null,{status:404});
    }
    res.writeHead(output.status,Object.fromEntries(output.headers));
    res.end(Buffer.from(await output.arrayBuffer()));
  } catch(error){console.error(error); if(!res.headersSent)res.writeHead(500);res.end();}
}).listen(port,()=>console.log('http://localhost:'+port));
