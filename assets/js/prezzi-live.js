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
    return scAttivo(r)?'<s>'+eur(r.p)+'</s> '+eur(v)+' <small>−'+num(r.sc)+'%</small>':eur(v)}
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
  window.KM_PREZZI_UTIL={eff:eff,eur:eur,valore:valore,righe:righe,pulito:pulito};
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
