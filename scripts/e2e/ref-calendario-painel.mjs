import { chromium } from "playwright-core";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-prints";
const iso=(o)=>{const h=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const d=new Date(h+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+o);return d.toISOString().slice(0,10)};
const browser=await chromium.launch({executablePath:process.env.HOME+"/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell"});
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:"pt-BR",timezoneId:"America/Fortaleza",colorScheme:"light"});
const page=await ctx.newPage(); const errors=[];page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});page.on("pageerror",e=>errors.push(e.message));
await page.goto("http://127.0.0.1:5391",{waitUntil:"networkidle"});
const sheet=page.locator(".sheet"), boards=page.locator(".boards-list");
for(const [n,c] of [["Trabalho","Azul"],["Estudos","Roxo"],["Pessoal","Verde-azulado"]]){
 await page.getByRole("button",{name:"+ Novo quadro"}).click();
 await page.getByLabel("Nome do quadro").fill(n); await page.getByLabel(c,{exact:true}).check();
 await page.getByRole("button",{name:"Criar quadro"}).click(); await boards.getByText(n,{exact:true}).waitFor();
}
const T=[["Exportar Base Serviços","Trabalho",-1],["Programar ordens de amanhã","Trabalho",0],["Reunião de alinhamento","Trabalho",0],["Fechar relatório mensal","Trabalho",2],["Estudar React","Estudos",0],["Inglês da semana","Estudos",3],["Treino de força","Pessoal",0],["Pagar parcela do carro","Pessoal",5]];
for(const [n,b,o] of T){
 await page.getByRole("button",{name:"Nova tarefa",exact:true}).click();
 await sheet.getByLabel("Nome").fill(n); await sheet.getByLabel("Quadro").selectOption({label:b});
 await sheet.getByLabel("Prazo").fill(iso(o));
 await page.getByRole("button",{name:"Criar tarefa"}).click(); await sheet.waitFor({state:"detached"});
}
async function go(label){await page.locator(".sidenav").getByRole("button",{name:label}).click();await page.waitForTimeout(600)}
async function shot(f){await page.mouse.move(720,450);await page.waitForTimeout(300);await page.screenshot({path:`${OUT}/${f}`});console.log(f)}
await go("Calendário"); await shot("ref-calendario-mes-desktop.png");
await page.getByRole("button",{name:"Semana",exact:true}).click();await page.waitForTimeout(400);await shot("ref-calendario-semana-desktop.png");
await page.getByRole("button",{name:"Dia",exact:true}).click();await page.waitForTimeout(400);await shot("ref-calendario-dia-desktop.png");
await go("Painel"); await shot("ref-painel-desktop.png");
await page.setViewportSize({width:390,height:844});await page.waitForTimeout(600);await shot("ref-painel-mobile.png");
await page.locator(".bottombar, nav").getByRole("button",{name:"Calendário"}).first().click().catch(async()=>{await page.getByRole("button",{name:"Calendário"}).last().click()});
await page.waitForTimeout(600);await shot("ref-calendario-mobile.png");
console.log("errors",errors);await browser.close();
