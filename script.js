/* script.js - reemplazo creado para corregir login/admin y reglas de reserva */


// Asegura que exista el admin 'Sergio' en localStorage (defensa adicional)
function ensureAdminExists(){
  try{
    let users = JSON.parse(localStorage.getItem('usuarios')||'[]');
    const exists = users.some(u => (u.usuario==='Sergio' || u.username==='Sergio'));
    if(!exists){
      users.unshift({usuario:'Sergio',clave:'peluqueria',role:'admin'});
      localStorage.setItem('usuarios', JSON.stringify(users));
      console.log("Admin Sergio insertado en localStorage por ensureAdminExists()");
    }
  }catch(e){
    localStorage.setItem('usuarios', JSON.stringify([{usuario:'Sergio',clave:'peluqueria',role:'admin'}]));
  }
}

// Manejo de usuarios y turnos (almacenados en localStorage)
// Llaves usadas:
//  - 'usuarios' : array de {usuario,clave,role}
//  - 'turnos'   : array de {username, date, time, durationMin}
//  - 'peluqueria_user' : string username de sesión actual

async function loadInitialUsers(){
  // Si ya hay usuarios en localStorage, respetarlos; en caso contrario, cargar data.json si existe
  let loc = localStorage.getItem('usuarios');
  if(loc && loc !== 'null') return;
  try{
    const resp = await fetch('./data.json', {cache: "no-store"});
    if(resp.ok){
      const arr = await resp.json();
      localStorage.setItem('usuarios', JSON.stringify(arr));
      return;
    }
  // asegurar admin en localStorage
  ensureAdminExists();

  }catch(e){
    // ignore
  }
  // fallback: admin por defecto
  localStorage.setItem('usuarios', JSON.stringify([{usuario:'Sergio',clave:'peluqueria',role:'admin'}]));
}

function saveUsuarios(u){ localStorage.setItem('usuarios', JSON.stringify(u)); }
function loadUsuarios(){ return JSON.parse(localStorage.getItem('usuarios')||'[]'); }
function saveTurnos(t){ localStorage.setItem('turnos', JSON.stringify(t)); }
function loadTurnos(){ return JSON.parse(localStorage.getItem('turnos')||'[]'); }

function currentUser(){ return JSON.parse(localStorage.getItem('peluqueria_user')||'null'); }
function setCurrentUser(u){ if(u) localStorage.setItem('peluqueria_user', JSON.stringify(u)); else localStorage.removeItem('peluqueria_user'); }

/* ---------- Login y Registro ---------- */
document.addEventListener('DOMContentLoaded', async function(){
  await loadInitialUsers();
  ensureAdminExists();

  // Login page
  const formLogin = document.getElementById('formLogin');
  if(formLogin){
    formLogin.addEventListener('submit', function(e){
      e.preventDefault();
      const usuario = document.getElementById('usuario').value.trim();
      const clave = document.getElementById('clave').value;
      const usuarios = loadUsuarios();
      const me = usuarios.find(x=> (x.usuario===usuario || x.username===usuario) && (x.clave===clave || x.password===clave));
      if(me){
        // normalizar los campos a {username, role}
        const username = me.usuario || me.username;
        const role = me.role || 'user';
        setCurrentUser({username, role});
        // redirigir a agenda.html
        window.location.href = 'agenda.html';
      } else {
        alert('Usuario o contraseña incorrectos.');
      }
    });
  }

  // Register page
  const formReg = document.getElementById('formRegister');
  if(formReg){
    formReg.addEventListener('submit', function(e){
      e.preventDefault();
      const usuario = document.getElementById('regUsuario').value.trim();
      const clave = document.getElementById('regClave').value;
      if(!usuario || !clave){ alert('Completá usuario y contraseña'); return; }
      let usuarios = loadUsuarios();
      if(usuarios.find(x=> (x.usuario===usuario || x.username===usuario) )){ alert('El usuario ya existe'); return; }
      const nuevo = {usuario:usuario, clave:clave, role:'user'};
      usuarios.push(nuevo);
      saveUsuarios(usuarios);
      alert('Registro OK. Ya podés iniciar sesión.');
      window.location.href = 'login.html';
    });
  }

  // Agenda page: mostrar usuario y aplicar títulos
  applyTitles();
  const logoutBtn = document.getElementById('btnLogout');
  if(logoutBtn){
    logoutBtn.addEventListener('click', ()=>{ setCurrentUser(null); window.location.href='index.html'; });
  }

  // Si estamos en agenda, renderizar turnos y panel admin si corresponde
  if(window.location.pathname.endsWith('agenda.html') || window.location.pathname.endsWith('/')){
    setupAgendaPage();
  }
});

/* ---------- Titles dinámicos ---------- */
function applyTitles(){
  const user = currentUser();
  const titleEls = document.querySelectorAll(".main-title, #main-title, .titulo, h1.site-title");
  const subtitleEls = document.querySelectorAll(".main-subtitle, #main-subtitle, .subtitulo, p.site-subtitle, .lead");
  const isAdmin = user && user.username==="Sergio";
  titleEls.forEach(e=>{ if(isAdmin) e.textContent = "Agenda Virtual"; else e.textContent = "Peluqueria Masculina"; });
  subtitleEls.forEach(e=>{ if(isAdmin) e.textContent = "reserva tu turno de forma mas simple"; else e.textContent = "Ahora tenes la peluqueria al alcance de tu mano"; });
}

/* ---------- Reglas de reserva ---------- */
function parseTimeStr(hm){
  const [hh,mm] = hm.split(':').map(x=>parseInt(x,10));
  const d = new Date(); d.setHours(hh,mm,0,0); return d;
}
function minutesBetween(a,b){ return Math.abs((a.getTime()-b.getTime())/60000); }

function canCreateReserva(reserva){
  // reserva: {username, date: 'YYYY-MM-DD', time: 'HH:MM', durationMin:30}
  const date = new Date(reserva.date + 'T00:00:00');
  const day = date.getUTCDay(); // 0 Sun,1 Mon,2 Tue,...6 Sat
  if(day===0 || day===1) { alert('Solo se pueden sacar turnos de martes a sabado (no domingo ni lunes).'); return false; }
  // time range 08:00 - 19:00 (end <= 19:00)
  const t = parseTimeStr(reserva.time);
  if(t.getHours() < 8 || t.getHours() > 19 || (t.getHours()===19 && t.getMinutes()>0)){ alert('Solo se puede reservar entre las 08:00 y las 19:00.'); return false; }
  const end = new Date(t.getTime() + (reserva.durationMin||30)*60000);
  if(end.getHours()>19 || (end.getHours()===19 && end.getMinutes()>0)){ alert('El turno se extiende fuera del horario permitido (hasta 19:00).'); return false; }
  // overlapping & 30 minutes gap on same date
  const turnos = loadTurnos().filter(x=>x.date===reserva.date);
  for(const other of turnos){
    const ot = parseTimeStr(other.time);
    const oend = new Date(ot.getTime() + (other.durationMin||30)*60000);
    const start = t, finish = end;
    if(!(finish <= ot || start >= oend)){ alert('Ese horario ya está reservado (se sobrepone).'); return false; }
    if(minutesBetween(start, oend) < 30 || minutesBetween(finish, ot) < 30){ alert('Debe quedar al menos 30 minutos de diferencia entre turnos.'); return false; }
  }
  return true;
}

/* ---------- Agenda UI mínima y manejo ---------- */
function setupAgendaPage(){
  const usuario = currentUser();
  const userSpan = document.getElementById('usuarioLogueado');
  if(userSpan) userSpan.textContent = usuario? usuario.username : 'Invitado';
  const panelAdmin = document.getElementById('panelAdmin');
  const reservaForm = document.getElementById('formReserva');
  renderUserTurnos();
  if(panelAdmin){
    // mostrar panel si admin
    if(usuario && usuario.username==='Sergio') panelAdmin.style.display = 'block';
    else panelAdmin.style.display = 'none';
  }
  if(reservaForm){
    reservaForm.addEventListener('submit', function(e){
      e.preventDefault();
      const fecha = document.getElementById('resFecha').value;
      const hora = document.getElementById('resHora').value;
      const dur = parseInt(document.getElementById('resDur')?.value || '30',10);
      if(!usuario){ alert('Tenés que iniciar sesión para reservar.'); return; }
      const reserva = {username: usuario.username, date: fecha, time: hora, durationMin: dur};
      if(!canCreateReserva(reserva)) return;
      const t = loadTurnos(); t.push(reserva); saveTurnos(t);
      alert('Turno reservado correctamente.');
      renderUserTurnos();
      renderAllTurnos();
    });
  }
  // Admin buttons: export / clear
  const btnExport = document.getElementById('btnExport');
  const btnClear = document.getElementById('btnClear');
  if(btnExport){
    btnExport.addEventListener('click', ()=>{
      const a = document.createElement('a');
      a.href = 'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(loadTurnos()));
      a.download = 'turnos.json'; a.click();
    });
  }
  if(btnClear){
    btnClear.addEventListener('click', ()=>{
      if(confirm('Borrar todos los turnos?')){ saveTurnos([]); renderUserTurnos(); renderAllTurnos(); }
    });
  }
}

function renderUserTurnos(){ // muestra solo los turnos del usuario o todos si admin
  const cont = document.getElementById('misTurnos');
  const all = loadTurnos();
  const user = currentUser();
  let list = [];
  if(!cont) return;
  if(user && user.username==='Sergio') list = all; else if(user) list = all.filter(x=>x.username===user.username);
  cont.innerHTML = '';
  if(list.length===0){ cont.innerHTML = '<li>No hay turnos</li>'; return; }
  for(const t of list){
    const li = document.createElement('li');
    li.textContent = `${t.date} ${t.time} - ${t.username}`;
    cont.appendChild(li);
  }
}

function renderAllTurnos(){ // panel admin lista todos
  const cont = document.getElementById('todosTurnos');
  if(!cont) return;
  const all = loadTurnos();
  cont.innerHTML = '';
  if(all.length===0){ cont.innerHTML = '<li>No hay turnos</li>'; return; }
  for(const t of all){
    const li = document.createElement('li');
    li.textContent = `${t.date} ${t.time} - ${t.username}`;
    cont.appendChild(li);
  }
}

/* Fin script.js */
