# Lina · finanzas personales

PWA en React + TypeScript + Vite. Guarda los datos en IndexedDB, en el dispositivo y sin registro. Funciona sin conexión después de la primera carga.

**App publicada:** https://candedelavega.github.io/lina/. Cada push a `main` corre los tests y vuelve a publicar con GitHub Actions (`.github/workflows/pages.yml`).

## Comandos

```powershell
npm install          # una sola vez
npm run dev          # desarrollo: http://localhost:5173 (también muestra la URL de red local)
npm run build        # compilación de producción en dist/
npm run preview      # sirve dist/ en http://localhost:4173 (con service worker y modo sin conexión)
npm test             # tests de cálculos, montos, recurrencias y respaldo
npm run e2e          # recorrido completo en Microsoft Edge (requiere `npm run preview` corriendo)
```

## Datos de prueba

Si agregás `?prueba` a la URL (por ejemplo `http://localhost:4173/?prueba`), se usa una base separada (`lina-prueba`). La app lo indica con una franja verde arriba. Tus datos reales quedan en la base `lina`.

## Probar desde el celular

- **Rápido, en la misma red wifi:** ejecutá `npm run dev` y abrí en el celular la URL `Network: http://192.168.x.x:5173`. Así podés usar la app, pero el navegador no deja instalarla ni usarla sin conexión, porque no es HTTPS.
- **Completo, instalable y sin conexión:** ejecutá `npm run build` y subí la carpeta `dist/` a un hosting estático con HTTPS, por ejemplo Netlify Drop (arrastrás la carpeta en app.netlify.com/drop), Cloudflare Pages o Vercel. Abrí esa URL en el celular:
  - Android (Chrome): menú ⋮, después **Instalar app**.
  - iPhone (Safari): **Compartir**, después **Agregar a inicio**.

Los datos viven en cada dispositivo: lo que cargues en el celular no aparece en la computadora. Para pasarlos, usá **Más → Respaldo** para descargar la copia JSON y restaurarla en el otro dispositivo.

## Estructura

- `src/lib/`: lógica pura (`money`, `dates`, `calc`, `recurrence`, `backup`) y acceso a IndexedDB (`db`).
- `src/store.tsx`: estado, operaciones atómicas y registro de recurrencias al abrir la app.
- `src/screens/`: Inicio, Movimientos (lista y calendario), Presupuesto y Más.
- `src/components/MovementSheet.tsx`: registro rápido.
- `e2e/recorrido.mjs`: verificación de punta a punta.
