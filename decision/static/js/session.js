const exitButton = document.getElementById("cvExit");
exitButton.onclick = async () => {
    const res = await fetch("/auth/logout", {method:"POST", headers:{"X-CV-Request":"1"}});
    if (res.ok || res.status === 401) location.replace("/login");
    else alert("Sign out failed. Please retry.");
};
fetch("/auth/me").then(async r => {
    if (!r.ok) return location.replace("/login");
    const user = await r.json();
    document.body.dataset.role = user.role;
    exitButton.textContent = user.name + " \u00b7 Sign out";
    exitButton.title = user.role;
    if (user.role === "analyst") {
        document.querySelectorAll('[data-page="studio"],[data-page="feedback"],[onclick*="studio"]').forEach(b=>b.style.display="none");
    }
    setTimeout(()=>location.replace("/login"),Math.max(0,user.expires*1000-Date.now()));
});
window.addEventListener("pageshow",e=>{if(e.persisted) location.reload();});
