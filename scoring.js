// Valoración general de prestaciones, con referencias fijas y sin imputar datos desconocidos.
const normalize=v=>String(v??'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const unknown=v=>!v||/^(no verificado|no consta|pendiente|desconocido|n\/d|no aplicable)/.test(v);
const number=v=>/^\d+(?:[.,]\d+)?$/.test(String(v??'').trim())?Number(String(v).replace(',','.')):null;
const yesno=v=>unknown(v)?null:/^si\b/.test(v)?1:/^no\b/.test(v)?0:null;
const bound=(n,max)=>n===null?null:Math.min(1,Math.max(0,n/max));
function capability(d,k){const v=normalize(d[k]); if(unknown(v))return null;
 switch(k){
 case 'Wi-Fi':return /ghz/.test(v)?1:yesno(v);
 case 'Android':case 'iPhone':return /^\d|^compatible/.test(v)?1:yesno(v);
 case 'Llamadas autónomas':return /messenger/.test(v)?0.5:yesno(v);
 case 'Conexión móvil / LTE':return /inreach/.test(v)?0.5:yesno(v);
 case 'Responder mensajes':return /mensajes pendientes/.test(v)?null:/^android/.test(v)?0.5:yesno(v);
 case 'Pagos NFC':return /pendiente/.test(v)?null:/^curve pay|^compatible; pago/.test(v)?1:/^nfc/.test(v)?null:yesno(v);
 case 'Música':return /musica local|sin conexion|^local|almacenamiento local|wear os/.test(v)?1:/^control/.test(v)?0.5:yesno(v);
 case 'Mapas y navegación':return /sin conexion|topoactive/.test(v)?1:/campos de golf/.test(v)?0.5:/trayectos|navegacion de ruta/.test(v)?0.5:/^sin mapas|^no\b/.test(v)?0:null;
 case 'Temperatura':return /no incluido/.test(v)?0:/sensor de temperatura|temperatura cutanea/.test(v)?1:yesno(v);
 case 'SpO2':return /no incluido/.test(v)?0:yesno(v);
 case 'Resistencia militar':return /militar|mil-std/.test(v)?1:yesno(v);
 case 'Detección de caídas':return /^no general/.test(v)?0:yesno(v);
 case 'SOS':return /inreach/.test(v)?1:/^asistencia|^si/.test(v)?0.5:yesno(v);
 case 'Seguimiento de ubicación':return /livetrack.*lte/.test(v)?1:/livetrack/.test(v)?0.5:/^no autonomo/.test(v)?0:yesno(v);
 case 'Pantalla':return /amoled|mip|tft|lcd/.test(v)?1:/sin pantalla/.test(v)?0:null;
 case 'Material del cristal':return /zafiro|sapphire/.test(v)?1:/gorilla|reforzado|templado|power glass/.test(v)?0.6:/^cristal/.test(v)?0.3:null;
 case 'Resistencia al agua':{let atm=v.match(/^(\d+) atm/);return atm?Math.min(1,Number(atm[1])/10):/^no apto/.test(v)?0:null;}
 default:return yesno(v);
 }}
const SCORE_GROUPS=[
 {name:'Batería',weight:25,items:[['Batería uso normal (h)',20,d=>bound(number(d['Batería uso normal (h)']),720)],['Batería GPS (h)',5,d=>capability(d,'GPS')===0?0:bound(number(d['Batería GPS (h)']),100)]]},
 {name:'Deporte y salud',weight:25,items:[['GPS',3],['GPS multibanda',3],['Frecuencia cardíaca',2],['SpO2',2],['ECG',3],['Sueño',2],['Estrés',2],['VO2 máx.',2],['Temperatura',2],['Recuperación',2],['Mapas y navegación',2]]},
 {name:'Conectividad',weight:25,items:[['Android',2],['iPhone',2],['Wi-Fi',2],['Conexión móvil / LTE',4],['Llamadas Bluetooth',3],['Llamadas autónomas',4],['Notificaciones',2],['Responder mensajes',2],['Pagos NFC',2],['Música',2]]},
 {name:'Resistencia y seguridad',weight:15,items:[['Resistencia al agua',5],['Resistencia militar',2],['Detección de caídas',4],['SOS',3],['Seguimiento de ubicación',1]]},
 {name:'Pantalla y cristal',weight:10,items:[['Pantalla',4],['Pantalla siempre activa',3],['Material del cristal',3]]}
];
function evaluate(d){let earned=0,known=0;let groups=SCORE_GROUPS.map(g=>{let e=0,w=0;for(let [k,weight,fn] of g.items){let v=fn?fn(d):capability(d,k);if(k==='Material del cristal'&&capability(d,'Pantalla')===0)v=0;if(v!==null&&Number.isFinite(v)){e+=v*weight;w+=weight}}earned+=e;known+=w;return {...g,earned:e,known:w}});return {score:known>=60?10*earned/known:null,coverage:known,groups};}
// Comparación: solo magnitudes y capacidades con una dirección clara.
const COMPARE_BINARY=new Set(['Pantalla siempre activa','Android','iPhone','Wi-Fi','GPS','GPS multibanda','Conexión móvil / LTE','eSIM','Llamadas Bluetooth','Llamadas autónomas','Notificaciones','Responder mensajes','Pagos NFC','Música','Frecuencia cardíaca','SpO2','ECG','Sueño','Estrés','VO2 máx.','Temperatura','Recuperación','Resistencia militar','Detección de caídas','SOS','Seguimiento de ubicación']);
function compareMetric(d,k){const v=normalize(d[k]);if(unknown(v))return null;
 if(k.startsWith('Batería ')||k==='Ahorro de batería (h)')return number(d[k]);
 if(k==='Resistencia al agua'){let m=v.match(/^(\d+) atm/);return m?Number(m[1]):null;}
 if(k==='Tiempo de carga'){let m=v.match(/^(\d+(?:[.,]\d+)?)\s*(min|h)$/);return m?-Number(m[1].replace(',','.'))*(m[2]==='h'?60:1):null;}
 if(k==='Mapas y navegación'){if(/campos de golf/.test(v))return null;return capability(d,k);}
 if(COMPARE_BINARY.has(k))return capability(d,k);return null;
}
function winners(ds,k){let vals=ds.map(d=>compareMetric(d,k));let known=vals.filter(v=>v!==null&&Number.isFinite(v));if(known.length<2||Math.max(...known)===Math.min(...known))return new Set();let max=Math.max(...known);return new Set(vals.flatMap((v,i)=>v===max?[i]:[]));}
const scoreText=n=>n===null?'Sin nota':n.toLocaleString('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1})+' / 10';
