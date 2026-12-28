/* ===== Colores · identidad visual (Verde bosque protagonista + Oro + Marfil) ===== */
:root {
  color-scheme: light;
  --grafito: #2B2F36; --verde-bosque: #1F3D36; --verde-medio: #2B544A;
  --oro-ocre: #B58A2E; --oro-claro: #C79A3B;
  --marfil: #F7F4EC; --gris-piedra: #8A8D91; --grafito-suave: #4E5A56;

  --bg: #EEF2EE;
  --bg-textura: url('./texturas/grabado-a-plumilla.svg');
  --sf: #FFFFFF;
  --tx: var(--grafito);
  --mu: var(--grafito-suave);
  --ln: #C9D5CF;
  --acento: var(--verde-bosque);
  --acento-tx: var(--marfil);
  --go: var(--oro-ocre);
  --er: #9B2C2C;
  --ok-bg: #DCECE3; --ok-tx: #1B4735;
  --wa-bg: #F8EBC8; --wa-tx: #5E4300;
  --su-bg: #F6DADA; --su-tx: #7A1F1F;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
    --bg: #162924;
    --bg-textura: url('./texturas/filigrana-verde.svg');
    --sf: #2B2F36;
    --tx: var(--marfil);
    --mu: #C4D1CC;
    --ln: #3B4643;
    --acento: #2E6355;
    --acento-tx: var(--marfil);
    --go: var(--oro-claro);
    --er: #F4A3A3;
    --ok-bg: #214738; --ok-tx: #C5EBD9;
    --wa-bg: #4A3B12; --wa-tx: #F2D58A;
    --su-bg: #4D2326; --su-tx: #F4C4C4;
  }
}

:root[data-theme="dark"] {
  color-scheme: dark;
  --bg: #162924;
  --bg-textura: url('./texturas/filigrana-verde.svg');
  --sf: #2B2F36;
  --tx: var(--marfil);
  --mu: #C4D1CC;
  --ln: #3B4643;
  --acento: #2E6355;
  --acento-tx: var(--marfil);
  --go: var(--oro-claro);
  --er: #F4A3A3;
  --ok-bg: #214738; --ok-tx: #C5EBD9;
  --wa-bg: #4A3B12; --wa-tx: #F2D58A;
  --su-bg: #4D2326; --su-tx: #F4C4C4;
}

/* Logotipos e íconos: versión para fondo claro u oscuro según el tema */
.on-dark { display: none !important; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .on-light { display: none !important; }
  :root:not([data-theme="light"]) .on-dark { display: block !important; }
}
:root[data-theme="dark"] .on-light { display: none !important; }
:root[data-theme="dark"] .on-dark { display: block !important; }

/* ===== Base ===== */
*, *::before, *::after { box-sizing: border-box; }
body {
  margin: 0;
  color: var(--tx);
  font: 400 16px/1.6 Inter, system-ui, sans-serif;
  background-color: var(--bg);
  background-image:
    linear-gradient(
      color-mix(in srgb, var(--verde-bosque) 78%, transparent),
      color-mix(in srgb, var(--bg) 86%, transparent)
    ),
    var(--bg-textura);
  background-repeat: repeat;
  background-size: auto, 240px auto;
}
:root[data-theme="dark"] body {
  background-image:
    linear-gradient(rgb(21 38 34 / 0.72), rgb(21 38 34 / 0.78)),
    url('/Portal-web/texturas/puntos-dorados.svg'),
    var(--bg-textura);
  background-size: auto, 220px auto, 240px auto;
}
h1, h2, h3 { font-family: 'Cormorant Garamond', Georgia, serif; font-weight: 600; line-height: 1.1; margin: 0; }
h1 { font-size: clamp(2.2rem, 5vw, 3.6rem); }
h2 { font-size: clamp(1.75rem, 3.2vw, 2.3rem); }
h3 { font-size: 1.5rem; }
p { margin: 0; }
a { color: inherit; }
.mu { color: var(--mu); }
:focus-visible { outline: 3px solid var(--acento); outline-offset: 2px; }

/* ===== Estructura ===== */
.contenedor { max-width: 1180px; margin: 0 auto; padding: 0 24px; }
.barra { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; min-height: 76px; padding: 10px 0; background-color: var(--sf); background-image: none; border-bottom: 1px solid var(--ln); }
.barra .acciones { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.logo { display: flex; align-items: center; gap: 14px; text-decoration: none; color: inherit; }
.logo img { width: 72px; height: auto; }
.logo-nombre { font: 600 1.25rem/1.15 'Cormorant Garamond', Georgia, serif; }
.logo-nombre small { display: block; font: 500 .8rem Inter, sans-serif; color: var(--mu); }
@media (max-width: 560px) { .logo-nombre { display: none; } }
.centro { max-width: 460px; margin: 15vh auto; padding: 0 24px; text-align: center; display: grid; gap: 16px; }
.seccion { padding: 56px 0; }
.pie { border-top: 1px solid var(--ln); padding: 24px 0; color: var(--mu); font-size: .9rem; }

/* ===== Botones, tarjetas, etiquetas ===== */
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 40px; padding: 8px 18px; border: 0; border-radius: 8px; background: var(--acento); color: var(--acento-tx); font: 500 14.5px Inter, sans-serif; text-decoration: none; cursor: pointer; transition: opacity .15s, border-color .15s, background-color .15s; }
.btn-sec { background-color: var(--sf); background-image: none; color: var(--tx); border: 1px solid var(--ln); }
.btn-sec:hover { border-color: var(--go); }
.btn:disabled { opacity: .45; cursor: not-allowed; }
.btn-chico { min-height: 34px; padding: 5px 12px; font-size: 13.5px; }
.tarjeta { background-color: var(--sf); background-image: none; border: 1px solid var(--ln); border-top: 3px solid color-mix(in srgb, var(--acento) 45%, var(--ln)); border-radius: 12px; padding: 20px; }
.chip { display: inline-block; padding: 3px 10px; border-radius: 6px; font: 600 12px Inter, sans-serif; white-space: nowrap; }
.chip.ok { background: var(--ok-bg); color: var(--ok-tx); }
.chip.wa { background: var(--wa-bg); color: var(--wa-tx); }
.chip.su { background: var(--su-bg); color: var(--su-tx); }

/* ===== Formularios ===== */
.campo { display: grid; gap: 6px; margin-top: 16px; }
.campo label { font: 500 14px Inter, sans-serif; }
input, select, textarea { width: 100%; min-height: 40px; padding: 0 13px; border: 1px solid var(--ln); border-radius: 8px; background-color: var(--sf); background-image: none; color: var(--tx); font: 400 15px Inter, sans-serif; }
input:focus, select:focus, textarea:focus { border-color: var(--acento); outline: none; }
input[type="file"] { padding: 8px 13px; height: auto; }
.error { color: var(--er); margin-top: 12px; }
.exito { color: var(--ok-tx); margin-top: 12px; }
.fila { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
.grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0 16px; }

/* ===== Tablas ===== */
.tabla-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; font: 600 12px/1.2 Inter, sans-serif; text-transform: uppercase; letter-spacing: .05em; color: var(--mu); padding: 10px 12px; border-bottom: 1px solid var(--ln); }
td { padding: 13px 12px; border-bottom: 1px solid var(--ln); vertical-align: middle; }
tr:last-child td { border-bottom: 0; }
td select { min-width: 190px; }

/* ===== Aviso de estatus ===== */
.aviso { display: flex; justify-content: space-between; align-items: center; gap: 20px; flex-wrap: wrap; border-color: var(--go); margin: 28px 0 0; }

/* ===== Pestañas SaaS (Admin y Portal cliente) ===== */
.pestanas,
.portal-nav { display: flex; gap: 6px; flex-wrap: wrap; padding: 6px; margin: 20px 0 24px; background-color: var(--sf); background-image: none; border: 1px solid var(--ln); border-radius: 12px; }
.pestanas .btn,
.pestanas .btn-sec,
.portal-nav .btn,
.portal-nav .btn-sec {
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--mu);
  min-height: 36px;
  padding: 6px 12px;
  font-size: 13.5px;
}
.pestanas .btn:hover,
.pestanas .btn-sec:hover,
.portal-nav .btn:hover,
.portal-nav .btn-sec:hover { color: var(--tx); background: color-mix(in srgb, var(--acento) 12%, transparent); }
.pestanas .btn[aria-current="page"],
.pestanas .btn[aria-pressed="true"],
.portal-nav .btn[aria-pressed="true"] {
  background: var(--acento);
  color: var(--acento-tx);
}

/* ===== Sitio público ===== */
.hero { display: grid; grid-template-columns: 1.2fr 1fr; gap: 48px; align-items: center; padding: 64px 0; }
.hero p { font-size: 1.15rem; max-width: 520px; margin: 20px 0 28px; }
.sello { min-height: 300px; display: grid; place-items: center; padding: 32px; }
.sello img { width: min(100%, 400px); height: auto; }
.rejilla3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px; margin-top: 24px; }
.rejilla3 h3 { margin-bottom: 8px; }
.formulario { max-width: 420px; margin: 48px auto; }
@
