import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-mobile-qa-final";
mkdirSync(OUT, { recursive: true });
const iso = o => { const h=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()); const d=new Date(h+"T12:00:00Z"); d.setUTCDate(d.getUTCDate()+o); return d.toISOString().slice(0,10); };
const browser = await chromium.launch({ executablePath: process.env.HOME+"/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });
const ctx = await browser.newContext({ viewport:{width:1440,height:900}, locale:"pt-BR", timezoneId:"America/Fortaleza", colorScheme:"light" });
const page = await ctx.newPage(); page.setDefaultTimeout(10000);
const errors=[]; page.on("console",m=>{if(m.type()==="error")errors.push(m.text())}); page.on("pageerror",e=>errors.push(e.message));
await page.goto("http://127.0.0.1:5421",{waitUntil:"networkidle"});
await page.getByRole("heading",{name:"Hoje",exact:true}).waitFor();
const sheet=page.locator(".sheet"), inspector=page.locator(".task-inspector"), boards=page.locator(".boards-list");
for(const [n,c] of [["Trabalho","Azul"],["Estudos","Roxo"],["Pessoal","Verde-azulado"],["Casa","Laranja"]]){
  await page.getByRole("button",{name:"+ Novo quadro"}).click();
  await page.getByLabel("Nome do quadro").fill(n); await page.getByLabel(c,{exact:true}).check();
  await page.getByRole("button",{name:"Criar quadro"}).click(); await boards.getByText(n,{exact:true}).waitFor();
}
const T=[["Exportar Base Serviços da manhã","Trabalho",-1,"Fazendo","Alta","07:30"],["Conferir retornos de Maracanaú","Trabalho",-1,"A fazer","Alta",null],["Programar ordens da equipe","Trabalho",0,"Fazendo","Alta","16:00"],["Enviar planilha de acompanhamento","Trabalho",0,"A fazer","Média",null],["Reunião de alinhamento","Trabalho",0,"Feito","Média","09:00"],["Estudar React componentes","Estudos",0,"A fazer","Alta","20:00"],["Inglês capítulo da semana","Estudos",0,"A fazer","Média","21:00"],["Treino de força em casa","Pessoal",0,"Feito","Baixa","06:30"],["Comprar itens do mercado","Pessoal",0,"A fazer","Média","18:30"],["Organizar documentos","Casa",2,"A fazer","Baixa",null]];
for(const [n,b,o] of T){
  await page.getByRole("button",{name:"Nova tarefa"}).first().click();
  await sheet.getByLabel("Nome").fill(n); await sheet.getByLabel("Quadro").selectOption({label:b}); await sheet.getByLabel("Prazo").fill(iso(o));
  await page.getByRole("button",{name:"Criar tarefa"}).click(); await sheet.waitFor({state:"detached"});
}
for(const board of ["Trabalho","Estudos","Pessoal"]){
  await boards.locator(".boards-row__main",{hasText:board}).click(); await page.waitForTimeout(200);
  await page.locator(".sidenav").getByRole("button",{name:"Kanban"}).click(); await page.waitForTimeout(500);
  for(const [n,b,,status,priority,time] of T.filter(t=>t[1]===board)){
    await page.locator(".kanban-card-open",{hasText:n}).click(); await inspector.waitFor();
    if(status!=="A fazer") await inspector.getByLabel("Status").selectOption(status);
    await inspector.getByLabel("Prioridade").selectOption(priority);
    if(time) await inspector.getByLabel("Hora").fill(time);
    await page.waitForTimeout(100);
    await inspector.getByRole("button",{name:"Fechar detalhes"}).click(); await inspector.waitFor({state:"detached"});
  }
}
async function measure(label){
  const m = await page.evaluate(() => {
    const W = innerWidth;
    const rect = el => { if(!el) return null; const r=el.getBoundingClientRect(); const cs=getComputedStyle(el);
      return {x:Math.round(r.x*10)/10, right:Math.round((W-r.right)*10)/10, w:Math.round(r.width*10)/10,
        padL:cs.paddingLeft, padR:cs.paddingRight, marginL:cs.marginLeft, marginR:cs.marginRight}; };
    const q = s => document.querySelector(s);
    const qa = s => [...document.querySelectorAll(s)];
    // elementos visíveis encostando/cortados nas bordas (exclui fundos intencionais)
    const glued = qa("main *, .topbar *, .bottombar").filter(el=>{
      const r=el.getBoundingClientRect(); if(r.width===0||r.height===0) return false;
      const cs=getComputedStyle(el); if(cs.visibility==="hidden"||cs.display==="none") return false;
      return r.left < 2 || r.right > W-2;
    }).slice(0,12).map(el=>{const r=el.getBoundingClientRect();return `${el.tagName.toLowerCase()}.${(el.className.baseVal??el.className??"").toString().split(" ")[0]} x=${Math.round(r.left)} rightGap=${Math.round(W-r.right)}`});
    return { W, scrollW: document.documentElement.scrollWidth,
      content: rect(q(".content")), topbar: rect(q(".topbar")), bottombar: rect(q(".bottombar")),
      sidebar: rect(q(".sidebar")),
      firstCard: rect(q("main section, main article, main .today-group, main [class*=card], main [class*=group]")),
      cards: qa("main section, main article").slice(0,4).map(rect),
      sheet: rect(q(".sheet")), inspector: rect(q(".task-inspector")),
      sheetInner: rect(q(".sheet input, .sheet select")), inspectorInner: rect(q(".task-inspector input, .task-inspector select, .task-inspector textarea")),
      glued };
  });
  console.log(label, JSON.stringify(m));
  return m;
}
async function shot(f){ await page.mouse.move(5,5); await page.waitForTimeout(350); await page.screenshot({path:`${OUT}/${f}`}); console.log("print",f); }
// Desktop Hoje (regressão)
await page.locator(".sidenav").getByRole("button",{name:"Hoje"}).click(); await page.waitForTimeout(600);
await measure("DESKTOP-HOJE"); await shot("desktop-hoje.png");
// Mobile
await page.setViewportSize({width:390,height:844}); await page.waitForTimeout(600);
async function go(label){ await page.locator(".bottombar").getByRole("button",{name:label}).click(); await page.waitForTimeout(600); }
for(const [label,file] of [["Hoje","mobile-hoje.png"],["Tabela","mobile-tabela.png"],["Kanban","mobile-kanban.png"],["Calendário","mobile-calendario.png"],["Painel","mobile-painel.png"]]){
  await go(label);
  if(label==="Calendário"){ const mes=page.getByRole("button",{name:"Mês",exact:true}); if(await mes.count()){await mes.click(); await page.waitForTimeout(400);} }
  await measure("MOBILE-"+label.toUpperCase()); await shot(file);
}
// Folha nova tarefa
await go("Hoje");
await page.getByRole("button",{name:"Nova tarefa",exact:true}).click(); await sheet.waitFor(); await page.waitForTimeout(450);
await measure("MOBILE-FOLHA"); await shot("mobile-folha-nova-tarefa.png");
await page.keyboard.press("Escape"); await page.waitForTimeout(400);
// Inspetor
await page.getByText("Programar ordens da equipe").first().click(); await inspector.waitFor(); await page.waitForTimeout(500);
await measure("MOBILE-INSPETOR"); await shot("mobile-inspetor.png");
await inspector.getByRole("button",{name:"Fechar detalhes"}).click(); await inspector.waitFor({state:"detached"}); await page.waitForTimeout(400);
// Gaveta
await page.getByRole("button",{name:"Abrir menu"}).click(); await page.waitForTimeout(500);
await measure("MOBILE-GAVETA"); await shot("mobile-gaveta.png");
console.log("erros", errors.length, errors.slice(0,3).join(" | "));
await browser.close();
