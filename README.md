# Turnero Public Client

Frontend público independiente para solicitar turnos, construido con Vue 3 y Vite.

## Desarrollo

Requiere Node.js 18 o posterior.

```powershell
Copy-Item .env.example .env.local
npm install
npm run dev
```

Configura `VITE_TURNERO_API_URL` en `.env.local` con la URL base de Turnero.

## Docker

Con Docker Compose instalado, ejecuta desde la raíz del proyecto:

```powershell
docker compose --env-file .env.local up --build -d
```

La aplicación queda disponible en `http://localhost:8080`. `VITE_TURNERO_API_URL` se incorpora en el build, por lo que si cambia debes volver a ejecutar el comando con `--build`. Esta URL es pública y debe ser accesible desde el navegador del usuario; no incluyas secretos en ella. Configura también en el backend `PublicTurnClient:AllowedOrigins` para permitir `http://localhost:8080`.

## Contrato de API esperado

La aplicación espera que el backend exponga:

- `GET /api/public/turns/medics` → `[{ "id": "guid", "name": "Nombre" }]`
- `GET /api/public/turns/availability?medicId={guid}&date=YYYY-MM-DD` → `[{ "id": "guid", "time": "09:30" }]`
- `POST /api/public/turns` con JSON: `name`, `dni`, `medicId`, `date`, `timeId`, `socialWork` y `reason`.

Los GET devuelven los profesionales y los horarios libres para la fecha elegida. El POST responde `200` al crear el turno, `409` si el horario no está disponible y `429` si se supera el límite. Solo acepta JSON y no usa cookies para autorizar la operación: el preflight CORS limita las solicitudes del navegador a los orígenes configurados, sin permitir credenciales.
El límite de horario final de cada disponibilidad es exclusivo. Hay un ejemplo de solicitud en `public-turns.http`.

En desarrollo, el backend permite `http://localhost:5173` por defecto. Si el frontend usa otro origen, configura `PublicTurnClient:AllowedOrigins` con el origen exacto (sin barra final) antes de iniciar el backend. Por ejemplo:

```powershell
$env:PublicTurnClient__AllowedOrigins__0 = "http://localhost:5173"
```

En producción utiliza el origen HTTPS publicado. Sin orígenes configurados, las solicitudes entre orígenes se rechazan. El límite es por IP y por instancia; si hay proxy, configura sus direcciones confiables antes de usar encabezados reenviados.

La tabla de disponibilidad y la protección de horarios requieren sus migraciones antes de usar la API. La protección conserva los turnos duplicados existentes e impide nuevos conflictos mediante una tabla auxiliar y triggers de PostgreSQL. Sin esa migración, la comprobación previa no evita reservas simultáneas.

La app no consulta ni escribe en la base de datos; toda validación y reserva definitiva debe permanecer en Turnero.
