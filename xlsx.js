// Minimal OOXML reader for plain .xlsx catalogs, without external libraries.
async function readXlsx(buffer){
 if(buffer.byteLength>25*1024*1024)throw Error('Archivo demasiado grande (máximo 25 MB).');
 const bytes=new Uint8Array(buffer), dv=new DataView(buffer), dec=new TextDecoder();
 const u16=i=>dv.getUint16(i,true),u32=i=>dv.getUint32(i,true);
 let e=-1; for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50 && i+22+u16(i+20)===bytes.length){e=i;break;}
 if(e<0)throw Error('No es un Excel .xlsx válido.');
 let off=u32(e+16), n=u16(e+10), files=new Map();
 for(let i=0;i<n;i++){if(u32(off)!==0x02014b50)throw Error('Excel ZIP no compatible.');let flags=u16(off+8),method=u16(off+10),size=u32(off+20),raw=u32(off+24),nl=u16(off+28),xl=u16(off+30),cl=u16(off+32),loc=u32(off+42),name=dec.decode(bytes.slice(off+46,off+46+nl)); files.set(name,{flags,method,size,raw,loc});off+=46+nl+xl+cl;}
 async function xml(path,optional=false){let f=files.get(path);if(!f){if(optional)return null;throw Error('Falta '+path+' en el Excel.');}if(f.flags&1||f.raw>30*1024*1024)throw Error('Excel cifrado o demasiado grande.');let i=f.loc;if(u32(i)!==0x04034b50)throw Error('Excel dañado.');let p=i+30+u16(i+26)+u16(i+28), data=bytes.slice(p,p+f.size);if(f.method===8){if(typeof DecompressionStream==='undefined')throw Error('Actualiza el navegador para poder leer Excel.');data=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());}else if(f.method!==0)throw Error('Compresión de Excel no compatible.');let doc=new DOMParser().parseFromString(dec.decode(data),'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('XML de Excel dañado.');return doc;}
 const tags=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
 let wb=await xml('xl/workbook.xml'), rel=await xml('xl/_rels/workbook.xml.rels'), sh=tags(wb,'sheet').find(x=>x.getAttribute('name')==='Catálogo');if(!sh)throw Error('No se ha encontrado la hoja «Catálogo».');
 let rid=sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sh.getAttribute('r:id');let r=tags(rel,'Relationship').find(x=>x.getAttribute('Id')===rid);if(!r)throw Error('Hoja Catálogo no válida.');
 let target=r.getAttribute('Target'),path=target.startsWith('/')?target.slice(1):'xl/'+target;path=path.replace(/\/\.\//g,'/');
 let strings=await xml('xl/sharedStrings.xml',true), shared=strings?tags(strings,'si').map(x=>tags(x,'t').map(t=>t.textContent).join('')):[];
 let sheet=await xml(path), rows=[];for(let row of tags(sheet,'row')){let cells=[];for(let c of tags(row,'c')){let ref=c.getAttribute('r')||'',m=ref.match(/^([A-Z]+)/);if(!m)continue;let col=0;for(let ch of m[1])col=col*26+ch.charCodeAt(0)-64;let t=c.getAttribute('t'),v=tags(c,'v')[0]?.textContent??'';cells[col-1]=t==='s'?(shared[Number(v)]??''):t==='inlineStr'?tags(c,'t').map(a=>a.textContent).join(''):t==='b'?(v==='1'?'Sí':'No'):v;} rows.push(cells);}
 if(!rows.length)throw Error('La hoja está vacía.');
 let head=rows.shift().map(x=>String(x??'').trim()), required=GROUPS.flatMap(g=>g[1]);for(let key of required)if(!head.includes(key))throw Error('Falta la columna «'+key+'».');let ids=new Set(), result=[];
 for(let cells of rows){let d={};head.forEach((key,i)=>{if(key)d[key]=String(cells[i]??'').trim()});if(!d.ID&&!d.Marca&&!d.Modelo)continue;if(!d.Modelo) {if(!d.ID)continue;throw Error('Falta el modelo para '+d.ID);}if(!d.ID||!d.Marca)throw Error('Falta ID o Marca para '+d.Modelo);if(ids.has(d.ID))throw Error('ID duplicado: '+d.ID);ids.add(d.ID);let b=BRANDS.find(b=>b.toLowerCase()===d.Marca.toLowerCase());if(!b)throw Error('Marca no reconocida: '+d.Marca);d.Marca=b;result.push(d);}
 if(!result.length)throw Error('El catálogo no contiene ningún modelo.');return result;
}
