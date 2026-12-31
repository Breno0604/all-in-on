import { chromium } from "playwright-core";
const exe = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell";
const browser = await chromium.launch({ executablePath: exe });
const iso=(o)=>{const h=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const d=new Date(h+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+o);return d.toISOString().slice(0,10)};
async function seed(page){
  await page.goto("http://127.0.0.1:5392/",{waitUntil:"domcontentloaded"});
  const boards=[["Trabalho","Azul"],["Estudos","Roxo"],["Pessoal","Verde-azulado"],["Casa","Laranja"]];
  for(const [n,c] of boards){
    // mobile: open drawer first
    const menu=page.getByRole("button",{name:"Abrir menu"});
    if(await menu.isVisible().catch(()=>false) && await menu.getAttribute("aria-expanded")==="false") await menu.click();
    await page.getByRole("button",{name:"+ Novo quadro"}).click();
    await page.getByLabel("Nome do quadro").fill(n);
    await page.getByLabel(c,{exact:true}).check();
    await page.getByRole("button",{name:"Criar quadro"}).click();
    await page.waitForTimeout(150);
  }
  await page.keyboard.press("Escape"); await page.waitForTimeout(350);
  const tasks=[["Exportar Base Serviços da manhã","Trabalho",-1],["Programar ordens da equipe","Trabalho",0],["Estudar React: componentes","Estudos",0],["Treino de força em casa","Pessoal",0],["Comprar itens do mercado","Casa",0]];
  for(const [n,b,o] of tasks){
    await page.getByRole("button",{name:"Nova tarefa",exact:true}).click();
    const sheet=page.locator(".sheet");
    await sheet.getByLabel("Nome").fill(n);
    await sheet.getByLabel("Quadro").selectOption({label:b});
    await sheet.getByLabel("Prazo").fill(iso(o));
    await page.getByRole("button",{name:"Criar tarefa"}).click();
    await sheet.waitFor({state:"detached"});
  }
  await page.waitForTimeout(400);
}
for(const [name,w,h,dsf] of [["desktop",1440,900,1],["mobile",390,844,2]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:dsf,colorScheme:"light",locale:"pt-BR",timezoneId:"America/Fortaleza"});
  const page=await ctx.newPage();
  const errs=[];page.on("pageerror",e=>errs.push(e.message));
  await seed(page);
  const m=await page.evaluate(()=>{const q=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return{w:Math.round(r.width),h:Math.round(r.height),bg:c.backgroundColor,radius:c.borderRadius}};
    return{sidebar:q(".sidebar"),topbar:q(".topbar"),bottombar:q(".bottombar"),content:q(".content"),overflow:document.documentElement.scrollWidth-innerWidth}});
  console.log(name,JSON.stringify(m),"errors",errs);
  await page.mouse.move(2,2); await page.waitForTimeout(200);
  await page.screenshot({path:`/home/hatch/workspace/your_files/all-in-on-referencia/app-hoje-${name}.png`});
  await ctx.close();
}
await browser.close();
