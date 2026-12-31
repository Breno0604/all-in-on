import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT=process.env.HOME+"/workspace/your_files/all-in-on-correcao-final-auditoria"; mkdirSync(OUT,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.HOME+"/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell"});
const errors=[],checks={}; const assert=(n,c)=>checks[n]=Boolean(c);
async function pageNew(vp,mobile=false){const ctx=await browser.newContext({viewport:vp,locale:"pt-BR",timezoneId:"America/Fortaleza",isMobile:mobile,hasTouch:mobile});const p=await ctx.newPage();p.on("console",m=>{if(m.type()==="error")errors.push(m.text())});p.on("pageerror",e=>errors.push(e.message));await p.goto("http://127.0.0.1:5439",{waitUntil:"networkidle"});return[ctx,p]}
async function seed(p,mobile){if(mobile){await p.getByRole("button",{name:"Abrir menu"}).click();await p.waitForTimeout(350)}
 // novo quadro vazio/duplicado checks desktop first handled outside; here create
 await p.getByRole("button",{name:"+ Novo quadro"}).click();
 const cta=p.getByRole("button",{name:"Criar quadro"}); assert((mobile?"mobile":"desktop")+"CtaVazioDesabilitado",await cta.isDisabled());
 await p.getByLabel("Nome do quadro").click(); await p.keyboard.press("Tab"); await p.waitForTimeout(100);
 assert((mobile?"mobile":"desktop")+"MensagemNomeVazio",await p.getByRole("alert").filter({hasText:"Informe um nome para o quadro."}).count());
 await p.screenshot({path:`${OUT}/${mobile?"mobile":"desktop"}-novo-quadro-vazio.png`});
 await p.getByLabel("Nome do quadro").fill("Trabalho"); assert((mobile?"mobile":"desktop")+"CtaValidoHabilitado",!(await cta.isDisabled())); await cta.click();await p.waitForTimeout(250);
 // duplicate
 if(mobile){/* drawer still open */}
 await p.getByRole("button",{name:"+ Novo quadro"}).click();await p.getByLabel("Nome do quadro").fill("trabalho");await p.waitForTimeout(100);
 assert((mobile?"mobile":"desktop")+"CtaDuplicadoDesabilitado",await p.getByRole("button",{name:"Criar quadro"}).isDisabled());
 assert((mobile?"mobile":"desktop")+"MensagemDuplicado",await p.getByRole("alert").filter({hasText:"Já existe"}).count());
 await p.screenshot({path:`${OUT}/${mobile?"mobile":"desktop"}-novo-quadro-duplicado.png`});
 await p.keyboard.press("Escape");await p.waitForTimeout(250);
 if(mobile){await p.keyboard.press("Escape");await p.waitForTimeout(350)}
 for(let i=1;i<=24;i++){await p.getByRole("button",{name:"Nova tarefa",exact:true}).click();await p.locator(".sheet").getByLabel("Nome").fill(`Tarefa ${i}`);await p.getByRole("button",{name:"Criar tarefa"}).click();await p.locator(".sheet").waitFor({state:"detached"})}
}
async function kanbanMeasure(p,label){await p.locator(label==="mobile"?".bottombar":".sidenav").getByRole("button",{name:"Kanban"}).click();await p.waitForTimeout(700);
 const m=await p.evaluate(()=>{const r=s=>{const b=document.querySelector(s).getBoundingClientRect();return{top:b.top,bottom:b.bottom,height:b.height,left:b.left,right:b.right}};const cs=s=>getComputedStyle(document.querySelector(s));const cards=document.querySelector(".kanban-cards");
 return{ih:innerHeight,topbar:r(".topbar"),content:r(".content"),kanban:r(".kanban"),col:r(".kanban-col"),bottombar:document.querySelector(".bottombar")&&cs(".bottombar").display!=="none"?r(".bottombar"):null,contentPadTop:cs(".content").paddingTop,contentPadBottom:cs(".content").paddingBottom,cards:{scrollH:cards.scrollHeight,clientH:cards.clientHeight,scrollbarWidth:getComputedStyle(cards).scrollbarWidth,overflowY:getComputedStyle(cards).overflowY}}});
 console.log(label+" kanban",JSON.stringify(m));
 assert(label+"KanbanTopoSemGutter",Math.abs(m.kanban.top-m.topbar.bottom)<=1);
 assert(label+"KanbanAltura100Util",Math.abs(m.kanban.height-(m.content.bottom-m.content.top))<=1 && Math.abs(m.col.height-m.kanban.height)<=1);
 if(label==="mobile")assert("mobileKanbanBaseMenuSemGutter",Math.abs(m.kanban.bottom-m.bottombar.top)<=1);
 else assert("desktopKanbanBaseJanela",Math.abs(m.kanban.bottom-m.ih)<=1);
 assert(label+"KanbanScrollOculto",m.cards.scrollH>m.cards.clientH&&m.cards.scrollbarWidth==="none"&&m.cards.overflowY==="auto");
 await p.screenshot({path:`${OUT}/${label}-kanban.png`});return m}
async function settings(p,label){await p.locator(label==="mobile"?".bottombar":".sidenav").getByRole("button",{name:/Config/}).click();await p.waitForTimeout(700);
 // scroll content/page to end
 await p.evaluate(()=>{const c=document.querySelector(".content");c.scrollTop=c.scrollHeight;window.scrollTo(0,document.documentElement.scrollHeight)});await p.waitForTimeout(400);
 const m=await p.evaluate(()=>{const secs=[...document.querySelectorAll(".settings-section")];const last=secs.at(-1).getBoundingClientRect();const f=document.querySelector(".settings-footer").getBoundingClientRect();const s=document.querySelector(".settings");const cs=getComputedStyle(s);return{lastBottom:last.bottom,footerTop:f.top,footerBottom:f.bottom,gap:cs.gap,paddingBottom:cs.paddingBottom,sectionPad:getComputedStyle(secs[0]).padding,ih:innerHeight}});
 console.log(label+" settings",JSON.stringify(m));assert(label+"SalvarNaoCobreFim",m.lastBottom<=m.footerTop+1);
 await p.screenshot({path:`${OUT}/${label}-configuracoes-fim.png`});
 // export download
 const dl=p.waitForEvent("download",{timeout:5000}).catch(()=>null);
 const btn=p.getByRole("button",{name:/Exportar.*planilha|planilha/i}).first(); if(await btn.count())await btn.click(); const d=await dl; assert(label+"ExportDownload",Boolean(d)); if(d)console.log(label+" export",await d.suggestedFilename());
 return m}
// desktop
{const[ctx,p]=await pageNew({width:1440,height:900});await seed(p,false);await kanbanMeasure(p,"desktop");
 const card=p.locator(".kanban-card").first(),target=p.locator('.kanban-col[data-status="Fazendo"] .kanban-cards');await card.dragTo(target);await p.waitForTimeout(800);
 const counts=await p.evaluate(()=>[...document.querySelectorAll(".kanban-col")].map(c=>c.dataset.status+"="+c.querySelectorAll(".kanban-card").length).join(" "));console.log("desktop arraste",counts);assert("desktopArraste",counts.includes("Fazendo=1"));
 await settings(p,"desktop");await ctx.close()}
// mobile
{const[ctx,p]=await pageNew({width:390,height:844},true);await seed(p,true);await kanbanMeasure(p,"mobile");
 const menu=await p.evaluate(()=>{const off=document.querySelector(".bottombar button:not(.on)"),on=document.querySelector(".bottombar button.on"),bar=document.querySelector(".bottombar");const o=getComputedStyle(off),a=getComputedStyle(on),b=getComputedStyle(bar);return{off:{border:o.borderTopWidth,padding:o.padding,bg:o.backgroundColor},on:{border:a.borderTopWidth,padding:a.padding,bg:a.backgroundColor},bar:{border:b.borderTopWidth,padding:b.padding,bg:b.backgroundColor,shadow:b.boxShadow}}});
 console.log("mobile menu",JSON.stringify(menu));assert("mobileMenuInativoZero",menu.off.border==="0px"&&menu.off.padding==="0px");assert("mobileMenuAtivoBordaPadding",menu.on.border==="1px"&&menu.on.padding!=="0px");assert("mobileMenuContainerLimpo",menu.bar.border==="0px"&&menu.bar.padding==="0px"&&menu.bar.bg==="rgba(0, 0, 0, 0)");
 await settings(p,"mobile");await ctx.close()}
console.log(JSON.stringify({checks,errors},null,2));await browser.close();
if(!Object.values(checks).every(Boolean)||errors.length)process.exit(1);console.log("CORRECAO_FINAL_AUDITORIA_OK");
