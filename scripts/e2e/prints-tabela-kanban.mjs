import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const BASE=process.env.BASE_URL??"http://localhost:5392";
const OUT=process.env.HOME+"/workspace/your_files/all-in-on-referencia";
mkdirSync(OUT,{recursive:true});
const iso=o=>{const h=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const d=new Date(h+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+o);return d.toISOString().slice(0,10);};
const TASKS=[
 ["Exportar Base Serviços da manhã","Trabalho",-1,"Fazendo","Alta","07:30"],
 ["Conferir retornos de Maracanaú e Caucaia","Trabalho",-1,"A fazer","Alta","08:00"],
 ["Programar ordens da equipe de amanhã","Trabalho",0,"Fazendo","Alta","16:00"],
 ["Enviar planilha de acompanhamento","Trabalho",0,"A fazer","Média",null],
 ["Reunião de alinhamento com a equipe","Trabalho",0,"Feito","Média","09:00"],
 ["Arquivar ordens finalizadas de novembro","Trabalho",-6,"Arquivo",null,null],
 ["Estudar React: componentes e estado","Estudos",0,"A fazer","Alta","20:00"],
 ["Inglês: capítulo da história da semana","Estudos",1,"Fazendo","Média",null],
];
const browser=await chromium.launch({executablePath:process.env.HOME+"/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell"});
async function seed(page){
 await page.goto(BASE,{waitUntil:"networkidle"});
 await page.getByRole("heading",{name:"Hoje",exact:true}).waitFor();
 const boards=page.locator(".boards-list");
 const menu=page.getByRole("button",{name:"Abrir menu"});
 const mobile=await menu.isVisible().catch(()=>false);
 if(mobile) await menu.click();
 for(const [n,c] of [["Trabalho","Azul"],["Estudos","Roxo"]]){
   const nb=page.getByRole("button",{name:"+ Novo quadro"});
   if(await nb.count()) await nb.first().click(); else await page.getByRole("button",{name:/Novo quadro/}).first().click();
   await page.getByLabel("Nome do quadro").fill(n);
   await page.getByLabel(c,{exact:true}).check();
   await page.getByRole("button",{name:"Criar quadro"}).click();
   await boards.getByText(n,{exact:true}).waitFor();
 }
 if(mobile){ await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
 for(const [name,board,due] of TASKS){
   await page.getByRole("button",{name:"Nova tarefa"}).first().click();
   const sheet=page.locator(".sheet");
   await sheet.getByLabel("Nome").fill(name);
   await sheet.getByLabel("Quadro").selectOption({label:board});
   await sheet.getByLabel("Prazo").fill(iso(due));
   await page.getByRole("button",{name:"Criar tarefa"}).click();
   await sheet.waitFor({state:"detached"});
 }
 // status/prioridade/hora via inspetor no kanban do Trabalho e Estudos
 for(const board of ["Trabalho","Estudos"]){
   if(mobile) await menu.click();
   await boards.locator(".boards-row__main",{hasText:board}).click();
   if(mobile){ await page.keyboard.press("Escape"); await page.waitForTimeout(300); await page.locator(".bottombar").getByRole("button",{name:/Kanban/}).click(); }
   else await page.locator(".sidenav").getByRole("button",{name:"Kanban"}).click();
   await page.waitForTimeout(400);
   for(const [name,b,,status,prio,time] of TASKS.filter(t=>t[1]===board)){
     if(status==="A fazer"&&!prio&&!time) continue;
     await page.locator(".kanban-card-open",{hasText:name}).click();
     const insp=page.locator(".task-inspector"); await insp.waitFor();
     if(status!=="A fazer") await insp.getByLabel("Status").selectOption(status);
     if(prio) await insp.getByLabel("Prioridade").selectOption(prio);
     if(time){ const h=insp.getByLabel(/Hora/); if(await h.count()) await h.first().fill(time); }
     await page.keyboard.press("Escape"); await page.waitForTimeout(250);
   }
 }
 if(mobile) await menu.click();
 await boards.locator(".boards-row__main",{hasText:"Trabalho"}).click();
 if(mobile){ await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
}
async function shot(page,file){await page.mouse.move(10,10);await page.waitForTimeout(400);await page.screenshot({path:`${OUT}/${file}`});console.log("print",file);}
// desktop
let ctx=await browser.newContext({viewport:{width:1440,height:900},colorScheme:"light",locale:"pt-BR",timezoneId:"America/Fortaleza"});
let page=await ctx.newPage(); page.setDefaultTimeout(10000);
const errs=[]; page.on("pageerror",e=>errs.push(e.message));
await seed(page);
await page.locator(".sidenav").getByRole("button",{name:"Tabela"}).click(); await page.waitForTimeout(500);
await shot(page,"tabela-desktop.png");
await page.locator(".sidenav").getByRole("button",{name:"Kanban"}).click(); await page.waitForTimeout(500);
await shot(page,"kanban-desktop.png");
await ctx.close();
// mobile
ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,colorScheme:"light",locale:"pt-BR",timezoneId:"America/Fortaleza",isMobile:true,hasTouch:true});
page=await ctx.newPage(); page.setDefaultTimeout(10000);
page.on("pageerror",e=>errs.push(e.message));
await seed(page).catch(async e=>{console.log("seed mobile falhou, tentando via bottombar",e.message.split("\n")[0]);});
await page.locator(".bottombar").getByRole("button",{name:/Tabela/}).click(); await page.waitForTimeout(500);
await shot(page,"tabela-mobile.png");
await page.locator(".bottombar").getByRole("button",{name:/Kanban/}).click(); await page.waitForTimeout(500);
await shot(page,"kanban-mobile.png");
console.log("erros",errs);
await browser.close();
