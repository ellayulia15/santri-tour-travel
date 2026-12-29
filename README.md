# Santri Tour & Travel

Fondasi monorepo untuk website Santri Tour & Travel dengan frontend Next.js
dan backend Express yang dapat dijalankan secara terpisah.

## Struktur

- `client/` — Next.js, TypeScript, App Router, Tailwind CSS, dan ESLint.
- `server/` — Express, TypeScript, dan konfigurasi ES Modules.

## Menjalankan frontend

```bash
cd client
npm run dev
```

Buka `http://localhost:3000`.

Pemeriksaan frontend:

```bash
npm run lint
npx tsc --noEmit
```

## Menjalankan backend

```bash
cd server
npm run dev
```

Server berjalan pada `http://localhost:4000` secara default. Port dapat
diubah dengan variabel lingkungan `PORT`.

Build dan jalankan versi hasil kompilasi:

```bash
npm run build
npm start
```

## Endpoint health

```bash
curl http://localhost:4000/api/health
```

Response dengan HTTP `200`:

```json
{
  "status": "success",
  "message": "Santri Tour & Travel API is running"
}
```
