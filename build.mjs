import {readFile,mkdir,writeFile} from 'node:fs/promises';
const root=new URL('./',import.meta.url);
const assets={};
for(const [route,file,type] of [['/','index.html','text/html'],['/app.js','app.js','text/javascript'],['/style.css','style.css','text/css']]){
  assets[route]=[await readFile(new URL('public/'+file,root),'utf8'),type];
}
const core=await readFile(new URL('api.mjs',root),'utf8');
const worker=`
const assets=${JSON.stringify(assets)};
export default {async fetch(request,env){
  const route=new URL(request.url).pathname;
  if(!route.startsWith('/api')){
    const asset=assets[route];
    return asset?new Response(asset[0],{headers:{'content-type':asset[1]+'; charset=utf-8'}}):new Response(null,{status:404});
  }
  const binding=env.DB;
  const db={
    async get(code){const row=await binding.prepare('SELECT payload FROM groups WHERE code=?').bind(code).first();return row&&JSON.parse(row.payload);},
    async create(code,group){return (await binding.prepare('INSERT OR IGNORE INTO groups VALUES(?,?,?)').bind(code,group.revision,JSON.stringify(group)).run()).meta.changes===1;},
    async update(code,revision,group){return (await binding.prepare('UPDATE groups SET revision=?, payload=? WHERE code=? AND revision=?').bind(group.revision,JSON.stringify(group),code,revision).run()).meta.changes===1;}
  };
  return api(request,db);
}};
`;
await mkdir(new URL('dist/server/',root),{recursive:true});
await writeFile(new URL('dist/server/index.js',root),core+worker);
