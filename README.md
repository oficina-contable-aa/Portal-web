# Portal Alfredo Solórzano y Asociados · A&A (versión 3, con identidad visual)

Sitio web institucional + portal privado donde cada cliente inicia sesión y descarga sus documentos quincenales.
El administrador sube los archivos y controla el estatus de cada cliente (**Activo**, **Aviso de pago pendiente**, **Suspendido**).

- Frontend: React + TypeScript + Vite (CSS propio, modo claro y oscuro)
- Servicios: Supabase (login, base de datos, archivos) · GitHub · Netlify
- Diseño: Paleta 1 (Grafito y oro), tipografías Cormorant Garamond e Inter

> **Importante:** este código no fue ejecutado por quien lo generó (no había internet para instalar paquetes); solo se revisó su sintaxis.
> Si algo falla, copia el mensaje de error completo y pídele ayuda a Claude o Gemini.

---

## 1. Qué necesitas instalar

1. **Node.js 20 o superior** (https://nodejs.org) — comprueba con `node -v`
2. **Git** y una cuenta de **GitHub**
3. **Visual Studio Code**
4. Cuentas (a nombre de la clienta): **Supabase**, **Netlify** y un servicio de correo (por ejemplo **Brevo**)

## 2. Mapa del proyecto

```
src/
  config.ts            <- AQUÍ cambias textos, WhatsApp, categorías
  index.css            <- colores y estilos (modo claro/oscuro)
  App.tsx              <- mapa de páginas
  lib/                 <- conexión con Supabase y manejo de sesión
  components/          <- piezas reutilizables (Logo, LogoGrande, Icono, botón de tema, etc.)
  pages/
    Home.tsx           <- sitio público
    Login.tsx, ForgotPassword.tsx, NewPassword.tsx
    ClientPortal.tsx   <- lo que ve el cliente
    Admin.tsx + admin/ <- panel de administración (4 secciones)
public/
  brand/               <- logotipos SVG (principal y simple, para fondo claro y oscuro)
  iconos/claro, oscuro <- los 16 íconos de la identidad, en dos versiones
  favicon*, icono-app-512.png, site.webmanifest
supabase/
  schema.sql           <- tablas y reglas de seguridad (se pega en Supabase)
  enforce_mfa.sql      <- se ejecuta al final: exige verificación en dos pasos en la base de datos
  functions/           <- 4 funciones de servidor:
                          download-document, admin-create-client,
                          admin-manage-client (archivar/eliminar), notify-new-documents (opcional)
.github/workflows/keepalive.yml  <- evita que Supabase gratuito se pause
```

## 2b. Identidad visual aplicada

Se aplicó el paquete `identidad-visual-AyA`:

- **Colores** (variables en `src/index.css`): Grafito `#2B2F36`, Verde bosque `#1F3D36`, Oro ocre `#B58A2E`, Marfil `#F7F4EC`, Oro claro `#C79A3B`, Gris piedra `#8A8D91`, Grafito suave `#5B6068`.
  En modo claro el botón principal es verde bosque con texto marfil; en modo oscuro es oro claro con texto oscuro (así se mantiene el contraste).
- **Tipografías:** Cormorant Garamond (títulos) e Inter (texto), desde Google Fonts.
- **Logotipo:** el encabezado usa la versión **simple** (sin la S) a 104 px de ancho (el mínimo digital es 96 px); la portada y el inicio de sesión usan la versión **principal**.
  Los logotipos e íconos cambian solos entre su versión para fondo claro y la de fondo oscuro según el tema.
- **Íconos:** servicios (calculadora, plazos fiscales, archivo) y pasos del portal (cliente, archivo, descarga). Los 16 están en `public/iconos/` y se usan con `<Icono nombre="..." />`.
- **Favicon, ícono de app y manifiesto:** en `public/`.
- **Nombre en pantalla:** se usó el del paquete, "Alfredo Solórzano y Asociados" (título del logotipo). Se cambia en `src/config.ts` (`nombre` y `descriptor`).
- **Regla del paquete:** espacio libre alrededor del logotipo = 1/3 de su alto. No estirar ni recolorear el logotipo; para una sola tinta usar los archivos monocromos del paquete.
- No se usaron las texturas ni los gráficos de ejemplo; quedan disponibles en el paquete original.

## 3. Configurar Supabase (una sola vez)

1. Crea un proyecto en https://supabase.com (a nombre de la clienta).
2. **Base de datos:** abre *SQL Editor* → *New query*, pega todo `supabase/schema.sql` y pulsa *Run*.
3. **Cierra el registro público:** *Authentication* → *Sign In / Providers* (o *Settings*) → desactiva **"Allow new users to sign up"**.
   Así nadie puede crearse una cuenta por su cuenta: solo el administrador invita clientes.
4. **Direcciones permitidas:** *Authentication* → *URL Configuration*:
   - *Site URL*: la dirección de tu sitio (primero `http://localhost:5173`; luego la de Netlify).
   - *Redirect URLs*: agrega `http://localhost:5173/nueva-contrasena` y `https://TU-SITIO.netlify.app/nueva-contrasena`.
5. **Correo (SMTP):** crea la cuenta en Brevo, verifica el correo remitente, copia sus datos SMTP y pégalos en
   Supabase → *Authentication* → *SMTP Settings* (activar "Custom SMTP").
   Luego traduce las plantillas en *Authentication* → *Email Templates* (Invitar usuario, Restablecer contraseña).
   Supabase limita los correos por hora al usar SMTP propio (suele empezar en unos 30); revisa y ajusta el valor en *Authentication* → *Rate Limits*.
6. **Primer administrador:**
   - *Authentication* → *Users* → *Add user* → correo y contraseña (marca "Auto Confirm User").
   - En *SQL Editor* ejecuta el bloque comentado del final de `schema.sql` (cambia el correo).
7. **Funciones de servidor** (son 4; la última es opcional). Dos opciones:
   - *Panel web:* *Edge Functions* → crear cada función con el mismo nombre que su carpeta y pegar el contenido de su `index.ts`.
   - *Terminal:* `npx supabase login`, `npx supabase init`, `npx supabase link --project-ref TU_REF`, luego
     `npx supabase functions deploy download-document`, `... admin-create-client`, `... admin-manage-client` y (opcional) `... notify-new-documents`.
8. **Aviso por correo de documentos nuevos (opcional).** En `src/config.ts` pon `avisarPorCorreo: true` y en Supabase →
   *Edge Functions* → *Secrets* crea: `BREVO_API_KEY`, `MAIL_FROM` (remitente verificado en Brevo), `SITE_URL` y, si quieres, `MAIL_FROM_NAME`.
   Confirma antes con la clienta que desea esos avisos.

## 4. Ejecutar en tu computadora

```bash
npm install                 # descarga las librerías (solo la primera vez)
cp .env.example .env        # en Windows: copy .env.example .env
# abre .env y pega la URL y la clave "anon" (Supabase > Project Settings > API)
npm run dev                 # abre http://localhost:5173
```

## 4b. Verificación en dos pasos de los administradores

1. Entra como administrador: el sistema te pedirá registrar tu teléfono (aplicación de autenticación). Escanea el QR y confirma el código.
2. Registra también un **segundo dispositivo** (pestaña *Seguridad*) por si pierdes el primero.
3. Cuando **los dos** administradores hayan entrado con su código, ejecuta `supabase/enforce_mfa.sql` en el SQL Editor y crea el secreto
   `REQUIRE_ADMIN_MFA` con valor `true` en las funciones de servidor. Desde ese momento la exigencia es real, no solo visual.
4. Si un administrador pierde su teléfono: el otro puede quitarle el dispositivo desde el panel de Supabase (*Authentication* → *Users* → su usuario → quitar factor).

## 5. Pruebas de seguridad (hazlas antes de entregar)

1. Crea **dos clientes de prueba** desde el panel (con dos correos tuyos) y sube un documento distinto a cada uno.
2. El cliente A **solo** ve sus documentos, nunca los del B.
3. Cambia a A a *Aviso de pago pendiente*: puede entrar, ve el aviso y **no puede descargar** (probar también que el botón no funcione si lo intentas activar desde las herramientas del navegador: la función de servidor debe responder error).
4. Vuelve a *Activo*: descarga correcta y aparece en el historial (cliente y administrador).
5. Un cliente **no** debe poder abrir `/admin`.
6. Prueba "¿Olvidaste tu contraseña?" y la invitación por correo; revisa también la carpeta de spam.
7. **Notas internas:** abre la consola del navegador como cliente y comprueba que `supabase.from('client_notes').select()` devuelve vacío.
8. **Archivar:** un cliente archivado no puede iniciar sesión; al restaurarlo, vuelve a entrar.
9. **Eliminar:** crea un cliente de prueba con un documento, elimínalo y comprueba que desaparecen su usuario, su documento y su archivo en *Storage*.
10. **Actividad:** cambia un estatus y verifica que aparece en la pestaña *Actividad*.

## 6. Publicar con GitHub + Netlify

1. Sube el proyecto a un repositorio de GitHub (el archivo `.env` NO se sube: ya está en `.gitignore`).
2. En Netlify: *Add new site* → *Import from Git* → elige el repositorio (build `npm run build`, carpeta `dist`; ya está en `netlify.toml`).
3. *Site configuration* → *Environment variables*: agrega `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. Vuelve a Supabase y agrega la dirección de Netlify en *URL Configuration* (paso 3.4).

## 7. Keep-alive (evitar la pausa del plan gratuito)

En GitHub: *Settings* → *Secrets and variables* → *Actions* → agrega `SUPABASE_URL` y `SUPABASE_ANON_KEY`.
Prueba el flujo en la pestaña *Actions* → "Keep alive Supabase" → *Run workflow*.
GitHub puede desactivar las tareas programadas de repositorios sin actividad por mucho tiempo: revisa esa pestaña de vez en cuando
o complementa con un monitor externo (UptimeRobot) que visite la página.

## 8. Importar clientes desde Excel

*Panel admin* → *Importar Excel* → sube la plantilla (hoja "Importar clientes"). Verás una vista previa con errores marcados
y luego se crean los clientes, uno por uno, con su invitación por correo.

## 9. Respaldos y restauración (resumen)

- **Base de datos:** con Supabase Pro hay copias diarias automáticas. En el plan gratuito no hay ninguna.
- **Archivos:** los originales viven en la nube de la oficina (carpetas por cliente); el portal es una copia de entrega.
- **Lista de clientes:** conservar la plantilla de Excel actualizada.
- **Si hay que reconstruir:** proyecto nuevo → `schema.sql` → crear el primer administrador → importar clientes desde Excel → volver a subir documentos.

## 10. Aviso de privacidad

El texto está en `src/config.ts` (objeto `PRIVACIDAD`) y se muestra en `/privacidad`. Es un **borrador provisional**: la clienta debe definirlo con
asesoría legal (en especial conservación y baja) y luego poner `provisional: false`. Para pedir aceptación al entrar, activa `pedirAceptacionPrivacidad: true`.

## 11. Pendiente / siguientes pasos

- Poner el WhatsApp real de la oficina en `src/config.ts` y cambiar los textos de referencia.
- Confirmar con la clienta el nombre que se muestra (`src/config.ts`) y poner su WhatsApp real.
- Definir con la clienta: tiempo de conservación, aviso de privacidad definitivo y si se activa el aviso por correo.
- Pasar a Supabase Pro al lanzamiento.
