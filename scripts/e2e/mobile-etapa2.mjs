import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT=process.env.HOME+"/workspace/your_files/all-in-on-mobile-etapa2"; mkdirSync(OUT,{recursive:true});
const iso=o=>{const h=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const d=new Date(h+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+o);return d.toISOString().slice(0,10)};
const browser=await chromium.launch({executablePath:process.env.HOME+"/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell"});
const ctx=await browser.newContext({viewport:{width:390,height:844},locale:"pt-BR",timezoneId:"America/Fortaleza",colorScheme:"light",isMobile:true,hasTouch:true,deviceScaleFactor:2});
const page=await ctx.newPage();const errors=[];page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});page.on("pageerror",e=>errors.push(e.message));
await page.goto("http://127.0.0.1:5419",{waitUntil:"networkidle"});
await page.getByRole("button",{name:"Abrir menu"}).click();await page.waitForTimeout(400);
await page.screenshot({path:`${OUT}/gaveta-vazia.png`});
for(const [n,c] of [["Trabalho","Azul"],["Estudos","Roxo"],["Pessoal","Verde-azulado"]]){
 await page.getByRole("button",{name:"+ Novo quadro"}).click();
 await page.getByLabel("Nome do quadro").fill(n);await page.getByLabel(c,{exact:true}).check();
 await page.getByRole("button",{name:"Criar quadro"}).click();await page.waitForTimeout(250);
}
await page.screenshot({path:`${OUT}/gaveta.png`});
await page.keyboard.press("Escape");await page.waitForTimeout(400);
const sheet=page.locator(".sheet");
const T=[["Exportar Base Serviços","Trabalho",-1],["Programar ordens de amanhã com nome bem longo para truncar","Trabalho",0],["Reunião de alinhamento","Trabalho",0],["Fechar relatório mensal","Trabalho",2],["Estudar React","Estudos",0],["Inglês da semana","Estudos",3],["Treino de força","Pessoal",0],["Pagar parcela do carro","Pessoal",5]];
for(const [n,b,o] of T){
 await page.getByRole("button",{name:"Nova tarefa",exact:true}).click();
 await sheet.getByLabel("Nome").fill(n);await sheet.getByLabel("Quadro").selectOption({label:b});await sheet.getByLabel("Prazo").fill(iso(o));
 if(n.startsWith("Programar")){await page.waitForTimeout(900);await page.screenshot({path:`${OUT}/folha-nova-tarefa.png`});}
 await page.getByRole("button",{name:"Criar tarefa"}).click();await sheet.waitFor({state:"detached"});
}
const measures={};
async function go(label,file){await page.locator(".bottombar").getByRole("button",{name:label}).click();await page.waitForTimeout(600);await page.screenshot({path:`${OUT}/${file}`});
 measures[file]=await page.evaluate(()=>{const c=document.querySelector(".content").getBoundingClientRect();const t=document.querySelector(".topbar").getBoundingClientRect();const b=document.querySelector(".bottombar").getBoundingClientRect();
  const bad=[...document.querySelectorAll("body *")].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.left<-0.5||r.right>innerWidth+0.5)&&getComputedStyle(e).position!=="fixed"}).slice(0,8).map(e=>e.className+" "+Math.round(e.getBoundingClientRect().left)+".."+Math.round(e.getBoundingClientRect().right));
  return {sw:document.documentElement.scrollWidth,iw:innerWidth,content:[c.left,innerWidth-c.right],topbar:[t.left,innerWidth-t.right],bottombar:[b.left,innerWidth-b.right],bad}});console.log(file,measures[file])}
await go("Hoje","hoje.png");await go("Tabela","tabela.png");await go("Kanban","kanban.png");await go("Calendário","calendario.png");await go("Painel","painel.png");
await go("Hoje","hoje2.png");
await page.getByText("Programar ordens").first().click();await page.waitForTimeout(1000);await page.screenshot({path:`${OUT}/inspetor.png`});
console.log("inspector",await page.evaluate(()=>document.querySelector(".task-inspector")?.getBoundingClientRect().toJSON()));
console.log("errors",errors);await browser.close();
