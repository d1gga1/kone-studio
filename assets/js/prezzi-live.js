/* KM Studio — prezzi sempre aggiornati.
   Legge il listino pubblicato dal pannello titolare:
   1) dal database (Supabase, documento "listino_pub"), dove lo salva l'app di Kone;
   2) se il database non risponde, dal file /assets/data/listino.json.
   Poi:
   - aggiorna nella pagina ogni elemento con data-prezzo="sezione.indice" (es. "pt.0", "abbPt.2", "corsi.0")
     oppure data-prezzo="tr.p30" / "tr.p60" (prezzo minimo dei trattamenti 30′ / 50′),
     oppure data-prezzo="combo.0.r" (un altro campo della voce, es. il risparmio);
   - ricostruisce da zero ogni elenco con data-listino="sezione" (es. <tbody data-listino="pt" data-cols="voce">):
     così compaiono TUTTE le voci del listino di Kone, anche quelle nuove, con nome, descrizione e prezzo giusti;
   - mette i dati a disposizione di altri script con window.KM_LISTINO (Promise → listino o null). */
(function(){
  "use strict";
  /* stessi valori di assets/js/cloud-config.js (chiave "publishable": si può tenere nel sito) */
  var CLOUD=window.KM_CLOUD||{url:"https://fvukqtgaqcpevtystgeo.supabase.co",key:"sb_publishable_Zr5phbGD1dEw_Lu6CgmAUw_iIPah2KP"};
  var oggi=new Date().toISOString().slice(0,10);
  function scAttivo(r){return !!(r&&r.sc>0&&(!r.scFino||r.scFino>=oggi))}
  function eff(r,k){if(!r)return null;var v=r[k||"p"];if(typeof v!=="number")return null;
    return scAttivo(r)&&k!=="r"?Math.round(v*(100-r.sc))/100:v}
  function num(n){return n.toLocaleString("it-IT",{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})}
  function eur(n){return num(n)+" €"}
  function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
  /* testo scritto in fretta dal pannello ("coppia. 8 sedute", "( non recuperabile") → pulito */
  function pulito(s){s=String(s||"").replace(/\s+/g," ").replace(/\s+([,.)])/g,"$1").replace(/\(\s+/g,"(").trim();
    var a=(s.match(/\(/g)||[]).length,b=(s.match(/\)/g)||[]).length;if(a>b)s+=")";
    s=s.replace(/^([a-zà-ù]+)\. (\d)/i,"$1 · $2");return s.charAt(0).toUpperCase()+s.slice(1)}
  function valore(L,key){
    var p=key.split(".");
    if(p[0]==="tr"){var m=null;(L.trattamenti||[]).forEach(function(t){var v=eff(t,p[1]);if(v!=null&&(m==null||v<m))m=v});return m}
    var r=((L.listino||{})[p[0]]||[])[+p[1]];return eff(r,p[2]||"p");
  }
  /* prezzo di una voce: con sconto attivo mostra anche il prezzo pieno barrato */
  function prezzoHTML(r){var v=eff(r);if(v==null)return "";
    return scAttivo(r)?'<s>'+eur(r.p)+'</s> <b>'+eur(v)+'</b> <small style="color:#5BC08A;font-weight:700">−'+num(r.sc)+'%</small>':eur(v)}
  /* righe di una tabella del listino. cols: voce | abb | combo */
  function righe(L,sez,cols){
    return ((L.listino||{})[sez]||[]).filter(function(r){return r&&typeof r.p==="number"&&r.p>0}).map(function(r){
      var n=esc(pulito(r.n)),d=r.d?esc(pulito(r.d)):"",v=eff(r),extra=[];
      if(cols==="abb")return '<tr><td>'+n+(d?' <small>'+d+'</small>':'')+'</td><td>'+(r.sed>0?r.sed:"illimitate")+'</td><td>'+prezzoHTML(r)+'</td></tr>';
      if(cols==="combo"){if(r.r>0)extra.push("risparmi "+eur(r.r));
        return '<tr><td>'+n+'</td><td>'+(d||"")+(extra.length?' <small>'+extra.join(" · ")+'</small>':'')+'</td><td>'+prezzoHTML(r)+'</td></tr>'}
      if(d)extra.push(d);
      if(r.sed>1)extra.push(eur(Math.round(v/r.sed*100)/100)+(sez==="massPack"?" l'uno":" a seduta"));
      return '<tr><td>'+n+(extra.length?' <small>'+extra.join(" · ")+'</small>':'')+'</td><td>'+prezzoHTML(r)+'</td></tr>';
    }).join("\n");
  }
  /* LISTINO COMPLETO: stesse sezioni, stesso ordine e stesse colonne del listino nell'area titolare.
     [chiave, titolo, colonna nome, colonna sedute (null = nessuna), mostra "a seduta", mostra "risparmio"] */
  var SEZ=[["pt","Allenamento one to one","Servizio","Sedute",1,0],["corsi","Corsi di gruppo","Servizio","Ingressi",1,0],
    ["abbPt","Abbonamenti mensili one to one","Piano","Sedute al mese",1,0],["combo","Pacchetti misti · allenamento + massaggi","Pacchetto",null,0,1],
    ["percorsi","Percorsi mensili · allenamento + massaggi","Percorso",null,0,0],["TR"],
    ["massPack","Pacchetti trattamenti 50′","Pacchetto","Trattamenti",1,0],["abbMass","Abbonamenti mensili massaggio","Piano","Massaggi al mese",1,0]];
  var STILE='<style>.lc .m-x{display:none}.lc td small{display:block;opacity:.7;font-size:.86em;margin-top:2px}.lc td s{opacity:.55}'+
    '.km-buy{display:inline-block;white-space:nowrap;background:var(--grad,linear-gradient(135deg,#f3d27a,#c9962e));color:#0a0906;font-family:var(--disp,inherit);font-weight:700;font-size:12px;letter-spacing:.1em;text-transform:uppercase;text-decoration:none;padding:9px 16px;border-radius:99px;transition:transform .2s}'+
    '.km-buy:hover{transform:translateY(-2px)}.lc span.m-x .km-buy{margin-top:8px}'+
    '@media(max-width:700px){.lc .c-x{display:none}.lc .m-x{display:block}.lc td,.lc th{padding-left:8px;padding-right:8px}}</style>';
  function tab(t,head,rows){return '<section class="blk lc"><h2>'+t+'</h2><div class="ptab" tabindex="0" role="region" aria-label="'+t+', scorri per vedere tutto"><table><thead><tr>'+
    head.map(function(h,i){var cx=i&&!/Prezzo|seduta|Risparmio|30′|50′/.test(h)&&h!=="Indicato per"||h==="Indicato per"?' class="c-x"':'';
      return '<th'+cx+(i&&/Prezzo|seduta|30′|50′/.test(h)?' style="text-align:right"':'')+'>'+h+'</th>'}).join("")+'</tr></thead><tbody>\n'+rows.join("\n")+'\n</tbody></table></div></section>'}
  /* pulsante d'acquisto: pacchetti e abbonamenti aprono "Conferma e paga" su /prenota/ (?v=sezione.indice);
     sedute singole e trattamenti portano al planning per scegliere l'orario */
  function singola(key,r){return (key==="pt"||key==="corsi")&&r.sed===1&&!/mensil/i.test(r.n)}
  function bottone(href,lab){return '<a class="km-buy" href="'+href+'">'+lab+'</a>'}
  function btnVoce(key,r){return singola(key,r)?bottone("/prenota/#pl-h","Prenota"):bottone("/prenota/?v="+key+"."+r._i,"Acquista")}
  function sezHTML(L,s){var key=s[0],rows=((L.listino||{})[key]||[]).map(function(r,i){if(r&&typeof r==="object"){r=Object.assign({},r);r._i=i}return r})
      .filter(function(r){return r&&typeof r.p==="number"&&r.p>0});if(!rows.length)return "";
    var det=rows.some(function(r){return r.d&&String(r.d).trim()}); /* colonna dettaglio solo se almeno una voce ce l'ha */
    var head=[s[2]];if(det)head.push(s[3]?"Dettaglio":"Contenuto");if(s[3])head.push(s[3]);head.push("Prezzo");if(s[4])head.push("A seduta");if(s[5])head.push("Risparmio");head.push("");
    return tab(s[1],head,rows.map(function(r){var v=eff(r),dd=r.d?esc(pulito(r.d)):"",sd=r.sed>0?r.sed:"illimitati";
      /* su telefono dettaglio e sedute vanno sotto il nome (classi m-*), le colonne c-* si nascondono */
      var sotto=[];if(dd)sotto.push(dd);if(s[3])sotto.push(s[3]+": "+sd);
      var c=['<td><b>'+esc(pulito(r.n))+'</b>'+(sotto.length?'<small class="m-x">'+sotto.join(" · ")+'</small>':'')+'</td>'];if(det)c.push('<td class="c-x">'+dd+'</td>');
      if(s[3])c.push('<td class="c-x">'+sd+'</td>');
      c.push('<td style="text-align:right;white-space:nowrap">'+prezzoHTML(r)+'</td>');
      if(s[4])c.push('<td style="text-align:right;white-space:nowrap">'+(r.sed>0?eur(Math.round(v/r.sed*100)/100):"—")+'</td>');
      if(s[5])c.push('<td style="white-space:nowrap">'+(r.r>0?"risparmi "+eur(r.r):"")+'</td>');
      c[0]=c[0].replace(/<\/td>$/,'<span class="m-x">'+btnVoce(key,r)+'</span></td>');   /* su telefono il pulsante sta sotto il nome */
      c.push('<td class="c-x" style="text-align:right">'+btnVoce(key,r)+'</td>');
      return '<tr>'+c.join("")+'</tr>'}))}
  function prezzoK(t,k){var v=eff(t,k);if(v==null)return "—";return scAttivo(t)?'<s>'+eur(t[k])+'</s> '+eur(v):eur(v)}
  function trattHTML(L){var T=(L.trattamenti||[]).filter(function(t){return t&&t.n});if(!T.length)return "";
    return tab("Trattamenti",["Trattamento","Indicato per","30′","50′",""],T.map(function(t){var b=bottone("/prenota/#pl-h","Prenota");
      return '<tr><td><b>'+esc(t.n)+'</b>'+(t.desc?' <small>'+esc(t.desc)+'</small>':'')+'<span class="m-x">'+b+'</span></td><td class="c-x">'+esc(t.per||"")+'</td><td style="text-align:right;white-space:nowrap">'+prezzoK(t,"p30")+'</td><td style="text-align:right;white-space:nowrap">'+prezzoK(t,"p60")+'</td><td class="c-x" style="text-align:right">'+b+'</td></tr>'}))}
  function listinoHTML(L){return STILE+SEZ.map(function(s){return s[0]==="TR"?trattHTML(L):sezHTML(L,s)}).join("\n")}
  /* ===== LISTINO DELLA HOME (#listino): stessa grafica di prima, ma costruito dal listino di Kone =====
     IC = icone per sezione {sez:{ph:[svg…],ri:[svg…]}}: nel browser si prendono da quelle già nella pagina. */
  var HS={pt:{t:"Personal training",ic:"ri"},corsi:{t:"Corsi di gruppo",ic:"ri"},abbPt:{t:"Abbonamenti mensili",s:"Personal training",c:"Sedute/mese"},
    percorsi:{t:"Percorsi mensili combinati",s:"PT + trattamento",gold:1},combo:{t:"Pacchetti combo",s:"PT + trattamento"},
    tratt:{t:"Trattamenti a scelta",s:"30 e 50 minuti"},abbMass:{t:"Abbonamenti mensili",s:"Trattamenti a scelta 50 min",c:"Trattamenti/mese"}};
  function nb(v){return '<b data-n="'+v+'">'+num(v)+'</b><small>€</small>'}
  function hPrezzo(r,k){var v=eff(r,k);if(v==null)return "";
    return (scAttivo(r)&&k!=="r"?'<s style="opacity:.5;font-size:15px;margin-right:6px">'+eur(r[k||"p"])+'</s>':'')+nb(v)}
  function hRiga(ri,nome,sotto,celle,prezzo,btn,hl){
    return '<div class="ptr'+(hl?' hl':'')+'" role="row"><span role="cell" class="pc-n"><i class="ri">'+(ri||"")+'</i><span class="nm"><b>'+nome+'</b>'+
      (sotto?'<small>'+sotto+'</small>':'')+'<span class="km-mb">'+btn+'</span></span></span>'+celle+'<span role="cell" class="pc-p">'+prezzo+'</span><span role="cell" class="pc-b">'+btn+'</span></div>'}
  function hArt(sez,IC,cls,head,cols,righe){var ic=IC[sez]||{},o=HS[sez],ph=(ic.ph||[]).map(function(x){return '<span class="ph-ic">'+x+'</span>'}).join("");
    return '<article class="ptab'+(cls||"")+'" data-sez="'+sez+'"><header class="ptab-h'+(sez==="combo"?" dark":o.gold?" goldh":"")+'">'+(sez==="combo"?"":ph)+'<h3>'+
      (sez==="combo"&&ic.star?'<em class="cstar" aria-hidden="true">'+ic.star+'</em>':'')+o.t+(o.s?'<small>'+o.s+'</small>':'')+'</h3><i class="ph-line"></i></header>'+
      '<div class="ptable" role="table" aria-label="'+o.t+'" style="--cols:'+cols+'"><div class="pth" role="row">'+head.map(function(h){return '<span role="columnheader"'+(h===""?' class="hb"':h===o.c?' class="hc"':'')+'>'+h+'</span>'}).join("")+'</div>'+righe.join("")+'</div></article>'}
  function hSez(L,IC,sez){var o=HS[sez],ic=IC[sez]||{},ri=ic.ri||[],out=[];
    if(sez==="tratt"){var T=(L.trattamenti||[]).filter(function(t){return t&&t.id!=="altri"}),m30=null,m50=null,t30=null,t50=null;
      T.forEach(function(t){var a=eff(t,"p30"),b=eff(t,"p60");if(a!=null&&(m30==null||a<m30)){m30=a;t30=t}if(b!=null&&(m50==null||b<m50)){m50=b;t50=t}});
      var pr=bottone("/prenota/#pl-h","Prenota");
      if(t30)out.push(hRiga(ri[0],"Trattamento 30 minuti","mezza seduta","",hPrezzo(t30,"p30"),pr));
      if(t50)out.push(hRiga(ri[1]||ri[0],"Trattamento 50 minuti","massaggio a scelta","",hPrezzo(t50,"p60"),pr));
      ((L.listino||{}).massPack||[]).forEach(function(r,i){if(!r||!(r.p>0))return;var v=eff(r);
        out.push(hRiga(ri[(i+2)%ri.length],esc(pulito(r.n)),(r.d?esc(pulito(r.d))+" · ":"")+(r.sed>0?eur(Math.round(v/r.sed*100)/100)+" a trattamento":""),"",hPrezzo(r),bottone("/prenota/?v=massPack."+i,"Acquista")))});
      return out.length?hArt(sez,IC,"",["Servizio","Prezzo",""],"1fr auto auto",out):""}
    var rows=((L.listino||{})[sez]||[]);
    rows.forEach(function(r,i){if(!r||!(r.p>0))return;var v=eff(r),d=r.d?esc(pulito(r.d)):"",sc=scAttivo(r)?'<span style="color:#5BC08A;font-weight:700">sconto '+num(r.sc)+'%</span>':"",x=Object.assign({},r,{_i:i});
      var bt=btnVoce(sez==="tratt"?"massPack":sez,x),ico=ri.length?ri[out.length%ri.length]:"";
      if(sez==="combo")out.push('<div class="ptr" role="row"><span role="cell" class="pc-n"><i class="ri med">'+ico+'</i><span class="nm"><b>'+esc(pulito(r.n))+'</b><small><span class="m-only">'+d+'</span></small><span class="km-mb">'+bt+'</span></span></span>'+
        '<span role="cell" class="pc-d">'+d+'</span><span role="cell" class="pc-p">'+hPrezzo(r)+'</span><span role="cell" class="pc-s">'+(r.r>0?'<span class="save">−<b data-n="'+r.r+'">'+num(r.r)+'</b> €</span>':'')+'</span><span role="cell" class="pc-b">'+bt+'</span></div>');
      else if(o.c)out.push(hRiga(ico,esc(pulito(r.n)),[d,sc].filter(Boolean).join(" · ")+'<span class="m-only">'+(r.sed>0?r.sed:"∞")+" "+o.c.split("/")[0].toLowerCase()+' al mese</span>','<span role="cell" class="pc-c">'+(r.sed>0?'<b data-n="'+r.sed+'">'+r.sed+'</b>':'<b>∞</b>')+'</span>',hPrezzo(r),bt));
      else{var a=[d];if(r.sed>1)a.push(eur(Math.round(v/r.sed*100)/100)+(sez==="corsi"?" a ingresso":" a seduta"));if(sez==="corsi"&&!r.sed)a.push("ingressi illimitati");a.push(sc);
        out.push(hRiga(ico,esc(pulito(r.n)),a.filter(Boolean).join(" · "),"",hPrezzo(r),bt,sez==="pt"&&/coppia/i.test(r.n)))}});
    if(!out.length)return "";
    if(sez==="combo")return hArt(sez,IC," combo",["Pacchetto","Dettaglio","Prezzo","Risparmio",""],"1.2fr 1.2fr .8fr .8fr auto",out);
    if(o.c)return hArt(sez,IC,"",[sez==="abbPt"?"Abbonamento":"Abbonamento",o.c,"Prezzo",""],"1.3fr .8fr .9fr auto",out);
    return hArt(sez,IC,"",["Servizio","Prezzo",""],"1fr auto auto",out)}
  var BTNCSS='.km-buy{display:inline-block;white-space:nowrap;background:var(--grad,linear-gradient(135deg,#f3d27a,#c9962e));color:#0a0906;font-family:var(--disp,inherit);font-weight:700;font-size:12px;letter-spacing:.1em;text-transform:uppercase;text-decoration:none;padding:9px 16px;border-radius:99px;transition:transform .2s}.km-buy:hover{transform:translateY(-2px)}';
  var HSTILE='<style>'+BTNCSS+'#listino .pc-b{text-align:right}#listino .km-mb{display:none}'+
    '@media(max-width:700px){#listino .pc-b,#listino .hb,#listino .hc,#listino .pc-c{display:none}#listino .km-mb{display:block;margin-top:8px}'+
    '#listino .ptable{--cols:1.5fr auto!important}#listino [data-sez=combo] .ptable{--cols:1.5fr auto auto!important}}</style>';
  function firma(L){var s=JSON.stringify([L.listino,(L.trattamenti||[]).map(function(t){return [t.id,t.p30,t.p60,t.sc,t.scFino]}),oggi>"" ? 0:0]),h=0;
    for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return "v2-"+(h>>>0).toString(36)}
  function homeHTML(L,IC){
    var g=function(a,b){var x=[hSez(L,IC,a),hSez(L,IC,b)].filter(Boolean);return x.length?'<div class="pgrid" style="margin-top:22px">'+x.join("")+'</div>':""};
    return HSTILE+g("pt","corsi")+g("abbPt","percorsi")+hSez(L,IC,"combo")+g("tratt","abbMass")}
  function iconeDaPagina(box){var IC={};box.querySelectorAll("[data-sez]").forEach(function(a){var s=a.getAttribute("data-sez");
    IC[s]={ph:[].map.call(a.querySelectorAll(".ptab-h .ph-ic"),function(x){return x.innerHTML}),
      ri:[].map.call(a.querySelectorAll(".ri"),function(x){return x.innerHTML}).filter(function(v,i,arr){return v&&arr.indexOf(v)===i}),
      star:(a.querySelector(".cstar")||{}).innerHTML||""}});return IC}
  window.KM_PREZZI_UTIL={eff:eff,eur:eur,valore:valore,righe:righe,pulito:pulito,listinoHTML:listinoHTML,homeHTML:homeHTML,firma:firma};
  function dalDatabase(){
    if(!CLOUD||!CLOUD.url||!window.fetch)return Promise.resolve(null);
    var ctl=window.AbortController?new AbortController():null;var t=setTimeout(function(){if(ctl)ctl.abort()},6000);
    return fetch(CLOUD.url+"/rest/v1/documenti?chiave=eq.listino_pub&select=dati",{
      headers:{apikey:CLOUD.key,"Accept-Profile":"kmstudio"},cache:"no-store",signal:ctl?ctl.signal:undefined})
      .then(function(r){clearTimeout(t);return r.ok?r.json():null})
      .then(function(a){var L=a&&a[0]&&a[0].dati;return L&&L.listino?L:null})
      .catch(function(){clearTimeout(t);return null});
  }
  function dalFile(){
    return fetch("/assets/data/listino.json?t="+Date.now(),{cache:"no-store"}).then(function(r){return r.ok?r.json():null}).catch(function(){return null});
  }
  window.KM_LISTINO=dalDatabase()
    .then(function(L){return L||dalFile()})
    .then(function(L){
      if(!L||!L.listino)return null;
      function applica(){
        document.querySelectorAll("[data-listino-completo]").forEach(function(e){var h=listinoHTML(L);if(h)e.innerHTML=h});
        /* home: si ricostruisce solo se il listino è cambiato rispetto alla pagina pubblicata (così le animazioni restano) */
        document.querySelectorAll("[data-listino-home]").forEach(function(e){var f=firma(L);if(e.getAttribute("data-listino-home")===f)return;
          var h=homeHTML(L,iconeDaPagina(e));if(h){e.innerHTML=h;e.setAttribute("data-listino-home",f)}});
        document.querySelectorAll("[data-listino]").forEach(function(e){
          var h=righe(L,e.getAttribute("data-listino"),e.getAttribute("data-cols")||"voce");if(h)e.innerHTML=h});
        document.querySelectorAll("[data-prezzo]").forEach(function(e){
          var k=e.getAttribute("data-prezzo"),v=valore(L,k);if(v==null)return;
          if(e.hasAttribute("data-div")){var q=k.split("."),r=(L.listino[q[0]]||[])[+q[1]];if(!r||!r.sed)return;v=Math.round(v/r.sed*100)/100}
          var fmt=e.getAttribute("data-f");e.textContent=fmt?fmt.replace("#",num(v)):eur(v)})}
      if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",applica);else applica();
      return L;
    }).catch(function(){return null});
})();
