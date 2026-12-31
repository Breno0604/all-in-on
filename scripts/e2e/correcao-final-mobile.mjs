import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-correcao-final-mobile";
mkdirSync(OUT, { recursive: true });
const today = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const browser = await chromium.launch({ executablePath: process.env.HOME+"/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });
const ctx = await browser.newContext({ viewport:{width:1440,height:900}, locale:"pt-BR", timezoneId:"America/Fortaleza", colorScheme:"light" });
const page = await ctx.newPage(); page.setDefaultTimeout(10000);
const errors=[]; page.on("console",m=>{if(m.type()==="error")errors.push(m.text())}); page.on("pageerror",e=>errors.push(e.message));
await page.goto("http://127.0.0.1:5422",{waitUntil:"networkidle"});
await page.getByRole("heading",{name:"Hoje",exact:true}).waitFor();
const sheet=page.locator(".sheet");
await page.getByRole("button",{name:"+ Novo quadro"}).click();
await page.getByLabel("Nome do quadro").fill("Trabalho"); await page.getByLabel("Azul",{exact:true}).check();
await page.getByRole("button",{name:"Criar quadro"}).click();
await page.locator(".boards-list").getByText("Trabalho",{exact:true}).waitFor();
for(const n of ["Programar ordens da equipe","Conferir retornos","Enviar planilha","Reunião de alinhamento"]){
  await page.getByRole("button",{name:"Nova tarefa"}).first().click();
  await sheet.getByLabel("Nome").fill(n); await sheet.getByLabel("Quadro").selectOption({label:"Trabalho"}); await sheet.getByLabel("Prazo").fill(today);
  await page.getByRole("button",{name:"Criar tarefa"}).click(); await sheet.waitFor({state:"detached"});
}
async function measure(label){
  const m=await page.evaluate(()=>{
    const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect(),c=getComputedStyle(e);return{w:Math.round(b.width*10)/10,h:Math.round(b.height*10)/10,x:Math.round(b.x*10)/10,pad:c.padding}};
    const days=[...document.querySelectorAll(".calendar-day-number")].slice(0,7).map(e=>{const b=e.getBoundingClientRect();return[Math.round(b.width*10)/10,Math.round(b.height*10)/10]});
    return{W:innerWidth,scrollW:document.documentElement.scrollWidth,summaryText:document.querySelector(".today-summary-big")?.innerText.replace(/\n/g," "),
      summary:r(".today-summary"),legend:r(".today-summary-legend"),search:r(".search"),dayButtons:days,
      month:r(".calendar-month"),kanbanOpen:r(".kanban-card-open"),dashboardCard:r(".dashboard-card .ui-panel__body"),dashboardBoard:r(".dashboard-board")};
  }); console.log(label,JSON.stringify(m));
}
for(const width of [390,320]){
  await page.setViewportSize({width,height:844}); await page.waitForTimeout(500);
  for(const label of ["Hoje","Kanban","Calendário","Painel"]){
    await page.locator(".bottombar").getByRole("button",{name:label}).click(); await page.waitForTimeout(550);
    if(label==="Calendário"){await page.getByRole("button",{name:"Mês",exact:true}).click();await page.waitForTimeout(400);}
    await measure(`${width}-${label}`);
    await page.screenshot({path:`${OUT}/${width}-${label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")}.png`});
  }
}
console.log("erros",errors.length,errors.slice(0,3).join(" | "));
await browser.close();
