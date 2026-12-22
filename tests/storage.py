"""Run from repository root with Python Playwright and Chromium."""
import http.server as http, threading, sys, shutil
from playwright.sync_api import sync_playwright

class Handler(http.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

server=http.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    ctx=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda e:print(e.text[:120]) if e.type=='error' else None)
    url='http://127.0.0.1:%s/'%server.server_port
    page.goto(url+'sim.js')
    page.add_script_tag(url=url+'sim.js')
    raw=open(sys.argv[1]).read() if len(sys.argv)>1 else None
    season=page.evaluate("""raw=>{
      const S=HR.Sim;
      S.newCareer({name:'Test Player',seed:5});
      if(raw)localStorage.setItem(S.CM_KEY,raw);else S.cmNew({seed:7});
      return S.cmLoad().season
    }""",raw)
    def ready():
        page.wait_for_function('()=>{try{return !!HR.Sim.cmLoad()}catch{return false}}',timeout=15000)
    page.goto(url)
    ready()
    page.wait_for_function('!!navigator.serviceWorker.controller')
    print('Migrated',season)
    assert page.evaluate("""async ()=>{
      const S=HR.Sim, st=S.cmLoad();
      if(localStorage.getItem(S.CM_KEY)||localStorage.getItem(S.SAVE_KEY)||S.load().player.name!=='Test Player')return false;
      st.test='x'.repeat(6000000);
      try{localStorage.setItem('oversize',JSON.stringify(st));return false}catch{}
      S.save(st); st.marker=42; S.save(st);
      return await HR.Saves.flush()
    }""")
    ctx.set_offline(True)
    page.reload()
    ready()
    assert page.evaluate("""()=>{const s=HR.Sim.cmLoad();return [s.season,s.marker,s.test.length,HR.Sim.load().player.name]}""")==[season,42,6000000,'Test Player']
    assert page.evaluate("""async ()=>{
      const S=HR.Sim,st=S.cmLoad();
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(){throw new DOMException('test','QuotaExceededError')};
      st.marker=43;S.save(st);
      const ok=await HR.Saves.flush();
      IDBObjectStore.prototype.put=put;
      if(ok||!document.body.innerText.includes('UNSAVED')) return false;
      HR.Saves.retry();S.reset();
      return await HR.Saves.flush()
    }""")
    page.reload()
    ready()
    assert page.evaluate("!HR.Sim.load() && HR.Sim.cmLoad().marker===43")
    page.locator('[data-act=cmGo]').first.tap()
    page.locator('[data-arg=night]').first.tap()
    page.wait_for_function('HR.Sim.cmLoad().schedule[0].played && !HR.Saves.status()')
    page.reload()
    ready()
    assert page.evaluate('HR.Sim.cmLoad().schedule[0].played')
    assert not errors,errors
    print('Offline oversize save, retry, career reset and commissioner night passed')
