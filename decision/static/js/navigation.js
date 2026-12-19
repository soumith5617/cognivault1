(()=>{
const $=s=>document.querySelector(s), side=$(".sidebar"), bar=$(".topbar"), menu=$("#menuButton"), exit=$("#cvExit"), theme=$("#themeButton");
const nav=[...side.querySelectorAll(".nav-item")], mobile=matchMedia("(max-width:950px)");
const style=document.createElement("style");
style.textContent=`
.sidebar{padding:18px 13px 12px;height:100dvh}
.sidebar>*{flex-shrink:0}
.sidebar .logo{margin-bottom:12px}
.sidebar .nav-label{margin:16px 0 6px;font-size:10px;letter-spacing:.13em}
.sidebar .nav-item{height:39px;margin:1px 0;white-space:nowrap}
.sidebar .sidebar-footer{padding:12px 6px 0}
.topbar{min-height:58px;padding:9px 22px}
#breadcrumb,.topbar .avatar{display:none}
#jump,#profile,#themeButton,#menuButton,#profileBox button,#switch button{background:transparent;border:1px solid var(--border);color:var(--text);cursor:pointer;border-radius:10px;padding:8px 12px;font:inherit;font-size:13px;min-height:36px}
#jump,#profile{display:flex;align-items:center;gap:10px}
#jump{color:var(--muted);min-width:235px;justify-content:space-between}
#jump kbd{font:12px system-ui;border:1px solid var(--border);border-radius:5px;padding:1px 6px}
#profile{border:0;padding:2px;max-width:185px}
#profile span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#profile b{background:#c5f5e6;color:#0a594e;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;flex-shrink:0}
#profileBox,#switch{background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:16px;box-shadow:0 15px 50px #03132930}
#profileBox{position:absolute;right:16px;top:100%;width:min(245px,90vw);padding:16px;overflow-wrap:anywhere}
#profileBox small{display:block;color:var(--muted);margin:6px 0 14px}
#profileBox button{width:100%;margin-top:5px;text-align:left}
#switch{margin:12vh auto auto;padding:18px;width:min(490px,94vw);max-height:75dvh}
#switch::backdrop,#shade{background:#020d20a6}
#switch input{margin:14px 0;width:100%}
#switch button{display:block;width:100%;text-align:left;margin:3px 0;border-color:transparent}
#switch button:hover,#switch button:focus,#jump:hover,#profileBox button:hover{background:var(--soft)}
#switch button[aria-current]{color:var(--primary);font-weight:700}
#shade{display:none}
@media(min-width:951px){
body.collapsed .sidebar{transform:none;width:72px;padding:18px 10px}
body.collapsed .main{margin-left:72px}
body.collapsed .sidebar .nav-item,body.collapsed .sidebar .logo{font-size:0;gap:0;justify-content:center;padding:0}
body.collapsed .logo-mark{font-size:22px}
body.collapsed .sidebar .nav-label{height:1px;background:#263852;font-size:0;margin:12px 5px}
body.collapsed .sidebar-footer{display:none}
}
@media(max-width:950px){body.collapsed #shade{display:block;position:fixed;inset:0;z-index:90;border:0;width:100%}}
@media(max-width:620px){
.topbar{padding:8px 12px;gap:4px}.topbar .row{gap:6px}
#jump{min-width:0}#jump kbd,#profile span{display:none}
#themeButton,#menuButton,#jump{padding:6px 9px}
}
@media(prefers-reduced-motion:reduce){.sidebar,.main{transition:none}}
`;
document.head.append(style);
const title=b=>b.textContent.trim();
nav.forEach(b=>{b.title=title(b);b.setAttribute("aria-label",title(b));});
side.id="cvSide";
menu.setAttribute("aria-controls",side.id);
menu.insertAdjacentHTML("afterend",'<button id="jump">Find a page <kbd>Ctrl K</kbd></button>');
bar.insertAdjacentHTML("beforeend",'<div id="profileBox" hidden><strong></strong><small></small><button id="prefs">Settings</button></div>');
theme.insertAdjacentHTML("afterend",'<button id="profile" aria-expanded="false" aria-controls="profileBox"><b>CV</b><span>Account</span></button>');
document.body.insertAdjacentHTML("beforeend",'<button id="shade" aria-label="Close sidebar" tabindex="-1"></button><dialog id="switch" aria-label="Find a page"><strong>Find a page</strong><input autofocus aria-label="Filter pages" placeholder="Type a page name"><div></div></dialog>');
const box=$("#profileBox"),profile=$("#profile"),dialog=$("#switch"),input=$("#switch input"),list=$("#switch div");
box.append(exit);
exit.removeAttribute("style");
function update(){
 const name=exit.textContent.split(" \u00b7 ")[0].split(" \\u00b7 ")[0];
 if(!exit.title)return;
 $("#profile b").textContent=name.slice(0,2).toUpperCase();
 $("#profile span").textContent=name;
 $("#profileBox strong").textContent=name;
 $("#profileBox small").textContent="Role: "+exit.title;
}
new MutationObserver(update).observe(exit,{childList:true,attributes:true});update();
function account(open){box.hidden=!open;profile.setAttribute("aria-expanded",String(open));}
profile.onclick=()=>account(box.hidden);
$("#prefs").onclick=()=>{account(false);navigate("settings");};
document.addEventListener("click",e=>{if(!box.contains(e.target)&&!profile.contains(e.target))account(false);});
let compact=localStorage.getItem("cvCompact")==="1";
function expand(open){
 document.body.classList.toggle("collapsed",mobile.matches?open:!open);
 menu.setAttribute("aria-expanded",String(open));
 side.inert=mobile.matches&&!open;
 if(!mobile.matches){compact=!open;localStorage.setItem("cvCompact",compact?"1":"0");}
}
function resize(){expand(!mobile.matches&&!compact);}
mobile.addEventListener("change",resize);resize();
menu.onclick=()=>{expand(menu.getAttribute("aria-expanded")!=="true");if(mobile.matches)side.querySelector(".nav-item.active")?.focus();};
$("#shade").onclick=()=>{expand(false);menu.focus();};
side.addEventListener("click",e=>{if(mobile.matches&&e.target.closest(".nav-item")){expand(false);menu.focus();}});
function render(){
 list.replaceChildren();
 for(const b of nav){
  if(getComputedStyle(b).display==="none"||!title(b).toLowerCase().includes(input.value.trim().toLowerCase()))continue;
  const item=document.createElement("button");item.textContent=title(b);
  if(b.classList.contains("active"))item.setAttribute("aria-current","page");
  item.onclick=()=>{dialog.close();b.click();};
  list.append(item);
 }
 if(!list.childElementCount)list.textContent="No page found";
}
function open(){account(false);input.value="";render();dialog.showModal();input.focus();}
$("#jump").onclick=open;input.oninput=render;
dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
document.addEventListener("keydown",e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();if(!dialog.open)open();}
 if(e.key==="Escape"&&!dialog.open){if(!box.hidden){account(false);profile.focus();}else if(mobile.matches){expand(false);menu.focus();}}
});
dialog.onkeydown=e=>{
 const opts=[input,...list.querySelectorAll("button")];
 if(e.key==="Enter"&&e.target===input){e.preventDefault();opts[1]?.click();}
 if(["ArrowDown","ArrowUp"].includes(e.key)){e.preventDefault();opts[(opts.indexOf(e.target)+(e.key==="ArrowDown"?1:-1)+opts.length)%opts.length].focus();}
};
})();
