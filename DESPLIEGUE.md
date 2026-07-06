# Desplegar tu Meta Ads MCP y conectarlo a Claude.ai

Este proyecto expone tus herramientas de Meta Ads como un **servidor MCP remoto**
que puedes pegar en el formulario "Agregar conector personalizado" de Claude.ai.

## Variables de entorno necesarias en el hosting

| Variable            | Qué es                                                        |
|---------------------|--------------------------------------------------------------|
| `META_ACCESS_TOKEN` | Tu token de la Graph API de Meta                             |
| `META_API_VERSION`  | ej: `v21.0`                                                   |
| `MCP_AUTH_TOKEN`    | Secreto que protege tu servidor (lo pones en el header Auth) |

## Opción A — Railway (recomendado, gratis para empezar)

1. Sube esta carpeta a un repo de GitHub (sin el `.env`, ya está en `.gitignore`).
2. Ve a https://railway.app → New Project → Deploy from GitHub repo.
3. En el servicio → **Variables**, agrega las 3 variables de arriba.
4. Railway te da una URL pública, ej: `https://meta-ads-manager-production.up.railway.app`
5. Tu endpoint MCP es esa URL + `/mcp`.

## Opción B — Render (gratis)

1. Repo en GitHub.
2. https://render.com → New → Web Service → conecta el repo.
3. Build command: `npm install` · Start command: `node src/mcp-server.js`
4. Agrega las 3 variables de entorno.
5. URL: `https://tuservicio.onrender.com/mcp`

## Qué pegar en el formulario de Claude.ai

En "Agregar conector personalizado":

- **Nombre:** `Meta Ads`
- **URL del servidor MCP remoto:** `https://TU-URL/mcp`
- OAuth Client ID / Secret: **déjalos vacíos**

### Sobre la autenticación

Este servidor espera el header `Authorization: Bearer <MCP_AUTH_TOKEN>`.
El formulario básico de conector no siempre permite añadir headers. Si Claude.ai
no te deja poner un header, tienes 2 salidas:

1. **Dejar `MCP_AUTH_TOKEN` vacío** en el hosting (servidor abierto). Como la URL
   es secreta y aleatoria funciona como contraseña débil. Rápido pero menos seguro.
2. Usar un conector que soporte header/OAuth. (Ver notas del proyecto.)

## Probar localmente antes de desplegar

```
npm start
```

Luego, en otra terminal, verifica que responde:

```
curl http://localhost:3000/
```
