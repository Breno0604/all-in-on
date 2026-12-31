import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-qa-etapa2";
mkdirSync(OUT, { recursive: true });
const URL = "http://127.0.0.1:5444";
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });
const report = {};
const screens = [["hoje","Hoje","Hoje"],["tabela","Tabela","Tabela"],["kanban","Kanban","Kanban"],["calendario","Calendário","Calendário"],["painel","Painel","Painel"],["configuracoes","Configurações","Ajustes"]];

async function seed(page, mobile) {
  await page.goto(URL, { waitUntil: "networkidle" });
  for (const name of ["Trabalho","Estudos","Pessoal","Casa"]) {
    if (mobile) { await page.getByRole("button", { name: "Abrir menu" }).click(); await page.waitForTimeout(350); }
    await page.getByRole("button", { name: "+ Novo quadro" }).click();
    await page.getByLabel("Nome do quadro").fill(name);
    await page.getByRole("button", { name: "Criar quadro" }).click();
    await page.waitForTimeout(250);
    if (mobile) { await page.keyboard.press("Escape"); await page.waitForTimeout(350); }
  }
  const sheet = page.locator(".sheet");
  for (let i = 1; i <= 30; i++) {
    await page.getByRole("button", { name: "Nova tarefa", exact: true }).click();
    await sheet.getByLabel("Nome").fill(`Tarefa ${String(i).padStart(2,"0")} programar ordens de serviço`);
    await page.getByRole("button", { name: "Criar tarefa" }).click();
    await sheet.waitFor({ state: "detached" });
  }
}
const overflow = (page) => page.evaluate(() => ({ iw: innerWidth, ih: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, docH: document.documentElement.scrollHeight }));

async function run(kind, mobile) {
  const ctx = await browser.newContext(mobile
    ? { viewport:{width:390,height:844}, locale:"pt-BR", timezoneId:"America/Fortaleza", colorScheme:"light", isMobile:true, hasTouch:true, deviceScaleFactor:2 }
    : { viewport:{width:1440,height:900}, locale:"pt-BR", timezoneId:"America/Fortaleza", colorScheme:"light" });
  const page = await ctx.newPage(); page.setDefaultTimeout(10000);
  const errors = [];
  page.on("console", m => { if (m.type()==="error") errors.push("console: "+m.text()); });
  page.on("pageerror", e => errors.push("page: "+e.message));
  await seed(page, mobile);
  const nav = page.locator(mobile ? ".bottombar" : ".sidenav");
  const data = { screens:{}, errors };
  for (const [slug, desk, mob] of screens) {
    await nav.getByRole("button", { name: mobile ? mob : desk, exact:true }).click();
    await page.waitForTimeout(650);
    await page.screenshot({ path:`${OUT}/${kind}-${slug}.png` });
    data.screens[slug] = await overflow(page);
  }
  // Kanban measures + scroll
  await nav.getByRole("button", { name:"Kanban", exact:true }).click(); await page.waitForTimeout(600);
  data.kanban = await page.evaluate(() => {
    const r=s=>{const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(), c=getComputedStyle(e); return {top:Math.round(b.top),bottom:Math.round(b.bottom),left:Math.round(b.left),right:Math.round(b.right),w:Math.round(b.width),h:Math.round(b.height),display:c.display,overflowY:c.overflowY,overflowX:c.overflowX};};
    const cards=document.querySelector(".kanban-cards"), c=getComputedStyle(cards), wk=getComputedStyle(cards,"::-webkit-scrollbar");
    return { ih:innerHeight, topbar:r(".topbar"), content:r(".content"), kanban:r(".kanban"), col:r(".kanban-col"), cardsRect:r(".kanban-cards"), bottombar:r(".bottombar"),
      cards:{scrollH:cards.scrollHeight,clientH:cards.clientHeight,scrollW:cards.scrollWidth,clientW:cards.clientWidth,scrollbarWidth:c.scrollbarWidth,webkitDisplay:wk.display,webkitWidth:wk.width,tabIndex:cards.tabIndex},
      cols:[...document.querySelectorAll(".kanban-col")].map(e=>e.dataset.status+"="+e.querySelectorAll(".kanban-card").length) };
  });
  const cardsLoc = page.locator(".kanban-cards").first();
  await cardsLoc.focus(); await page.keyboard.press("PageDown"); await page.waitForTimeout(450);
  data.kanban.scrollKeyboard = await cardsLoc.evaluate(e=>Math.round(e.scrollTop));
  await cardsLoc.evaluate(e=>e.scrollTop=0);
  const box = await cardsLoc.boundingBox();
  await page.mouse.move(box.x+box.width/2, box.y+box.height/2); await page.mouse.wheel(0,600); await page.waitForTimeout(450);
  data.kanban.scrollWheel = await cardsLoc.evaluate(e=>Math.round(e.scrollTop));
  if (mobile) {
    await cardsLoc.evaluate(e=>e.scrollTop=0);
    // touch swipe via CDP
    const cdp = await ctx.newCDPSession(page);
    const x=box.x+box.width/2, y=box.y+box.height*0.75;
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y,id:1}]});
    for(let i=1;i<=8;i++) await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y-i*45,id:1}]});
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await page.waitForTimeout(500);
    data.kanban.scrollTouch = await cardsLoc.evaluate(e=>Math.round(e.scrollTop));
  }
  await page.screenshot({ path:`${OUT}/${kind}-kanban-rolado.png` });
  // drag regression desktop/mobile attempt HTML5
  const before = await page.evaluate(()=>[...document.querySelectorAll(".kanban-col")].map(c=>c.dataset.status+"="+c.querySelectorAll(".kanban-card").length).join(" "));
  try { await page.locator(".kanban-card").first().dragTo(page.locator('.kanban-col[data-status="Fazendo"] .kanban-cards'), {timeout:5000}); } catch(e) { data.kanban.dragError=String(e).slice(0,160); }
  await page.waitForTimeout(700);
  data.kanban.drag = { before, after: await page.evaluate(()=>[...document.querySelectorAll(".kanban-col")].map(c=>c.dataset.status+"="+c.querySelectorAll(".kanban-card").length).join(" ")) };
  // bottom menu styles (mobile) / sidenav active (desktop)
  data.menu = await page.evaluate(() => {
    const bar=document.querySelector(".bottombar");
    const style=e=>{const c=getComputedStyle(e),b=e.getBoundingClientRect();return {text:e.textContent.trim(),cls:e.className,bg:c.backgroundColor,border:[c.borderTopWidth,c.borderRightWidth,c.borderBottomWidth,c.borderLeftWidth].join("/"),borderColor:c.borderTopColor,padding:c.padding,shadow:c.boxShadow,w:Math.round(b.width),h:Math.round(b.height)};};
    return bar && getComputedStyle(bar).display!=="none"
      ? { container:style(bar), items:[...bar.querySelectorAll("button")].map(style) }
      : { container:null, sidenavActive:[...document.querySelectorAll(".sidenav button.on")].map(style) };
  });
  // Settings
  await nav.getByRole("button", { name: mobile?"Ajustes":"Configurações", exact:true }).click(); await page.waitForTimeout(600);
  data.settings = await page.evaluate(() => {
    const s=document.querySelector(".settings");
    return { exists:!!s, sections:[...document.querySelectorAll(".settings section, .settings fieldset")].map(e=>e.querySelector("h2,h3,legend")?.textContent.trim()).filter(Boolean),
      headings:[...document.querySelectorAll(".settings h1,.settings h2,.settings h3")].map(e=>e.textContent.trim()),
      inputs:[...document.querySelectorAll(".settings input,.settings select")].map(e=>({id:e.id,type:e.type,label:document.querySelector(`label[for="${e.id}"]`)?.textContent.trim()||e.getAttribute("aria-label")})),
      buttons:[...document.querySelectorAll(".settings button")].map(e=>e.textContent.trim()),
      shortcuts:[...document.querySelectorAll(".settings kbd")].map(e=>e.textContent.trim()),
      rect:s?(()=>{const b=s.getBoundingClientRect();return{left:Math.round(b.left),right:Math.round(b.right),w:Math.round(b.width)};})():null };
  });
  await page.getByLabel("Nome exibido").fill("Breno Barroso");
  await page.getByRole("button",{name:"Escuro",exact:true}).click();
  await page.getByRole("button",{name:"Salvar",exact:true}).click(); await page.waitForTimeout(400);
  data.settings.saved = await page.evaluate(()=>({theme:document.documentElement.dataset.theme,feedback:document.querySelector(".settings-feedback")?.textContent.trim(),name:document.querySelector(".user b")?.textContent.trim()}));
  await page.screenshot({path:`${OUT}/${kind}-configuracoes-escuro.png`});
  const dl = page.waitForEvent("download",{timeout:5000}).catch(()=>null);
  await page.getByRole("button",{name:/Exportar tudo/}).click();
  const download = await dl; data.settings.download = download ? download.suggestedFilename() : null;
  await page.getByRole("button",{name:"Resetar",exact:true}).click(); await page.waitForTimeout(400);
  data.settings.reset = await page.evaluate(()=>({theme:document.documentElement.dataset.theme,input:document.querySelector("#cfg-nome")?.value,feedback:document.querySelector(".settings-feedback")?.textContent.trim()}));
  if (!mobile) {
    await page.keyboard.press("Alt+1"); await page.waitForTimeout(400);
    data.settings.alt1 = await page.locator(".titlebox h1").textContent();
    await page.keyboard.press("Alt+6"); await page.waitForTimeout(400);
    data.settings.alt6 = await page.locator(".titlebox h1").textContent();
    await page.keyboard.press("Control+k"); await page.waitForTimeout(200);
    data.settings.ctrlK = await page.evaluate(()=>document.activeElement?.getAttribute("placeholder"));
  }
  // Novo quadro
  if (mobile) { await page.getByRole("button",{name:"Abrir menu"}).click(); await page.waitForTimeout(400); }
  await page.getByRole("button",{name:"+ Novo quadro"}).click(); await page.waitForTimeout(350);
  await page.screenshot({path:`${OUT}/${kind}-novo-quadro-vazio.png`});
  data.newBoard = await page.evaluate(()=>{
    const form=document.querySelector(".boards-form"), input=document.querySelector("#board-name, .boards-form input[type='text'], .boards-form input:not([type='radio'])");
    const label=input?document.querySelector(`label[for="${input.id}"]`):null;
    const submit=document.querySelector(".boards-form__submit");
    const r=e=>e?(()=>{const b=e.getBoundingClientRect();return{left:Math.round(b.left),right:Math.round(b.right),top:Math.round(b.top),bottom:Math.round(b.bottom),w:Math.round(b.width),h:Math.round(b.height)};})():null;
    const cs=e=>e?getComputedStyle(e):null;
    return { form:r(form), input:r(input), label:label?.textContent.trim(), labelRect:r(label), submit:r(submit),
      submitStyle:submit?{bg:cs(submit).backgroundColor,color:cs(submit).color}:null,
      swatches:document.querySelectorAll(".boards-form input[type='radio']").length,
      alert:document.querySelector(".boards-form [role='alert']")?.textContent.trim()||null,
      submitDisabled:submit?.disabled };
  });
  await page.getByLabel("Nome do quadro").fill("trabalho"); await page.waitForTimeout(300);
  data.newBoard.duplicate = await page.evaluate(()=>({alert:document.querySelector(".boards-form [role='alert']")?.textContent.trim()||null,disabled:document.querySelector(".boards-form__submit")?.disabled}));
  await page.screenshot({path:`${OUT}/${kind}-novo-quadro-duplicado.png`});
  await page.getByLabel("Nome do quadro").fill(mobile?"Projetos mobile":"Projetos desktop");
  await page.getByRole("button",{name:"Criar quadro"}).click(); await page.waitForTimeout(500);
  data.newBoard.created = await page.evaluate(()=>({status:document.querySelector("[role='status']")?.textContent.trim()||null,boards:[...document.querySelectorAll(".board-row,.boards-list button")].map(e=>e.textContent.trim()).slice(0,8)}));
  await page.screenshot({path:`${OUT}/${kind}-novo-quadro-criado.png`});
  data.finalOverflow = await overflow(page);
  report[kind]=data;
  await ctx.close();
}
await run("desktop", false);
await run("mobile", true);
console.log(JSON.stringify(report,null,2));
await browser.close();
