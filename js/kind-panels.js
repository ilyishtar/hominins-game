'use strict';
const KindPanels=(()=>{
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const label=s=>esc(T(s)), pct=n=>Math.round(n*100)+'%';
  const row=(s,v)=>'<div class="kind-row"><span>'+label(s)+'</span><span>'+v+'</span></div>';
  function controls(d,keys,isSkill=false) {
    return keys.map(k=>{
      const value=isSkill?(d.kindSkills[k]||0):ManyKinds.val(d,k);
      const btn=dir=>{
        const cost=ManyKinds.price(d,k,dir), locked=Sim.viewId!=null||(isSkill?d.CP:d.EP)<cost||(dir>0?value>=.999:value<=.001);
        return '<button data-invest="'+k+'" data-dir="'+dir+'" '+(locked?'disabled':'')+' aria-label="'+label((isSkill?ManyKinds.skillLabels:ManyKinds.axes)[k])+' '+(dir>0?'+':'−')+'">'+(dir>0?'+':'−')+' '+cost+' '+(isSkill?'TP':'EP')+'</button>';
      };
      return row((isSkill?ManyKinds.skillLabels:ManyKinds.axes)[k],pct(value)+' '+(isSkill?'':btn(-1))+btn(1));
    }).join('');
  }
  function relations(d){
    const groups=new Map();
    for(const [id,rel] of Object.entries(d.kindRelations||{})){
      const x=Sim.deme(+id);if(!x?.alive||rel.last-Sim.t>2000)continue;
      const grp=groups.get(x.clade)||[];grp.push([x,rel]);groups.set(x.clade,grp);
    }
    if(!groups.size)return '<p>'+label('No sustained contact with other kinds yet.')+'</p>';
    return [...groups].map(([kind,rels])=>{
      const trust=rels.reduce((n,[,r])=>n+r.trust,0)/rels.length;
      return '<details data-id="'+kind+'"><summary>'+DETAILS(label(ManyKinds.CLADES[kind].label),label('Trust')+' '+pct(trust))+'</summary>'+
        rels.map(([x,r])=>row(x.name,SEQ(r.allied?label('Allied'):null,r.partner?label(r.partner):null,pct(r.trust)))).join('')+'</details>';
    }).join('');
  }
  function draw(d,tab,refresh){
    const special=ManyKinds.other(d),marine=ManyKinds.marine(d),p=ManyKinds.profile(d);
    const box=document.getElementById('tab'+tab[0].toUpperCase()+tab.slice(1));
    if(!box)return;
    let html='',exclusive=false;
    if(tab==='bio'&&special){
      html=row('Body mass',ManyKinds.mass(d).toLocaleString(undefined,{maximumFractionDigits:1})+' kg')+
        row('Manipulator',label(p.hand))+row('Brain volume',(v=>v<10?v.toFixed(1):Math.round(v))(d.traits.brain/850*p.organ)+' cc')+
        controls(d,Object.keys(d.kindTraits).filter(k=>k!=='bias'));
    } else if(tab==='gen'&&special){
      exclusive=true;html=Object.entries(d.anc).map(([id,f])=>row(Sim.lin(+id)?.common||p.label,pct(f))).join('');
    } else if(tab==='eco'&&special){
      exclusive=true;const diet=marine?row('Principal prey',label(KindOcean.food(d))):Bio.FOODS.map((f,i)=>d.diet?.[i]>.01?row(f.n,pct(d.diet[i])):'').join('');
      html=diet+row('Daily food need',Math.round(d.demand?.total||0).toLocaleString()+' kcal')+
        row('Generation length',p.generation+' '+label('years'))+row('Young per birth or clutch',p.clutch)+row('Early survival',pct(p.survival))+
        (marine?row('Ocean basins occupied',String(d.basins?.length||1)):'')+(d.wasHunted?row('Whaling pressure',label('Recorded')):'');
    } else if(tab==='cul'){
      exclusive=marine;html=controls(d,ManyKinds.skills(d),true);
    } else if(tab==='soc'){
      html='<h4>'+label('Relations between kinds')+'</h4>'+controls(d,['bias'])+relations(d);
      if(d.dependency){const dep=d.dependency;html+=row(dep.regime,esc(Sim.deme(dep.master)?.name||''))+row('Revolt pressure',pct(dep.revolt||0))+row('Abolition pressure',pct(dep.abolition||0));}
      if(d.kindTaboo)html+=row('Food taboo',label('Eating other kinds'));
      if(d.techs.has('symbolism'))html+=['covenant','chosen'].map(k=>'<button data-faith="'+k+'" '+(d.CP<3||Sim.viewId!=null||d.kindFaith===k?'disabled':'')+'>'+DETAILS(label(k==='covenant'?'Covenant of Kinds':'Chosen Kind'),'3 TP')+'</button>').join('');
    } else if(tab==='des')html='<h4>'+label('Outcomes of Many Kinds')+'</h4>'+Object.entries(ManyKinds.outcomes).map(([k,desc])=>row(k,(Sim.kindOutcomes?.[k]!==undefined?'✓ ':'')+label(desc))).join('');
    if(!html)return;
    let el=box.querySelector(':scope > .kind-panel');
    if(!el){el=document.createElement('section');el.className='kind-panel';box.prepend(el);}
    box.classList.toggle('kind-exclusive',exclusive);
    if(el._html!==html){
      const open=new Set([...el.querySelectorAll('details[open]')].map(node=>node.dataset.id));
      el.innerHTML=html;el._html=html;
      el.querySelectorAll('details').forEach(node=>{if(open.has(node.dataset.id))node.open=true;});
    }
    el.onclick=e=>{
      const btn=e.target.closest('button');if(!btn||Sim.viewId!=null||Sim.trackedId!==d.id)return;
      if(btn.dataset.faith){if(d.CP<3||d.kindFaith===btn.dataset.faith)return;d.CP-=3;d.kindFaith=btn.dataset.faith;}
      else ManyKinds.invest(d,btn.dataset.invest,Number(btn.dataset.dir||1));
      refresh(d);
    };
  }
  function clear(){document.querySelectorAll('.kind-panel').forEach(e=>e.remove());document.querySelectorAll('.kind-exclusive').forEach(e=>e.classList.remove('kind-exclusive'));}
  return {draw,clear};
})();
