import sys, json, datetime
from playwright.sync_api import sync_playwright
html=open(sys.argv[1],encoding='utf-8').read()
MOCK="""
(function(){
 var L=window.__lat||0, D=window.__D={}, subs=[]; var n=0;
 function clone(x){return JSON.parse(JSON.stringify(x));}
 function fire(col,id){ subs.forEach(function(s){ if(s.col===col) s.f(); }); }
 function doc(p){ var i=p.lastIndexOf('/'),c=p.slice(0,i),id=p.slice(i+1);
  function wr(f){ return new Promise(function(r){ setTimeout(function(){ D[c]=D[c]||{}; f(D[c]); r(); fire(c); },L); }); }
  return {id:id,set:function(v){v=clone(v);return wr(function(m){m[id]=v;});},update:function(v){v=clone(v);return wr(function(m){m[id]=Object.assign({},m[id],v);});},
   delete:function(){return wr(function(m){delete m[id];});},
   onSnapshot:function(cb){var f=function(){var v=(D[c]||{})[id];cb({exists:!!v,data:function(){return clone(v);}});};subs.push({col:c,f:f});setTimeout(f,0);}}; }
 var db={doc:doc,collection:function(c){return {doc:function(id){return doc(c+'/'+(id||('x'+(++n))));},
   add:function(v){var d=doc(c+'/x'+(++n));return d.set(v).then(function(){return d;});},
   onSnapshot:function(cb){var f=function(){var m=D[c]||{};cb({docs:Object.keys(m).map(function(k){return {id:k,data:function(){return clone(m[k]);}};})});};subs.push({col:c,f:f});setTimeout(f,0);}};}};
 window.claude={use:async function(n){return n==='db'?db:null;}};
 window.__seed=function(s){for(var c in s) D[c]=s[c]; subs.forEach(function(x){x.f();});};
})();
"""
def seed():
    pl={}
    for t in 'AB':
        for i in range(1,10): pl[f'{t}{i}']={'teamId':t,'name':f'Jug{t}{i}','num':str(i)}
    lu={f'g_{t}':{'gameId':'g','teamId':t,'order':[{'p':f'{t}{i}','pos':'P' if i==1 else 'BD'} for i in range(1,10)]} for t in 'AB'}
    return {'teams':{'A':{'name':'Aguilas'},'B':{'name':'Bravos'}},'seasons':{'s':{'name':'T1','created':1}},'meta':{'league':{'season':'s'}},
      'players':pl,'lineups':lu,'games':{'g':{'date':'2026-12-20','aId':'A','bId':'B','seasonId':'s','aScore':None,'bScore':None}}}
def main():
    with sync_playwright() as p:
        b=p.chromium.launch(channel='msedge',headless=True)
        def page(lat=0,tz='America/Santo_Domingo',clock=None,live=True):
            c=b.new_context(viewport={'width':390,'height':844},timezone_id=tz)
            c.route('**/*',lambda r: r.fulfill(body=html,content_type='text/html') if r.request.url=='http://app.test/' else r.abort())
            pg=c.new_page(); pg.errs=[]; pg.on('pageerror',lambda e:pg.errs.append(str(e)))
            if clock: pg.clock.set_fixed_time(clock)
            pg.add_init_script(f'window.__lat={lat};'+MOCK); pg.goto('http://app.test/'); pg.wait_for_timeout(200)
            pg.evaluate('s=>__seed(s)',seed()); pg.wait_for_timeout(100)
            if live:
                pg.click('#tabs [data-tab=games]'); pg.locator('button.game').first.click()
                pg.click('text=Iniciar juego en vivo'); pg.wait_for_timeout(400+lat*2)
            return pg
        def D(pg): return pg.evaluate('__D')
        def t(pg,name,exact=True): pg.get_by_role('button',name=name,exact=exact).first.click()
        w=lambda pg,m=120: pg.wait_for_timeout(m)

        pg=page(); t(pg,'Sencillo');w(pg);t(pg,'+ Impulsada');w(pg)
        l=D(pg)['lines']; print('1 impulsada tras sencillo de A1 ->',{k:v.get('rbi') for k,v in l.items() if v.get('rbi')}, 'errores',pg.errs)
        pg=page(); t(pg,'Sencillo');w(pg);t(pg,'+ Robo');w(pg)
        print('2 robo con A1 en base ->',{k:v.get('sb') for k,v in D(pg)['lines'].items() if v.get('sb')})
        pg=page(); t(pg,'Jonrón');w(pg); d=D(pg)
        print('3 jonron -> linea',d['lines']['g_A1'],'carreras',d['sides']['g_a']['runs'])
        # tercer out: anotador del lanzador B
        pg=page()
        for i in range(3):
            pg.locator('.seg button').nth(0).click();w(pg); t(pg,'Out');w(pg)
            pg.locator('.seg button').nth(1).click();w(pg)
            vis=pg.locator('#pitcher').count(); print('4 tras out',i+1,'panel del lanzador visible:',vis, pg.locator('#situation').inner_text())
            if vis: t(pg,'Out');w(pg)
        print('  IP lanzador B',D(pg)['lines'].get('g_B1'))
        # doble toque con red lenta
        for lat in (0,150,400):
            pg=page(lat); t(pg,'+ Impulsada'); pg.wait_for_timeout(80); t(pg,'+ Impulsada'); w(pg,lat*2+200)
            d=D(pg); print('5 dos toques latencia',lat,'-> CI',d['lines']['g_A1'].get('rbi'),'jugadas en bitacora',len(d['sides']['g_a']['log']))
        for lat in (0,400):
            pg=page(lat); t(pg,'Sencillo'); pg.wait_for_timeout(80); t(pg,'Doble'); w(pg,lat*2+200)
            print('5b sencillo y doble seguidos latencia',lat,{k:(v['h'],v['ab']) for k,v in D(pg)['lines'].items()})
        for lat in (0,400):
            pg=page(lat); t(pg,'Out'); pg.wait_for_timeout(80); t(pg,'Out de corredor'); w(pg,lat*2+200)
            print('5c doble play latencia',lat,'outs',D(pg)['live']['g']['outs'])
        # cambio lanzador
        pg=page(); pg.locator('.seg button').nth(1).click();w(pg); pg.select_option('#pitcher','B5'); pg.focus('#pitcher'); w(pg)
        box=pg.locator('.quick button',has_text='Ponche').first.bounding_box()
        pg.mouse.move(box['x']+10,box['y']+10); pg.mouse.down(); pg.wait_for_timeout(100); pg.mouse.up(); w(pg,200)
        print('6 cambio a B5 y ponche (toque 100ms):',D(pg).get('lines')); 
        pg=page(); pg.locator('.seg button').nth(1).click();w(pg); pg.focus('#pitcher'); pg.select_option('#pitcher','B5'); w(pg)
        box=pg.locator('.quick button',has_text='Ponche').first.bounding_box()
        pg.mouse.move(box['x']+10,box['y']+10); pg.mouse.down(); pg.wait_for_timeout(20); pg.mouse.up(); w(pg,200)
        print('6b igual, toque 20ms:',D(pg).get('lines'))
        # fecha de noche
        pg=page(live=False,clock=datetime.datetime(2026,12,24,0,30,tzinfo=datetime.timezone.utc))
        pg.click('#tabs [data-tab=games]'); print('7 fecha por defecto el 23-dic 8:30pm RD:',pg.input_value('#g-date'))
        # corregir marcador final y reabrir
        pg=page(); t(pg,'+1 carrera');w(pg);t(pg,'Sin asignar');w(pg);t(pg,'Finalizar juego');w(pg)
        pg.fill('#sc-a','5'); pg.locator('#sc-a').blur(); w(pg,200); tb=pg.locator('.tablebox').first.inner_text().split('\n')[-2:]
        print('8 final corregido a 5; juego',D(pg)['games']['g']['aScore'],'tablero',pg.locator('.tablebox tbody tr').first.locator('td').last.inner_text())
        t(pg,'Reabrir juego');w(pg);t(pg,'Finalizar juego');w(pg); print('  tras reabrir y finalizar',D(pg)['games']['g']['aScore'])
        # borrar sin jugar con estadisticas; huerfanos
        pg=page(live=False); s=seed(); s['lines']={'g_A1':{'gameId':'g','playerId':'A1','teamId':'A','ab':3,'h':2}}; pg.evaluate('s=>__seed(s)',s); w(pg)
        pg.click('#tabs [data-tab=calendar]'); w(pg); pg.click('text=Borrar juegos sin jugar'); w(pg); pg.click('text=Toca otra vez: borrar'); w(pg,200)
        print('9 borrar sin jugar -> lineas que quedan',D(pg)['lines'],'juegos',D(pg)['games'])
        pg=page(); t(pg,'Sencillo');w(pg); pg.click('text=Borrar juego');w(pg);pg.click('text=Toca otra vez para borrar');w(pg,200); d=D(pg)
        print('10 tras borrar juego quedan sides',list(d['sides']),'live',list(d['live']))
        # recargar: deshacer
        pg=page(); t(pg,'Out');w(pg); print('11 botones deshacer',pg.locator('#undo').count()); t(pg,'Doble');w(pg); pg.click('#undo');w(pg); print('   tras deshacer uno quedan',pg.locator('#undo').count())
        pg=page(); pg.screenshot(path=sys.argv[2],full_page=True)
        print('12 ancho pagina',pg.evaluate('document.documentElement.scrollWidth'), 'errores',pg.errs)
        b.close()
main()
