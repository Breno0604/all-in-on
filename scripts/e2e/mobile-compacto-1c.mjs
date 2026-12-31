import { chromium } from "playwright-core";
const OUT=process.env.HOME+"/workspace/your_files/all-in-on-mobile-compacto";
const iso=o=>{const h=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const d=new Date(h+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+o);return d.toISOString().slice(0,10)};
const browser=await chromium.launch({executablePath:process.env.HOME+"/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell"});
const ctx=await browser.newContext({viewport:{width:390,height:844},locale:"pt-BR",timezoneId:"America/Fortaleza",colorScheme:"light",isMobile:true,hasTouch:true});
const page=await ctx.newPage();const errors=[];page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});page.on("pageerror",e=>errors.push(e.message));
await page.goto("http://127.0.0.1:5417",{waitUntil:"networkidle"});
// gaveta + criar quadros
await page.getByRole("button",{name:"Abrir menu"}).click();await page.waitForTimeout(400);
await page.screenshot({path:`${OUT}/gaveta-vazia.png`});
for(const [n,c] of [["Trabalho","Azul"],["Estudos","Roxo"],["Pessoal","Verde-azulado"]]){
 await page.getByRole("button",{name:"+ Novo quadro"}).click();
 await page.getByLabel("Nome do quadro").fill(n);await page.getByLabel(c,{exact:true}).check();
 await page.getByRole("button",{name:"Criar quadro"}).click();await page.waitForTimeout(300);
}
await page.screenshot({path:`${OUT}/gaveta.png`});
await page.keyboard.press("Escape");await page.waitForTimeout(400);
const sheet=page.locator(".sheet");
const T=[["Exportar Base Serviços","Trabalho",-1],["Programar ordens de amanhã","Trabalho",0],["Reunião de alinhamento","Trabalho",0],["Fechar relatório mensal","Trabalho",2],["Estudar React","Estudos",0],["Inglês da semana","Estudos",3],["Treino de força","Pessoal",0],["Pagar parcela do carro","Pessoal",5]];
for(const [n,b,o] of T){
 await page.getByRole("button",{name:"Nova tarefa",exact:true}).click();
 await sheet.getByLabel("Nome").fill(n);await sheet.getByLabel("Quadro").selectOption({label:b});await sheet.getByLabel("Prazo").fill(iso(o));
 if(n==="Programar ordens de amanhã") await page.screenshot({path:`${OUT}/folha-nova-tarefa.png`});
 await page.getByRole("button",{name:"Criar tarefa"}).click();await sheet.waitFor({state:"detached"});
}
async function go(label){await page.locator(".bottombar").getByRole("button",{name:label}).click();await page.waitForTimeout(600)}
async function shot(f){await page.screenshot({path:`${OUT}/${f}`});console.log(f)}
await go("Calendário");await shot("calendario-mes.png");
await page.getByRole("button",{name:"Semana",exact:true}).click();await page.waitForTimeout(400);await shot("calendario-semana.png");
await page.getByRole("button",{name:"Dia",exact:true}).click();await page.waitForTimeout(400);await shot("calendario-dia.png");
await go("Painel");await shot("painel.png");
await go("Hoje");await page.getByText("Programar ordens de amanhã").first().click();await page.waitForTimeout(500);await shot("inspetor.png");
const m=await page.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,inspector:document.querySelector(".task-inspector")?.getBoundingClientRect().toJSON()}));
console.log("measure",m,"errors",errors);await browser.close();
